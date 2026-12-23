import { useEffect, useRef, useState } from 'react';

/**
 * True after `ms` without pointer or keyboard activity, while `enabled`. Used to clear the
 * presenter controls out of the way during a session; styles.css decides which ones go.
 */
export function useIdle(enabled: boolean, ms = 3000): boolean {
  const [idle, setIdle] = useState(false);
  const pointerRef = useRef('');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const wake = () => {
      setIdle(false);
      clearTimeout(timer);
      if (enabled) timer = setTimeout(() => setIdle(true), ms);
    };
    wake();
    // Safari reports a move under a still pointer when the controls slide away from it.
    const onMove = (e: PointerEvent) => {
      const at = `${e.clientX},${e.clientY}`;
      if (at === pointerRef.current) return;
      pointerRef.current = at;
      wake();
    };
    const events = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const;
    window.addEventListener('pointermove', onMove, { passive: true });
    for (const e of events) window.addEventListener(e, wake, { passive: true });
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointermove', onMove);
      for (const e of events) window.removeEventListener(e, wake);
    };
  }, [enabled, ms]);
  return enabled && idle;
}
