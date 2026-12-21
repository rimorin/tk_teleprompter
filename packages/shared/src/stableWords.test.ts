import { describe, expect, it } from 'vitest';
import { createStableWordsNormalizer } from './stableWords';

/** The utterance's whole hypothesis so far. */
function hyp(utterance: number, text: string, ended = false) {
  const words = text
    .split(' ')
    .filter(Boolean)
    .map((t, i) => ({ text: t, startMs: i * 300 }));
  return { utterance, words, ended };
}

const brief = (segments: ReturnType<ReturnType<typeof createStableWordsNormalizer>>) =>
  segments.map((s) => `${s.kind}:${s.segmentOrder}:${s.text}`);

describe('createStableWordsNormalizer', () => {
  it('finalizes words once two newer words follow, and sends the rest as the interim', () => {
    const n = createStableWordsNormalizer();
    expect(brief(n(hyp(0, 'good')))).toEqual(['interim:0:good']);
    expect(brief(n(hyp(0, 'good morning')))).toEqual(['interim:0:good morning']);
    expect(brief(n(hyp(0, 'good morning every')))).toEqual([
      'final:0:good',
      'interim:1:morning every',
    ]);
    // A revised newest word just replaces the interim.
    expect(brief(n(hyp(0, 'good morning everyone')))).toEqual(['interim:1:morning everyone']);
    expect(brief(n(hyp(0, 'good morning everyone and thank')))).toEqual([
      'final:1:morning everyone',
      'interim:3:and thank',
    ]);
  });

  it('finalizes what is left when the utterance ends and orders later utterances after it', () => {
    const n = createStableWordsNormalizer();
    n(hyp(0, 'good morning everyone'));
    expect(brief(n(hyp(0, 'good morning everyone', true)))).toEqual([
      'final:1:morning everyone',
      'interim:3:',
    ]);
    const next = n(hyp(1, 'today i want'));
    expect(brief(next)).toEqual(['final:1000000:today', 'interim:1000001:i want']);
    expect(next[0]!.segmentId).toBe('u1-0');
    expect(next[0]!.words).toEqual([{ text: 'today', startMs: 0 }]);
  });

  it('can finalize all but the newest word, for engines that never revise older words', () => {
    const n = createStableWordsNormalizer(1);
    expect(brief(n(hyp(0, 'good morn')))).toEqual(['final:0:good', 'interim:1:morn']);
    expect(brief(n(hyp(0, 'good morning everyone')))).toEqual([
      'final:1:morning',
      'interim:2:everyone',
    ]);
  });

  it('never takes back a word it already sent as final', () => {
    const n = createStableWordsNormalizer();
    n(hyp(0, 'good morning every one'));
    // A shorter revision keeps the words already final.
    expect(brief(n(hyp(0, 'good morning everyone')))).toEqual(['interim:2:everyone']);
  });
});
