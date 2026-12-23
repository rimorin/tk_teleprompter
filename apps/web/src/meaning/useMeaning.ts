import { useEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import {
  applyMeaning,
  meaningQuery,
  type MatchContext,
  type MeaningQuery,
  type TrackingState,
} from '@teleprompter/shared';
import type { WorkerReply, WorkerRequest } from './meaning.worker';

export type MeaningStatus = 'off' | 'short' | 'loading' | 'ready' | 'failed';

/**
 * Follows reworded speech while word matching is stuck, by asking the model in a worker. Without
 * it (off, loading or failed), word matching carries on alone.
 */
export function useMeaning(
  ctx: MatchContext,
  enabled: boolean,
  tracking: TrackingState,
  setTracking: Dispatch<SetStateAction<TrackingState>>,
): MeaningStatus {
  const [model, setModel] = useState<'loading' | 'ready' | 'failed'>('loading');
  const workerRef = useRef<Worker | null>(null);
  /** One question at a time: a slow device skips words instead of falling behind. */
  const askedRef = useRef<{ query: MeaningQuery; answered: boolean } | null>(null);
  const short = ctx.sentences.length < ctx.config.meaning.minSentences;

  useEffect(() => {
    if (!enabled || short) return;
    const worker = new Worker(new URL('./meaning.worker.ts', import.meta.url), { type: 'module' });
    workerRef.current = worker;
    worker.onerror = () => setModel('failed');
    worker.onmessage = ({ data }: MessageEvent<WorkerReply>) => {
      if (data.type !== 'scores') {
        setModel(data.type);
        return;
      }
      const asked = askedRef.current!;
      asked.answered = true;
      setTracking((s) => applyMeaning(ctx, s, asked.query, data.scores));
    };
    worker.postMessage({ sentences: ctx.sentences.map((s) => s.text) } satisfies WorkerRequest);
    return () => {
      worker.terminate();
      workerRef.current = null;
      askedRef.current = null;
      setModel('loading');
    };
  }, [ctx, enabled, short, setTracking]);

  useEffect(() => {
    const asked = askedRef.current;
    if (model !== 'ready' || (asked && !asked.answered)) return;
    const query = meaningQuery(ctx, tracking);
    if (!query) return;
    if (asked?.query.heardTo === query.heardTo && asked.query.sessionId === query.sessionId) return;
    askedRef.current = { query, answered: false };
    workerRef.current?.postMessage({ windows: query.windows } satisfies WorkerRequest);
  }, [ctx, model, tracking]);

  if (!enabled) return 'off';
  return short ? 'short' : model;
}
