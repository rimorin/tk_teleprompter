import { render } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import { parseScript } from '@teleprompter/shared';
import { ScriptDisplay } from './ScriptDisplay';

afterEach(() => vi.restoreAllMocks());

it('places the marker on the word, measured through its paragraph', () => {
  // jsdom has no layout: paragraphs 500 px apart, words 20 px into theirs.
  vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
    this: HTMLElement,
  ) {
    return this.dataset.pid ? Number(this.dataset.pid) * 500 : 20;
  });
  const script = parseScript('The first paragraph.\n\nThe second one.');
  const next = script.paragraphs[1]!.firstTokenId;
  const { container } = render(
    <ScriptDisplay
      script={script}
      confirmedTokenId={next - 1}
      tentativeTokenId={null}
      nextTokenId={next}
      jump={null}
      bullets={[]}
    />,
  );
  expect(container.querySelector<HTMLElement>('.focus-marker')!.style.transform).toBe(
    'translate(0px, 520px)',
  );
});
