import { loadJson, saveJson } from '../storage';

const KEY = 'teleprompter.audioQuality.v1';

export type AudioQuality = 'saver' | 'best';

/** Per-device choice: compressed audio, or uncompressed for fewer wrong words. */
export function loadAudioQuality(): AudioQuality {
  return loadJson<AudioQuality>(KEY) === 'best' ? 'best' : 'saver';
}

export function saveAudioQuality(quality: AudioQuality): void {
  saveJson(KEY, quality);
}
