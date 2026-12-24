import type { AddressInfo, Socket } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { WebSocketServer } from 'ws';
import type { ProviderErrorDetail, ProviderTranscript } from './AsrProvider';
import { DeepgramFluxProvider, DeepgramProvider } from './deepgram';

const PCM = { encoding: 'linear16', sampleRate: 16000, channels: 1, language: 'en' } as const;

/** Connect to `url` and resolve with the first error the stream reports. */
function firstError(url: string) {
  return new Promise<{ code: string; detail?: ProviderErrorDetail }>((resolve) =>
    new DeepgramProvider({ apiKey: 'k', url, model: 'nova-3' }).connect(PCM, {
      onOpen: () => {},
      onTranscript: () => {},
      onError: (code, detail) => resolve({ code, detail }),
      onClose: () => {},
    }),
  );
}

let wss: WebSocketServer | null = null;
afterEach(() => new Promise<void>((r) => (wss ? wss.close(() => r()) : r())));

describe('DeepgramProvider', () => {
  it('sends KeepAlive while no audio flows and stops after close', async () => {
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise((r) => wss!.once('listening', r));
    const received: string[] = [];
    wss.on('connection', (ws) =>
      ws.on('message', (d, bin) => !bin && received.push(JSON.parse(d.toString()).type)),
    );
    const provider = new DeepgramProvider({
      apiKey: 'k',
      url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}/v1/listen`,
      model: 'nova-3',
      keepAliveMs: 300,
    });
    let opened = false;
    let closedExpected: boolean | null = null;
    const stream = provider.connect(
      { encoding: 'linear16', sampleRate: 16000, channels: 1, language: 'en' },
      {
        onOpen: () => (opened = true),
        onTranscript: () => {},
        onError: () => {},
        onClose: (expected) => (closedExpected = expected),
      },
    );
    await new Promise((r) => setTimeout(r, 900));
    expect(opened).toBe(true);
    expect(received.filter((t) => t === 'KeepAlive').length).toBeGreaterThanOrEqual(1);
    stream.close();
    expect(closedExpected).toBe(true);
    const count = received.length;
    await new Promise((r) => setTimeout(r, 500));
    expect(received.length).toBe(count);
  });

  it('gives up on a provider connection that never opens, so the client can retry', async () => {
    // Accepts the TCP connection but never answers the WebSocket upgrade.
    const { createServer } = await import('node:net');
    const blackhole = createServer(() => {});
    await new Promise<void>((r) => blackhole.listen(0, '127.0.0.1', r));
    const provider = new DeepgramProvider({
      apiKey: 'k',
      url: `ws://127.0.0.1:${(blackhole.address() as AddressInfo).port}/v1/listen`,
      model: 'nova-3',
      connectTimeoutMs: 150,
    });
    const started = Date.now();
    const error = await new Promise<string>((resolve) =>
      provider.connect(
        { encoding: 'linear16', sampleRate: 16000, channels: 1, language: 'en' },
        { onOpen: () => {}, onTranscript: () => {}, onError: resolve, onClose: () => {} },
      ),
    );
    expect(error).toBe('asr_unavailable');
    expect(Date.now() - started).toBeLessThan(1000);
    blackhole.close();
  });

  it('drops a link that freezes, so the client can reconnect, but not a quiet one', async () => {
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise((r) => wss!.once('listening', r));
    const sockets: Socket[] = [];
    wss.on('connection', (_ws, req) => sockets.push(req.socket));
    const errors: Array<{ code: string; detail?: ProviderErrorDetail }> = [];
    new DeepgramProvider({
      apiKey: 'k',
      url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}/v1/listen`,
      model: 'nova-3',
      pingMs: 100,
    }).connect(PCM, {
      onOpen: () => {},
      onTranscript: () => {},
      onError: (code, detail) => errors.push({ code, detail }),
      onClose: () => {},
    });
    // Says nothing, but answers pings.
    await new Promise((r) => setTimeout(r, 800));
    expect(errors).toEqual([]);
    sockets[0]!.pause();
    await new Promise((r) => setTimeout(r, 800));
    expect(errors).toEqual([
      { code: 'asr_unavailable', detail: { reason: 'no reply to pings', requestId: undefined } },
    ]);
    sockets[0]!.destroy();
  });

  it('builds the listen URL with the configured model and audio format', () => {
    const url = new URL(
      new DeepgramProvider({
        apiKey: 'k',
        url: 'wss://api.deepgram.com/v1/listen',
        model: 'nova-3',
      }).buildUrl({
        encoding: 'linear16',
        sampleRate: 16000,
        channels: 1,
        language: 'en',
      }),
    );
    expect(url.origin + url.pathname).toBe('wss://api.deepgram.com/v1/listen');
    expect(url.searchParams.get('endpointing')).toBe('10');
    expect(url.searchParams.get('mip_opt_out')).toBe('true');
    expect(url.searchParams.get('smart_format')).toBe('false');
    // Credentials go in the Authorization header, never the URL.
    expect([...url.searchParams.values()]).not.toContain('k');
  });

  it('describes raw Opus packets, which have no header', () => {
    const url = new URL(
      new DeepgramProvider({
        apiKey: 'k',
        url: 'wss://api.deepgram.com/v1/listen',
        model: 'nova-3',
      }).buildUrl({ encoding: 'opus_packets', sampleRate: 16000, channels: 1, language: 'en' }),
    );
    expect(url.searchParams.get('encoding')).toBe('opus');
    expect(url.searchParams.get('sample_rate')).toBe('16000');
    expect(url.searchParams.get('channels')).toBe('1');
  });

  it('lets Deepgram read containerized Opus from its header', () => {
    const url = new URL(
      new DeepgramProvider({
        apiKey: 'k',
        url: 'wss://api.deepgram.com/v1/listen',
        model: 'nova-3',
      }).buildUrl({ encoding: 'opus', container: 'webm', language: 'en' }),
    );
    expect(url.searchParams.get('model')).toBe('nova-3');
    for (const p of ['encoding', 'sample_rate', 'channels'])
      expect(url.searchParams.has(p)).toBe(false);
  });

  it('only asks the client to retry refusals that a retry can fix', async () => {
    const { createServer } = await import('node:http');
    let status = 0;
    const server = createServer();
    server.on('upgrade', (_req, socket) => {
      socket.end(
        `HTTP/1.1 ${status} Refused\r\ndg-error: why\r\ndg-request-id: req-1\r\n` +
          'Content-Length: 0\r\n\r\n',
      );
    });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    const url = `ws://127.0.0.1:${(server.address() as AddressInfo).port}/v1/listen`;
    const codes: Record<number, string> = {};
    for (status of [400, 402, 429, 500]) {
      const { code, detail } = await firstError(url);
      codes[status] = code;
      expect(detail).toEqual({ status, dgError: 'why', requestId: 'req-1' });
    }
    // Bad request / out of credit won't change on a retry; 429 backs off; 5xx is Deepgram's side.
    expect(codes).toEqual({
      400: 'asr_error',
      402: 'asr_error',
      429: 'server_busy',
      500: 'asr_unavailable',
    });
    server.close();
  });

  it('reports undecodable audio (close 1008) with the reason and request id', async () => {
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise((r) => wss!.once('listening', r));
    wss.on('headers', (headers) => headers.push('dg-request-id: req-2'));
    wss.on('connection', (ws) => ws.close(1008, 'DATA-0000'));
    const { code, detail } = await firstError(
      `ws://127.0.0.1:${(wss.address() as AddressInfo).port}/v1/listen`,
    );
    expect(code).toBe('asr_error');
    expect(detail).toEqual({ closeCode: 1008, reason: 'DATA-0000', requestId: 'req-2' });
  });

  it('never forwards an empty audio frame, which would end the Deepgram stream', async () => {
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise((r) => wss!.once('listening', r));
    const frames: number[] = [];
    wss.on('connection', (ws) =>
      ws.on('message', (d, bin) => bin && frames.push((d as Buffer).length)),
    );
    let opened = false;
    const stream = new DeepgramProvider({
      apiKey: 'k',
      url: `ws://127.0.0.1:${(wss.address() as AddressInfo).port}/v1/listen`,
      model: 'nova-3',
    }).connect(PCM, {
      onOpen: () => (opened = true),
      onTranscript: () => {},
      onError: () => {},
      onClose: () => {},
    });
    for (let i = 0; i < 50 && !opened; i++) await new Promise((r) => setTimeout(r, 10));
    stream.sendAudio(Buffer.alloc(0));
    stream.sendAudio(Buffer.alloc(320));
    await new Promise((r) => setTimeout(r, 100));
    expect(frames).toEqual([320]);
    stream.close();
  });
});

describe('DeepgramFluxProvider', () => {
  const flux = (url: string, keepAliveMs?: number) =>
    new DeepgramFluxProvider({ apiKey: 'k', url, model: 'flux-general-en-v1.5', keepAliveMs });

  it('builds the v2 listen URL with only the parameters Flux takes', () => {
    const packets = new URL(
      flux('wss://api.deepgram.com/v2/listen').buildUrl({
        encoding: 'opus_packets',
        sampleRate: 16000,
        channels: 1,
        language: 'en',
      }),
    );
    expect(Object.fromEntries(packets.searchParams)).toEqual({
      model: 'flux-general-en-v1.5',
      encoding: 'opus',
      sample_rate: '16000',
      mip_opt_out: 'true',
    });
    const webm = new URL(
      flux('wss://api.deepgram.com/v2/listen').buildUrl({
        encoding: 'opus',
        container: 'webm',
        language: 'en',
      }),
    );
    expect(webm.searchParams.has('encoding')).toBe(false);
  });

  it('forwards stable words as final, never sends KeepAlive, and ends the turn on finish', async () => {
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise((r) => wss!.once('listening', r));
    const received: string[] = [];
    wss.on('connection', (ws) => {
      ws.send(
        JSON.stringify({
          type: 'TurnInfo',
          event: 'Update',
          turn_index: 0,
          words: ['good', 'morning', 'every'].map((word) => ({ word, confidence: 0.9 })),
        }),
      );
      ws.on('message', (d, bin) => {
        if (bin) return;
        received.push(JSON.parse(d.toString()).type);
        if (received.at(-1) === 'CloseStream') ws.close();
      });
    });
    const transcripts: ProviderTranscript[] = [];
    let closedExpected: boolean | null = null;
    const stream = flux(`ws://127.0.0.1:${(wss.address() as AddressInfo).port}/v2/listen`, 100).connect(
      PCM,
      {
        onOpen: () => {},
        onTranscript: (t) => transcripts.push(t),
        onError: () => {},
        onClose: (expected) => (closedExpected = expected),
      },
    );
    await new Promise((r) => setTimeout(r, 400));
    expect(transcripts.map((t) => `${t.kind}:${t.text}`)).toEqual([
      'final:good',
      'interim:morning every',
    ]);
    stream.finish();
    for (let i = 0; i < 50 && closedExpected === null; i++) await new Promise((r) => setTimeout(r, 10));
    expect(received).toEqual(['ForceEndTurn', 'CloseStream']);
    expect(closedExpected).toBe(true);
  });

  it('reports the fatal Error message Flux sends before closing without a code', async () => {
    wss = new WebSocketServer({ port: 0, host: '127.0.0.1' });
    await new Promise((r) => wss!.once('listening', r));
    wss.on('connection', (ws) => {
      ws.send(JSON.stringify({ type: 'Error', code: 'BAD', description: 'why' }));
      ws.close();
    });
    const { code, detail } = await new Promise<{ code: string; detail?: ProviderErrorDetail }>(
      (resolve) =>
        flux(`ws://127.0.0.1:${(wss!.address() as AddressInfo).port}/v2/listen`).connect(PCM, {
          onOpen: () => {},
          onTranscript: () => {},
          onError: (code, detail) => resolve({ code, detail }),
          onClose: () => {},
        }),
    );
    // Not retried: a refused request would be refused again.
    expect(code).toBe('asr_error');
    expect(detail).toMatchObject({ closeCode: 1005, dgError: 'BAD', reason: 'why' });
  });
});
