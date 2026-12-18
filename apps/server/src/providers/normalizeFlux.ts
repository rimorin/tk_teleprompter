import { z } from 'zod';
import type { ProviderTranscript } from './AsrProvider';

const FluxWord = z.object({
  word: z.string(),
  start: z.number().optional(),
  end: z.number().optional(),
  confidence: z.number().optional(),
});

const FluxTurnInfo = z.object({
  type: z.literal('TurnInfo'),
  event: z.string(),
  turn_index: z.number().int().min(0),
  words: z.array(FluxWord),
});

/**
 * Words this far from the end of a turn are treated as final. Flux finalizes only at the end of a
 * turn, which can be a whole paragraph away, but it revises only the newest word or two (measured:
 * v1.5 only the last). Two keeps a margin: confirmed ~1.2 s after a word is spoken (vs ~0.9 s for
 * one, ~1.7 s for Nova-3), with no wrong words.
 */
const STABLE_AFTER_WORDS = 2;
/** Segment orders: turn, then word position within the turn. */
const WORDS_PER_TURN = 1_000_000;

/**
 * Map Deepgram Flux `TurnInfo` messages to provider-independent transcripts. Every message carries
 * the whole current turn, so each newly stable run of words becomes its own final segment and the
 * newest words become the interim. Stateful: one per stream, since it remembers how much of the
 * current turn was already sent as final.
 */
export function createFluxNormalizer(): (raw: unknown) => ProviderTranscript[] {
  let turn = -1;
  let sent = 0;
  return (raw) => {
    const parsed = FluxTurnInfo.safeParse(raw);
    if (!parsed.success) return [];
    const msg = parsed.data;
    if (msg.turn_index !== turn) {
      turn = msg.turn_index;
      sent = 0;
    }
    const finalCount =
      msg.event === 'EndOfTurn'
        ? msg.words.length
        : Math.max(sent, msg.words.length - STABLE_AFTER_WORDS);
    const out: ProviderTranscript[] = [];
    if (finalCount > sent) {
      out.push(segment('final', turn, sent, msg.words.slice(sent, finalCount)));
      sent = finalCount;
    }
    out.push(segment('interim', turn, sent, msg.words.slice(sent)));
    return out;
  };
}

function segment(
  kind: ProviderTranscript['kind'],
  turn: number,
  from: number,
  words: z.infer<typeof FluxWord>[],
): ProviderTranscript {
  const segmentOrder = turn * WORDS_PER_TURN + from;
  return {
    kind,
    segmentId: `flux-${turn}-${from}`,
    segmentOrder,
    text: words.map((w) => w.word).join(' '),
    ...(words.length
      ? {
          words: words.map((w) => ({
            text: w.word,
            ...(w.start !== undefined ? { startMs: Math.round(w.start * 1000) } : {}),
            ...(w.end !== undefined ? { endMs: Math.round(w.end * 1000) } : {}),
            ...(w.confidence !== undefined ? { confidence: w.confidence } : {}),
          })),
        }
      : {}),
  };
}
