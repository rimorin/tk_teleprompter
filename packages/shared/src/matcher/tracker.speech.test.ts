import { describe, expect, it } from 'vitest';
import { createStableWordsNormalizer } from '../stableWords';
import { parseScript } from '../tokenizer';
import { createMatchContext } from './context';
import { initialTrackingState, startTracking, update } from './tracker';

/**
 * How people say what a script writes, and what recognizers print for it: each sentence sits
 * between two plain ones and is fed word by word through the stable-words rule.
 */
const BEFORE =
  'Good morning everyone and thank you for coming out today to hear about our plans for the coming season.';
const AFTER =
  'Now let me walk you through the three changes our customers asked for most often over the summer.';

const CASES: Array<[string, string, string[]]> = [
  [
    'money',
    'It costs $5 a month for every seat.',
    ['it costs five dollars a month for every seat', 'it costs $5 a month for every seat'],
  ],
  [
    'percent',
    'Revenue grew 25% over the year.',
    ['revenue grew twenty five percent over the year', 'revenue grew 25% over the year'],
  ],
  [
    'clock time',
    'We meet again at 3:30 pm on Friday.',
    ['we meet again at three thirty pm on friday', 'we meet again at 3:30 PM on friday'],
  ],
  [
    'title and year',
    'Dr. Smith joined the team in 2019 as our lead.',
    [
      'doctor smith joined the team in twenty nineteen as our lead',
      'Dr. Smith joined the team in 2019 as our lead',
    ],
  ],
  [
    'large number',
    'Over 1,200 people signed up in March alone.',
    [
      'over twelve hundred people signed up in march alone',
      'over one thousand two hundred people signed up in march alone',
      'over 1,200 people signed up in march alone',
    ],
  ],
  [
    'decimal',
    'We raised 3.5 million dollars from investors.',
    [
      'we raised three point five million dollars from investors',
      'we raised three and a half million dollars from investors',
      'we raised $3.5 million from investors',
    ],
  ],
  [
    'year, British',
    'Completion rates climbed to eighty-five percent in 2025.',
    ['completion rates climbed to eighty five percent in two thousand and twenty five'],
  ],
  [
    'large number, British',
    'We hired 105 people across 3,450 square metres of office.',
    [
      'we hired one hundred and five people across three thousand four hundred and fifty square metres of office',
    ],
  ],
  [
    'ordinal',
    'In the 1st quarter we hired twelve engineers.',
    ['in the first quarter we hired twelve engineers', 'in the 1st quarter we hired 12 engineers'],
  ],
  [
    'year range',
    'From 2019 to 2021 the market doubled in size.',
    ['from twenty nineteen to twenty twenty one the market doubled in size'],
  ],
  [
    'contractions said',
    'We are ready and we have tested everything twice.',
    ["we're ready and we've tested everything twice"],
  ],
  [
    'contractions written',
    "We're ready and we've tested everything twice.",
    ['we are ready and we have tested everything twice'],
  ],
  [
    'only contractions',
    "It's what we've got and it's what they'll see.",
    ['it is what we have got and it is what they will see'],
  ],
  [
    'negative contractions',
    "We don't guess and we won't ship what we can't test.",
    [
      'we do not guess and we will not ship what we cannot test',
      'we do not guess and we will not ship what we can not test',
    ],
  ],
  [
    'hyphenated',
    'Please send the follow-up e-mail to the whole group.',
    [
      'please send the followup email to the whole group',
      'please send the follow up email to the whole group',
    ],
  ],
  [
    'abbreviations',
    'The U.S. office and the UK office now share one roadmap.',
    [
      'the US office and the UK office now share one roadmap',
      'the u s office and the u k office now share one roadmap',
    ],
  ],
  [
    'spoken acronym',
    'Our SQL queries now run twice as fast as before.',
    ['our sequel queries now run twice as fast as before'],
  ],
  [
    'misheard name',
    'Our Kubernetes clusters now scale on their own at night.',
    ['our cooper netties clusters now scale on their own at night'],
  ],
  [
    'sound-alikes',
    'Phil cleared the whole cache on the main site.',
    ['fill cleared the hole cash on the mane sight'],
  ],
  [
    'stage directions',
    '[PAUSE] (Look at the audience.) SLIDE 4: Results. These results surprised everyone in the room.',
    ['these results surprised everyone in the room'],
  ],
  [
    'stumble and restart',
    'We decided to build the new version from scratch.',
    ['we decided to uh we decided to build the new version from scratch'],
  ],
  [
    'reordered',
    'Next year we will open two new offices in Europe.',
    ['we will open two new offices in europe next year'],
  ],
  [
    'dropped words',
    'So what we really need to do now is to focus on quality.',
    ['what we need to do is focus on quality'],
  ],
];

describe('tracker: how speakers say the script', () => {
  it.each(CASES.flatMap(([label, written, said]) => said.map((s) => [label, written, s])))(
    '%s: "%s" said as "%s"',
    (_, written, said) => {
      const script = parseScript([BEFORE, written, AFTER].join('\n\n'));
      const ctx = createMatchContext(script);
      const { tokens } = script;
      const last = tokens[tokens.length - 1]!.paragraphId;
      const sentenceEnd = tokens.findIndex((t) => t.paragraphId === last) - 1;
      const normalize = createStableWordsNormalizer(2);
      let state = startTracking(initialTrackingState());
      let sequence = 0;
      let freeze = 0;
      let longestFreeze = 0;
      [BEFORE, said, AFTER].forEach((spoken, utterance) => {
        const words = spoken.split(' ');
        for (let k = 1; k <= words.length; k++) {
          const before = state.confirmedTokenId;
          const segments = normalize({
            utterance,
            ended: k === words.length,
            words: words.slice(0, k).map((text) => ({ text })),
          });
          for (const segment of segments) {
            state = update(ctx, state, { ...segment, sessionId: 's', sequence: sequence++ });
          }
          if (utterance !== 1) continue;
          expect(state.confirmedTokenId ?? -1, 'ran into the next paragraph').toBeLessThanOrEqual(
            sentenceEnd,
          );
          freeze = state.confirmedTokenId === before ? freeze + 1 : 0;
          longestFreeze = Math.max(longestFreeze, freeze);
        }
        if (utterance === 1) expect(state.confirmedTokenId, 'marked by the end').toBe(sentenceEnd);
      });
      // Skipping unspoken stage directions takes five words of evidence, plus the one the engine
      // holds back: the longest wait the speaker should see.
      expect(longestFreeze).toBeLessThanOrEqual(6);
      expect(state.confirmedTokenId).toBe(tokens.length - 1);
    },
  );
});
