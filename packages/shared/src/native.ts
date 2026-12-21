/**
 * What the native apps call through JavaScriptCore, as the global `TeleprompterCore`. A session
 * owns the script, the matcher state and the stable-words rule, so only small JSON strings cross
 * the bridge: one call per engine update, one snapshot back.
 */
import { createMatchContext } from './matcher/context';
import { DEFAULT_MATCHER_CONFIG } from './matcher/config';
import {
  initialTrackingState,
  markDisconnected,
  pauseTracking,
  reposition,
  startTracking,
  stopTracking,
  update,
  type MatchDecision,
} from './matcher/tracker';
import { findOutlineBullets } from './outline';
import { scenarioOptions, type SimScenario } from './sim/scenarios';
import { simulateReading } from './sim/simulator';
import { createStableWordsNormalizer, type UtteranceHypothesis } from './stableWords';
import { parseScript } from './tokenizer';
import type { TrackingStatus, TranscriptEvent } from './types';

export type Snapshot = {
  confirmed: number | null;
  tentative: number | null;
  status: TrackingStatus;
  jump: number | null;
  decision: MatchDecision | null;
  misses: number;
  /** The most recent final words heard, and the current interim, for diagnostics. */
  heard: string;
  interim: string;
};

/** Word and outline-point counts for the script editor. */
export function scriptStats(source: string): string {
  const script = parseScript(source);
  return JSON.stringify({
    words: script.tokens.filter((t) => t.normalized).length,
    points: findOutlineBullets(script, DEFAULT_MATCHER_CONFIG.outline.maxBulletWords).length,
  });
}

export function createSession(source: string) {
  const script = parseScript(source);
  const ctx = createMatchContext(script);
  let state = initialTrackingState();
  let normalize = createStableWordsNormalizer();
  let streams = 0;
  let sessionId = '';
  let sequence = 0;

  const snapshot = (): string =>
    JSON.stringify({
      confirmed: state.confirmedTokenId,
      tentative: state.tentativeTokenId,
      status: state.status,
      jump: state.jumpSuggestion,
      decision: state.lastDecision,
      misses: state.misses,
      heard: state.transcript.finalWords.slice(-16).join(' '),
      interim: state.transcript.interim?.words.join(' ') ?? '',
    } satisfies Snapshot);
  const apply = (event: TranscriptEvent): string => {
    state = update(ctx, state, event);
    return snapshot();
  };

  return {
    script: JSON.stringify(script),
    bullets: JSON.stringify(ctx.outlines.flatMap((r) => r.outline.bullets)),
    snapshot,
    /** A new engine stream: its own transcript, and a fresh stable-words rule. */
    beginStream(stableAfterWords: number): string {
      sessionId = `native-${++streams}`;
      normalize = createStableWordsNormalizer(stableAfterWords);
      return snapshot();
    },
    /** One engine update: the current utterance's whole hypothesis, as JSON. */
    hear(hypothesisJson: string): string {
      const hypothesis = JSON.parse(hypothesisJson) as UtteranceHypothesis;
      for (const segment of normalize(hypothesis)) {
        state = update(ctx, state, { ...segment, sessionId, sequence: sequence++ });
      }
      return snapshot();
    },
    /** A transcript event as it is, e.g. from a simulation. */
    replay(eventJson: string): string {
      return apply(JSON.parse(eventJson) as TranscriptEvent);
    },
    /** Simulated events for practice, reading from `startTokenId`: JSON [{atMs, event}]. */
    simulate(scenario: SimScenario, startTokenId: number, seed: number): string {
      const options = scenarioOptions(script, scenario, startTokenId, seed);
      return JSON.stringify(
        simulateReading(script, options).map(({ atMs, event }) => ({ atMs, event })),
      );
    },
    start: () => ((state = startTracking(state)), snapshot()),
    pause: () => ((state = pauseTracking(state)), snapshot()),
    stop: () => ((state = stopTracking(state)), snapshot()),
    disconnect: () => ((state = markDisconnected(state)), snapshot()),
    reposition: (tokenId: number) => ((state = reposition(state, tokenId)), snapshot()),
  };
}
