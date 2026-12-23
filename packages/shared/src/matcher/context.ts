import { findOutlineBullets } from '../outline';
import { findSentences, type Sentence } from '../sentences';
import type { ParsedScript } from '../types';
import { DEFAULT_MATCHER_CONFIG, type MatcherConfig } from './config';
import { createOutlineContext, type OutlineContext } from './outline';
import { soundKey } from './sound';

/** Consecutive outline bullets (no prose between them), tracked by bullet, not word by word. */
export type OutlineRun = {
  /** First token of the first bullet's line and last token of the last bullet. */
  startTokenId: number;
  lastTokenId: number;
  outline: OutlineContext;
};

/**
 * Precomputed, script-specific data for matching. Only "matchable" tokens (those with a
 * normalized word) take part; positions below index this matchable list, not token ids.
 */
export type MatchContext = {
  config: MatcherConfig;
  tokenCount: number;
  /** Matchable position -> token id. */
  tokenIds: number[];
  /** Token id -> matchable position of the last matchable token at or before it (-1 if none). */
  positionAtOrBefore: Int32Array;
  /** Comparison key per position (normalized, apostrophes removed). */
  keys: string[];
  /** Multi-word spoken forms per position, e.g. "2026" -> [[twenty, twenty, six]]. */
  multiForms: Array<string[][] | undefined>;
  /** How each position's key sounds (see soundKey). */
  sounds: string[];
  /** Single-word alternative keys per position, e.g. "20" -> "twenty". */
  altKeys: Array<string[] | undefined>;
  idf: number[];
  fillers: Set<string>;
  fuzzyCache: Map<string, boolean>;
  /** Distinct key id per position, so a spoken word is compared once per distinct script word. */
  keyIds: Int32Array;
  keyCount: number;
  /** Spoken word -> its sound, and substitution cost per distinct key id (-1 = not computed yet). */
  wordCosts: Map<string, { sound: string; costs: Float32Array }>;
  outlines: OutlineRun[];
  /** The prose between outlines, sentence by sentence. */
  sentences: Sentence[];
};

function wordKey(word: string): string {
  return word.replace(/'/g, '');
}

export function createMatchContext(
  script: ParsedScript,
  config: MatcherConfig = DEFAULT_MATCHER_CONFIG,
): MatchContext {
  const tokenIds: number[] = [];
  const keys: string[] = [];
  const multiForms: Array<string[][] | undefined> = [];
  const altKeys: Array<string[] | undefined> = [];
  const positionAtOrBefore = new Int32Array(script.tokens.length);

  for (const token of script.tokens) {
    if (token.normalized || token.spokenForms?.length) {
      const forms = (token.spokenForms ?? []).map((f) => f.split(' ').map(wordKey));
      tokenIds.push(token.id);
      keys.push(wordKey(token.normalized));
      const multi = forms.filter((f) => f.length > 1);
      const single = forms.filter((f) => f.length === 1).map((f) => f[0]!);
      multiForms.push(multi.length ? multi : undefined);
      altKeys.push(single.length ? single : undefined);
    }
    positionAtOrBefore[token.id] = tokenIds.length - 1;
  }

  const counts = new Map<string, number>();
  for (const k of keys) counts.set(k, (counts.get(k) ?? 0) + 1);
  const stop = new Set(config.stopWords.map(wordKey));
  const n = Math.max(1, keys.length);
  const common = (k: string, p: number) =>
    !k || stop.has(k) || multiForms[p]?.some((form) => form.every((w) => stop.has(w)));
  const idf = keys.map((k, p) => (common(k, p) ? 0 : Math.log(1 + n / counts.get(k)!)));

  const ids = new Map<string, number>();
  const keyIds = Int32Array.from(keys, (k, p) => {
    const id = `${k}|${altKeys[p]?.join(' ') ?? ''}`;
    if (!ids.has(id)) ids.set(id, ids.size);
    return ids.get(id)!;
  });

  const outlines = outlineRuns(script, config);
  return {
    config,
    keyIds,
    keyCount: ids.size,
    wordCosts: new Map(),
    tokenCount: script.tokens.length,
    tokenIds,
    positionAtOrBefore,
    keys,
    multiForms,
    sounds: keys.map(soundKey),
    altKeys,
    idf,
    fillers: new Set(config.fillerWords.map(wordKey)),
    fuzzyCache: new Map(),
    outlines,
    sentences: findSentences(script, outlines),
  };
}

function outlineRuns(script: ParsedScript, config: MatcherConfig): OutlineRun[] {
  const groups: Array<ReturnType<typeof findOutlineBullets>> = [];
  for (const b of findOutlineBullets(script, config.outline.maxBulletWords)) {
    const group = groups[groups.length - 1];
    if (group && b.startTokenId === group[group.length - 1]!.lastTokenId + 1) group.push(b);
    else groups.push([b]);
  }
  return groups.map((bullets) => ({
    startTokenId: bullets[0]!.startTokenId,
    lastTokenId: bullets[bullets.length - 1]!.lastTokenId,
    outline: createOutlineContext(script, bullets, config),
  }));
}

/** Matchable position of the anchor token (last spoken), or -1 before the start. */
export function positionOf(ctx: MatchContext, tokenId: number | null): number {
  if (tokenId === null || tokenId < 0) return -1;
  return ctx.positionAtOrBefore[Math.min(tokenId, ctx.tokenCount - 1)] ?? -1;
}
