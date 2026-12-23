import { useDemoStep } from './useDemo';

/** The sample line, split into words. */
const DEMO_WORDS = 'Good morning, everyone, and thank you for being here today.'.split(' ');
/** Where the demo ends (and stays when motion is reduced): the same moment as About's legend. */
const DEMO_REST = DEMO_WORDS.indexOf('being');
/** Words shown as "being heard" just behind the next word. */
const DEMO_HEARD = 3;
const DEMO_STEP_MS = 520;

/** The sample line read aloud once it is in view: faded, then tinted, then the boxed next word. */
export function ReadingDemo() {
  const [lineRef, next] = useDemoStep<HTMLParagraphElement>(DEMO_REST, DEMO_STEP_MS);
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
