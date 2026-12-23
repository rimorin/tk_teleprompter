import { z } from 'zod';
import { createStableWordsNormalizer } from '@teleprompter/shared';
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
 * Flux rarely revises a word it is this sure of once a newer one follows. Measured on v1.5:
 * confirmed 0.63 s after a word is spoken (vs 0.94 s always waiting for two), with 5.9% wrong
 * words (vs 5.6%, or 7.0% always waiting for one).
 */
const CONFIDENT_AT = 0.95;

/**
 * Map Deepgram Flux `TurnInfo` messages to provider-independent transcripts. Every message carries
 * the whole current turn, which the shared stable-words rule splits into finals and an interim.
 * Stateful: one per stream.
 */
export function createFluxNormalizer(): (raw: unknown) => ProviderTranscript[] {
  const normalize = createStableWordsNormalizer(undefined, CONFIDENT_AT);
  return (raw) => {
    const parsed = FluxTurnInfo.safeParse(raw);
    if (!parsed.success) return [];
    const msg = parsed.data;
    return normalize({
      utterance: msg.turn_index,
      ended: msg.event === 'EndOfTurn',
      words: msg.words.map((w) => ({
        text: w.word,
        ...(w.start !== undefined ? { startMs: Math.round(w.start * 1000) } : {}),
        ...(w.end !== undefined ? { endMs: Math.round(w.end * 1000) } : {}),
        ...(w.confidence !== undefined ? { confidence: w.confidence } : {}),
      })),
    });
  };
}
