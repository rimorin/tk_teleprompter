import { loadJson, saveJson } from './storage';

export type ThemeName = 'graphite' | 'cosmic' | 'ember' | 'aurora' | 'daylight';
/** 'system' follows the device's appearance: Graphite when dark, Daylight when light. */
export type Theme = 'system' | ThemeName;

export const THEMES: Array<{ id: ThemeName; name: string }> = [
  { id: 'graphite', name: 'Graphite' },
  { id: 'cosmic', name: 'Cosmic Night' },
  { id: 'ember', name: 'Ember' },
  { id: 'aurora', name: 'Aurora' },
  { id: 'daylight', name: 'Daylight' },
];
export type Typeface = 'sans' | 'serif';

export type PresenterSettings = {
  fontSizePx: number;
  lineHeight: number;
  theme: Theme;
  /** Vertical position of the reading zone as a fraction of the viewport height. */
  readingZone: number;
  /** Text column width in em. */
  columnWidthEm: number;
  typeface: Typeface;
  mirrored: boolean;
  /** Follow reworded speech with the on-device meaning model. */
  followMeaning: boolean;
};

export const SETTINGS_LIMITS = {
  fontSizePx: { min: 18, max: 120, step: 2 },
  lineHeight: { min: 1.1, max: 2.2, step: 0.1 },
  readingZone: { min: 0.1, max: 0.7, step: 0.05 },
  columnWidthEm: { min: 18, max: 60, step: 2 },
} as const;

export const DEFAULT_SETTINGS: PresenterSettings = {
  fontSizePx: 44,
  lineHeight: 1.5,
  theme: 'system',
  readingZone: 0.33,
  columnWidthEm: 30,
  typeface: 'sans',
  mirrored: false,
  followMeaning: false,
};

/**
 * First-run defaults sized to the device: phones read at arm's length on a small screen with the
 * camera at the top, so text is smaller and the reading line sits higher (closer to the lens). A
 * phone held sideways is still a phone: judged by its shorter side.
 */
export function defaultSettingsFor(
  viewportWidth: number,
  viewportHeight: number,
): PresenterSettings {
  if (Math.min(viewportWidth, viewportHeight) < 600) {
    return { ...DEFAULT_SETTINGS, fontSizePx: 30, readingZone: 0.25 };
  }
  if (viewportWidth < 1024) return { ...DEFAULT_SETTINGS, fontSizePx: 38, readingZone: 0.3 };
  return DEFAULT_SETTINGS;
}

const STORAGE_KEY = 'teleprompter.settings.v1';
const THEME_IDS: Theme[] = ['system', ...THEMES.map((t) => t.id)];
/** Themes saved earlier that no longer exist. */
const LEGACY_THEMES: Record<string, ThemeName> = {
  dark: 'graphite',
  light: 'daylight',
  mono: 'graphite',
};
const TYPEFACES: Typeface[] = ['sans', 'serif'];

function clamp(n: unknown, { min, max }: { min: number; max: number }, fallback: number) {
  return typeof n === 'number' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function sanitizeSettings(
  value: Partial<PresenterSettings> | undefined,
  defaults: PresenterSettings = DEFAULT_SETTINGS,
): PresenterSettings {
  const v = value ?? {};
  return {
    fontSizePx: clamp(v.fontSizePx, SETTINGS_LIMITS.fontSizePx, defaults.fontSizePx),
    lineHeight: clamp(v.lineHeight, SETTINGS_LIMITS.lineHeight, defaults.lineHeight),
    readingZone: clamp(v.readingZone, SETTINGS_LIMITS.readingZone, defaults.readingZone),
    columnWidthEm: clamp(v.columnWidthEm, SETTINGS_LIMITS.columnWidthEm, defaults.columnWidthEm),
    theme: THEME_IDS.includes(v.theme as Theme)
      ? (v.theme as Theme)
      : (LEGACY_THEMES[v.theme as string] ?? defaults.theme),
    typeface: TYPEFACES.includes(v.typeface as Typeface)
      ? (v.typeface as Typeface)
      : defaults.typeface,
    mirrored: typeof v.mirrored === 'boolean' ? v.mirrored : defaults.mirrored,
    followMeaning: typeof v.followMeaning === 'boolean' ? v.followMeaning : defaults.followMeaning,
  };
}

export function loadSettings(): PresenterSettings {
  return sanitizeSettings(
    loadJson<Partial<PresenterSettings>>(STORAGE_KEY),
    defaultSettingsFor(window.innerWidth, window.innerHeight),
  );
}

export function saveSettings(settings: PresenterSettings): void {
  saveJson(STORAGE_KEY, settings);
}
