import {
  VALID_MINUTE_STEPS,
  formatDigital,
  isValidClockTime,
  sameClockTime,
} from './clock-time';
import { canBuildWordFromTiles } from './spell-word';
import {
  Answer,
  ChoiceAnswer,
  ChoiceQuestion,
  ClockAnswer,
  ClockQuestion,
  Question,
  QuestionKind,
  SpellAnswer,
  SpellQuestion,
} from './question.types';

/**
 * The rules for one kind of question: how to mark an answer, how to tell two
 * questions apart, and what makes one broken.
 *
 * The round (`QuizSession`) and the pack specs only ever go through this, so a
 * new kind of game — setting a clock, typing a number, putting pictures in
 * order — plugs in by adding an entry to `GAME_KINDS` and a component that
 * takes the answer, with no change to how rounds, stars, retries or challenges
 * work.
 *
 * Plain objects, Angular-free, so the rules are tested directly.
 */
export interface GameKind<Q extends Question = Question, A extends Answer = Answer> {
  isCorrect(question: Q, answer: A): boolean;

  /** A right answer for this question, so specs can play through any kind. */
  correctAnswer(question: Q): A;

  /**
   * Identity for "never the same question twice running". It has to include
   * the right answer: some rounds keep a fixed prompt and vary only what is
   * being asked for (the sight-word round always shows "👀").
   */
  key(question: Q): string;

  /** Everything wrong with a question, for the pack spec. Empty when it is fine. */
  problems(question: Q): string[];

  /** Said under the explanation after a wrong answer, before the retry. */
  retryHint: string;

  /** Whether two answers represent the same submission. */
  sameAnswer(a: A, b: A): boolean;

  /**
   * Whether a wrong answer is eliminated and ignored if submitted again in
   * find-it mode (choices are crossed off; clock hands can always be re-checked).
   */
  eliminatesWrong: boolean;
}

export const choiceKind: GameKind<ChoiceQuestion, ChoiceAnswer> = {
  isCorrect: (question, answer) => answer.index === question.correctIndex,

  correctAnswer: (question) => ({ kind: 'choice', index: question.correctIndex }),

  key: (question) =>
    `${question.instruction ?? ''}|${question.prompt}|${
      question.choices[question.correctIndex] ?? ''
    }`,

  problems(question) {
    const problems: string[] = [];
    if (question.choices.length < 2) problems.push('fewer than two choices');
    if (question.correctIndex < 0 || question.correctIndex >= question.choices.length) {
      problems.push(`correctIndex ${question.correctIndex} is out of range`);
    }
    // Duplicates would make it unanswerable or give it two right answers.
    if (new Set(question.choices).size !== question.choices.length) {
      problems.push(`duplicate choices: ${question.choices.join(', ')}`);
    }
    if (question.choices.some((choice) => choice.trim().length === 0)) {
      problems.push('an empty choice');
    }
    if (question.clock && !isValidClockTime(question.clock)) {
      problems.push(
        `invalid prompt clock time: ${question.clock.hours}:${question.clock.minutes}`,
      );
    }
    return problems;
  },

  retryHint: 'The green one is right — try it!',

  sameAnswer: (a, b) => a.index === b.index,

  eliminatesWrong: true,
};

export const clockKind: GameKind<ClockQuestion, ClockAnswer> = {
  isCorrect: (question, answer) =>
    isValidClockTime({ hours: answer.hours, minutes: answer.minutes }) &&
    sameClockTime(question.target, { hours: answer.hours, minutes: answer.minutes }),

  correctAnswer: (question) => ({
    kind: 'clock',
    hours: question.target.hours,
    minutes: question.target.minutes,
  }),

  key: (question) =>
    `clock|${question.instruction ?? ''}|${question.prompt}|${formatDigital(
      question.target,
    )}`,

  problems(question) {
    const problems: string[] = [];
    if (!isValidClockTime(question.target)) {
      problems.push(
        `invalid target time: ${question.target.hours}:${question.target.minutes}`,
      );
    }
    if (!isValidClockTime(question.start)) {
      problems.push(
        `invalid start time: ${question.start.hours}:${question.start.minutes}`,
      );
    }
    if (!VALID_MINUTE_STEPS.includes(question.minuteStep)) {
      problems.push(`unsupported minuteStep: ${question.minuteStep}`);
    } else {
      if (question.target.minutes % question.minuteStep !== 0) {
        problems.push(
          `target minutes (${question.target.minutes}) not reachable with step ${question.minuteStep}`,
        );
      }
      if (question.start.minutes % question.minuteStep !== 0) {
        problems.push(
          `start minutes (${question.start.minutes}) not aligned to step ${question.minuteStep}`,
        );
      }
    }
    if (
      isValidClockTime(question.target) &&
      isValidClockTime(question.start) &&
      sameClockTime(question.target, question.start)
    ) {
      problems.push('clock starts already set to the target time');
    }
    return problems;
  },

  retryHint: 'Move the hands to match the green ones!',

  sameAnswer: (a, b) =>
    sameClockTime(
      { hours: a.hours, minutes: a.minutes },
      { hours: b.hours, minutes: b.minutes },
    ),

  eliminatesWrong: false,
};

export const spellKind: GameKind<SpellQuestion, SpellAnswer> = {
  isCorrect: (question, answer) =>
    answer.word.trim().toLowerCase() === question.word.trim().toLowerCase(),

  correctAnswer: (question) => ({ kind: 'spell', word: question.word }),

  key: (question) =>
    `spell|${question.instruction ?? ''}|${question.word.toLowerCase()}`,

  problems(question) {
    const problems: string[] = [];
    if (question.word.trim().length < 2) {
      problems.push('word must be at least two letters');
    }
    if (question.slots.length !== question.word.length) {
      problems.push(
        `slots length (${question.slots.length}) does not match word length (${question.word.length})`,
      );
    }
    const blankCount = question.slots.filter((slot) => slot === null).length;
    if (blankCount === 0) {
      problems.push('spell question has no blank slots to fill');
    }
    if (question.tiles.length < blankCount) {
      problems.push('fewer tiles than blank slots');
    }
    if (question.tiles.some((tile) => tile.trim().length === 0)) {
      problems.push('an empty letter tile');
    }
    if (
      question.slots.length === question.word.length &&
      !canBuildWordFromTiles(question.word, question.slots, question.tiles)
    ) {
      problems.push(`tiles cannot build "${question.word}"`);
    }
    return problems;
  },

  retryHint: 'Tap the letters in the green order to try again!',

  sameAnswer: (a, b) =>
    a.word.trim().toLowerCase() === b.word.trim().toLowerCase(),

  eliminatesWrong: false,
};

type GameKindMap = {
  [K in QuestionKind]: GameKind<
    Extract<Question, { kind: K }>,
    Extract<Answer, { kind: K }>
  >;
};

export const GAME_KINDS: GameKindMap = {
  choice: choiceKind,
  clock: clockKind,
  spell: spellKind,
};

export function retryHintFor(
  question: Question,
  lang: 'en' | 'fr' = 'en',
): string {
  if (lang === 'fr') {
    switch (question.kind) {
      case 'choice':
        return 'La bonne réponse est en vert — essaie\u00a0!';
      case 'clock':
        return 'Place les aiguilles sur les aiguilles vertes\u00a0!';
      case 'spell':
        return 'Touche les lettres dans le bon ordre vert\u00a0!';
    }
  }
  switch (question.kind) {
    case 'choice':
      return choiceKind.retryHint;
    case 'clock':
      return clockKind.retryHint;
    case 'spell':
      return spellKind.retryHint;
  }
}

export function eliminatesWrong(question: Question): boolean {
  switch (question.kind) {
    case 'choice':
      return choiceKind.eliminatesWrong;
    case 'clock':
      return clockKind.eliminatesWrong;
    case 'spell':
      return spellKind.eliminatesWrong;
  }
}

export function sameAnswer(question: Question, a: Answer, b: Answer): boolean {
  switch (question.kind) {
    case 'choice':
      return a.kind === 'choice' && b.kind === 'choice' && choiceKind.sameAnswer(a, b);
    case 'clock':
      return a.kind === 'clock' && b.kind === 'clock' && clockKind.sameAnswer(a, b);
    case 'spell':
      return a.kind === 'spell' && b.kind === 'spell' && spellKind.sameAnswer(a, b);
  }
}

/** An answer of the wrong kind for the question is simply not right. */
export function isCorrect(question: Question, answer: Answer): boolean {
  switch (question.kind) {
    case 'choice':
      return answer.kind === 'choice' && choiceKind.isCorrect(question, answer);
    case 'clock':
      return answer.kind === 'clock' && clockKind.isCorrect(question, answer);
    case 'spell':
      return answer.kind === 'spell' && spellKind.isCorrect(question, answer);
  }
}

export function correctAnswer(question: Question): Answer {
  switch (question.kind) {
    case 'choice':
      return choiceKind.correctAnswer(question);
    case 'clock':
      return clockKind.correctAnswer(question);
    case 'spell':
      return spellKind.correctAnswer(question);
  }
}

export function questionKey(question: Question): string {
  switch (question.kind) {
    case 'choice':
      return choiceKind.key(question);
    case 'clock':
      return clockKind.key(question);
    case 'spell':
      return spellKind.key(question);
  }
}

/**
 * Everything wrong with a question, of any kind — including the parts every
 * kind shares.
 */
export function questionProblems(question: Question): string[] {
  let problems: string[];
  switch (question.kind) {
    case 'choice':
      problems = choiceKind.problems(question);
      break;
    case 'clock':
      problems = clockKind.problems(question);
      break;
    case 'spell':
      problems = spellKind.problems(question);
      break;
  }
  if (question.prompt.length === 0) problems.unshift('an empty prompt');
  return problems;
}
