const IRREGULAR: Record<string, string> = {
  "won't": 'will not',
  "can't": 'can not',
  cannot: 'can not',
  "let's": 'let us',
};
const ENDINGS: Array<[RegExp, string[]]> = [
  [/n't$/, ['not']],
  [/'ll$/, ['will']],
  [/'re$/, ['are']],
  [/'ve$/, ['have']],
  [/'m$/, ['am']],
  [/'d$/, ['would', 'had']],
  // Only after these words: elsewhere 's is usually possessive ("the team's plan").
  [/(?<=^(?:he|she|it|that|there|here|what|who|where|how))'s$/, ['is', 'has']],
];

/**
 * Full readings of a normalized contraction, likeliest first ("it's" -> "it is", "it has"), or []
 * if it isn't one. Recognizers write either form, whichever the script uses.
 */
export function contractionForms(word: string): string[] {
  if (Object.hasOwn(IRREGULAR, word)) return [IRREGULAR[word]!];
  for (const [ending, readings] of ENDINGS) {
    const stem = word.replace(ending, '');
    if (stem && stem !== word) return readings.map((r) => `${stem} ${r}`);
  }
  return [];
}
