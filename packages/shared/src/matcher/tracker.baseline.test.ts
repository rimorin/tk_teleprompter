/**
 * Baseline for full-script tracking. Records how the parser splits the fixture scripts and every
 * change in tracking state while the simulator reads them, so changes elsewhere (such as outline
 * tracking) can be checked not to alter full-script behaviour. An intended change to full-script
 * tracking updates the snapshot with `vitest run -u`; review that diff like code.
 */
import { describe, expect, it } from 'vitest';
import { parseScript } from '../tokenizer';
import { simulateReading, type SimOptions } from '../sim/simulator';
import { baselineScenarios } from '../fixtures/scenarios';
import { LIST_SCRIPT, TALK_SCRIPT } from '../fixtures/scripts';
import type { ParsedScript } from '../types';
import { createMatchContext } from './context';
import { initialTrackingState, startTracking, update, type TrackingState } from './tracker';

const SCRIPTS = { talk: TALK_SCRIPT, list: LIST_SCRIPT };

function parseSummary(script: ParsedScript) {
  return {
    paragraphs: script.paragraphs.map(
      (p) => `${p.firstTokenId}-${p.lastTokenId} @${p.startOffset}-${p.endOffset}`,
    ),
    tokens: script.tokens.map(
      (t) =>
        `${t.paragraphId}:${t.normalized || '∅'}${t.spokenForms ? `[${t.spokenForms.join('|')}]` : ''}`,
    ),
  };
}

const stateKey = (s: TrackingState) =>
  `c=${s.confirmedTokenId ?? '-'} t=${s.tentativeTokenId ?? '-'} ${s.status}` +
  ` ${s.lastDecision?.kind ?? '-'} j=${s.jumpSuggestion ?? '-'}`;

/** One line per event that changed the tracking state: "index kind truth -> state". */
function trace(script: ParsedScript, options: SimOptions): string[] {
  const ctx = createMatchContext(script);
  let state = startTracking(initialTrackingState());
  let last = stateKey(state);
  const lines: string[] = [];
  simulateReading(script, options).forEach((sim, i) => {
    state = update(ctx, state, sim.event);
    const key = stateKey(state);
    if (key !== last)
      lines.push(`${i} ${sim.event.kind[0]} truth=${sim.truthTokenId ?? '-'} ${key}`);
    last = key;
  });
  return lines;
}

describe.each(Object.entries(SCRIPTS))('full-script baseline: %s', (_, source) => {
  const script = parseScript(source);

  it('parses into the same paragraphs and tokens', () => {
    expect(parseSummary(script)).toMatchSnapshot();
  });

  it.each(Object.entries(baselineScenarios(script)))('tracks "%s" the same way', (_, options) => {
    expect(trace(script, options)).toMatchSnapshot();
  });
});
