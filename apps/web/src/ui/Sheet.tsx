import { X } from 'lucide-react';
import { useEffect, useRef, type PointerEvent, type ReactNode } from 'react';
import { prefersReducedMotion } from '../scroll/useAutoScroll';
import { useEscapeKey } from './useEscapeKey';

type Props = {
  label: string;
  onClose: () => void;
  children: ReactNode;
  /** Taller on phones and centred on larger screens, for reading (not adjusting) content. */
  wide?: boolean;
};

const SLIDE_MS = 200;
/** A swipe this far down, or this fast, closes the panel; a shorter one slides back. */
const CLOSE_PX = 80;
const CLOSE_PX_PER_MS = 0.5;

/**
 * Modal panel: a bottom sheet on phones (within thumb reach), a floating panel above the dock on
 * larger screens. Closes on backdrop tap, the close button, Escape, or a swipe down on its header.
 */
export function Sheet({ label, onClose, children, wide = false }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  const dragRef = useRef<{ y: number; at: number } | null>(null);
  /** Slide out from wherever the panel is (it may be partly dragged), then unmount. */
  const close = () => {
    if (closingRef.current) return;
    closingRef.current = true;
    const panel = panelRef.current;
    if (!panel?.animate || prefersReducedMotion()) return onClose();
    const timing = { duration: SLIDE_MS, easing: 'ease-in', fill: 'forwards' } as const;
    panel.parentElement!.animate({ opacity: 0 }, timing);
    panel.animate({ transform: 'var(--sheet-out)' }, timing).onfinish = onClose;
  };
  const startDrag = (e: PointerEvent) => {
    if (e.pointerType === 'mouse' || (e.target as Element).closest('button')) return;
    dragRef.current = { y: e.clientY, at: e.timeStamp };
  };
  const drag = (e: PointerEvent) => {
    if (!dragRef.current || closingRef.current) return;
    const dy = Math.max(0, e.clientY - dragRef.current.y);
    panelRef.current!.style.transform = `translateY(${dy}px)`;
  };
  const endDrag = (e: PointerEvent) => {
    const start = dragRef.current;
    dragRef.current = null;
    if (!start || closingRef.current) return;
    const dy = e.clientY - start.y;
    const fast = dy / (e.timeStamp - start.at) > CLOSE_PX_PER_MS;
    if (e.type === 'pointerup' && (dy > CLOSE_PX || fast)) return close();
    const panel = panelRef.current!;
    const from = panel.style.transform;
    panel.style.transform = '';
    if (from && !prefersReducedMotion()) {
      panel.animate?.({ transform: [from, 'none'] }, { duration: SLIDE_MS, easing: 'ease-out' });
    }
  };
  useEscapeKey(close);
  // Focus the panel while open, then give focus back to whatever opened it.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    panelRef.current?.focus();
    return () => previous?.focus?.();
  }, []);
  return (
    <div
      className="sheet-backdrop"
      data-wide={wide || undefined}
      onPointerDown={(e) => e.target === e.currentTarget && close()}
    >
      <div
        ref={panelRef}
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
      >
        <div
          className="sheet-grip"
          onPointerDown={startDrag}
          onPointerMove={drag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
        >
          <div className="sheet-handle" aria-hidden />
          <div className="sheet-head">
            <h2>{label}</h2>
            <button type="button" className="icon-btn" onClick={close} aria-label="Close">
              <X size={20} aria-hidden />
            </button>
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
