import { act, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import {
  createMatchContext,
  initialTrackingState,
  parseScript,
  startTracking,
  update,
} from '@teleprompter/shared';
import type { WorkerReply, WorkerRequest } from './meaning.worker';
import { useMeaning } from './useMeaning';

class FakeWorker {
  static all: FakeWorker[] = [];
  onmessage: ((e: { data: WorkerReply }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: WorkerRequest[] = [];
  terminate = vi.fn();
  constructor() {
    FakeWorker.all.push(this);
  }
  postMessage(message: WorkerRequest) {
    this.sent.push(message);
  }
  reply(data: WorkerReply) {
    act(() => this.onmessage!({ data }));
  }
}
beforeEach(() => {
  FakeWorker.all = [];
  vi.stubGlobal('Worker', FakeWorker);
});
afterEach(() => vi.unstubAllGlobals());

const ctx = createMatchContext(
  parseScript(
    'We begin with the first idea. The second one costs much less. A third came from customers. Our fourth failed in testing. The fifth idea won the prize.',
  ),
);

function setup(enabled: boolean, context = ctx) {
  const { result, rerender } = renderHook(
    ({ on }) => {
      const [tracking, setTracking] = useState(() => startTracking(initialTrackingState()));
      return { status: useMeaning(context, on, tracking, setTracking), tracking, setTracking };
    },
    { initialProps: { on: enabled } },
  );
  let n = 0;
  const hear = (text: string) =>
    act(() =>
      result.current.setTracking((s) =>
        update(context, s, {
          sessionId: 's',
          segmentId: `g${++n}`,
          segmentOrder: n,
          kind: 'final',
          text,
          sequence: n,
        }),
      ),
    );
  return { result, rerender, hear, worker: () => FakeWorker.all.at(-1)! };
}

it('loads nothing while off, or when the script is too short', () => {
  expect(setup(false).result.current.status).toBe('off');
  const short = createMatchContext(parseScript('Just the one sentence here.'));
  expect(setup(true, short).result.current.status).toBe('short');
  expect(FakeWorker.all).toHaveLength(0);
});

it('asks one question at a time and moves the place on the answer', () => {
  const { result, hear, worker } = setup(true);
  expect(result.current.status).toBe('loading');
  hear('honestly nobody expected such cheap stuff');
  expect(worker().sent).toHaveLength(1); // Only the script's sentences: the model isn't ready.
  worker().reply({ type: 'ready' });
  expect(result.current.status).toBe('ready');
  expect(worker().sent).toHaveLength(2);
  hear('to do');
  hear('so well');
  expect(worker().sent).toHaveLength(2);
  const scores = [-0.5, 4, -0.5, -0.5, -0.5];
  worker().reply({ type: 'scores', scores });
  expect(worker().sent).toHaveLength(3);
  worker().reply({ type: 'scores', scores });
  expect(result.current.tracking.confirmedTokenId).toBe(ctx.sentences[1]!.firstTokenId - 1);
});

it('reports a failure, and stops the worker when turned off', () => {
  const { result, rerender, worker } = setup(true);
  worker().reply({ type: 'failed' });
  expect(result.current.status).toBe('failed');
  const first = worker();
  rerender({ on: false });
  expect(first.terminate).toHaveBeenCalled();
  expect(result.current.status).toBe('off');
});
