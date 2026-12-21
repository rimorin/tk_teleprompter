import type { SimAction, SimOptions } from '../sim/simulator';
import type { ParsedScript } from '../types';
import { TALK_SCRIPT } from './scripts';

/** Token id of the first token starting the phrase. */
function find(script: ParsedScript, phrase: string): number {
  const words = phrase.toLowerCase().split(' ');
  for (let i = 0; i < script.tokens.length; i++) {
    if (words.every((w, k) => script.tokens[i + k]?.normalized === w)) return i;
  }
  throw new Error(`phrase not found: ${phrase}`);
}

const noisy: SimOptions = { substitutionRate: 0.08, fillerRate: 0.08, interimRevisionRate: 0.3 };

/** Simulated readings of TALK_SCRIPT or LIST_SCRIPT, by name: the full-script tracking baseline. */
export function baselineScenarios(script: ParsedScript): Record<string, SimOptions> {
  const at = (phrase: string) => find(script, phrase);
  const actions = (a: SimAction[]): SimOptions => ({ actions: a });
  const common: Record<string, SimOptions> = {
    'exact read': {},
    'noisy read, seed 1': { ...noisy, seed: 1 },
    'noisy read, seed 2': { ...noisy, seed: 2 },
    'noisy read, seed 3': { ...noisy, seed: 3 },
  };
  if (script.source === TALK_SCRIPT) {
    return {
      ...common,
      'skips a paragraph': actions([
        { type: 'skip', atTokenId: at('the new importer'), toTokenId: at('we also removed') },
      ]),
      'ad-lib then resumes': actions([
        {
          type: 'adlib',
          atTokenId: at('last spring we'),
          text: 'you know honestly when we started none of us really believed we would get here',
        },
      ]),
      're-reads a sentence': actions([
        { type: 'repeat', atTokenId: at('we also removed'), fromTokenId: at('the new importer') },
      ]),
      'long pause': actions([{ type: 'pause', atTokenId: at('there are risks'), ms: 8000 }]),
    };
  }
  return {
    ...common,
    'skips a list item': actions([
      { type: 'skip', atTokenId: at('second the importer'), toTokenId: at('third we removed') },
    ]),
    'ad-lib between list items': actions([
      {
        type: 'adlib',
        atTokenId: at('2 measure whether'),
        text: 'and I should say this part is still a bit of an open question for us',
      },
    ]),
  };
}
