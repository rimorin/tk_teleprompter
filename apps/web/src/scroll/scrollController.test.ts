import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { planScroll, ScrollAnimator, type ScrollPlanInput } from './scrollController';

const base: ScrollPlanInput = {
  targetCenter: 1000,
  viewportHeight: 600,
  scrollTop: 800,
  maxScrollTop: 5000,
  readingZone: 1 / 3,
  lineHeightPx: 60,
  deadbandLines: 0.6,
};

describe('planScroll', () => {
  it('scrolls so the target line centers on the reading zone', () => {
    expect(planScroll({ ...base, scrollTop: 0 })).toBe(800);
  });

  it('does not scroll for tiny changes within the dead band', () => {
    expect(planScroll({ ...base, targetCenter: 1020 })).toBeNull();
    expect(planScroll({ ...base, targetCenter: 1030 })).toBeNull();
  });

  it('scrolls when the target moves to the next line', () => {
    expect(planScroll({ ...base, targetCenter: 1060 })).toBe(860);
  });

  it('clamps to the scrollable range', () => {
    expect(planScroll({ ...base, targetCenter: 50, scrollTop: 300 })).toBe(0);
    expect(planScroll({ ...base, targetCenter: 99999, maxScrollTop: 4000 })).toBe(4000);
  });

  it('forces a re-center when the dead band is zero', () => {
    expect(planScroll({ ...base, targetCenter: 1010, deadbandLines: 0 })).toBe(810);
  });
});

describe('ScrollAnimator', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['requestAnimationFrame', 'cancelAnimationFrame', 'performance'] });
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  /** How far the element moves in each of the next frames. */
  function steps(el: HTMLElement, frames: number): number[] {
    return Array.from({ length: frames }, () => {
      const before = el.scrollTop;
      vi.advanceTimersToNextFrame();
      return el.scrollTop - before;
    });
  }

  it('starts gently, never overshoots and settles on the target', () => {
    const el = document.createElement('div');
    new ScrollAnimator(el).scrollTo(45, false);
    const moves = steps(el, 60);
    const fastest = moves.indexOf(Math.max(...moves));
    expect(fastest).toBeGreaterThan(2);
    expect(moves[0]).toBeLessThan(moves[fastest]! / 2);
    expect(Math.min(...moves)).toBeGreaterThanOrEqual(0);
    expect(el.scrollTop).toBe(45);
  });

  it('keeps its speed when the target moves on', () => {
    const el = document.createElement('div');
    const animator = new ScrollAnimator(el);
    animator.scrollTo(45, false);
    const before = steps(el, 6).at(-1)!;
    animator.scrollTo(90, false);
    expect(steps(el, 1)[0]).toBeGreaterThanOrEqual(before);
  });
});
