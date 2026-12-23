import { useRef } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useAutoScroll } from './useAutoScroll';

afterEach(() => vi.restoreAllMocks());

function Script({ focus }: { focus: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useAutoScroll(ref, focus, { readingZone: 0.25, lineHeightPx: 40, layoutKey: '' });
  return (
    <div ref={ref} data-testid="scroller">
      <span data-tid={focus}>word</span>
    </div>
  );
}

it('opens at the focus word, e.g. when resuming mid-script', () => {
  vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(800);
  vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(5000);
  vi.spyOn(HTMLSpanElement.prototype, 'getBoundingClientRect').mockReturnValue(
    new DOMRect(0, 2000, 50, 40),
  );
  render(<Script focus={90} />);
  expect(screen.getByTestId('scroller').scrollTop).toBe(1820);
});
