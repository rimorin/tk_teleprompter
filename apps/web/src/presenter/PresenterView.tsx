import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  createMatchContext,
  markDisconnected,
  pauseTracking,
  reposition,
  scenarioOptions,
  SIM_SCENARIOS,
  simulateReading,
  startTracking,
  stopTracking,
  update,
  type ParsedScript,
  type SimScenario,
  type TrackingState,
} from '@teleprompter/shared';
import {
  Activity,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  CornerDownRight,
  Keyboard,
  Maximize2,
  Mic,
  Minimize2,
  Pause,
  Play,
  Settings2,
  Square,
  X,
} from 'lucide-react';
import { SETTINGS_LIMITS, type PresenterSettings, type ThemeName } from '../settings';
import { Sheet } from '../ui/Sheet';
import { Kbd, Switch } from '../ui/controls';
import { AccessCodeDialog } from '../live/AccessCodeDialog';
import { saveAccessCode } from '../live/accessCode';
import { LEVEL_READINGS_PER_SECOND } from '../audio/voiceLevel';
import { useLiveSession } from '../live/useLiveSession';
import { useMeaning, type MeaningStatus } from '../meaning/useMeaning';
import { useAutoScroll } from '../scroll/useAutoScroll';
import { playSimulation, type SimPlayer } from '../sim/simPlayer';
import {
  currentSection,
  focusTokenId,
  jumpSnippetStart,
  sections,
  sectionStepTarget,
} from './cursor';
import { DiagnosticsPanel } from './DiagnosticsPanel';
import { DisplayPanel } from './DisplayPanel';
import { VoicePanel } from './VoicePanel';
import { ShortcutsDialog } from './ShortcutsDialog';
import { useIdle } from './useIdle';
import { Modal } from '../ui/Modal';
import { useWakeLock } from './useWakeLock';
import { useServerStatus } from '../setup/useServerStatus';
import { loadJson, saveJson } from '../storage';
import { ScriptDisplay } from './ScriptDisplay';
import { SessionTimer } from './SessionTimer';
import { StatusPill, type Source } from './StatusPill';
import { TalkSummary } from './TalkSummary';

type Props = {
  script: ParsedScript;
  settings: PresenterSettings;
  theme: ThemeName;
  onSettingsChange: (settings: PresenterSettings) => void;
  tracking: TrackingState;
  setTracking: Dispatch<SetStateAction<TrackingState>>;
  onExit: () => void;
  notice: string | null;
  onDismissNotice: () => void;
};

function isEditableTarget(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || ['INPUT', 'SELECT', 'TEXTAREA'].includes(target.tagName))
  );
}

function useFullscreen(ref: React.RefObject<HTMLElement | null>) {
  const [isFullscreen, setIsFullscreen] = useState(false);
  useEffect(() => {
    const onChange = () => setIsFullscreen(document.fullscreenElement === ref.current);
    document.addEventListener('fullscreenchange', onChange);
    return () => document.removeEventListener('fullscreenchange', onChange);
  }, [ref]);
  const toggle = useCallback(() => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void ref.current?.requestFullscreen?.().catch(() => {});
  }, [ref]);
  return {
    isFullscreen,
    toggle,
    supported: typeof document.documentElement.requestFullscreen === 'function',
  };
}

function Toast({
  message,
  error = false,
  onDismiss,
}: {
  message: string;
  error?: boolean;
  onDismiss: () => void;
}) {
  return (
    <div className={error ? 'toast error' : 'toast'} role={error ? 'alert' : 'note'}>
      {error && <Activity size={16} aria-hidden />}
      <span>{message}</span>
      <button
        type="button"
        className="icon-btn small"
        onClick={onDismiss}
        aria-label={error ? 'Dismiss error' : 'Dismiss notice'}
      >
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

const HINT_KEY = 'teleprompter.micHintSeen.v1';
/** While following, Stop needs a hold, so a stray thumb tap mid-talk can't end it. */
const STOP_HOLD_MS = 600;

/** First-use tip pointing at the microphone, shown until the mic is used or it is closed. */
function MicHint({ voiceReady, onDismiss }: { voiceReady: boolean; onDismiss: () => void }) {
  return (
    <div className="toast hint">
      <span>
        {voiceReady ? (
          <>
            <strong>Tap the mic and start speaking.</strong> The script follows your voice. To jump,
            pause and tap a word.
          </>
        ) : (
          <>
            <strong>Voice following is off here.</strong> Tap any word to jump there.
          </>
        )}
      </span>
      <button type="button" className="icon-btn small" onClick={onDismiss} aria-label="Got it">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

/** Asks before leaving mid-talk, so a stray tap on Back does not end the session. */
function LeaveDialog({ onLeave, onStay }: { onLeave: () => void; onStay: () => void }) {
  const stayRef = useRef<HTMLButtonElement>(null);
  useEffect(() => stayRef.current?.focus(), []);
  return (
    <Modal className="overlay" role="alertdialog" label="Stop and leave?" onClose={onStay}>
      <div className="dialog">
        <div className="dialog-head">
          <h2>Stop and leave?</h2>
        </div>
        <p className="muted small">This stops following your voice. Your place is kept.</p>
        <div className="dialog-actions">
          <button type="button" className="btn ghost" onClick={onLeave}>
            Stop and leave
          </button>
          <button ref={stayRef} type="button" className="btn primary" onClick={onStay}>
            Keep presenting
          </button>
        </div>
      </div>
    </Modal>
  );
}

const MEANING_HINTS: Record<MeaningStatus, string> = {
  off: 'Beta, English only. Keeps up when you reword a line. Downloads about 28 MB.',
  short: 'This script is too short for it: it needs at least 5 sentences.',
  loading: 'Getting ready…',
  ready: 'Ready. It runs on this device, so your script stays here.',
  failed: "Couldn't load. Your exact words are still followed.",
};

/** Offers the distant place the speaker seems to have skipped to; one tap moves there. */
function JumpChip({
  script,
  tokenId,
  onJump,
}: {
  script: ParsedScript;
  tokenId: number;
  onJump: () => void;
}) {
  // The last few words heard there, as written, so the speaker recognizes the spot.
  const from = script.tokens[jumpSnippetStart(script, tokenId)]!;
  const snippet = script.source.slice(from.startOffset, script.tokens[tokenId]!.endOffset);
  return (
    <button type="button" className="toast jump" onClick={onJump} aria-live="polite">
      <CornerDownRight size={18} aria-hidden />
      <span>
        Jump to <q>…{snippet}</q>
      </span>
      <span className="jump-tap" aria-hidden>
        Tap
      </span>
    </button>
  );
}

export function PresenterView({
  script,
  settings,
  theme,
  onSettingsChange,
  tracking,
  setTracking,
  onExit,
  notice,
  onDismissNotice,
}: Props) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const fullscreen = useFullscreen(rootRef);
  const ctx = useMemo(() => createMatchContext(script), [script]);
  const meaning = useMeaning(ctx, settings.followMeaning, tracking, setTracking);
  const bullets = useMemo(() => ctx.outlines.flatMap((r) => r.outline.bullets), [ctx]);
  const secs = useMemo(() => sections(script, bullets), [script, bullets]);
  const [source, setSource] = useState<Source>('none');
  const [scenario, setScenario] = useState<SimScenario>('clean');
  /** Each simulation run gets a new seed so repeated runs differ, while staying reproducible. */
  const [simRuns, setSimRuns] = useState(0);
  const [showDiagnostics, setShowDiagnostics] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  /** null = closed; otherwise whether the last code was rejected. */
  const [codePrompt, setCodePrompt] = useState<{ rejected: boolean } | null>(null);
  const simRef = useRef<SimPlayer | null>(null);
  const server = useServerStatus();
  const [hintSeen, setHintSeen] = useState(() => loadJson<boolean>(HINT_KEY) === true);
  const dismissHint = () => {
    setHintSeen(true);
    saveJson(HINT_KEY, true);
  };
  const focus = focusTokenId(script, tracking);
  const lineHeightPx = settings.fontSizePx * settings.lineHeight;

  useAutoScroll(scrollerRef, focus, {
    readingZone: settings.readingZone,
    lineHeightPx,
    layoutKey: `${settings.fontSizePx}|${settings.lineHeight}|${settings.readingZone}|${settings.columnWidthEm}|${settings.typeface}|${settings.mirrored}|${fullscreen.isFullscreen}`,
  });

  const stopSimulation = () => {
    simRef.current?.stop();
    simRef.current = null;
    setSource('none');
    setTracking(stopTracking);
  };

  const startSimulation = () => {
    dismissHint();
    simRef.current?.stop();
    const events = simulateReading(
      script,
      scenarioOptions(script, scenario, focus ?? 0, simRuns + 1),
    );
    setSimRuns((n) => n + 1);
    setTracking(startTracking);
    setSource('simulation');
    simRef.current = playSimulation(
      events,
      (ev) => setTracking((s) => update(ctx, s, ev)),
      stopSimulation,
    );
  };

  // Stop any simulation when leaving the presenter.
  useEffect(() => () => simRef.current?.stop(), []);

  const live = useLiveSession({
    // A reconnect keeps a paused session paused.
    onListening: () => setTracking((s) => (s.status === 'paused' ? s : startTracking(s))),
    onReconnecting: () => setTracking((s) => (s.status === 'paused' ? s : markDisconnected(s))),
    onTranscript: (ev) => setTracking((s) => update(ctx, s, ev)),
    onInterrupted: () => {
      setSource('none');
      // Freeze automatic tracking but keep the position; manual control keeps working.
      setTracking(markDisconnected);
    },
    onStopped: () => {
      setSource('none');
      setTracking(stopTracking);
    },
    onNeedsAccessCode: (rejected) => setCodePrompt({ rejected }),
  });
  const micOn = source === 'microphone';
  const showHint = !hintSeen && source === 'none' && server.status !== 'checking';
  const holdRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  /** Set when a hold stopped: the release's click on the idle button must not restart it. */
  const heldRef = useRef(false);
  const [holding, setHolding] = useState(false);
  const [holdHint, setHoldHint] = useState(false);
  const toggleMic = () => {
    if (micOn) {
      void live.stop();
    } else if (source === 'none') {
      dismissHint(); // Using the mic once means the tip has done its job.
      setSource('microphone');
      void live.start().then((result) => {
        if (result !== 'started') setSource('none');
      });
    }
  };

  const active = source !== 'none';
  const stopActive = () => (source === 'simulation' ? stopSimulation() : void live.stop());
  const startHold = () => {
    heldRef.current = false;
    if (!active) return;
    setHolding(true);
    holdRef.current = setTimeout(() => {
      holdRef.current = null;
      heldRef.current = true;
      setHolding(false);
      stopActive();
    }, STOP_HOLD_MS);
  };
  const endHold = () => {
    if (!holdRef.current) return;
    clearTimeout(holdRef.current);
    holdRef.current = null;
    setHolding(false);
    setHoldHint(true);
  };
  useEffect(() => () => clearTimeout(holdRef.current ?? undefined), []);
  useEffect(() => {
    if (!holdHint) return;
    const id = setTimeout(() => setHoldHint(false), 2500);
    return () => clearTimeout(id);
  }, [holdHint]);
  const togglePause = () => {
    if (!active) return;
    setTracking((s) => (s.status === 'paused' ? startTracking(s) : pauseTracking(s)));
  };
  const goTo = (tokenId: number | null) => {
    if (tokenId !== null) setTracking((s) => reposition(s, tokenId));
  };

  const update_ = (patch: Partial<PresenterSettings>) =>
    onSettingsChange({ ...settings, ...patch });
  const changeFont = (delta: number) => {
    const { min, max } = SETTINGS_LIMITS.fontSizePx;
    update_({ fontSizePx: Math.min(max, Math.max(min, settings.fontSizePx + delta)) });
  };
  const step = (delta: 1 | -1) => goTo(sectionStepTarget(script, secs, tracking, delta));

  // Latest-value ref so the global key listener never goes stale.
  const keyHandlerRef = useRef<(e: KeyboardEvent) => void>(() => {});
  useEffect(() => {
    keyHandlerRef.current = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey || isEditableTarget(e.target)) return;
      if (document.querySelector('dialog[open]')) return;
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) return;
      const actions: Record<string, () => void> = {
        ArrowDown: () => step(1),
        PageDown: () => step(1),
        ArrowUp: () => step(-1),
        PageUp: () => step(-1),
        Home: () => goTo(0),
        ' ': togglePause,
        m: toggleMic,
        f: fullscreen.toggle,
        d: () => setShowDiagnostics((v) => !v),
        '?': () => setShowShortcuts(true),
        '+': () => changeFont(SETTINGS_LIMITS.fontSizePx.step),
        '=': () => changeFont(SETTINGS_LIMITS.fontSizePx.step),
        '-': () => changeFont(-SETTINGS_LIMITS.fontSizePx.step),
      };
      const action = actions[e.key];
      if (action) {
        e.preventDefault();
        action();
      }
    };
  });
  useEffect(() => {
    const listener = (e: KeyboardEvent) => keyHandlerRef.current(e);
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, []);

  const sectionIndex = currentSection(script, secs, tracking) ?? 0;
  // Where Previous and Next go: a paragraph, or a point of an outline.
  const unit = (i: number) => (secs[i]?.bullet ? 'point' : 'paragraph');
  const prevUnit = unit(
    (focus ?? 0) > (secs[sectionIndex]?.firstTokenId ?? 0) ? sectionIndex : sectionIndex - 1,
  );
  const nextUnit = unit(sectionIndex + 1);
  const progress = script.tokens.length
    ? ((tracking.confirmedTokenId ?? -1) + 1) / script.tokens.length
    : 0;
  const finished =
    script.tokens.length > 0 && tracking.confirmedTokenId === script.tokens.length - 1;
  const connecting = micOn && (live.phase === 'starting' || live.phase === 'connecting');
  const reconnecting = micOn && live.phase === 'reconnecting';
  const paused = tracking.status === 'paused';
  const timerRunning = active && !connecting && !paused && tracking.status !== 'idle';
  const talkTimeRef = useRef(0);
  // A stray touch mustn't move the place mid-talk (it never moves back on its own), so tapping a
  // word works only when the speaker needs it: mic off, paused, or the app waiting for them.
  const tapToJump = !active || tracking.status !== 'tracking';
  const jumpTarget =
    active &&
    tracking.jumpSuggestion !== null &&
    tracking.jumpSuggestion > (tracking.confirmedTokenId ?? -1)
      ? tracking.jumpSuggestion
      : null;
  // Clear controls away while tracking runs normally. Anything needing
  // attention — paused, lost place, disconnected, errors — keeps them visible.
  const idle = useIdle(
    active &&
      tracking.status === 'tracking' &&
      !settingsOpen &&
      !showShortcuts &&
      !codePrompt &&
      !confirmLeave &&
      !live.error &&
      jumpTarget === null,
  );
  /** The current press brought the controls back: it must not also press one of them. */
  const wokeRef = useRef(false);
  // The ring around the mic follows your voice level: you can see it hears you. It rests while
  // the controls are faded away.
  const micBtnRef = useRef<HTMLButtonElement>(null);
  const { getLevel } = live;
  useEffect(() => {
    const btn = micBtnRef.current;
    if (!micOn || idle || !btn) return;
    const id = setInterval(
      () => btn.style.setProperty('--level', getLevel().toFixed(3)),
      1000 / LEVEL_READINGS_PER_SECOND,
    );
    return () => {
      clearInterval(id);
      btn.style.removeProperty('--level');
    };
  }, [micOn, idle, getLevel]);
  useWakeLock();
  const title = script.source.slice(0, 80).split(/\s+/).slice(0, 7).join(' ');

  return (
    <div
      ref={rootRef}
      className="presenter"
      data-theme={theme}
      data-face={settings.typeface}
      data-idle={idle || undefined}
      // A clicked button must not keep focus: Space would press it again (stopping the mic, say)
      // instead of pausing.
      onMouseDown={(e) => {
        if ((e.target as Element).closest('button')) e.preventDefault();
      }}
      onPointerDownCapture={() => (wokeRef.current = idle)}
      onClickCapture={(e) => {
        if (wokeRef.current && e.detail > 0) e.stopPropagation();
      }}
      style={
        {
          '--font-size': `${settings.fontSizePx}px`,
          '--line-height': settings.lineHeight,
          '--zone': settings.readingZone,
          '--column': `${settings.columnWidthEm}em`,
        } as React.CSSProperties
      }
    >
      <header className="topstrip">
        <button
          type="button"
          className="icon-btn"
          onClick={() => (active ? setConfirmLeave(true) : onExit())}
          aria-label="Back to setup"
          title="Back to setup"
        >
          <ArrowLeft size={20} aria-hidden />
        </button>
        <span className="script-title" title={title}>
          {title}…
        </span>
        <StatusPill
          status={tracking.status}
          source={source}
          connecting={connecting}
          reconnecting={reconnecting}
        />
        <div className="strip-end">
          <SessionTimer running={timerRunning} stopped={!active} elapsedRef={talkTimeRef} />
          <span
            className="para-count"
            aria-label={`${bullets.length ? 'Section' : 'Paragraph'} ${sectionIndex + 1} of ${secs.length}`}
          >
            {sectionIndex + 1}/{secs.length}
          </span>
        </div>
        <div className="progress" aria-hidden="true">
          <div className="progress-fill" style={{ transform: `scaleX(${progress})` }} />
        </div>
      </header>

      <div className="viewport">
        <div className="reading-zone" aria-hidden="true" />
        <div ref={scrollerRef} className="scroller" data-testid="scroller">
          <div className={settings.mirrored ? 'content mirrored' : 'content'}>
            <ScriptDisplay
              script={script}
              confirmedTokenId={tracking.confirmedTokenId}
              tentativeTokenId={tracking.tentativeTokenId}
              nextTokenId={finished ? null : focus}
              bullets={bullets}
              jump={jumpTarget === null ? null : [jumpSnippetStart(script, jumpTarget), jumpTarget]}
              onReposition={tapToJump ? goTo : undefined}
            />
            <div className="end-mark" data-finished={finished || undefined}>
              End of script
            </div>
            {finished && <TalkSummary script={script} getElapsed={() => talkTimeRef.current} />}
          </div>
        </div>
        {showDiagnostics && <DiagnosticsPanel state={tracking} getMetrics={live.getMetrics} />}
      </div>

      <div className="toasts">
        {showHint && <MicHint voiceReady={server.status === 'ready'} onDismiss={dismissHint} />}
        {jumpTarget !== null && (
          <JumpChip script={script} tokenId={jumpTarget} onJump={() => goTo(jumpTarget + 1)} />
        )}
        {holdHint && (
          <Toast message="Hold the button to stop." onDismiss={() => setHoldHint(false)} />
        )}
        {live.error && <Toast error message={live.error} onDismiss={live.clearError} />}
        {notice && <Toast message={notice} onDismiss={onDismissNotice} />}
      </div>

      <nav className="dock" role="toolbar" aria-label="Presenter controls">
        <button
          type="button"
          className="dock-btn"
          onClick={() => step(-1)}
          aria-label={`Previous ${prevUnit}`}
          title={`Previous ${prevUnit} (↑)`}
        >
          <ChevronUp size={22} aria-hidden />
          <span className="dock-label" aria-hidden>
            Previous
          </span>
        </button>
        <button
          type="button"
          className="dock-btn"
          onClick={togglePause}
          disabled={!active}
          aria-label={paused ? 'Resume following' : 'Pause following'}
          title={`${paused ? 'Resume' : 'Pause'} following your voice (Space)`}
        >
          {paused ? <Play size={22} aria-hidden /> : <Pause size={22} aria-hidden />}
          <span className="dock-label" aria-hidden>
            {paused ? 'Resume' : 'Pause'}
          </span>
        </button>
        <button
          ref={micBtnRef}
          type="button"
          className="mic-btn"
          data-live={active || undefined}
          data-connecting={connecting || undefined}
          data-holding={holding || undefined}
          onPointerDown={startHold}
          onPointerUp={endHold}
          onPointerLeave={endHold}
          onPointerCancel={endHold}
          // Android opens a menu on a long press, which would cancel the hold.
          onContextMenu={(e) => active && e.preventDefault()}
          // Keyboard presses (detail 0) are deliberate: they stop at once and are never swallowed.
          onClick={(e) => {
            const releaseOfHold = heldRef.current && e.detail > 0;
            heldRef.current = false;
            if (releaseOfHold) return;
            if (!active) toggleMic();
            else if (e.detail === 0) stopActive();
          }}
          disabled={live.phase === 'stopping'}
          aria-pressed={micOn}
          aria-label={
            source === 'simulation'
              ? 'Hold to stop simulation'
              : micOn
                ? 'Hold to stop microphone'
                : 'Start microphone'
          }
          title={
            active
              ? 'Hold to stop'
              : 'Follow your voice (M). Your voice is sent to the speech service only while on.'
          }
        >
          {micOn && <span className="mic-ring" aria-hidden />}
          {active ? (
            <Square size={22} aria-hidden fill="currentColor" />
          ) : (
            <Mic size={26} aria-hidden />
          )}
        </button>
        <button
          type="button"
          className="dock-btn"
          onClick={() => step(1)}
          aria-label={`Next ${nextUnit}`}
          title={`Next ${nextUnit} (↓)`}
        >
          <ChevronDown size={22} aria-hidden />
          <span className="dock-label" aria-hidden>
            Next
          </span>
        </button>
        <button
          type="button"
          className="dock-btn"
          onClick={() => setSettingsOpen(true)}
          aria-label="Settings"
          title="Settings"
          aria-haspopup="dialog"
        >
          <Settings2 size={22} aria-hidden />
          <span className="dock-label" aria-hidden>
            Settings
          </span>
        </button>
        {fullscreen.supported && (
          <button
            type="button"
            className="dock-btn desktop-only"
            onClick={fullscreen.toggle}
            aria-label={fullscreen.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
            title="Fullscreen (F)"
          >
            {fullscreen.isFullscreen ? (
              <Minimize2 size={22} aria-hidden />
            ) : (
              <Maximize2 size={22} aria-hidden />
            )}
            <span className="dock-label" aria-hidden>
              {fullscreen.isFullscreen ? 'Exit' : 'Full screen'}
            </span>
          </button>
        )}
      </nav>

      {settingsOpen && (
        <Sheet label="Settings" onClose={() => setSettingsOpen(false)}>
          <DisplayPanel settings={settings} onChange={update_} />
          <VoicePanel micOn={micOn} />
          <section className="panel-body">
            <h3 className="panel-title">Following</h3>
            <Switch
              label="Follow my own words"
              hint={MEANING_HINTS[meaning]}
              checked={settings.followMeaning}
              onChange={(followMeaning) => update_({ followMeaning })}
            />
          </section>
          <section className="panel-body">
            <h3 className="panel-title">Practice without a microphone</h3>
            <p className="muted small">
              Simulates a speaker reading from the current position, with realistic recognition
              behaviour.
            </p>
            <div className="stack">
              <select
                aria-label="Simulation scenario"
                value={scenario}
                onChange={(e) => setScenario(e.target.value as SimScenario)}
                disabled={active}
              >
                {SIM_SCENARIOS.map((sc) => (
                  <option key={sc.id} value={sc.id}>
                    {sc.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn"
                onClick={() => {
                  setSettingsOpen(false);
                  startSimulation();
                }}
                disabled={active}
              >
                <Play size={16} aria-hidden /> Start simulation
              </button>
            </div>
          </section>
          <section className="panel-body">
            <h3 className="panel-title">Tools</h3>
            <Switch
              label="Diagnostics"
              hint="Live transcript and matcher decisions"
              checked={showDiagnostics}
              onChange={setShowDiagnostics}
            />
            {fullscreen.supported && (
              <button type="button" className="btn ghost full" onClick={fullscreen.toggle}>
                <Maximize2 size={16} aria-hidden />
                {fullscreen.isFullscreen ? 'Exit fullscreen' : 'Fullscreen'}
              </button>
            )}
            <button
              type="button"
              className="btn ghost full hover-only"
              onClick={() => {
                setSettingsOpen(false);
                setShowShortcuts(true);
              }}
            >
              <Keyboard size={16} aria-hidden /> Keyboard shortcuts <Kbd>?</Kbd>
            </button>
          </section>
        </Sheet>
      )}

      {showShortcuts && <ShortcutsDialog onClose={() => setShowShortcuts(false)} />}

      {confirmLeave && <LeaveDialog onLeave={onExit} onStay={() => setConfirmLeave(false)} />}

      {codePrompt && (
        <AccessCodeDialog
          rejected={codePrompt.rejected}
          onClose={() => setCodePrompt(null)}
          onSubmit={(code) => {
            saveAccessCode(code);
            setCodePrompt(null);
            toggleMic();
          }}
        />
      )}
    </div>
  );
}
