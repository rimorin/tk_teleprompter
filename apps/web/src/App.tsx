import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import {
  initialTrackingState,
  parseScript,
  reposition,
  type ParsedScript,
  type TrackingState,
} from '@teleprompter/shared';
import { PresenterView } from './presenter/PresenterView';
import { prefersReducedMotion } from './scroll/useAutoScroll';
import { SetupView } from './setup/SetupView';
import { loadSettings, saveSettings, type PresenterSettings } from './settings';
import { loadJson, saveJson } from './storage';
import { useResolvedTheme } from './theme';

const SCRIPT_KEY = 'teleprompter.script.v1';
const PLACE_KEY = 'teleprompter.place.v1';

/** The last confirmed word, and the script's length: a place in another script is not used. */
type SavedPlace = { tokenId: number; tokens: number };

/** Phones reload pages they put aside (a call, another app), so the place outlives the page. */
function loadPlace(script: ParsedScript): TrackingState {
  const place = loadJson<SavedPlace | null>(PLACE_KEY);
  const state = initialTrackingState();
  return place?.tokens === script.tokens.length ? reposition(state, place.tokenId + 1) : state;
}

/** Animates `update` from one screen to the other where the browser can (see styles.css). */
function changeScreen(update: () => void) {
  if (!document.startViewTransition || prefersReducedMotion()) update();
  else document.startViewTransition(() => flushSync(update));
}

export function App() {
  const [view, setView] = useState<'setup' | 'presenter'>('setup');
  const [text, setText] = useState(() => loadJson<string>(SCRIPT_KEY) ?? '');
  const [settings, setSettings] = useState<PresenterSettings>(loadSettings);
  const script = useMemo(() => parseScript(text), [text]);
  const [tracking, setTracking] = useState(() => loadPlace(script));
  /** Script source the tracking state's token ids refer to. */
  const [trackedSource, setTrackedSource] = useState(script.source);
  const [notice, setNotice] = useState<string | null>(null);
  const place = trackedSource === script.source ? tracking.confirmedTokenId : null;
  /** The word to resume from, unless nothing has been read yet or all of it has. */
  const resumeToken = place === null ? undefined : script.tokens[place + 1];
  // Auto stays dark while presenting: a bright screen on a dark stage lights up the speaker's face.
  const theme = useResolvedTheme(
    view === 'presenter' && settings.theme === 'system' ? 'graphite' : settings.theme,
  );

  useEffect(() => {
    const timer = setTimeout(() => saveJson(SCRIPT_KEY, text), 400);
    return () => clearTimeout(timer);
  }, [text]);

  useEffect(() => {
    const saved: SavedPlace | null =
      place === null ? null : { tokenId: place, tokens: script.tokens.length };
    saveJson(PLACE_KEY, saved);
  }, [place, script]);

  useEffect(() => saveSettings(settings), [settings]);

  // Theme the page root too, so overscroll areas and mobile browser bars match.
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#0c0d10');
  }, [theme]);

  function present() {
    // Token ids changed with the script; never silently shift the old position onto new text.
    if (trackedSource !== script.source && tracking.confirmedTokenId !== null) {
      setNotice('The script was edited, so the position was reset to the start.');
    }
    setTracking(initialTrackingState());
    setTrackedSource(script.source);
    setView('presenter');
  }

  if (view === 'presenter') {
    return (
      <PresenterView
        script={script}
        settings={settings}
        theme={theme}
        onSettingsChange={setSettings}
        tracking={tracking}
        setTracking={setTracking}
        onExit={() =>
          changeScreen(() => {
            setNotice(null);
            setView('setup');
          })
        }
        notice={notice}
        onDismissNotice={() => setNotice(null)}
      />
    );
  }
  return (
    <div className="app" data-theme={theme} data-face={settings.typeface}>
      <SetupView
        text={text}
        onTextChange={setText}
        onPresent={() => changeScreen(present)}
        resumeParagraph={resumeToken ? resumeToken.paragraphId + 1 : null}
        onResume={() => changeScreen(() => setView('presenter'))}
        theme={settings.theme}
        onThemeChange={(theme) => setSettings((s) => ({ ...s, theme }))}
      />
    </div>
  );
}
