import { describe, expect, it } from 'vitest';
import { TALK_SCRIPT } from './fixtures/scripts';
import { createSession, scriptStats, type Snapshot } from './native';
import type { ParsedScript } from './types';

const read = (json: string) => JSON.parse(json) as Snapshot;

describe('native session', () => {
  it('follows growing utterances through the stable-words rule', () => {
    const session = createSession(TALK_SCRIPT);
    const script = JSON.parse(session.script) as ParsedScript;
    session.start();
    session.beginStream(2);
    const words = 'good morning and thank you very much for coming'.split(' ');
    let last = read(session.snapshot());
    for (let n = 1; n <= words.length; n++) {
      const text = words.slice(0, n).map((t) => ({ text: t }));
      last = read(session.hear(JSON.stringify({ utterance: 0, words: text, ended: false })));
    }
    // Two words wait: "for coming" is tentative, everything before it confirmed.
    expect(script.tokens[last.confirmed!]!.normalized).toBe('much');
    expect(script.tokens[last.tentative!]!.normalized).toBe('coming');
    expect(last.status).toBe('tracking');
    expect(last.interim).toBe('for coming');

    const ended = { utterance: 0, words: words.map((t) => ({ text: t })), ended: true };
    last = read(session.hear(JSON.stringify(ended)));
    expect(script.tokens[last.confirmed!]!.normalized).toBe('coming');
    expect(last.heard).toBe(words.join(' '));
  });

  it('simulates practice runs that end at the last word', () => {
    const session = createSession(TALK_SCRIPT);
    const script = JSON.parse(session.script) as ParsedScript;
    session.start();
    const events = JSON.parse(session.simulate('clean', 0, 1)) as Array<{ event: unknown }>;
    expect(events.length).toBeGreaterThan(50);
    let last = read(session.snapshot());
    for (const { event } of events) last = read(session.replay(JSON.stringify(event)));
    expect(last.confirmed).toBeGreaterThanOrEqual(script.tokens.length - 3);
  });

  it('pauses, repositions and stops', () => {
    const session = createSession(TALK_SCRIPT);
    expect(read(session.start()).status).toBe('tracking');
    expect(read(session.pause()).status).toBe('paused');
    expect(read(session.reposition(10)).confirmed).toBe(9);
    expect(read(session.disconnect()).status).toBe('disconnected');
    expect(read(session.stop()).status).toBe('idle');
  });

  it('counts words and outline points', () => {
    expect(JSON.parse(scriptStats('Hello there, world.\n\n- one\n- two'))).toEqual({
      words: 5,
      points: 2,
    });
  });
});
