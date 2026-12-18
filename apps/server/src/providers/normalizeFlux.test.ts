import { describe, expect, it } from 'vitest';
import { createFluxNormalizer } from './normalizeFlux';

/** A TurnInfo message with the turn's words so far. */
function turn(index: number, text: string, event = 'Update') {
  const words = text
    .split(' ')
    .filter(Boolean)
    .map((word, i) => ({ word, start: i * 0.3, end: i * 0.3 + 0.25, confidence: 0.9 }));
  return { type: 'TurnInfo', event, turn_index: index, words };
}

const brief = (ts: ReturnType<ReturnType<typeof createFluxNormalizer>>) =>
  ts.map((t) => `${t.kind}:${t.segmentOrder}:${t.text}`);

describe('createFluxNormalizer', () => {
  it('finalizes words once two newer words follow, and sends the rest as the interim', () => {
    const n = createFluxNormalizer();
    expect(brief(n(turn(0, 'good', 'StartOfTurn')))).toEqual(['interim:0:good']);
    expect(brief(n(turn(0, 'good morning')))).toEqual(['interim:0:good morning']);
    expect(brief(n(turn(0, 'good morning every')))).toEqual([
      'final:0:good',
      'interim:1:morning every',
    ]);
    // A revised newest word just replaces the interim.
    expect(brief(n(turn(0, 'good morning everyone')))).toEqual(['interim:1:morning everyone']);
    expect(brief(n(turn(0, 'good morning everyone and thank')))).toEqual([
      'final:1:morning everyone',
      'interim:3:and thank',
    ]);
  });

  it('finalizes what is left at the end of a turn and orders later turns after it', () => {
    const n = createFluxNormalizer();
    n(turn(0, 'good morning everyone'));
    expect(brief(n(turn(0, 'good morning everyone', 'EndOfTurn')))).toEqual([
      'final:1:morning everyone',
      'interim:3:',
    ]);
    const next = n(turn(1, 'today i want'));
    expect(brief(next)).toEqual(['final:1000000:today', 'interim:1000001:i want']);
    expect(next[0]!.segmentId).toBe('flux-1-0');
    expect(next[0]!.words).toEqual([{ text: 'today', startMs: 0, endMs: 250, confidence: 0.9 }]);
  });

  it('never takes back a word it already sent as final', () => {
    const n = createFluxNormalizer();
    n(turn(0, 'good morning every one'));
    // A shorter revision keeps the words already final.
    expect(brief(n(turn(0, 'good morning everyone')))).toEqual(['interim:2:everyone']);
  });

  it('ignores other messages', () => {
    const n = createFluxNormalizer();
    expect(n({ type: 'Connected', request_id: 'x' })).toEqual([]);
    expect(n({ type: 'Error', code: 'X', description: 'y' })).toEqual([]);
    expect(n(null)).toEqual([]);
  });
});
