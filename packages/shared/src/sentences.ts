import type { ParsedScript } from './types';

export type Sentence = { firstTokenId: number; lastTokenId: number; text: string };

const SENTENCE_END = /[.!?…]["'”’)\]]*$/;
/** A shorter sentence ("Why?") says too little on its own, so it joins the one after it. */
const MIN_WORDS = 4;

/** The script as sentences, in order. */
export function findSentences(script: ParsedScript): Sentence[] {
  const sentences: Sentence[] = [];
  let first: number | null = null;
  let words = 0;
  for (const token of script.tokens) {
    first ??= token.id;
    if (token.normalized) words++;
    const ends =
      token.id === script.paragraphs[token.paragraphId]!.lastTokenId ||
      (words >= MIN_WORDS && SENTENCE_END.test(token.displayText));
    if (!ends) continue;
    sentences.push({
      firstTokenId: first,
      lastTokenId: token.id,
      text: script.source.slice(script.tokens[first]!.startOffset, token.endOffset),
    });
    first = null;
    words = 0;
  }
  return sentences;
}
