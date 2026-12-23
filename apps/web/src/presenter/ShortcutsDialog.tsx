import { X } from 'lucide-react';
import { Kbd } from '../ui/controls';
import { Modal } from '../ui/Modal';

const SHORTCUTS: Array<[keys: string[], action: string]> = [
  [['M'], 'Start / stop microphone'],
  [['Space'], 'Pause / resume following'],
  [['↑', '↓', 'PgUp', 'PgDn'], 'Previous / next paragraph or point'],
  [['Home'], 'Back to the start'],
  [['+', '−'], 'Larger / smaller text'],
  [['F'], 'Fullscreen'],
  [['D'], 'Diagnostics panel'],
  [['?'], 'Show this list'],
];

export function ShortcutsDialog({ onClose }: { onClose: () => void }) {
  return (
    <Modal className="overlay" label="Keyboard shortcuts" onClose={onClose}>
      <div className="dialog">
        <div className="dialog-head">
          <h2>Keyboard shortcuts</h2>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close">
            <X size={18} aria-hidden />
          </button>
        </div>
        <p className="muted small">Pause, then tap any word or paragraph to jump there.</p>
        <dl className="shortcuts">
          {SHORTCUTS.map(([keys, action]) => (
            <div key={action} className="shortcut">
              <dt>
                {keys.map((k) => (
                  <Kbd key={k}>{k}</Kbd>
                ))}
              </dt>
              <dd>{action}</dd>
            </div>
          ))}
        </dl>
      </div>
    </Modal>
  );
}
