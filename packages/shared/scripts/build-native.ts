/**
 * Build the shared code for the native apps into dist/native:
 * - teleprompter-core.js: src/native.ts as one script for JavaScriptCore, which defines the global
 *   `TeleprompterCore`.
 * - fixtures.json: scripts, the tokens they parse into, simulated transcript events and the
 *   tracking state after each event. The apps replay them against the bundle (or a port) to prove
 *   it behaves exactly as it does here.
 */
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { build } from 'esbuild';
import { parseScript } from '../src/tokenizer';
import { createMatchContext } from '../src/matcher/context';
import { initialTrackingState, startTracking, update } from '../src/matcher/tracker';
import { simulateReading } from '../src/sim/simulator';
import { baselineScenarios } from '../src/fixtures/scenarios';
import { LIST_SCRIPT, TALK_SCRIPT } from '../src/fixtures/scripts';
import { ONBOARDING_OUTLINE, ONBOARDING_TALK } from '../src/fixtures/outlines';
import type { TranscriptEvent } from '../src/types';

/** Accents, curly quotes, a dash, emoji and digits: token offsets count UTF-16 code units. */
const UNICODE_SCRIPT = `Café owners — naïve or not — say “thank you” 🙏🏽 in 2026.

Ünïcödé façades: 3½ cups, déjà vu, and 👩‍👩‍👧 families.`;

const OUT = 'dist/native';

function fixture(name: string, source: string, events: TranscriptEvent[]) {
  const script = parseScript(source);
  const ctx = createMatchContext(script);
  let state = startTracking(initialTrackingState());
  const states = events.map((event) => {
    state = update(ctx, state, event);
    return {
      confirmed: state.confirmedTokenId,
      tentative: state.tentativeTokenId,
      status: state.status,
      decision: state.lastDecision?.kind ?? null,
      jump: state.jumpSuggestion,
    };
  });
  const tokens = script.tokens.map((t) => [t.startOffset, t.endOffset, t.normalized]);
  return { name, script: source, tokens, events, states };
}

const fixtures = [];
for (const [label, source] of [
  ['talk', TALK_SCRIPT],
  ['list', LIST_SCRIPT],
] as const) {
  const script = parseScript(source);
  for (const [scenario, options] of Object.entries(baselineScenarios(script))) {
    const events = simulateReading(script, options).map((s) => s.event);
    fixtures.push(fixture(`${label}: ${scenario}`, source, events));
  }
}
fixtures.push(
  fixture(
    'outline: onboarding talk',
    ONBOARDING_OUTLINE,
    ONBOARDING_TALK.map(([, text], i) => ({
      sessionId: 'outline',
      segmentId: `g${i}`,
      segmentOrder: i,
      kind: 'final',
      text,
      sequence: i,
    })),
  ),
  fixture('unicode: parse only', UNICODE_SCRIPT, []),
);

await rm(OUT, { recursive: true, force: true });
await build({
  entryPoints: ['src/native.ts'],
  outfile: `${OUT}/teleprompter-core.js`,
  bundle: true,
  format: 'iife',
  globalName: 'TeleprompterCore',
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'info',
});
await mkdir(OUT, { recursive: true });
await writeFile(`${OUT}/fixtures.json`, `${JSON.stringify(fixtures)}\n`);
console.log(`${OUT}/fixtures.json: ${fixtures.length} cases`);
