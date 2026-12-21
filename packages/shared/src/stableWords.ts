import type { TranscriptEvent, TranscriptWord } from './types';

/** A transcript event before the session stamps it with `sessionId` and `sequence`. */
export type TranscriptSegment = Omit<TranscriptEvent, 'sessionId' | 'sequence'>;

/**
 * An engine's whole hypothesis for the current utterance so far, for engines that keep revising
 * one growing utterance instead of sending finals as they go (Deepgram Flux, on-device engines).
 */
export type UtteranceHypothesis = {
  /** Increases with each new utterance. */
  utterance: number;
  words: TranscriptWord[];
  /** The engine finalized the utterance: every word in it is final. */
  ended: boolean;
};

/**
 * Words this far from the end of an utterance are treated as final. Engines like Flux finalize
 * only at the end of an utterance, which can be a whole paragraph away, but revise only the newest
 * word or two (measured: Flux v1.5 only the last). Two keeps a margin: on Flux, confirmed ~1.2 s
 * after a word is spoken (vs ~0.9 s for one, ~1.7 s for Nova-3), with no wrong words.
 */
const STABLE_AFTER_WORDS = 2;
/** Segment orders: utterance, then word position within the utterance. */
const WORDS_PER_UTTERANCE = 1_000_000;

/**
 * Turn a growing utterance hypothesis into transcript segments: each newly stable run of words
 * becomes its own final segment and the newest words become the interim. Stateful: one per
 * stream, since it remembers how much of the current utterance was already sent as final.
 * Engines that never revise a word once a newer one follows (greedy transducers such as Parakeet)
 * can pass 1: only the newest word, which may still grow, waits.
 */
export function createStableWordsNormalizer(
  stableAfterWords = STABLE_AFTER_WORDS,
): (h: UtteranceHypothesis) => TranscriptSegment[] {
  let utterance = -1;
  let sent = 0;
  return ({ utterance: u, words, ended }) => {
    if (u !== utterance) {
      utterance = u;
      sent = 0;
    }
    const finalCount = ended ? words.length : Math.max(sent, words.length - stableAfterWords);
    const out: TranscriptSegment[] = [];
    if (finalCount > sent) {
      out.push(segment('final', u, sent, words.slice(sent, finalCount)));
      sent = finalCount;
    }
    out.push(segment('interim', u, sent, words.slice(sent)));
    return out;
  };
}

function segment(
  kind: TranscriptSegment['kind'],
  utterance: number,
  from: number,
  words: TranscriptWord[],
): TranscriptSegment {
  return {
    kind,
    segmentId: `u${utterance}-${from}`,
    segmentOrder: utterance * WORDS_PER_UTTERANCE + from,
    text: words.map((w) => w.text).join(' '),
    ...(words.length ? { words } : {}),
  };
}
