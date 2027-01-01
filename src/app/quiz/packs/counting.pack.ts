import { AppLanguage, bcp47For } from '../../core/language';
import { Rng } from '../../core/rng';
import {
  Challenge,
  PackSelection,
  Question,
  QuestionPack,
  completeSet,
  makeChoice,
  numericDistractors,
} from '../question.types';

interface Thing {
  emoji: string;
  one: string;
  many: string;
  oneFr: string;
  manyFr: string;
  /** True when French uses "d'" instead of "de " (starts with a vowel). */
  elideFr?: boolean;
}

/**
 * What there is to count. Everyday things a small child can name, and nothing
 * that looks like the game's own ⭐ rewards.
 */
const THINGS: Thing[] = [
  { emoji: '🌼', one: 'flower', many: 'flowers', oneFr: 'fleur', manyFr: 'fleurs' },
  { emoji: '🌳', one: 'tree', many: 'trees', oneFr: 'arbre', manyFr: 'arbres', elideFr: true },
  { emoji: '🐱', one: 'cat', many: 'cats', oneFr: 'chat', manyFr: 'chats' },
  { emoji: '🐶', one: 'dog', many: 'dogs', oneFr: 'chien', manyFr: 'chiens' },
  { emoji: '🍎', one: 'apple', many: 'apples', oneFr: 'pomme', manyFr: 'pommes' },
  { emoji: '🐟', one: 'fish', many: 'fish', oneFr: 'poisson', manyFr: 'poissons' },
  { emoji: '🦆', one: 'duck', many: 'ducks', oneFr: 'canard', manyFr: 'canards' },
  { emoji: '🦋', one: 'butterfly', many: 'butterflies', oneFr: 'papillon', manyFr: 'papillons' },
  { emoji: '🎈', one: 'balloon', many: 'balloons', oneFr: 'ballon', manyFr: 'ballons' },
  { emoji: '🚗', one: 'car', many: 'cars', oneFr: 'voiture', manyFr: 'voitures' },
  { emoji: '🍓', one: 'strawberry', many: 'strawberries', oneFr: 'fraise', manyFr: 'fraises' },
  { emoji: '🐸', one: 'frog', many: 'frogs', oneFr: 'grenouille', manyFr: 'grenouilles' },
  // Its place on the map is a beach.
  { emoji: '🐚', one: 'shell', many: 'shells', oneFr: 'coquillage', manyFr: 'coquillages' },
  { emoji: '🦀', one: 'crab', many: 'crabs', oneFr: 'crabe', manyFr: 'crabes' },
];

/** The numbers each level counts up to, from 1. */
const LEVEL_MAX: Record<number, number> = { 1: 5, 2: 10, 3: 20 };

/** Every whole number from `from` to `to`. */
function range(from: number, to: number): number[] {
  return Array.from({ length: to - from + 1 }, (_, i) => from + i);
}

/**
 * One challenge per band of five, so each is short enough for a small child to
 * get every one right and the next band is always in sight.
 */
const COUNTING_CHALLENGES: Challenge[] = [1, 6, 11, 16].map((from) => {
  const to = from + 4;
  return completeSet({
    id: `counting.${from}-${to}`,
    name: `Counting ${from} to ${to}`,
    // "11–15" is too long for a signpost; the top of the band says enough.
    short: `…${to}`,
    emoji: '🐚',
    items: range(from, to),
    ask: (rng, amount, lang) => countingQuestion(rng, amount, lang),
  });
});

/**
 * Counting, for younger players: a group of things, and four numbers to pick
 * how many there are.
 *
 * The levels are how far the counting goes. The things themselves are just
 * variety — a cat is not harder to count than a flower — so they are neither a
 * level nor an option.
 */
export const countingPack: QuestionPack = {
  id: 'counting',
  title: 'Counting',
  emoji: '🐚',
  colour: '#f29a2e',
  description: 'How many are there? Count and pick the number.',
  levels: [
    { number: 1, name: 'Up to 5' },
    { number: 2, name: 'Up to 10' },
    { number: 3, name: 'Up to 20' },
  ],
  challenges: COUNTING_CHALLENGES,

  generate(
    level: number,
    rng: Rng,
    _selection: PackSelection,
    lang: AppLanguage = 'en',
  ): Question {
    const max = LEVEL_MAX[level] ?? LEVEL_MAX[1];
    return countingQuestion(rng, rng.int(1, max), lang);
  },
};

/** "How many cats?" / "Combien de chats ?" with that many things to count. */
function countingQuestion(
  rng: Rng,
  amount: number,
  lang: AppLanguage = 'en',
): Question {
  const thing = rng.pick(THINGS);
  const isFr = lang === 'fr';
  const instruction = isFr
    ? `Combien ${thing.elideFr ? "d'" : 'de '}${thing.manyFr}\u00a0?`
    : `How many ${thing.many}?`;
  const explanation = isFr
    ? amount === 1
      ? `Il y a juste 1 ${thing.oneFr}.`
      : `Il y a ${amount} ${thing.manyFr}.`
    : amount === 1
      ? `There is just 1 ${thing.one}.`
      : `There are ${amount} ${thing.many}.`;

  const question = makeChoice(rng, {
    instruction,
    // The things themselves are the question (see `count`); this is only what
    // tells two counts of different things apart.
    prompt: thing.emoji,
    speech: {
      utterances: [instruction],
      lang: bcp47For(lang),
      label: isFr ? 'Écouter' : 'Hear it',
    },
    correct: String(amount),
    // Neighbouring numbers: miscounting by one is the mistake worth catching,
    // and a far-off number could be ruled out without counting at all.
    distractors: numericDistractors(rng, amount, {
      min: 1,
      spread: amount <= 5 ? 2 : 3,
    }),
    // The play screen numbers each thing alongside this, which does the
    // counting out loud better than a long list of numbers would.
    explanation,
  });
  return { ...question, count: { emoji: thing.emoji, amount } };
}
