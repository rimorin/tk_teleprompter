import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App } from './App';

function tokenClass(text: string) {
  return screen.getByText(text, { selector: '[data-tid]' }).className;
}

describe('App (manual mode)', () => {
  beforeEach(() => window.localStorage.clear());

  it('pastes a script, presents it, and navigates manually', async () => {
    const user = userEvent.setup();
    render(<App />);
    const textarea = screen.getByRole('textbox');
    await user.click(textarea);
    await user.paste('Alpha beta gamma.\n\nDelta epsilon.\n\nZeta eta.');
    expect(within(screen.getByLabelText('Script statistics')).getByText('3')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    const scroller = screen.getByTestId('scroller');
    expect(within(scroller).getByText('Alpha')).toBeInTheDocument();
    expect(tokenClass('Alpha')).toContain('next');
    // One marker glides behind the next word.
    expect(document.querySelectorAll('.focus-marker')).toHaveLength(1);
    expect(document.querySelector('.focus-marker')).not.toHaveAttribute('hidden');

    await user.click(screen.getByRole('button', { name: 'Next paragraph' }));
    expect(tokenClass('Delta')).toContain('next');
    expect(tokenClass('gamma.')).toContain('spoken');

    await user.keyboard('{ArrowDown}');
    expect(tokenClass('Zeta')).toContain('next');

    // Tap a word to reposition backward.
    await user.click(screen.getByText('beta'));
    expect(tokenClass('beta')).toContain('next');
    expect(tokenClass('Alpha')).toContain('spoken');
    expect(tokenClass('Delta')).not.toContain('spoken');
  });

  it('resumes where the speaker was after the page reloads, or starts again', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(
      'teleprompter.script.v1',
      JSON.stringify('Alpha beta gamma.\n\nDelta epsilon.\n\nZeta eta.'),
    );
    const first = render(<App />);
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.click(screen.getByText('epsilon.'));
    first.unmount();

    const second = render(<App />);
    await user.click(screen.getByRole('button', { name: 'Resume from paragraph 2' }));
    expect(tokenClass('epsilon.')).toContain('next');
    second.unmount();

    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Start over' }));
    expect(tokenClass('Alpha')).toContain('next');
  });

  it('forgets the place once the script is edited', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem('teleprompter.script.v1', JSON.stringify('Alpha beta gamma.'));
    window.localStorage.setItem('teleprompter.place.v1', JSON.stringify({ tokenId: 0, tokens: 3 }));
    render(<App />);
    expect(screen.getByRole('button', { name: 'Resume from paragraph 1' })).toBeInTheDocument();
    await user.type(screen.getByRole('textbox'), ' Delta.');
    expect(screen.getByRole('button', { name: 'Start presenting' })).toBeInTheDocument();
    expect(window.localStorage.getItem('teleprompter.place.v1')).toBe('null');
  });

  it('detects an outline, then highlights and steps through it point by point', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('textbox'));
    await user.paste('Opening words here.\n- Alpha point\n- Beta point\n\nClosing words.');
    const stats = within(screen.getByLabelText('Script statistics'));
    expect(stats.getByText('points')).toBeInTheDocument();
    expect(screen.getByText(/followed point by point/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    const marker = document.querySelector('.focus-marker')!;
    expect(marker).not.toHaveAttribute('data-bullet');

    // From the opening prose, Next goes to the first point; the marker covers the whole bullet.
    await user.click(screen.getByRole('button', { name: 'Next point' }));
    expect(marker).toHaveAttribute('data-bullet');
    expect(tokenClass('words')).toContain('spoken');
    expect(tokenClass('Alpha')).not.toContain('spoken');

    await user.click(screen.getByRole('button', { name: 'Next point' }));
    expect(tokenClass('Alpha')).toContain('spoken');
    expect(tokenClass('Beta')).not.toContain('spoken');

    // From the last point, Next goes on to the closing paragraph.
    await user.click(screen.getByRole('button', { name: 'Next paragraph' }));
    expect(tokenClass('Closing')).toContain('next');
    expect(marker).not.toHaveAttribute('data-bullet');

    await user.click(screen.getByRole('button', { name: 'Previous point' }));
    expect(tokenClass('Beta')).not.toContain('spoken');
    expect(marker).toHaveAttribute('data-bullet');
  });

  it('guides a first visit: explains the steps, and offers to present once there is a script', async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(screen.getByText('Add your talk')).toBeInTheDocument();
    expect(screen.getByText(/tap the mic and speak/i)).toBeInTheDocument();
    // Nothing to present yet, so no button for it.
    expect(screen.queryByRole('button', { name: /start presenting/i })).not.toBeInTheDocument();
    // About lives behind a header button, not on the page.
    expect(screen.queryByRole('region', { name: 'Why this app' })).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'About' }));
    const about = within(screen.getByRole('dialog', { name: 'About this app' }));
    for (const heading of [
      /the problem/i,
      /the solution/i,
      /how it follows you/i,
      /reading the screen/i,
      /go to plan/i,
      /^tips$/i,
      /privacy/i,
    ]) {
      expect(about.getByRole('heading', { name: heading })).toBeInTheDocument();
    }
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'About this app' })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    expect(screen.queryByText('Add your talk')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /start presenting/i })).toBeEnabled();
  });

  it('pastes from the clipboard: fills an empty script, then adds a new paragraph', async () => {
    const user = userEvent.setup();
    // user-event installs its own clipboard; replace it with one we control.
    const readText = vi.fn(async () => 'Hello from my notes.');
    Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toBe('Hello from my notes.');

    readText.mockResolvedValueOnce('Second part.');
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    expect(textarea.value).toBe('Hello from my notes.\n\nSecond part.');

    readText.mockRejectedValueOnce(new Error('denied'));
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    expect(screen.getByRole('alert')).toHaveTextContent(/did not allow reading the clipboard/i);
    expect(textarea.value).toBe('Hello from my notes.\n\nSecond part.');
  });

  it('pastes at the cursor once the speaker has clicked into the script', async () => {
    const user = userEvent.setup();
    const readText = vi.fn(async () => 'brave ');
    Object.defineProperty(navigator, 'clipboard', { value: { readText }, configurable: true });
    render(<App />);
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    await user.click(textarea);
    await user.paste('Hello world.');
    textarea.setSelectionRange(6, 6);
    await user.click(screen.getByRole('button', { name: 'Paste' }));
    expect(textarea.value).toBe('Hello brave world.');
  });

  it('hides Paste when the browser cannot read the clipboard', async () => {
    userEvent.setup();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    render(<App />);
    expect(screen.queryByRole('button', { name: 'Paste' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /upload a file/i })).toBeInTheDocument();
  });

  it('shows the presenter tip until it is closed, and remembers that', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    // The health check fails in tests, so the tip explains that voice following is off.
    expect(await screen.findByText(/tap any word to jump there/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Got it' }));
    expect(screen.queryByText(/tap any word to jump there/i)).not.toBeInTheDocument();

    unmount();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await act(async () => {}); // let the health check settle
    expect(screen.queryByText(/tap any word to jump there/i)).not.toBeInTheDocument();
  });

  it('labels the dock buttons with visible text', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    const dock = screen.getByRole('toolbar', { name: 'Presenter controls' });
    for (const label of ['Previous', 'Pause', 'Next', 'Settings']) {
      expect(within(dock).getByText(label)).toBeInTheDocument();
    }
  });

  it('resets position with a notice when the script is edited between sessions', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('textbox'));
    await user.paste('One two.\n\nThree four.');
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.keyboard('{ArrowDown}');
    await user.click(screen.getByRole('button', { name: 'Back to setup' }));
    await user.type(screen.getByRole('textbox'), ' Five.');
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    expect(screen.getByRole('note')).toHaveTextContent(/position was reset/);
    expect(tokenClass('One')).toContain('next');
  });

  it('blocks presenting when the script exceeds the size limit', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('textbox'));
    await user.paste('a'.repeat(100_001));
    expect(screen.getByRole('alert')).toHaveTextContent(/limit is 100,000/);
    expect(screen.getByRole('button', { name: /start presenting/i })).toBeDisabled();
  });

  it('persists the script locally', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await new Promise((r) => setTimeout(r, 450));
    unmount();
    render(<App />);
    expect((screen.getByRole('textbox') as HTMLTextAreaElement).value).toMatch(/^Good morning/);
  });

  it('credits the developer with a link to their site', () => {
    render(<App />);
    const link = screen.getByRole('link', { name: 'John Eric' });
    expect(link).toHaveAttribute('href', 'https://rimorin.com');
    expect(link).toHaveAttribute('target', '_blank');
  });

  it('offers Undo after clearing the script, until something new is added', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: 'Clear' }));
    const textarea = screen.getByRole('textbox') as HTMLTextAreaElement;
    expect(textarea.value).toBe('');
    await user.click(screen.getByRole('button', { name: /undo/i }));
    expect(textarea.value).toMatch(/^Good morning/);
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Clear' }));
    await user.type(textarea, 'New talk');
    await user.clear(textarea);
    expect(screen.queryByRole('button', { name: /undo/i })).not.toBeInTheDocument();
  });

  it('suggests Add to Home Screen in iPhone Safari until dismissed', async () => {
    const ua = vi
      .spyOn(navigator, 'userAgent', 'get')
      .mockReturnValue('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1');
    try {
      const user = userEvent.setup();
      const { unmount } = render(<App />);
      expect(screen.getByRole('note')).toHaveTextContent(/add to home screen/i);
      await user.click(screen.getByRole('button', { name: 'Dismiss tip' }));
      expect(screen.queryByRole('note')).not.toBeInTheDocument();
      unmount();
      render(<App />);
      expect(screen.queryByRole('note')).not.toBeInTheDocument();
    } finally {
      ua.mockRestore();
    }
  });

  it('follows the device theme by default and offers named themes from the header', async () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-color-scheme: light)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    try {
      const user = userEvent.setup();
      render(<App />);
      const app = document.querySelector('.app') as HTMLElement;
      expect(app.dataset.theme).toBe('daylight');
      await user.click(screen.getByRole('button', { name: 'Theme' }));
      const sheet = screen.getByRole('dialog', { name: 'Theme' });
      expect(within(sheet).getByRole('radio', { name: 'Auto' })).toBeChecked();
      // The presenter stays dark on Auto, even on a light device.
      await user.click(screen.getByRole('button', { name: 'Close' }));
      await user.click(screen.getByRole('button', { name: /try the sample/i }));
      await user.click(screen.getByRole('button', { name: /start presenting/i }));
      expect((document.querySelector('.presenter') as HTMLElement).dataset.theme).toBe('graphite');
      // The page root too, which colours the browser bars and overscroll.
      expect(document.documentElement.dataset.theme).toBe('graphite');
      await user.click(screen.getByRole('button', { name: 'Back to setup' }));
      await user.click(screen.getByRole('button', { name: 'Theme' }));
      await user.click(
        within(screen.getByRole('dialog', { name: 'Theme' })).getByRole('radio', {
          name: 'Cosmic Night',
        }),
      );
      expect((document.querySelector('.app') as HTMLElement).dataset.theme).toBe('cosmic');
      expect(JSON.parse(window.localStorage.getItem('teleprompter.settings.v1')!)).toMatchObject({
        theme: 'cosmic',
      });
    } finally {
      vi.unstubAllGlobals();
    }
  });
});

describe('App (presenter controls)', () => {
  beforeEach(() => window.localStorage.clear());

  it('changes display settings from the settings sheet and persists them', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const panel = screen.getByRole('dialog', { name: 'Settings' });
    await user.click(within(panel).getByRole('radio', { name: 'Daylight' }));
    await user.click(within(panel).getByRole('radio', { name: /serif/i }));
    await user.click(within(panel).getByRole('switch', { name: /mirror/i }));
    const presenter = document.querySelector('.presenter') as HTMLElement;
    expect(presenter.dataset.theme).toBe('daylight');
    expect(presenter.dataset.face).toBe('serif');
    expect(document.querySelector('.content')).toHaveClass('mirrored');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog', { name: 'Settings' })).not.toBeInTheDocument();
    expect(JSON.parse(window.localStorage.getItem('teleprompter.settings.v1')!)).toMatchObject({
      theme: 'daylight',
      typeface: 'serif',
      mirrored: true,
    });
  });

  it('shows keyboard shortcuts with ?', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.keyboard('?');
    expect(screen.getByRole('dialog', { name: 'Keyboard shortcuts' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close' }));
    expect(screen.queryByRole('dialog', { name: 'Keyboard shortcuts' })).not.toBeInTheDocument();
  });

  it('Space presses a button reached with the keyboard', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    screen.getByRole('button', { name: 'Settings' }).focus();
    await user.keyboard(' ');
    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeInTheDocument();
  });

  it('Space still pauses after a button was clicked', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.click(screen.getByRole('button', { name: 'Start simulation' }));
    await user.click(screen.getByRole('button', { name: /^Next/ }));
    await user.keyboard(' ');
    expect(screen.getByRole('button', { name: 'Resume following' })).toBeInTheDocument();
    expect(screen.getByLabelText('Paragraph 2 of 6')).toBeInTheDocument();
  });

  it('ignores presenter keys while a panel is open', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    await user.keyboard('{ArrowDown}');
    expect(screen.getByLabelText('Paragraph 1 of 6')).toBeInTheDocument();
    await user.keyboard('{Escape}{ArrowDown}');
    expect(screen.getByLabelText('Paragraph 2 of 6')).toBeInTheDocument();
  });
});

describe('App (changing screens)', () => {
  const startViewTransition = vi.fn((update: () => void) => update());
  beforeEach(() => {
    window.localStorage.setItem('teleprompter.script.v1', JSON.stringify('Hello there.'));
    startViewTransition.mockClear();
    Object.assign(document, { startViewTransition });
  });
  afterEach(() => {
    Reflect.deleteProperty(document, 'startViewTransition');
    vi.unstubAllGlobals();
  });

  it('animates into the presenter and back', () => {
    render(<App />);
    // The browser pictures the new screen as soon as the update returns.
    startViewTransition.mockImplementationOnce((update) => {
      update();
      expect(document.querySelector('.presenter')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: /start presenting/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Back to setup' }));
    expect(document.querySelector('.presenter')).not.toBeInTheDocument();
    expect(startViewTransition).toHaveBeenCalledTimes(2);
  });

  it('changes at once when motion is reduced', () => {
    vi.stubGlobal('matchMedia', (query: string) => ({
      matches: query === '(prefers-reduced-motion: reduce)',
      addEventListener: () => {},
      removeEventListener: () => {},
    }));
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /start presenting/i }));
    expect(document.querySelector('.presenter')).toBeInTheDocument();
    expect(startViewTransition).not.toHaveBeenCalled();
  });
});

describe('App (simulated tracking)', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });
  afterEach(() => vi.useRealTimers());

  function presentSample() {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /try the sample/i }));
    fireEvent.click(screen.getByRole('button', { name: /start presenting/i }));
    // Fake the timers the simulation uses (user-event relies on real timers, so use fireEvent).
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'Date'] });
  }

  function startSimulation() {
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.click(screen.getByRole('button', { name: /start simulation/i }));
  }

  it('simulated speech drives the highlight to the expected phrase', async () => {
    presentSample();
    startSimulation();
    expect(screen.getByRole('status')).toHaveTextContent(/following \(simulated\)/i);

    // 150 wpm = 400 ms/word. After ~12 s about 30 words have been spoken and finalized.
    await act(async () => {
      vi.advanceTimersByTime(12_000);
    });
    const spoken = document.querySelectorAll('.tok.spoken');
    expect(spoken.length).toBeGreaterThan(15);
    expect(spoken.length).toBeLessThan(35);
    // Everything up to the last spoken token is spoken; nothing after the tentative phrase is.
    const lastSpoken = Number((spoken[spoken.length - 1] as HTMLElement).dataset.tid);
    expect(Number((spoken[0] as HTMLElement).dataset.tid)).toBe(0);
    expect(spoken.length).toBe(lastSpoken + 1);
    expect(screen.getByText('Good', { selector: '[data-tid]' }).className).toContain('spoken');
  });

  it('sums up the talk once the script is finished, but not when it was only paged through', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'setInterval', 'Date'] });
    window.localStorage.setItem(
      'teleprompter.script.v1',
      JSON.stringify('Good morning everyone.\n\nThat is all I have.'),
    );
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: /start presenting/i }));
    fireEvent.click(screen.getByText('have.'));
    fireEvent.click(screen.getByRole('button', { name: 'Next paragraph' }));
    expect(screen.queryByText(/talk time/)).not.toBeInTheDocument();

    fireEvent.click(screen.getByText('Good'));
    startSimulation();
    act(() => vi.advanceTimersByTime(2_000));
    expect(screen.queryByText(/talk time/)).not.toBeInTheDocument();
    // In steps, so the timer's ticks render as they do on a real clock.
    for (let i = 0; i < 16; i++) act(() => vi.advanceTimersByTime(500));
    const summary = screen.getByText('talk time · 8 words').parentElement!;
    expect(summary).toHaveTextContent(/^0:0[3-9]/);
  });

  it('offers a jump when the speaker skips ahead, and a tap moves there', async () => {
    presentSample();
    fireEvent.click(screen.getByRole('button', { name: 'Settings' }));
    fireEvent.change(screen.getByRole('combobox', { name: 'Simulation scenario' }), {
      target: { value: 'detours' },
    });
    fireEvent.click(screen.getByRole('button', { name: /start simulation/i }));
    let chip: HTMLElement | null = null;
    for (let t = 0; t < 120_000 && !chip; t += 250) {
      await act(async () => {
        vi.advanceTimersByTime(250);
      });
      chip = screen.queryByRole('button', { name: /jump to/i });
    }
    expect(chip).not.toBeNull();
    // The quoted words are marked in the script, in the paragraph the chip goes to.
    const marked = [...document.querySelectorAll<HTMLElement>('.tok.jump-target')];
    expect(marked.length).toBeGreaterThan(0);
    expect(marked.every((el) => el.closest('[data-pid]')?.getAttribute('data-pid') === '4')).toBe(
      true,
    );
    expect(chip!.textContent).toContain(marked.at(-1)!.textContent);
    const confirmedBefore = document.querySelectorAll('.tok.spoken').length;
    fireEvent.click(chip!);
    // The tap is a manual reposition: everything up to the suggested spot is now spoken.
    expect(document.querySelectorAll('.tok.spoken').length).toBeGreaterThan(confirmedBefore);
    // It is the paragraph the simulated speaker skipped to ("None of this…"), not the ad-lib.
    expect(document.querySelector('.tok.next')!.closest('[data-pid]')).toHaveAttribute(
      'data-pid',
      '4',
    );
    expect(screen.queryByRole('button', { name: /jump to/i })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Hold to stop simulation' }));
  });

  it('asks before leaving while following, and keeps presenting on cancel', () => {
    presentSample();
    startSimulation();
    fireEvent.click(screen.getByRole('button', { name: 'Back to setup' }));
    expect(screen.getByRole('alertdialog', { name: 'Stop and leave?' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Keep presenting' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('status')).toHaveTextContent(/following \(simulated\)/i);

    fireEvent.click(screen.getByRole('button', { name: 'Back to setup' }));
    fireEvent.click(screen.getByRole('button', { name: 'Stop and leave' }));
    expect(screen.queryByTestId('scroller')).toBeNull();
    expect(screen.getByRole('button', { name: /start presenting/i })).toBeInTheDocument();
  });

  it('leaves without asking when nothing is running', () => {
    presentSample();
    fireEvent.click(screen.getByRole('button', { name: 'Back to setup' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.queryByTestId('scroller')).toBeNull();
  });

  it('pausing freezes the highlight while the simulated speaker continues', async () => {
    presentSample();
    startSimulation();
    await act(async () => {
      vi.advanceTimersByTime(6_000);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Pause following' }));
    const frozen = document.querySelectorAll('.tok.spoken').length;
    await act(async () => {
      vi.advanceTimersByTime(8_000);
    });
    expect(document.querySelectorAll('.tok.spoken').length).toBe(frozen);
    expect(screen.getByRole('status')).toHaveTextContent(/paused/i);
    fireEvent.click(screen.getByRole('button', { name: 'Resume following' }));
    fireEvent.click(screen.getByRole('button', { name: 'Hold to stop simulation' }));
    expect(screen.getByRole('status')).toHaveTextContent(/mic off/i);
  });

  it('guards the talk from stray touches: Stop needs a hold, and taps move the place only when paused', async () => {
    presentSample();
    startSimulation();
    await act(async () => {
      vi.advanceTimersByTime(4_000);
    });
    const nextWord = () => document.querySelector('.tok.next')!.textContent;
    const stop = screen.getByRole('button', { name: 'Hold to stop simulation' });

    // A tap on Stop keeps following and says how to stop.
    fireEvent.pointerDown(stop);
    fireEvent.pointerUp(stop);
    expect(screen.getByText('Hold the button to stop.')).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/following/i);

    // While following, a tap on a later word is ignored.
    const before = nextWord();
    const later = [...document.querySelectorAll<HTMLElement>('.tok')].at(-5)!;
    fireEvent.click(later);
    expect(nextWord()).toBe(before);

    // Paused, the same tap moves the place.
    fireEvent.click(screen.getByRole('button', { name: 'Pause following' }));
    fireEvent.click(later);
    expect(document.querySelector('.tok.next')).toBe(later);

    // Holding Stop ends it, and the release does not start the microphone.
    fireEvent.pointerDown(stop);
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.pointerUp(stop);
    fireEvent.click(stop, { detail: 1 });
    expect(screen.getByRole('status')).toHaveTextContent(/mic off/i);
    expect(screen.getByRole('button', { name: 'Start microphone' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.queryByRole('alert')).toBeNull();

    // A hold whose release never clicks (the button was busy) doesn't swallow a later key press.
    startSimulation();
    fireEvent.pointerDown(screen.getByRole('button', { name: 'Hold to stop simulation' }));
    await act(async () => {
      vi.advanceTimersByTime(600);
    });
    fireEvent.click(screen.getByRole('button', { name: 'Start microphone' }));
    expect(screen.getByRole('button', { name: 'Hold to stop microphone' })).toBeInTheDocument();
  });
});

describe('App (access code)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('asks for the access code before starting the microphone when the server requires one', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              ok: true,
              protocolVersion: 1,
              asr: { provider: 'deepgram', configured: true },
              access: { codeRequired: true },
            }),
          ),
      ),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    expect(await screen.findByPlaceholderText(/needed for voice following/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.click(screen.getByRole('button', { name: 'Start microphone' }));
    const dialog = await screen.findByRole('dialog', { name: /access code/i });
    await user.type(within(dialog).getByPlaceholderText('Access code'), 'rehearse-42');
    // Submitting saves the code for this device (then starts the mic, which jsdom can't do).
    await user.click(within(dialog).getByRole('button', { name: 'Start microphone' }));
    expect(JSON.parse(window.localStorage.getItem('teleprompter.accessCode.v1')!)).toBe(
      'rehearse-42',
    );
  });
});

describe('App (speech service)', () => {
  beforeEach(() => window.localStorage.clear());
  afterEach(() => vi.unstubAllGlobals());

  it('offers the speech service choice in the presenter settings, named by its benefit', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(
            JSON.stringify({
              ok: true,
              protocolVersion: 1,
              asr: {
                provider: 'deepgram',
                configured: true,
                providers: [
                  { name: 'deepgram', encodings: ['linear16', 'opus'] },
                  { name: 'deepgram-flux', encodings: ['linear16'] },
                ],
              },
              access: { codeRequired: false },
            }),
          ),
      ),
    );
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    // The setup screen names the current choice and says where to change it.
    await user.click(await screen.findByRole('button', { name: 'Voice ready · Standard' }));
    expect(screen.getByText(/change it in settings while presenting/i)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    const panel = screen.getByRole('dialog', { name: 'Settings' });
    const picker = await within(panel).findByRole('radiogroup', { name: 'Speech service' });
    expect(within(picker).getByRole('radio', { name: /standard/i })).toBeChecked();
    await user.click(within(picker).getByRole('radio', { name: /fastest/i }));
    expect(JSON.parse(window.localStorage.getItem('teleprompter.asrProvider.v1')!)).toBe(
      'deepgram-flux',
    );
  });

  it('shows no choice when the server offers one service', async () => {
    const fetchHealth = vi.fn(
      async () =>
        new Response(
          JSON.stringify({
            ok: true,
            protocolVersion: 1,
            asr: {
              provider: 'deepgram',
              configured: true,
              providers: [{ name: 'deepgram', encodings: ['linear16', 'opus'] }],
            },
            access: { codeRequired: false },
          }),
        ),
    );
    vi.stubGlobal('fetch', fetchHealth);
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: /try the sample/i }));
    expect(await screen.findByRole('button', { name: 'Voice ready' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /start presenting/i }));
    const calls = fetchHealth.mock.calls.length;
    await user.click(screen.getByRole('button', { name: 'Settings' }));
    // The settings sheet asks the server itself; wait for its answer before checking.
    await waitFor(() => expect(fetchHealth.mock.calls.length).toBeGreaterThan(calls));
    await act(async () => {});
    expect(screen.queryByRole('radiogroup', { name: 'Speech service' })).not.toBeInTheDocument();
  });
});
