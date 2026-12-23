/** Spellings of the same sound, applied in order. Capitals stand for sounds, not letters. */
const RULES: Array<[RegExp, string]> = [
  [/^[kgp]n/, 'n'],
  [/^wr/, 'r'],
  [/^ps/, 's'],
  [/mb$/, 'm'],
  [/gh(?=t)/g, ''],
  [/ph/g, 'f'],
  [/che$|sh/g, 'S'],
  [/t?ch/g, 'C'],
  [/th/g, 'T'],
  [/dg(?=[eiy])|g(?=[eiy])/g, 'j'],
  [/c(?=[eiy])/g, 's'],
  [/[cq]/g, 'k'],
  [/x/g, 'ks'],
  [/z/g, 's'],
  [/^[aeiou]/, 'A'],
  [/[aeiouwhy]/g, ''],
  [/(.)\1+/g, '$1'],
];

/**
 * The consonant sounds of an English word, so words that sound alike compare equal: "cache" and
 * "cash", "cyn" and "sin". Rough on purpose: a match also needs its neighbours to match.
 */
export function soundKey(word: string): string {
  return RULES.reduce((w, [pattern, sound]) => w.replace(pattern, sound), word);
}
