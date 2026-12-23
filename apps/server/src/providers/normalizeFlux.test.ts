import { describe, expect, it } from 'vitest';
import { createFluxNormalizer } from './normalizeFlux';

/** A TurnInfo message with the turn's words so far. */
function turn(index: number, text: string, event = 'Update', confidence = 0.9) {
  const words = text
    .split(' ')
    .filter(Boolean)
    .map((word, i) => ({ word, start: i * 0.3, end: i * 0.3 + 0.25, confidence }));
  return { type: 'TurnInfo', event, turn_index: index, words };
}

const brief = (ts: ReturnType<ReturnType<typeof createFluxNormalizer>>) =>
  ts.map((t) => `${t.kind}:${t.segmentOrder}:${t.text}`);

describe('createFluxNormalizer', () => {
  it('splits each turn into stable finals and an interim, with word times in ms', () => {
    const n = createFluxNormalizer();
    expect(brief(n(turn(0, 'good morning every')))).toEqual([
      'final:0:good',
      'interim:1:morning every',
    ]);
    expect(brief(n(turn(0, 'good morning everyone', 'EndOfTurn')))).toEqual([
      'final:1:morning everyone',
      'interim:3:',
    ]);
    const next = n(turn(1, 'today i want'));
    expect(brief(next)).toEqual(['final:1000000:today', 'interim:1000001:i want']);
    expect(next[0]!.words).toEqual([{ text: 'today', startMs: 0, endMs: 250, confidence: 0.9 }]);
  });

  it('confirms a word Flux is sure of after one newer word', () => {
    const n = createFluxNormalizer();
    expect(brief(n(turn(0, 'good morning every', 'Update', 0.95)))).toEqual([
      'final:0:good morning',
      'interim:2:every',
    ]);
  });

  it('ignores other messages', () => {
    const n = createFluxNormalizer();
    expect(n({ type: 'Connected', request_id: 'x' })).toEqual([]);
    expect(n({ type: 'Error', code: 'X', description: 'y' })).toEqual([]);
    expect(n(null)).toEqual([]);
  });
});
