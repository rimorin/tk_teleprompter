import { expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { Sheet } from './Sheet';

function swipe(fromY: number, toY: number, pointerType = 'touch') {
  const title = screen.getByRole('heading', { name: 'Settings' });
  fireEvent.pointerDown(title, { clientY: fromY, pointerType });
  fireEvent.pointerMove(title, { clientY: toY, pointerType });
  // Slow enough not to count as a flick.
  const up = new PointerEvent('pointerup', { clientY: toY, pointerType, bubbles: true });
  Object.defineProperty(up, 'timeStamp', { value: performance.now() + 5_000 });
  fireEvent(title, up);
}

it('closes on a swipe down on its header, not on a short or upward one, or a mouse drag', () => {
  const onClose = vi.fn();
  const { container } = render(
    <Sheet label="Settings" onClose={onClose}>
      Body
    </Sheet>,
  );
  swipe(100, 140);
  swipe(100, 20);
  swipe(100, 300, 'mouse');
  expect(onClose).not.toHaveBeenCalled();
  expect(container.querySelector<HTMLElement>('.sheet')!.style.transform).toBe('');
  swipe(100, 200);
  expect(onClose).toHaveBeenCalledOnce();
});
