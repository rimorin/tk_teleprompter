import { useLayoutEffect, useRef, type ReactNode } from 'react';

type Props = {
  /** Styles the full-screen backdrop, which holds the panel. */
  className: string;
  label: string;
  role?: 'alertdialog';
  wide?: boolean;
  onClose: () => void;
  children: ReactNode;
};

/**
 * A native modal dialog: the browser keeps focus inside, blocks the page behind, and returns
 * focus on close. Closes on a backdrop tap, Escape or Android's Back.
 */
export function Modal({ className, label, role, wide, onClose, children }: Props) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog
      ref={ref}
      className={`modal ${className}`}
      role={role}
      aria-label={label}
      data-wide={wide || undefined}
      onPointerDown={(e) => e.target === e.currentTarget && onClose()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      {children}
    </dialog>
  );
}
