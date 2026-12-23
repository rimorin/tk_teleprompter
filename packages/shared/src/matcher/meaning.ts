import { finalWordEnd, wordsAfter } from '../transcriptBuffer';
import type { MatchContext } from './context';
import type { TrackingState } from './tracker';

/**
 * Following reworded speech. While word matching is stuck, the app asks a sentence-embedding model
 * how close the latest words are in meaning to each script sentence, and folds the answer in here.
 * The model runs outside the matcher: `meaningQuery` says what to ask, `applyMeaning` takes the
 * scores.
 */
export type MeaningQuery = {
  sessionId: string | null;
  /** The state's `finalIndexAtLastMatch` when asked: an answer from before a later match is void. */
  since: number;
  /** Final words heard when asked, so the same words are asked about once. */
  heardTo: number;
  /** The latest spoken words, at several lengths. */
  windows: string[];
};

/** Evidence so far, for the words heard since word position `since`. */
export type MeaningBelief = {
  since: number;
  /** Final words heard when last updated. */
  heardTo: number;
  /** Probability of an aside, then of each sentence from the one being read onward. Sums to 1. */
  belief: number[];
};

/** Index of the prose sentence the reading focus is in, or -1 (in an outline, or at the end). */
function currentSentence(ctx: MatchContext, state: TrackingState): number {
  const focus = (state.confirmedTokenId ?? -1) + 1;
  return ctx.sentences.findIndex((s) => focus >= s.firstTokenId && focus <= s.lastTokenId);
}

/** What to ask the model now, or null while word matching is keeping up. */
export function meaningQuery(ctx: MatchContext, state: TrackingState): MeaningQuery | null {
  const cfg = ctx.config.meaning;
  if (state.status !== 'tracking' && state.status !== 'uncertain') return null;
  if (ctx.sentences.length < cfg.minSentences || currentSentence(ctx, state) === -1) return null;
  const heardTo = finalWordEnd(state.transcript);
  const since = state.finalIndexAtLastMatch;
  const { finalWords } = wordsAfter(state.transcript, state.watermark);
  const words = finalWords.slice(-Math.max(1, heardTo - since));
  const windows = cfg.windowWords
    .filter((n) => n <= Math.min(words.length, heardTo - since))
    .map((n) => words.slice(-n).join(' '));
  return windows.length ? { sessionId: state.sessionId, since, heardTo, windows } : null;
}

/**
 * Fold the model's answer into the state: `scores` has one closeness score per script sentence
 * (see `createSentenceScorer`). Once the speaker has clearly reached a later sentence, the
 * confirmed cursor moves to just before it, never into it, and word matching carries on there.
 */
export function applyMeaning(
  ctx: MatchContext,
  state: TrackingState,
  query: MeaningQuery,
  scores: readonly number[],
): TrackingState {
  const cfg = ctx.config.meaning;
  const from = currentSentence(ctx, state);
  if (
    from === -1 ||
    (state.status !== 'tracking' && state.status !== 'uncertain') ||
    state.sessionId !== query.sessionId ||
    state.finalIndexAtLastMatch !== query.since
  ) {
    return state;
  }
  const { sentences, outlines } = ctx;
  const reach = cfg.reachSentences + Math.floor((query.heardTo - query.since) / cfg.wordsPerReach);
  // Never past an outline: the speaker follows that bullet by bullet.
  const outlineStart =
    outlines.find((r) => r.startTokenId > sentences[from]!.lastTokenId)?.startTokenId ?? Infinity;
  const near = scores
    .slice(from, from + reach + 1)
    .filter((_, i) => sentences[from + i]!.firstTokenId < outlineStart);

  const before = state.meaning?.since === query.since ? state.meaning : null;
  // Every word heard counts, however the provider groups words and however slow the model is.
  const words = query.heardTo - (before?.heardTo ?? query.heardTo - 1);
  const last = near.length;
  let belief = before?.belief ?? [0.1, 0.9];
  for (let word = 0; word < Math.min(words, cfg.maxWordsPerAnswer); word++) {
    const aside = belief[0]!;
    const next = [
      aside * cfg.asideStays + (1 - aside) * cfg.asideStarts,
      ...near.map(() => (aside * (1 - cfg.asideStays)) / last),
    ];
    belief.slice(1).forEach((p, i) => {
      next[i + 1]! += p * (1 - cfg.asideStarts - cfg.next - cfg.afterNext);
      next[Math.min(last, i + 2)]! += p * cfg.next;
      next[Math.min(last, i + 3)]! += p * cfg.afterNext;
    });
    const weighted = next.map(
      (p, i) => p * Math.exp(cfg.evidenceWeight * (i === 0 ? cfg.asideScore : near[i - 1]!)),
    );
    const total = weighted.reduce((sum, p) => sum + p, 0);
    belief = weighted.map((p) => p / total);
  }

  let reached = 0;
  for (let i = last; i > 1; i--) {
    reached += belief[i]!;
    const sentencesAhead = i - 1;
    if (reached < 1 - (1 - cfg.commitProbability) / sentencesAhead ** 2) continue;
    if (near[i - 1]! < cfg.asideScore) break;
    const confirmedTokenId = sentences[from + i - 1]!.firstTokenId - 1;
    return {
      ...state,
      confirmedTokenId,
      tentativeTokenId:
        (state.tentativeTokenId ?? -1) > confirmedTokenId ? state.tentativeTokenId : null,
      status: 'tracking',
      misses: 0,
      pendingJump: null,
      jumpSuggestion: null,
      finalIndexAtLastMatch: finalWordEnd(state.transcript),
      meaning: null,
      lastDecision: {
        kind: 'meaning',
        phrase: query.windows.at(-1)!.split(' '),
        tokenId: confirmedTokenId,
        score: reached,
        distinctiveness: null,
      },
    };
  }
  const next = { ...state, meaning: { since: query.since, heardTo: query.heardTo, belief } };
  // Rewording a line is not being lost, though word matching thinks so.
  return belief[0]! < 0.5 ? { ...next, status: 'tracking', misses: 0 } : next;
}

function dot(a: Float32Array, b: Float32Array): number {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i]! * b[i]!;
  return sum;
}

/**
 * Scores spoken words against every sentence, given unit-length embeddings of the sentences. The
 * score is how much closer they are than two sentences of this script usually are to each other,
 * in standard deviations, taking the best of the windows.
 */
export function createSentenceScorer(sentences: readonly Float32Array[]) {
  const pairs = sentences.flatMap((a, i) => sentences.slice(i + 1).map((b) => dot(a, b)));
  const mean = pairs.reduce((sum, x) => sum + x, 0) / pairs.length;
  const deviation = Math.sqrt(pairs.reduce((sum, x) => sum + (x - mean) ** 2, 0) / pairs.length);
  return (windows: readonly Float32Array[]): number[] =>
    sentences.map((s) => (Math.max(...windows.map((w) => dot(w, s))) - mean) / deviation);
}
