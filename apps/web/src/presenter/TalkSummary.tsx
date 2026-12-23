import { useState } from 'react';
import type { ParsedScript } from '@teleprompter/shared';
import { formatElapsed } from './SessionTimer';

type Props = { script: ParsedScript; getElapsed: () => number };

/** Shown once the script is finished: how long the talk took, as it stood at that moment. */
export function TalkSummary({ script, getElapsed }: Props) {
  const [elapsed] = useState(getElapsed);
  if (elapsed === 0) return null; // Read without the microphone.
  const words = script.tokens.filter((t) => t.normalized).length;
  return (
    <p className="talk-summary">
      <strong>{formatElapsed(elapsed)}</strong>
      <span>talk time · {words.toLocaleString()} words</span>
    </p>
  );
}
