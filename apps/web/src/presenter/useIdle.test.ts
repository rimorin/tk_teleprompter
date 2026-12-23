import { act, fireEvent, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useIdle } from './useIdle';

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const wait = (ms: number) => act(() => vi.advanceTimersByTime(ms));

it('is idle after 3 s without activity, until a tap', () => {
  const { result, rerender } = renderHook(({ on }) => useIdle(on), { initialProps: { on: true } });
  wait(2900);
  expect(result.current).toBe(false);
  wait(100);
  expect(result.current).toBe(true);
  fireEvent.pointerDown(window);
  expect(result.current).toBe(false);
  wait(3000);
  expect(result.current).toBe(true);
  rerender({ on: false });
  expect(result.current).toBe(false);
});

it('ignores a move reported under a still pointer', () => {
  const { result } = renderHook(() => useIdle(true));
  const move = (clientX: number) =>
    act(() => {
      window.dispatchEvent(new MouseEvent('pointermove', { clientX, clientY: 5 }));
    });
  move(10);
  wait(3000);
  move(10);
  expect(result.current).toBe(true);
  move(11);
  expect(result.current).toBe(false);
});
