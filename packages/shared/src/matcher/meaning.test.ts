import { describe, expect, it } from 'vitest';
import { parseScript } from '../tokenizer';
import { createMatchContext } from './context';
import { applyMeaning, createSentenceScorer, meaningQuery } from './meaning';
import {
  initialTrackingState,
  pauseTracking,
  reposition,
  startTracking,
  update,
  type TrackingState,
} from './tracker';

const PROSE = `Every project starts with five customer interviews. We write down what surprised us.
Then the team picks one problem to solve. Nobody opens a laptop before lunch.

The prototype takes two days at most. We show it to the same five people.`;
const script = parseScript(PROSE);
const ctx = createMatchContext(script);
const REWORDED = 'before anything else you go and chat to real buyers about their day'.split(' ');

let segment = 0;
const say = (state: TrackingState, text: string, sessionId = 's', context = ctx) =>
  update(context, state, {
    sessionId,
    segmentId: `g${++segment}`,
    segmentOrder: segment,
    kind: 'final',
    text,
    sequence: segment,
  });
/** Scores as if the speech meant sentence `match` (-1: an aside). */
const meant = (match: number, context = ctx) =>
  context.sentences.map((_, i) => (i === match ? 4 : -0.5));

/** Say words one by one, answering each question with the given sentence. */
function follow(state: TrackingState, words: string[], match: number, context = ctx) {
  const states: TrackingState[] = [];
  for (const word of words) {
    state = say(state, word, 's', context);
    const query = meaningQuery(context, state);
    if (query) state = applyMeaning(context, state, query, meant(match, context));
    states.push(state);
  }
  return states;
}
const start = startTracking(initialTrackingState());

describe('sentences', () => {
  it('splits prose at sentence and paragraph ends, joining very short ones to the next', () => {
    const texts = createMatchContext(
      parseScript('A heading\n\nWhy? Because it works every time. “Really,” she said to me.'),
    ).sentences.map((s) => s.text);
    expect(texts).toEqual([
      'A heading',
      'Why? Because it works every time.',
      '“Really,” she said to me.',
    ]);
  });

  it('leaves outlines out and covers every other token once', () => {
    const mixed = parseScript(
      'We start with the plan today.\n\n- Budget\n- Hiring\n\nThen we finish.',
    );
    const c = createMatchContext(mixed);
    expect(c.sentences.map((s) => s.text)).toEqual([
      'We start with the plan today.',
      'Then we finish.',
    ]);
  });
});

describe('meaning: when to ask', () => {
  it('asks only once word matching has missed several words', () => {
    let state = start;
    for (const word of 'every project starts with five customer interviews'.split(' ')) {
      state = say(state, word);
      expect(meaningQuery(ctx, state)).toBeNull();
    }
    const asked = REWORDED.map((word) => meaningQuery(ctx, (state = say(state, word))));
    const first = asked.findIndex((q) => q);
    expect(first).toBeGreaterThanOrEqual(4);
    expect(asked[first]!.windows).toEqual([REWORDED.slice(first - 4, first + 1).join(' ')]);
    expect(asked.at(-1)!.windows.map((w) => w.split(' ').length)).toEqual([5, 8]);
  });

  it('does not ask while paused, or about words spoken before a tap', () => {
    const lost = say(start, REWORDED.join(' '));
    expect(meaningQuery(ctx, lost)).not.toBeNull();
    expect(meaningQuery(ctx, pauseTracking(lost))).toBeNull();
    expect(meaningQuery(ctx, reposition(lost, 8))).toBeNull();
  });
});

describe('meaning: following', () => {
  it('moves to just before a later sentence once sure, never into it', () => {
    const states = follow(start, REWORDED, 1);
    const moved = states.findIndex((s) => s.confirmedTokenId !== null);
    expect(moved).toBeGreaterThanOrEqual(4);
    expect(states[moved]!.confirmedTokenId).toBe(ctx.sentences[1]!.firstTokenId - 1);
    expect(states[moved]!.lastDecision?.kind).toBe('meaning');
  });

  it('stays put when the words mean the current sentence, or nothing in the script', () => {
    expect(follow(start, REWORDED, 0).at(-1)!.confirmedTokenId).toBeNull();
    expect(follow(start, REWORDED, -1).at(-1)!.confirmedTokenId).toBeNull();
  });

  it('says it is waiting during an aside, but not while a line is being reworded', () => {
    expect(follow(start, REWORDED, 0).at(-1)!.status).toBe('tracking');
    expect(follow(start, REWORDED, -1).at(-1)!.status).toBe('uncertain');
  });

  it('needs more evidence to reach a sentence further ahead', () => {
    const wordsUntilMove = (match: number) =>
      follow(start, [...REWORDED, ...REWORDED, ...REWORDED], match).findIndex(
        (s) => s.confirmedTokenId !== null,
      );
    expect(wordsUntilMove(2)).toBeGreaterThan(wordsUntilMove(1));
    // Out of reach until more words go unmatched.
    expect(wordsUntilMove(4)).toBeGreaterThanOrEqual(2 * ctx.config.meaning.wordsPerReach - 1);
  });

  it('counts evidence per word, however words are grouped into finals', () => {
    const apart = follow(start, REWORDED.slice(0, 7), 0).at(-1)!;
    let grouped = follow(start, REWORDED.slice(0, 5), 0).at(-1)!;
    grouped = say(grouped, REWORDED.slice(5, 7).join(' '));
    grouped = applyMeaning(ctx, grouped, meaningQuery(ctx, grouped)!, meant(0));
    grouped.meaning!.belief.forEach((p, i) => expect(p).toBeCloseTo(apart.meaning!.belief[i]!));
  });

  it('ignores an answer that arrives after a tap, a match, a pause or a reconnect', () => {
    const lost = say(start, REWORDED.join(' '));
    const query = meaningQuery(ctx, lost)!;
    const later = [
      reposition(lost, 8),
      say(lost, 'every project starts with five customer interviews'),
      pauseTracking(lost),
      say(lost, 'hello', 'another session'),
    ];
    for (const state of later) expect(applyMeaning(ctx, state, query, meant(1))).toBe(state);
  });

  it('never moves past an outline', () => {
    const c = createMatchContext(
      parseScript(
        'We start with the plan today. It fits on one page.\n\n- Budget\n- Hiring\n\nThen we take your questions. After that we have lunch. The bus leaves at four.',
      ),
    );
    expect(c.sentences).toHaveLength(5);
    const states = follow(start, [...REWORDED, ...REWORDED, ...REWORDED], 2, c);
    expect(states.every((s) => (s.confirmedTokenId ?? -1) < c.outlines[0]!.startTokenId)).toBe(
      true,
    );
  });
});

it('scores the sentence closest in meaning highest, relative to the script itself', () => {
  const unit = (...v: number[]) => Float32Array.from(v, (x) => x / Math.hypot(...v));
  const score = createSentenceScorer([unit(1, 0, 0.5), unit(0, 1, 0.5), unit(0.4, 0.4, 1)]);
  const scores = score([unit(0, 0.9, 0.5), unit(0.1, 1, 0.5)]);
  expect(scores.indexOf(Math.max(...scores))).toBe(1);
  expect(scores[1]).toBeGreaterThan(1);
  expect(scores[0]).toBeLessThan(0.5);
});
