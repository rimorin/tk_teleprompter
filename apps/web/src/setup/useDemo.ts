import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../scroll/useAutoScroll';

/** Turns true, and stays true, once at least half of the element is in view. */
export function useSeen<T extends Element>() {
  const ref = useRef<T>(null);
  const [seen, setSeen] = useState(false);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => entry!.isIntersecting && setSeen(true), {
      threshold: 0.5,
    });
    observer.observe(ref.current!);
    return () => observer.disconnect();
  }, []);
  return [ref, seen] as const;
}

/** Counts from 0 to `rest` once the element is in view. Starts at `rest` when motion is reduced. */
export function useDemoStep<T extends Element>(rest: number, stepMs: number) {
  const [ref, seen] = useSeen<T>();
  const [step, setStep] = useState(() => (prefersReducedMotion() ? rest : 0));
  useEffect(() => {
    if (!seen || step >= rest) return;
    const id = setTimeout(() => setStep(step + 1), stepMs);
    return () => clearTimeout(id);
  }, [seen, step, rest, stepMs]);
  return [ref, step] as const;
}
