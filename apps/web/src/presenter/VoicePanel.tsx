import { useId, useState } from 'react';
import {
  describeProvider,
  loadProviderChoice,
  resolveProvider,
  saveProviderChoice,
} from '../live/asrProvider';
import { loadAudioQuality, saveAudioQuality, type AudioQuality } from '../live/audioQuality';
import { useServerStatus } from '../setup/useServerStatus';

const QUALITIES: Choice<AudioQuality>[] = [
  {
    value: 'saver',
    label: 'Data saver',
    detail: 'Compressed audio. Keeps up on a weak signal.',
  },
  {
    value: 'best',
    label: 'Best quality',
    detail: 'Fewer wrong words, but needs strong Wi-Fi. Uses about 2 MB a minute.',
  },
];

/** Choice of speech service (when the server offers more than one) and of audio quality. */
export function VoicePanel({ micOn }: { micOn: boolean }) {
  const { status, providers } = useServerStatus();
  const [saved, setSaved] = useState(loadProviderChoice);
  const [quality, setQuality] = useState(loadAudioQuality);
  if (status !== 'ready') return null;
  return (
    <section className="panel-body">
      {providers.length > 1 && (
        <>
          <h3 className="panel-title">Voice</h3>
          <Choices
            label="Speech service"
            options={providers.map((p) => ({ value: p.name, ...describeProvider(p.name) }))}
            current={resolveProvider(providers, saved)?.name}
            onChoose={(name) => {
              setSaved(name);
              saveProviderChoice(name);
            }}
          />
        </>
      )}
      <h3 className="panel-title">Audio quality</h3>
      <Choices
        label="Audio quality"
        options={QUALITIES}
        current={quality}
        onChoose={(q) => {
          setQuality(q);
          saveAudioQuality(q);
        }}
      />
      {micOn && <p className="muted small">Applies the next time you start the microphone.</p>}
    </section>
  );
}

type Choice<T extends string> = { value: T; label: string; detail: string; vendor?: string };

function Choices<T extends string>({
  label,
  options,
  current,
  onChoose,
}: {
  label: string;
  options: Choice<T>[];
  current: T | undefined;
  onChoose: (value: T) => void;
}) {
  const name = useId();
  return (
    <div className="choices" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <label key={o.value} className="choice" data-checked={o.value === current || undefined}>
          <input
            type="radio"
            name={name}
            value={o.value}
            checked={o.value === current}
            onChange={() => onChoose(o.value)}
          />
          <span className="choice-text">
            <span className="choice-label">
              {o.label} {o.vendor && <span className="choice-vendor">{o.vendor}</span>}
            </span>
            <small>{o.detail}</small>
          </span>
        </label>
      ))}
    </div>
  );
}
