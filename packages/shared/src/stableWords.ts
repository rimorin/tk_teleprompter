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
 * With `confidentAt`, a word the engine is at least this sure of waits for only one newer word.
 */
export function createStableWordsNormalizer(
  stableAfterWords = STABLE_AFTER_WORDS,
  confidentAt = Infinity,
): (h: UtteranceHypothesis) => TranscriptSegment[] {
  let utterance = -1;
  /** Words of the current utterance already sent as final, as the engine last wrote them. */
  let sentKeys: string[] = [];
  /** How many final words this utterance has sent: orders its segments. */
  let emitted = 0;
  return ({ utterance: u, words, ended }) => {
    if (u !== utterance) {
      utterance = u;
      sentKeys = [];
      emitted = 0;
    }
    const keys = words.map((w) => contentKey(w.text));
    const sent = sentEnd(sentKeys, keys);
    const confident = (words.at(-2)?.confidence ?? 0) >= confidentAt;
    const waiting = confident ? 1 : stableAfterWords;
    const finalCount = ended ? words.length : Math.max(sent, words.length - waiting);
    const out: TranscriptSegment[] = [];
    if (finalCount > sent) {
      out.push(segment('final', u, emitted, words.slice(sent, finalCount)));
      emitted += finalCount - sent;
    }
    const done = Math.max(sent, finalCount);
    sentKeys = keys.slice(0, done);
    out.push(segment('interim', u, emitted, words.slice(done)));
    return out;
  };
}

/** Letters and digits only, so "set up" and "setup" compare by what was said. */
const contentKey = (text: string) => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/**
 * Where the words already sent end within a revised hypothesis. Engines sometimes rewrite older
 * words ("set up" becomes "setup"), so a word count would drift: align the sent words with the
 * start of the new ones instead, where merging two words into one or splitting one in two costs
 * nothing, and a changed, missing or extra word costs one. Ties go to the longer prefix.
 */
function sentEnd(sent: string[], words: string[]): number {
  let same = 0;
  while (same < sent.length && same < words.length && sent[same] === words[same]) same++;
  if (same === sent.length) return same;
  const a = sent.slice(same);
  const b = words.slice(same);
  // cost[i][j]: aligning a[0..i) with b[0..j).
  const cost = Array.from({ length: a.length + 1 }, () =>
    new Array<number>(b.length + 1).fill(Infinity),
  );
  for (let i = 0; i <= a.length; i++) {
    for (let j = 0; j <= b.length; j++) {
      if (!i && !j) {
        cost[0]![0] = 0;
        continue;
      }
      let c = Infinity;
      if (i) c = Math.min(c, cost[i - 1]![j]! + 1);
      if (j) c = Math.min(c, cost[i]![j - 1]! + 1);
      if (i && j) c = Math.min(c, cost[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j && a[i - 2]! + a[i - 1]! === b[j - 1]) c = Math.min(c, cost[i - 2]![j - 1]!);
      if (i && j > 1 && a[i - 1] === b[j - 2]! + b[j - 1]!) c = Math.min(c, cost[i - 1]![j - 2]!);
      cost[i]![j] = c;
    }
  }
  const last = cost[a.length]!;
  let best = 0;
  for (let j = 1; j <= b.length; j++) if (last[j]! <= last[best]!) best = j;
  return same + best;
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
