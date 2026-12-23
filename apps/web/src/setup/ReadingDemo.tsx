import { useEffect, useRef, useState } from 'react';
import { prefersReducedMotion } from '../scroll/useAutoScroll';

/** The sample line, split into words. */
const DEMO_WORDS = 'Good morning, everyone, and thank you for being here today.'.split(' ');
/** Where the demo ends (and stays when motion is reduced): the same moment as About's legend. */
const DEMO_REST = DEMO_WORDS.indexOf('being');
/** Words shown as "being heard" just behind the next word. */
const DEMO_HEARD = 3;
const DEMO_STEP_MS = 520;

/** The sample line read aloud once it is in view: faded, then tinted, then the boxed next word. */
export function ReadingDemo() {
  const [next, setNext] = useState(() => (prefersReducedMotion() ? DEMO_REST : 0));
  const [seen, setSeen] = useState(false);
  const lineRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => entry!.isIntersecting && setSeen(true), {
      threshold: 1,
    });
    observer.observe(lineRef.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!seen || next >= DEMO_REST) return;
    const id = setTimeout(() => setNext(next + 1), DEMO_STEP_MS);
    return () => clearTimeout(id);
  }, [seen, next]);
  return (
    <p ref={lineRef} className="demo-line" aria-hidden>
      {DEMO_WORDS.map((word, i) => (
        <span
          key={i}
          className={
            i === next
              ? 'demo-next'
              : i < next - DEMO_HEARD
                ? 'demo-spoken'
                : i < next
                  ? 'demo-heard'
                  : undefined
          }
        >
          {word}
        </span>
      )).flatMap((el, i) => (i ? [' ', el] : [el]))}
    </p>
  );
}
