import { describe, expect, it } from 'vitest';
import { soundKey } from './sound';

describe('soundKey', () => {
  it.each([
    ['cache', 'cash'],
    ['cyn', 'sin'],
    ['their', 'there'],
    ['night', 'knight'],
    ['write', 'right'],
    ['phil', 'fill'],
    ['whole', 'hole'],
    ['principal', 'principle'],
    ['check', 'cheque'],
    ['gene', 'jean'],
  ])('%s sounds like %s', (a, b) => {
    expect(soundKey(a)).toBe(soundKey(b));
  });

  it.each([
    ['cache', 'catch'],
    ['ship', 'chip'],
    ['think', 'sink'],
    ['eight', 'tea'],
  ])('%s does not sound like %s', (a, b) => {
    expect(soundKey(a)).not.toBe(soundKey(b));
  });
});
