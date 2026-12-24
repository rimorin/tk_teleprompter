import WebSocket from 'ws';
import type { ErrorCode } from '@teleprompter/shared';
import {
  droppableAudioBytes,
  type AsrCallbacks,
  type AsrProvider,
  type AsrStream,
  type AudioFormat,
  type ProviderErrorDetail,
  type ProviderTranscript,
} from './AsrProvider';
import { normalizeDeepgramMessage } from './normalizeDeepgram';
import { createFluxNormalizer } from './normalizeFlux';

type DeepgramOptions = {
  apiKey: string | null;
  url: string;
  model: string;
  keepAliveMs?: number;
  pingMs?: number;
  connectTimeoutMs?: number;
};

/** Deepgram recommends KeepAlive every 3–5 s when no audio is being sent; it closes after ~10 s. */
const DEFAULT_KEEPALIVE_MS = 4_000;
/**
 * WebSocket ping interval. A frozen link gives no error for minutes, so after three intervals
 * without a reply or any other message it is treated as lost and the client reconnects. Deepgram
 * recommends 1 s and 3 s; replies took 0.36 s at most (measured from Singapore).
 */
const DEFAULT_PING_MS = 1_000;
/**
 * Silence (ms) before Deepgram finalizes a segment. Deepgram's minimum: finals then land at every
 * short pause, so the confirmed cursor keeps up about a second sooner than at 300 ms (measured),
 * with no loss of accuracy. Interim results come slightly less often.
 */
const ENDPOINTING_MS = 10;
/** Audio buffered while the upstream connection opens; older PCM is dropped beyond this. */
const MAX_PENDING_SECONDS = 2;
/**
 * Containerized (Opus) audio can't be dropped without corrupting the stream, so it is buffered
 * whole; beyond this (~16 s at 32 kbps) the provider is treated as unavailable.
 */
const MAX_PENDING_CONTAINER_BYTES = 64_000;
/** How long to wait for Deepgram to close after CloseStream before forcing it. */
const FINISH_TIMEOUT_MS = 3_000;
/**
 * A connection that isn't open by now is treated as failed, instead of waiting for the operating
 * system to give up (which can take 20 s or more). Longer than the client's first start-up
 * limits, so a slow but working connection isn't cut off here first.
 */
const CONNECT_TIMEOUT_MS = 10_000;

/**
 * Map a refused connection to what the client should do. Retrying only helps when the problem is
 * on Deepgram's side (5xx) or the connection itself; 429 means back off, and other 4xx (bad
 * request, out of credit) won't change on a retry.
 */
function upgradeErrorCode(status: number): ErrorCode {
  if (status === 401 || status === 403) return 'asr_auth_failed';
  if (status === 429) return 'server_busy';
  if (status >= 400 && status < 500) return 'asr_error';
  return 'asr_unavailable';
}

function header(value: string | string[] | undefined): string | undefined {
  return Array.isArray(value) ? value[0] : value;
}

/** Raw audio needs its encoding and sample rate; Deepgram reads containerized audio's header. */
function rawAudioParams(format: AudioFormat): Record<string, string> {
  if (format.encoding === 'opus') return {};
  return {
    encoding: format.encoding === 'linear16' ? 'linear16' : 'opus',
    sample_rate: String(format.sampleRate),
  };
}

/** What differs between Deepgram's streaming APIs: Nova-3 (/v1/listen) and Flux (/v2/listen). */
type Api = {
  normalize: (raw: unknown) => ProviderTranscript[];
  /** Control messages that turn the last words final, then end the stream. */
  finish: readonly string[];
  /** Nova-3 closes after ~10 s without audio unless sent KeepAlive; Flux rejects KeepAlive. */
  keepAlive: boolean;
};

export class DeepgramProvider implements AsrProvider {
  readonly name = 'deepgram';
  readonly encodings = ['linear16', 'opus', 'opus_packets'] as const;
  constructor(private readonly opts: DeepgramOptions) {}

  get configured(): boolean {
    return Boolean(this.opts.apiKey);
  }

  buildUrl(format: AudioFormat): string {
    const url = new URL(this.opts.url);
    const params: Record<string, string> = {
      model: this.opts.model,
      language: format.language,
      ...rawAudioParams(format),
      ...(format.encoding !== 'opus' ? { channels: String(format.channels) } : {}),
      interim_results: 'true',
      endpointing: String(ENDPOINTING_MS),
      // Punctuation and formatting are unnecessary for matching (it normalizes them away).
      punctuate: 'false',
      smart_format: 'false',
      // Keep speakers' audio out of Deepgram's model training (no price change on pay-as-you-go).
      mip_opt_out: 'true',
    };
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return url.toString();
  }

  connect(format: AudioFormat, cb: AsrCallbacks): AsrStream {
    return new DeepgramStream(this.buildUrl(format), this.opts, format, cb, {
      normalize: (raw) => {
        const t = normalizeDeepgramMessage(raw);
        return t ? [t] : [];
      },
      finish: ['Finalize', 'CloseStream'],
      keepAlive: true,
    });
  }
}

/**
 * Deepgram Flux: updates every ~240 ms (Nova-3 about once a second), and the normalizer confirms
 * each word once one or two newer words follow it, instead of waiting for a pause.
 */
export class DeepgramFluxProvider implements AsrProvider {
  readonly name = 'deepgram-flux';
  readonly encodings = ['linear16', 'opus', 'opus_packets'] as const;
  constructor(private readonly opts: DeepgramOptions) {}

  get configured(): boolean {
    return Boolean(this.opts.apiKey);
  }

  buildUrl(format: AudioFormat): string {
    const url = new URL(this.opts.url);
    const params: Record<string, string> = {
      model: this.opts.model,
      ...rawAudioParams(format),
      mip_opt_out: 'true',
    };
    for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v);
    return url.toString();
  }

  connect(format: AudioFormat, cb: AsrCallbacks): AsrStream {
    return new DeepgramStream(this.buildUrl(format), this.opts, format, cb, {
      normalize: createFluxNormalizer(),
      // ForceEndTurn finalizes the current turn; CloseStream alone would leave it unconfirmed.
      finish: ['ForceEndTurn', 'CloseStream'],
      keepAlive: false,
    });
  }
}

class DeepgramStream implements AsrStream {
  private readonly ws: WebSocket;
  private pending: Buffer[] = [];
  private pendingBytes = 0;
  private lastAudioAt = Date.now();
  private lastHeardAt = 0;
  private keepAlive: NodeJS.Timeout | null = null;
  private pingTimer: NodeJS.Timeout | null = null;
  private finishTimer: NodeJS.Timeout | null = null;
  private connectTimer: NodeJS.Timeout | null = null;
  private closedIntentionally = false;
  private requestId: string | undefined;
  private lastError: ProviderErrorDetail | undefined;
  private done = false;
  private readonly maxPendingBytes: number;
  private readonly lossless: boolean;

  constructor(
    url: string,
    private readonly opts: DeepgramOptions,
    format: AudioFormat,
    private readonly cb: AsrCallbacks,
    private readonly api: Api,
  ) {
    const droppable = droppableAudioBytes(format, MAX_PENDING_SECONDS);
    this.lossless = droppable === null;
    this.maxPendingBytes = droppable ?? MAX_PENDING_CONTAINER_BYTES;
    this.ws = new WebSocket(url, { headers: { Authorization: `Token ${opts.apiKey ?? ''}` } });
    this.connectTimer = setTimeout(
      () => this.fail('asr_unavailable'),
      opts.connectTimeoutMs ?? CONNECT_TIMEOUT_MS,
    );

    this.ws.on('open', () => {
      if (this.connectTimer) clearTimeout(this.connectTimer);
      for (const chunk of this.pending) this.ws.send(chunk);
      this.pending = [];
      this.pendingBytes = 0;
      const pingMs = this.opts.pingMs ?? DEFAULT_PING_MS;
      this.lastHeardAt = Date.now();
      this.pingTimer = setInterval(() => {
        if (Date.now() - this.lastHeardAt >= pingMs * 3) {
          this.fail('asr_unavailable', { reason: 'no reply to pings', requestId: this.requestId });
        } else {
          this.ws.ping();
        }
      }, pingMs);
      if (api.keepAlive) {
        const interval = this.opts.keepAliveMs ?? DEFAULT_KEEPALIVE_MS;
        this.keepAlive = setInterval(
          () => {
            if (Date.now() - this.lastAudioAt >= interval) this.sendJson({ type: 'KeepAlive' });
          },
          Math.max(250, Math.floor(interval / 2)),
        );
      }
      cb.onOpen();
    });

    this.ws.on('pong', () => (this.lastHeardAt = Date.now()));

    this.ws.on('message', (data, isBinary) => {
      this.lastHeardAt = Date.now();
      if (isBinary) return;
      let json: unknown;
      try {
        json = JSON.parse(data.toString());
      } catch {
        return;
      }
      // Flux reports a fatal error in a message, then closes without a code or reason.
      const e = json as { type?: unknown; code?: unknown; description?: unknown } | null;
      if (e?.type === 'Error') {
        this.lastError = { dgError: String(e.code ?? ''), reason: String(e.description ?? '') };
      }
      for (const t of api.normalize(json)) cb.onTranscript(t);
    });

    this.ws.on('upgrade', (res) => {
      this.requestId = header(res.headers['dg-request-id']);
    });

    this.ws.on('unexpected-response', (_req, res) => {
      res.resume();
      this.fail(upgradeErrorCode(res.statusCode ?? 0), {
        status: res.statusCode,
        dgError: header(res.headers['dg-error']),
        requestId: header(res.headers['dg-request-id']),
      });
    });

    this.ws.on('error', () => this.fail('asr_unavailable'));

    this.ws.on('close', (code, reason) => {
      if (this.done) return;
      // 1000 after CloseStream is the normal end; other codes mean the provider dropped us.
      if (!this.closedIntentionally && code !== 1000) {
        // 1008, or a Flux Error message: the request or audio was refused, so a retry would fail
        // the same way.
        this.fail(code === 1008 || this.lastError ? 'asr_error' : 'asr_unavailable', {
          closeCode: code,
          reason: reason.toString() || undefined,
          requestId: this.requestId,
          ...this.lastError,
        });
        return;
      }
      this.end();
    });
  }

  sendAudio(chunk: Buffer): void {
    // An empty binary frame tells Deepgram the audio has ended, and it closes the stream.
    if (this.done || this.closedIntentionally || chunk.length === 0) return;
    this.lastAudioAt = Date.now();
    if (this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(chunk);
      return;
    }
    if (this.ws.readyState !== WebSocket.CONNECTING) return;
    // Bounded buffer while connecting: drop the oldest audio rather than grow without limit.
    this.pending.push(chunk);
    this.pendingBytes += chunk.length;
    if (this.lossless && this.pendingBytes > this.maxPendingBytes) {
      this.fail('asr_unavailable');
      return;
    }
    while (this.pendingBytes > this.maxPendingBytes && this.pending.length > 1) {
      this.pendingBytes -= this.pending.shift()!.length;
    }
  }

  finish(): void {
    if (this.done || this.closedIntentionally) return;
    this.closedIntentionally = true;
    if (this.ws.readyState !== WebSocket.OPEN) {
      this.close();
      return;
    }
    // Deepgram closes the socket after sending the remaining results.
    for (const type of this.api.finish) this.sendJson({ type });
    this.finishTimer = setTimeout(() => this.close(), FINISH_TIMEOUT_MS);
  }

  close(): void {
    if (this.done) return;
    this.closedIntentionally = true;
    if (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING) {
      this.ws.terminate();
    }
    this.end();
  }

  private sendJson(msg: object) {
    if (this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  private fail(code: ErrorCode, detail?: ProviderErrorDetail) {
    if (this.done) return;
    if (!this.closedIntentionally) this.cb.onError(code, detail);
    this.closedIntentionally = true;
    if (this.ws.readyState !== WebSocket.CLOSED) this.ws.terminate();
    this.end();
  }

  private end() {
    if (this.done) return;
    this.done = true;
    if (this.keepAlive) clearInterval(this.keepAlive);
    if (this.pingTimer) clearInterval(this.pingTimer);
    if (this.finishTimer) clearTimeout(this.finishTimer);
    if (this.connectTimer) clearTimeout(this.connectTimer);
    this.pending = [];
    this.cb.onClose(this.closedIntentionally);
  }
}
