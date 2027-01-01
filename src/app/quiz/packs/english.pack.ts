import { Rng } from '../../core/rng';
import {
  Challenge,
  PackOption,
  PackSelection,
  Question,
  QuestionPack,
  SpellQuestion,
  completeSet,
  makeChoice,
  selected,
} from '../question.types';
import {
  buildGuidedSpell,
  hyphenatedSpelling,
  scrambleLetters,
  wordAndSpellingUtterances,
} from '../spell-word';

interface WordEntry {
  word: string;
  emoji: string;
  /** Rough difficulty band, 1 (easiest) to 3. */
  band: number;
}

const WORDS: WordEntry[] = [
  { word: 'cat', emoji: '🐱', band: 1 },
  { word: 'dog', emoji: '🐶', band: 1 },
  { word: 'sun', emoji: '☀️', band: 1 },
  { word: 'hat', emoji: '🎩', band: 1 },
  { word: 'bus', emoji: '🚌', band: 1 },
  { word: 'cup', emoji: '☕', band: 1 },
  { word: 'fish', emoji: '🐟', band: 1 },
  { word: 'frog', emoji: '🐸', band: 1 },
  { word: 'star', emoji: '⭐', band: 1 },
  { word: 'tree', emoji: '🌳', band: 1 },
  { word: 'book', emoji: '📖', band: 2 },
  { word: 'apple', emoji: '🍎', band: 2 },
  { word: 'house', emoji: '🏠', band: 2 },
  { word: 'train', emoji: '🚂', band: 2 },
  { word: 'horse', emoji: '🐴', band: 2 },
  { word: 'cloud', emoji: '☁️', band: 2 },
  { word: 'chair', emoji: '🪑', band: 2 },
  { word: 'bread', emoji: '🍞', band: 2 },
  { word: 'flower', emoji: '🌸', band: 2 },
  { word: 'rocket', emoji: '🚀', band: 3 },
  { word: 'penguin', emoji: '🐧', band: 3 },
  { word: 'rainbow', emoji: '🌈', band: 3 },
  { word: 'elephant', emoji: '🐘', band: 3 },
  { word: 'butterfly', emoji: '🦋', band: 3 },
  { word: 'strawberry', emoji: '🍓', band: 3 },
  { word: 'dinosaur', emoji: '🦕', band: 3 },
  { word: 'umbrella', emoji: '☂️', band: 3 },
];

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/** Common sight words, which are learned by shape rather than sounded out. */
const SIGHT_WORDS = [
  'the', 'and', 'said', 'you', 'they', 'was', 'have', 'like',
  'some', 'come', 'were', 'there', 'little', 'what', 'when', 'because',
];

const RHYME_GROUPS: string[][] = [
  ['cat', 'hat', 'bat', 'mat'],
  ['dog', 'log', 'frog', 'jog'],
  ['sun', 'run', 'fun', 'bun'],
  ['tree', 'bee', 'see', 'free'],
  ['star', 'car', 'jar', 'far'],
  ['cake', 'lake', 'snake', 'rake'],
];

const WORD_SETS_OPTION: PackOption = {
  id: 'wordSets',
  label: 'Word difficulty',
  hint: 'Which words appear in the letter and spelling rounds?',
  defaults: ['1', '2'],
  levels: [1, 2, 3, 4, 5],
  choices: [
    { value: '1', label: 'Short words', emoji: '🐱' },
    { value: '2', label: 'Longer words', emoji: '🏠' },
    { value: '3', label: 'Tricky words', emoji: '🦋' },
  ],
};

/**
 * The sixteen sight words are two challenges rather than one: a sixteen-question
 * round is a long time to hold a perfect score for a seven-year-old, and the
 * badge is meant to be winnable.
 */
const SIGHT_WORD_DECKS = [SIGHT_WORDS.slice(0, 8), SIGHT_WORDS.slice(8)];

const SHORT_WORDS = WORDS.filter((entry) => entry.band === 1);

const ENGLISH_CHALLENGES: Challenge[] = [
  completeSet({
    id: 'english.abc',
    name: 'Starting letters',
    short: 'ABC',
    emoji: '🔤',
    goal: `Find the first letter of all ${SHORT_WORDS.length} words!`,
    requires: { optionId: WORD_SETS_OPTION.id, value: '1' },
    items: SHORT_WORDS,
    ask: startingLetterFor,
  }),
  completeSet({
    id: 'english.pick.1',
    name: 'Pick short letters',
    short: '🧩',
    emoji: '🧩',
    goal: `Finish all ${SHORT_WORDS.length} short words!`,
    requires: { optionId: WORD_SETS_OPTION.id, value: '1' },
    items: SHORT_WORDS,
    ask: pickLettersFor,
  }),
  completeSet({
    id: 'english.build.1',
    name: 'Build short words',
    short: '🧱',
    emoji: '🧱',
    goal: `Build all ${SHORT_WORDS.length} short words!`,
    requires: { optionId: WORD_SETS_OPTION.id, value: '1' },
    items: SHORT_WORDS,
    ask: buildWordFor,
  }),
  ...WORD_SETS_OPTION.choices.map((choice) => {
    const band = Number(choice.value);
    const words = WORDS.filter((entry) => entry.band === band);
    return completeSet({
      id: `english.words.${band}`,
      name: `Spell every ${choice.label.toLowerCase().replace(/ words$/, '')} word`,
      short: choice.emoji ?? choice.label,
      emoji: choice.emoji ?? '📚',
      goal: `Spell all ${words.length} of them!`,
      requires: { optionId: WORD_SETS_OPTION.id, value: choice.value },
      items: words,
      ask: spellWordFor,
    });
  }),
  ...SIGHT_WORD_DECKS.map((words, index) =>
    completeSet({
      id: `english.sight.${index + 1}`,
      name: `Tricky words ${index + 1}`,
      short: `👀${index + 1}`,
      emoji: '👀',
      items: words,
      ask: sightWordFor,
    }),
  ),
  completeSet({
    id: 'english.rhyme',
    name: 'Every rhyming family',
    short: '🎵',
    emoji: '🎵',
    items: RHYME_GROUPS,
    ask: rhymeFor,
  }),
];

export const englishPack: QuestionPack = {
  id: 'english',
  title: 'Word Play',
  emoji: '📚',
  colour: '#e8484f',
  description: 'Alphabet letters, guided word building, spelling and rhymes.',
  levels: [
    { number: 1, name: 'Find the letter' },
    { number: 2, name: 'Missing letter' },
    { number: 3, name: 'Pick the letters' },
    { number: 4, name: 'Build the word' },
    { number: 5, name: 'Spell the word' },
    { number: 6, name: 'Rhyming words' },
    { number: 7, name: 'Tricky words' },
  ],
  options: [WORD_SETS_OPTION],
  challenges: ENGLISH_CHALLENGES,

  generate(level: number, rng: Rng, selection: PackSelection): Question {
    const bands = selected(selection, WORD_SETS_OPTION).map(Number);
    switch (level) {
      case 1:
        return startingLetter(rng, bands);
      case 2:
        return missingLetter(rng, bands);
      case 3:
        return pickLetters(rng, bands);
      case 4:
        return buildWord(rng, bands);
      case 5:
        return spellWord(rng, bands);
      case 6:
        return rhyme(rng);
      default:
        return sightWord(rng);
    }
  },
};

/**
 * The picture for a word, and the words to draw it by.
 *
 * "a" or "an" matters more than it looks: an image model given the bare word
 * "orange" draws a colour swatch as often as a fruit.
 */
function pictureIdFor(entry: WordEntry): string {
  return `word.${entry.word}`;
}

function pictureLabelFor(entry: WordEntry): string {
  const article = /^[aeiou]/.test(entry.word) ? 'an' : 'a';
  return `${article} ${entry.word}`;
}

function wordsInBands(bands: number[]): WordEntry[] {
  const matching = WORDS.filter((entry) => bands.includes(entry.band));
  // Unreachable safety net: with every band switched off these levels are not
  // offered at all. Falling back beats throwing mid-round if that ever slips.
  return matching.length > 0 ? matching : WORDS;
}

function letterPair(letter: string): string {
  return `${letter.toUpperCase()} ${letter.toLowerCase()}`;
}

function startingLetter(rng: Rng, bands: number[]): Question {
  return startingLetterFor(rng, rng.pick(wordsInBands(bands)));
}

/**
 * Alphabet starter: shows the picture, says the word and its starting letter
 * aloud ("Cat. Cat starts with C."), and asks the child to tap that letter
 * shown in both uppercase and lowercase ("C c").
 */
function startingLetterFor(rng: Rng, entry: WordEntry): Question {
  const first = entry.word[0];
  return makeChoice(rng, {
    instruction: 'Which letter does it start with?',
    prompt: entry.emoji,
    emoji: entry.emoji,
    picture: pictureIdFor(entry),
    pictureLabel: pictureLabelFor(entry),
    speech: {
      utterances: [entry.word, `${entry.word} starts with`, first.toUpperCase()],
      label: 'Hear it',
    },
    correct: letterPair(first),
    distractors: rng
      .sample(
        ALPHABET.filter((letter) => letter !== first),
        3,
      )
      .map(letterPair),
    explanation: `"${entry.word}" starts with ${first.toUpperCase()} (${hyphenatedSpelling(entry.word)}).`,
  });
}

function missingLetter(rng: Rng, bands: number[]): Question {
  const entry = rng.pick(wordsInBands(bands));
  const index = rng.int(0, entry.word.length - 1);
  const missing = entry.word[index];
  const masked =
    entry.word.slice(0, index) + '_' + entry.word.slice(index + 1);

  return makeChoice(rng, {
    instruction: 'Which letter is missing?',
    prompt: masked.split('').join(' '),
    emoji: entry.emoji,
    picture: pictureIdFor(entry),
    pictureLabel: pictureLabelFor(entry),
    speech: {
      utterances: wordAndSpellingUtterances(entry.word),
      label: 'Spell it',
    },
    correct: missing,
    distractors: rng.sample(
      ALPHABET.filter((letter) => letter !== missing),
      3,
    ),
    explanation: `The word is "${entry.word}" (${hyphenatedSpelling(entry.word)}).`,
  });
}

function pickLetters(rng: Rng, bands: number[]): SpellQuestion {
  return pickLettersFor(rng, rng.pick(wordsInBands(bands)));
}

/**
 * Guided spelling: says the word and spells it aloud, leaves some letters in
 * place as stepping stones, and asks the child to pick the missing ones from
 * the tile tray.
 */
function pickLettersFor(rng: Rng, entry: WordEntry): SpellQuestion {
  const { slots, tiles } = buildGuidedSpell(rng, entry.word, 2);
  return {
    kind: 'spell',
    instruction: 'Pick the missing letters',
    prompt: entry.emoji,
    emoji: entry.emoji,
    picture: pictureIdFor(entry),
    pictureLabel: pictureLabelFor(entry),
    word: entry.word,
    slots,
    tiles,
    speech: {
      utterances: wordAndSpellingUtterances(entry.word),
      label: 'Spell it',
    },
    explanation: `"${entry.word}" is spelled ${hyphenatedSpelling(entry.word)}.`,
  };
}

function buildWord(rng: Rng, bands: number[]): SpellQuestion {
  return buildWordFor(rng, rng.pick(wordsInBands(bands)));
}

/**
 * Unscramble / rearrange spelling: says the word and how to spell it aloud,
 * then asks the child to tap the shuffled letter tiles into the right order.
 */
function buildWordFor(rng: Rng, entry: WordEntry): SpellQuestion {
  return {
    kind: 'spell',
    instruction: 'Put the letters in order',
    prompt: entry.emoji,
    emoji: entry.emoji,
    picture: pictureIdFor(entry),
    pictureLabel: pictureLabelFor(entry),
    word: entry.word,
    slots: entry.word.split('').map(() => null),
    tiles: scrambleLetters(rng, entry.word),
    speech: {
      utterances: wordAndSpellingUtterances(entry.word),
      label: 'Spell it',
    },
    explanation: `"${entry.word}" is spelled ${hyphenatedSpelling(entry.word)}.`,
  };
}

function spellWord(rng: Rng, bands: number[]): Question {
  return spellWordFor(rng, rng.pick(wordsInBands(bands)));
}

/** Spelling one specific word. Shared with the challenge decks. */
function spellWordFor(rng: Rng, entry: WordEntry): Question {
  return makeChoice(rng, {
    instruction: 'How do you spell it?',
    prompt: entry.emoji,
    emoji: entry.emoji,
    picture: pictureIdFor(entry),
    pictureLabel: pictureLabelFor(entry),
    speech: {
      utterances: [entry.word],
      label: 'Hear it',
    },
    correct: entry.word,
    distractors: misspellings(rng, entry.word),
    explanation: `It is spelled "${entry.word}" (${hyphenatedSpelling(entry.word)}).`,
  });
}

/**
 * Plausible misspellings: swapped neighbours, doubled letters and dropped
 * letters are the errors children actually make, so wrong options look
 * tempting rather than obviously silly.
 */
function misspellings(rng: Rng, word: string): string[] {
  const out = new Set<string>();
  const letters = word.split('');

  if (letters.length > 2) {
    const i = rng.int(0, letters.length - 2);
    const swapped = [...letters];
    [swapped[i], swapped[i + 1]] = [swapped[i + 1], swapped[i]];
    out.add(swapped.join(''));
  }
  const doubleAt = rng.int(0, letters.length - 1);
  out.add(
    word.slice(0, doubleAt) + letters[doubleAt] + word.slice(doubleAt),
  );
  const dropAt = rng.int(1, letters.length - 1);
  out.add(word.slice(0, dropAt) + word.slice(dropAt + 1));

  const vowelSwap = word.replace(/[aeiou]/, (v) =>
    v === 'e' ? 'a' : v === 'a' ? 'e' : v === 'i' ? 'e' : 'a',
  );
  out.add(vowelSwap);

  out.delete(word);
  return rng.shuffle([...out]);
}

function rhyme(rng: Rng): Question {
  return rhymeFor(rng, rng.pick(RHYME_GROUPS));
}

/** A rhyme question drawn from one specific family. */
function rhymeFor(rng: Rng, group: string[]): Question {
  const [target, ...rest] = rng.shuffle(group);
  const answer = rng.pick(rest);
  const others = RHYME_GROUPS.filter((g) => g !== group).flat();

  return makeChoice(rng, {
    instruction: 'Which word rhymes?',
    prompt: target,
    emoji: '🎵',
    speech: {
      utterances: [target],
      label: 'Hear it',
    },
    correct: answer,
    distractors: rng.sample(others, 3),
    explanation: `"${target}" and "${answer}" rhyme.`,
  });
}

function sightWord(rng: Rng): Question {
  return sightWordFor(rng, rng.pick(SIGHT_WORDS));
}

/** "Which one is spelled correctly?" for one specific sight word. */
function sightWordFor(rng: Rng, word: string): Question {
  return makeChoice(rng, {
    instruction: 'Which one is spelled correctly?',
    prompt: '👀',
    emoji: '📖',
    speech: {
      utterances: [word],
      label: 'Hear it',
    },
    correct: word,
    distractors: misspellings(rng, word),
    explanation: `The word is "${word}".`,
  });
}
