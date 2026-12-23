import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ClipboardPaste,
  Info,
  Loader2,
  Lock,
  Palette,
  Play,
  RotateCcw,
  ScrollText,
  Share,
  Sparkles,
  Trash2,
  Upload,
  WifiOff,
  X,
} from 'lucide-react';
import {
  useDeferredValue,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
} from 'react';
import { DEFAULT_MATCHER_CONFIG, findOutlineBullets, parseScript } from '@teleprompter/shared';
import { MAX_SCRIPT_CHARS } from '../config';
import { SAMPLE_SCRIPT } from '../sampleScript';
import type { Theme } from '../settings';
import { ACCEPTED_FILE_TYPES, checkScriptLength, ImportError, readScriptFile } from './importFile';
import { loadAccessCode, saveAccessCode } from '../live/accessCode';
import { describeProvider, loadProviderChoice, resolveProvider } from '../live/asrProvider';
import { ReadingDemo } from './ReadingDemo';
import { useServerStatus, type ServerStatus } from './useServerStatus';
import { About } from './About';
import { Sheet } from '../ui/Sheet';
import { ThemePicker } from '../ui/ThemePicker';
import { loadJson, saveJson } from '../storage';

type Props = {
  text: string;
  onTextChange: (text: string) => void;
  onPresent: () => void;
  /** Number of the paragraph the speaker stopped in, or null to start from the beginning. */
  resumeParagraph: number | null;
  onResume: () => void;
  theme: Theme;
  onThemeChange: (theme: Theme) => void;
};

/** Typical presentation pace used for the duration estimate. */
const WORDS_PER_MINUTE = 140;
/** Show the length meter only once a script gets close to the limit. */
const SHOW_LENGTH_FROM = 0.8;

const HOME_TIP_KEY = 'teleprompter.homeScreenTipSeen.v1';

/**
 * iPhone browsers can't go full screen; opened from the home screen, the app runs without the
 * browser's bars. iPads support full screen, so they don't need the tip.
 */
function isIPhoneBrowser(): boolean {
  const standalone =
    (navigator as { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;
  return /iPhone|iPod/.test(navigator.userAgent) && !standalone;
}

/** Developer-only fixes, shown in dev builds so presenters never see them. */
const DEV_HINTS: Partial<Record<ServerStatus, string>> = {
  not_configured: 'Set DEEPGRAM_API_KEY in apps/server/.env.',
  offline: 'Start the server with pnpm dev.',
};

const VOICE_STATUS: Record<ServerStatus, { icon: React.ReactNode; detail: string }> = {
  checking: {
    icon: <Loader2 size={14} className="spin" aria-hidden />,
    detail: 'Checking that voice following is available.',
  },
  ready: {
    icon: <CheckCircle2 size={14} aria-hidden />,
    detail: 'When you present, tap the microphone and start speaking. The script follows you.',
  },
  not_configured: {
    icon: <AlertCircle size={14} aria-hidden />,
    detail:
      'Voice following is not set up on this server. You can still present and move through the script by hand.',
  },
  offline: {
    icon: <WifiOff size={14} aria-hidden />,
    detail:
      'Can’t reach the server, so voice following is off. You can still present and move through the script by hand.',
  },
};

export function SetupView({
  text,
  onTextChange,
  onPresent,
  resumeParagraph,
  onResume,
  theme,
  onThemeChange,
}: Props) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [importError, setImportError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [aboutOpen, setAboutOpen] = useState(false);
  const [themeOpen, setThemeOpen] = useState(false);
  /** null = automatic: open when the server needs a code and none was saved on this device. */
  const [voiceOpen, setVoiceOpen] = useState<boolean | null>(null);
  /** The script just cleared, offered back until something new is added. */
  const [cleared, setCleared] = useState<string | null>(null);
  const [showHomeTip, setShowHomeTip] = useState(
    () => isIPhoneBrowser() && loadJson<boolean>(HOME_TIP_KEY) !== true,
  );
  const textareaId = useId();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  /** Whether the speaker has clicked or typed in the editor, so Paste knows the cursor counts. */
  const editedRef = useRef(false);
  const canReadClipboard = typeof navigator.clipboard?.readText === 'function';
  const deferredText = useDeferredValue(text);
  const preview = useMemo(() => parseScript(deferredText), [deferredText]);
  const { status: serverStatus, codeRequired, providers } = useServerStatus();
  const [accessCode, setAccessCode] = useState(loadAccessCode);
  const [savedProvider] = useState(loadProviderChoice);
  const provider = resolveProvider(providers, savedProvider)?.name;
  /** Named only when there is a choice (made in the presenter's Settings). */
  const choice = providers.length > 1 && provider ? describeProvider(provider) : null;
  const [initialCode] = useState(accessCode);
  const lengthError = checkScriptLength(text);
  const canPresent = !lengthError && text.trim().length > 0;
  const words = preview.tokens.filter((t) => t.normalized).length;
  const points = useMemo(
    () => findOutlineBullets(preview, DEFAULT_MATCHER_CONFIG.outline.maxBulletWords).length,
    [preview],
  );
  const minutes = words / WORDS_PER_MINUTE;
  const usage = Math.min(1, text.length / MAX_SCRIPT_CHARS);
  const voice = VOICE_STATUS[serverStatus];
  const devHint = import.meta.env.DEV ? DEV_HINTS[serverStatus] : undefined;
  const empty = text.length === 0;
  // Anything new in the editor replaces what Undo would bring back.
  if (cleared !== null && !empty) setCleared(null);
  const openFilePicker = () => fileInputRef.current?.click();
  const needsCode = codeRequired && !accessCode.trim();
  const showVoice = voiceOpen ?? (codeRequired && !initialCode);
  const chipLabel = needsCode
    ? 'Access code needed'
    : serverStatus === 'ready'
      ? 'Voice ready'
      : serverStatus === 'checking'
        ? 'Checking voice…'
        : 'Voice unavailable';
  const chipChoice = !needsCode && serverStatus === 'ready' ? choice?.label : undefined;

  async function importFile(file: File | undefined) {
    if (!file) return;
    setImportError(null);
    setImporting(true);
    try {
      onTextChange(await readScriptFile(file));
    } catch (err) {
      setImportError(err instanceof ImportError ? err.message : 'Could not read this file.');
    } finally {
      setImporting(false);
    }
  }

  /**
   * Paste like the keyboard shortcut would: fill an empty script, insert at the cursor (or over
   * the selection) once the editor has been used, otherwise add it at the end as a new paragraph.
   */
  async function pasteFromClipboard() {
    setImportError(null);
    let clip: string;
    try {
      clip = await navigator.clipboard.readText();
    } catch {
      setImportError(
        'The browser did not allow reading the clipboard. Tap in the box and choose Paste instead.',
      );
      return;
    }
    if (!clip.trim()) {
      setImportError('The clipboard is empty. Copy your script first.');
      return;
    }
    const el = textareaRef.current;
    let next: string;
    let caret: number;
    if (!text) {
      next = clip;
      caret = clip.length;
    } else if (el && editedRef.current) {
      next = text.slice(0, el.selectionStart) + clip + text.slice(el.selectionEnd);
      caret = el.selectionStart + clip.length;
    } else {
      const sep = text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
      next = text + sep + clip;
      caret = next.length;
    }
    onTextChange(next);
    // Put the cursor after the pasted text once React has rendered it.
    requestAnimationFrame(() => {
      el?.focus();
      el?.setSelectionRange(caret, caret);
    });
  }

  function handleFile(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    void importFile(file);
  }

  function handleDrop(e: DragEvent) {
    e.preventDefault();
    setDragging(false);
    void importFile(e.dataTransfer.files[0]);
  }

  return (
    <div className="setup">
      <header className="app-header">
        <div className="brand">
          <span className="brand-mark" aria-hidden>
            <ScrollText size={20} />
          </span>
          <div>
            <h1>Teleprompter</h1>
            <p className="muted small">A script that follows your voice.</p>
          </div>
        </div>
        <div className="header-actions">
          <button
            type="button"
            className="btn ghost about-btn"
            onClick={() => setAboutOpen(true)}
            aria-haspopup="dialog"
            aria-label="About"
          >
            <Info size={16} aria-hidden /> <span className="about-label">About</span>
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => setThemeOpen(true)}
            aria-haspopup="dialog"
            aria-label="Theme"
            title="Theme"
          >
            <Palette size={18} aria-hidden />
          </button>
        </div>
      </header>

      {/* The one main action, once there is a script: top right on larger screens, a bar within
          thumb reach on phones. */}
      {!empty && (
        <div className="start-bar">
          <button
            type="button"
            className="btn primary large"
            onClick={resumeParagraph === null ? onPresent : onResume}
            disabled={!canPresent}
          >
            <Play size={18} aria-hidden fill="currentColor" />{' '}
            {resumeParagraph === null
              ? 'Start presenting'
              : `Resume from paragraph ${resumeParagraph}`}
          </button>
          {resumeParagraph !== null && (
            <button type="button" className="btn ghost restart-btn" onClick={onPresent}>
              Start over
            </button>
          )}
          {!canPresent && !lengthError && (
            <p className="muted small center start-hint">Add a script to start.</p>
          )}
        </div>
      )}

      <main className="doc">
        {showHomeTip && (
          <div className="tip-bar" role="note">
            <Share size={16} aria-hidden />
            <span>
              For full screen, tap <strong>Share</strong>, then <strong>Add to Home Screen</strong>.
            </span>
            <button
              type="button"
              className="icon-btn small"
              onClick={() => {
                setShowHomeTip(false);
                saveJson(HOME_TIP_KEY, true);
              }}
              aria-label="Dismiss tip"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
        )}
        <input
          ref={fileInputRef}
          type="file"
          accept={ACCEPTED_FILE_TYPES}
          onChange={handleFile}
          hidden
          data-testid="file-input"
        />
        {!empty && (
          <>
            <div className="doc-toolbar">
              <div className="card-actions">
                {canReadClipboard && (
                  <button
                    type="button"
                    className="btn ghost"
                    onClick={() => void pasteFromClipboard()}
                  >
                    <ClipboardPaste size={15} aria-hidden /> Paste
                  </button>
                )}
                <button
                  type="button"
                  className="btn ghost"
                  onClick={openFilePicker}
                  disabled={importing}
                >
                  {importing ? (
                    <Loader2 size={15} className="spin" aria-hidden />
                  ) : (
                    <Upload size={15} aria-hidden />
                  )}
                  {importing ? 'Reading…' : 'Upload'}
                </button>
                <button
                  type="button"
                  className="btn ghost"
                  onClick={() => {
                    setCleared(text);
                    onTextChange('');
                  }}
                  aria-label="Clear"
                  title="Clear script"
                >
                  <Trash2 size={15} aria-hidden />
                </button>
              </div>
              <button
                type="button"
                className="voice-chip"
                data-status={needsCode ? 'code' : serverStatus}
                onClick={() => setVoiceOpen(!showVoice)}
                aria-expanded={showVoice}
                aria-controls={`${textareaId}-voice`}
              >
                {voice.icon}
                <span>
                  {chipLabel} {chipChoice && <span className="chip-choice">· {chipChoice}</span>}
                </span>
                <ChevronDown size={14} aria-hidden className="chip-caret" />
              </button>
            </div>

            {showVoice && (
              <section
                id={`${textareaId}-voice`}
                className="voice-details"
                aria-label="Voice following"
              >
                <p>
                  {voice.detail}
                  {devHint && <span className="dev-hint"> Developer: {devHint}</span>}
                </p>
                {serverStatus === 'ready' && choice && (
                  <p className="muted small">
                    Speech service: {choice.label} ({choice.vendor}). Change it in Settings while
                    presenting.
                  </p>
                )}
                {codeRequired && (
                  <label className="field">
                    <span className="small">Access code</span>
                    <input
                      className="text-input"
                      type="password"
                      autoComplete="off"
                      autoCapitalize="off"
                      spellCheck={false}
                      value={accessCode}
                      onChange={(e) => {
                        setAccessCode(e.target.value);
                        saveAccessCode(e.target.value.trim());
                      }}
                      placeholder="Needed for voice following"
                    />
                  </label>
                )}
                <p className="muted small">
                  Your script stays in this browser. Only while the microphone is on, your voice is
                  sent through this app’s server to{' '}
                  {provider ? describeProvider(provider).vendor : 'Deepgram'} to turn it into text.
                  Nothing is recorded or stored.
                </p>
              </section>
            )}
          </>
        )}

        {cleared !== null && (
          <div className="undo-bar" role="status">
            <span>Script cleared.</span>
            <button type="button" className="btn ghost" onClick={() => onTextChange(cleared)}>
              <RotateCcw size={15} aria-hidden /> Undo
            </button>
          </div>
        )}

        <label htmlFor={textareaId} className="sr-only">
          Script
        </label>
        <div
          className="dropzone"
          data-dragging={dragging || undefined}
          data-empty={empty || undefined}
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={handleDrop}
        >
          <textarea
            ref={textareaRef}
            id={textareaId}
            // Only the speaker's own taps and keys count, not the focus Paste gives back.
            onPointerDown={() => (editedRef.current = true)}
            onKeyDown={() => (editedRef.current = true)}
            value={text}
            onChange={(e) => {
              setImportError(null);
              onTextChange(e.target.value);
            }}
            aria-describedby={empty ? `${textareaId}-empty` : undefined}
            spellCheck
          />
          {empty && !dragging && (
            <div className="empty-state" id={`${textareaId}-empty`}>
              <p className="empty-title">Add your talk</p>
              <p className="muted small">
                Paste it, or tap here and type. Leave a blank line between paragraphs.
              </p>
              <div className="empty-actions">
                {canReadClipboard && (
                  <button
                    type="button"
                    className="btn primary large"
                    onClick={() => void pasteFromClipboard()}
                  >
                    <ClipboardPaste size={18} aria-hidden /> Paste
                  </button>
                )}
                <button type="button" className="btn" onClick={openFilePicker} disabled={importing}>
                  {importing ? (
                    <Loader2 size={15} className="spin" aria-hidden />
                  ) : (
                    <Upload size={15} aria-hidden />
                  )}
                  {importing ? 'Reading…' : 'Upload a file'}
                </button>
                <button type="button" className="btn" onClick={() => onTextChange(SAMPLE_SCRIPT)}>
                  <Sparkles size={15} aria-hidden /> Try the sample
                </button>
              </div>
              <ReadingDemo />
              <ol className="how-steps">
                <li>Paste or upload your script</li>
                <li>Tap Start presenting</li>
                <li>Tap the mic and speak. The script follows your voice.</li>
              </ol>
              <p className="muted small doc-private">
                <Lock size={13} aria-hidden /> Your script stays in this browser
              </p>
            </div>
          )}
          {dragging && (
            <div className="drop-hint" aria-hidden>
              <Upload size={28} /> Drop to import
            </div>
          )}
        </div>

        {!empty && (
          <div className="doc-meta">
            <dl className="stats" aria-label="Script statistics">
              <div>
                <dd>{preview.paragraphs.length}</dd>
                <dt>{preview.paragraphs.length === 1 ? 'paragraph' : 'paragraphs'}</dt>
              </div>
              {points > 0 && (
                <div>
                  <dd>{points}</dd>
                  <dt>{points === 1 ? 'point' : 'points'}</dt>
                </div>
              )}
              <div>
                <dd>{words.toLocaleString()}</dd>
                <dt>words</dt>
              </div>
              <div>
                <dd>{words ? (minutes < 1 ? '< 1 min' : `~${Math.round(minutes)} min`) : '–'}</dd>
                <dt>speaking</dt>
              </div>
            </dl>
            <span className="muted small doc-private">
              <Lock size={13} aria-hidden /> Stays in this browser
            </span>
          </div>
        )}
        {points > 0 && (
          <p className="muted small outline-tip">
            Short bullet points are followed point by point, so you can talk around them in your own
            words. Points with names, numbers or specific terms are the easiest to follow.
          </p>
        )}
        {(usage >= SHOW_LENGTH_FROM || lengthError) && (
          <div className="card-foot">
            <div className="meter" aria-hidden>
              <div
                className="meter-fill"
                data-over={lengthError ? true : undefined}
                style={{ width: `${usage * 100}%` }}
              />
            </div>
            <span className={lengthError ? 'error small' : 'muted small'}>
              {text.length.toLocaleString()} / {MAX_SCRIPT_CHARS.toLocaleString()} characters
            </span>
          </div>
        )}
        {(importError || lengthError) && (
          <p className="error small inline-error" role="alert">
            <AlertCircle size={15} aria-hidden /> {importError ?? lengthError}
          </p>
        )}
        <p className="credit">
          Developed by{' '}
          <a href="https://rimorin.com" target="_blank" rel="noopener noreferrer">
            John Eric
          </a>
        </p>
      </main>

      {themeOpen && (
        <Sheet label="Theme" onClose={() => setThemeOpen(false)}>
          <div className="panel-body">
            <ThemePicker value={theme} onChange={onThemeChange} />
          </div>
        </Sheet>
      )}

      {aboutOpen && (
        <Sheet label="About this app" onClose={() => setAboutOpen(false)} wide>
          <About />
        </Sheet>
      )}
    </div>
  );
}
