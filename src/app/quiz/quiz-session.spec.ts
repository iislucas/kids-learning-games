import { Rng } from '../core/rng';
import { QUESTION_PACKS, findPack } from './pack-registry';
import { QuizSession } from './quiz-session';
import {
  choiceKind,
  clockKind,
  correctAnswer,
  isCorrect,
  questionKey,
  questionProblems,
  spellKind,
} from './game-kinds';
import {
  ChoiceAnswer,
  ChoiceQuestion,
  ClockQuestion,
  PackSelection,
  Question,
  QuestionPack,
  SpellQuestion,
  availableLevels,
  defaultSelection,
  isLevelAvailable,
  resolveSelection,
  selected,
} from './question.types';

/** A pack whose answer is always index 0, so tests can steer outcomes. */
const stubPack: QuestionPack = {
  id: 'stub',
  title: 'Stub',
  emoji: '🧪',
  colour: '#000',
  description: '',
  levels: [{ number: 1, name: 'One' }],
  generate: (): Question => ({
    kind: 'choice',
    prompt: '1 + 1',
    choices: ['2', '3', '4', '5'],
    correctIndex: 0,
  }),
};

/** Tapping the answer button at `index`. */
function pick(index: number): ChoiceAnswer {
  return { kind: 'choice', index };
}

function answerAll(session: QuizSession, choice: number, times: number): void {
  for (let i = 0; i < times; i++) {
    session.answer(pick(choice));
    session.advance();
  }
}

/** Answers wrongly, clears the retry, then answers correctly. */
function answerWrongThenRight(session: QuizSession): void {
  session.answer(pick(1));
  session.advance(); // back to the same question
  session.answer(pick(0));
  session.advance(); // on to the next
}

describe('QuizSession', () => {
  it('starts on the first question in the asking phase', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    const snapshot = session.snapshot();
    expect(snapshot.phase).toBe('asking');
    expect(snapshot.questionNumber).toBe(1);
    expect(snapshot.totalQuestions).toBe(10);
    expect(snapshot.streak).toBe(0);
  });

  it('builds a streak on consecutive correct answers', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    expect(session.answer(pick(0))).toMatchObject({ wasCorrect: true, streak: 1 });
    session.advance();
    expect(session.answer(pick(0))).toMatchObject({ wasCorrect: true, streak: 2 });
    session.advance();
    expect(session.answer(pick(0))).toMatchObject({ wasCorrect: true, streak: 3 });
  });

  it('resets the streak on a wrong answer', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    session.answer(pick(0));
    session.advance();
    session.answer(pick(0));
    session.advance();
    expect(session.answer(pick(1))).toMatchObject({ wasCorrect: false, streak: 0 });
    expect(session.snapshot().correctCount).toBe(2);
  });

  it('ignores extra taps while the answer is being revealed', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    expect(session.answer(pick(0))).not.toBeNull();
    // A child mashing the buttons must not rack up a streak of 5.
    expect(session.answer(pick(0))).toBeNull();
    expect(session.answer(pick(1))).toBeNull();
    expect(session.streak).toBe(1);
    expect(session.answers).toHaveLength(1);
  });

  // ── retry after a wrong answer ──

  it('returns to the same question after a wrong answer', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    const asked = session.snapshot().question;

    session.answer(pick(1));
    const revealing = session.snapshot();
    expect(revealing.phase).toBe('revealing');
    expect(revealing.awaitingRetry).toBe(true);
    expect(revealing.answer).toEqual(pick(1));

    session.advance();
    const retry = session.snapshot();
    expect(retry.phase).toBe('asking');
    expect(retry.question).toBe(asked);
    // Still question 1 — a wrong answer does not consume a question.
    expect(retry.questionNumber).toBe(1);
    // Buttons reset to neutral so she can choose again.
    expect(retry.answer).toBeNull();
  });

  it('moves on once the retry is answered correctly', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    session.answer(pick(1));
    session.advance();

    const result = session.answer(pick(0));
    expect(result).toMatchObject({ wasCorrect: true, isFirstAttempt: false });
    expect(session.snapshot().awaitingRetry).toBe(false);

    session.advance();
    expect(session.snapshot().questionNumber).toBe(2);
  });

  it('awards nothing for a corrected answer', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    answerWrongThenRight(session);

    // Getting there on the second go must not pay the same as knowing it.
    expect(session.correctCount).toBe(0);
    expect(session.streak).toBe(0);
    expect(session.answers).toHaveLength(1);
    expect(session.answers[0].wasCorrect).toBe(false);
  });

  it('does not re-break a streak on repeated retries', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    answerAll(session, 0, 3);
    expect(session.streak).toBe(3);

    session.answer(pick(1)); // wrong: streak gone
    expect(session.streak).toBe(0);
    session.advance();
    session.answer(pick(2)); // wrong again on the retry
    expect(session.snapshot().attempts).toBe(2);
    session.advance();
    session.answer(pick(0)); // finally right
    session.advance();

    // Only the first attempt was recorded.
    expect(session.answers).toHaveLength(4);
    expect(session.correctCount).toBe(3);
  });

  it('keeps retrying until the answer is right', () => {
    const session = new QuizSession(stubPack, 1, 5, 1);
    for (let i = 0; i < 4; i++) {
      session.answer(pick(1));
      expect(session.snapshot().awaitingRetry).toBe(true);
      session.advance();
      expect(session.snapshot().questionNumber).toBe(1);
    }
    session.answer(pick(0));
    session.advance();
    expect(session.snapshot().questionNumber).toBe(2);
  });

  it('reports isFirstAttempt correctly', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    expect(session.answer(pick(1))?.isFirstAttempt).toBe(true);
    session.advance();
    expect(session.answer(pick(1))?.isFirstAttempt).toBe(false);
  });

  it('resets the attempt count on the next question', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    answerWrongThenRight(session);
    expect(session.snapshot().attempts).toBe(0);
  });

  it('only advances from the revealing phase', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    session.advance(); // no-op: still asking
    expect(session.snapshot().questionNumber).toBe(1);
    session.answer(pick(0));
    session.advance();
    expect(session.snapshot().questionNumber).toBe(2);
  });

  it('finishes after the configured number of questions', () => {
    const session = new QuizSession(stubPack, 1, 5, 1);
    answerAll(session, 0, 5);
    expect(session.isFinished).toBe(true);
    expect(session.snapshot().phase).toBe('finished');
    expect(session.progress).toBe(1);
    expect(session.answers).toHaveLength(5);
  });

  it('refuses further answers once finished', () => {
    const session = new QuizSession(stubPack, 1, 3, 1);
    answerAll(session, 0, 3);
    expect(session.answer(pick(0))).toBeNull();
    expect(session.answers).toHaveLength(3);
  });

  it('awards a level up at 90% or better', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    answerAll(session, 0, 9);
    answerWrongThenRight(session); // missed one => 9/10
    expect(session.correctCount).toBe(9);
    expect(session.earnedLevelUp).toBe(true);
  });

  it('withholds a level up below the threshold', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    answerAll(session, 0, 8);
    answerWrongThenRight(session);
    answerWrongThenRight(session);
    expect(session.correctCount).toBe(8);
    expect(session.isFinished).toBe(true);
    expect(session.earnedLevelUp).toBe(false);
  });

  it('does not end the round until the last question is answered right', () => {
    const session = new QuizSession(stubPack, 1, 3, 1);
    answerAll(session, 0, 2);
    session.answer(pick(1)); // wrong on the final question
    session.advance();
    expect(session.isFinished).toBe(false);
    expect(session.snapshot().questionNumber).toBe(3);

    session.answer(pick(0));
    session.advance();
    expect(session.isFinished).toBe(true);
  });

  it('reports no level up mid-round even at a perfect score', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);
    answerAll(session, 0, 5);
    expect(session.earnedLevelUp).toBe(false);
  });

  it('is deterministic for a given seed', () => {
    const a = new QuizSession(findPack('maths')!, 2, 5, 12345);
    const b = new QuizSession(findPack('maths')!, 2, 5, 12345);
    expect(a.snapshot().question).toEqual(b.snapshot().question);
  });

  it('awards a level up even when wrong answers were corrected', () => {
    // Score is judged on first attempts, so one genuine miss out of ten still
    // clears the bar regardless of how many retries it took to fix.
    const session = new QuizSession(stubPack, 1, 10, 1);
    answerAll(session, 0, 9);
    answerWrongThenRight(session);
    expect(session.correctCount).toBe(9);
    expect(session.earnedLevelUp).toBe(true);
  });

  // ── find-it mode (revealOnWrong: false) ──

  it('stays in asking phase on a wrong choice in find-it mode and tracks tried wrongs', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);

    const first = session.answer(pick(1), { revealOnWrong: false });
    expect(first).toEqual({ wasCorrect: false, streak: 0, isFirstAttempt: true });

    const afterMiss = session.snapshot();
    expect(afterMiss.phase).toBe('asking');
    expect(afterMiss.awaitingRetry).toBe(false);
    expect(afterMiss.attempts).toBe(1);
    expect(afterMiss.wrongAnswers).toEqual([pick(1)]);
    expect(afterMiss.hintUsed).toBe(false);
    expect(afterMiss.retryState).toBe('missed');
    expect(afterMiss.questionNumber).toBe(1);

    // Tapping the same already-eliminated choice again is ignored.
    expect(session.answer(pick(1), { revealOnWrong: false })).toBeNull();
    expect(session.snapshot().attempts).toBe(1);

    // Trying a different wrong choice stays in asking and adds it to wrongAnswers.
    const second = session.answer(pick(2), { revealOnWrong: false });
    expect(second).toEqual({ wasCorrect: false, streak: 0, isFirstAttempt: false });
    expect(session.snapshot().wrongAnswers).toEqual([pick(1), pick(2)]);
    expect(session.snapshot().phase).toBe('asking');

    // Picking the right choice immediately moves to revealing and then next question.
    const third = session.answer(pick(0), { revealOnWrong: false });
    expect(third).toEqual({ wasCorrect: true, streak: 0, isFirstAttempt: false });
    expect(session.snapshot().phase).toBe('revealing');
    expect(session.snapshot().awaitingRetry).toBe(false);
    expect(session.snapshot().hintUsed).toBe(false);

    // First-attempt scoring still recorded the miss.
    expect(session.correctCount).toBe(0);
    expect(session.answers).toHaveLength(1);
    expect(session.answers[0].wasCorrect).toBe(false);

    session.advance();
    const next = session.snapshot();
    expect(next.questionNumber).toBe(2);
    expect(next.wrongAnswers).toEqual([]);
    expect(next.retryState).toBeNull();
    expect(next.attempts).toBe(0);
  });

  it('opens the teaching reveal on request via revealHint() only after a mistake', () => {
    const session = new QuizSession(stubPack, 1, 10, 1);

    // Cannot ask for a hint before trying.
    expect(session.revealHint()).toBe(false);

    session.answer(pick(1), { revealOnWrong: false });
    expect(session.revealHint()).toBe(true);

    const revealing = session.snapshot();
    expect(revealing.phase).toBe('revealing');
    expect(revealing.awaitingRetry).toBe(true);
    expect(revealing.showingRequestedHint).toBe(true);
    expect(revealing.hintUsed).toBe(true);
    expect(revealing.answer).toEqual(pick(1));

    // Leaving the hint returns to asking on the same question with wrong choices kept.
    session.advance();
    const back = session.snapshot();
    expect(back.phase).toBe('asking');
    expect(back.questionNumber).toBe(1);
    expect(back.retryState).toBe('hinted');
    expect(back.hintUsed).toBe(true);
    expect(back.wrongAnswers).toEqual([pick(1)]);

    // Answering right now advances and clears hintUsed for the next question.
    session.answer(pick(0), { revealOnWrong: false });
    expect(session.snapshot().hintUsed).toBe(true);
    session.advance();
    expect(session.snapshot().questionNumber).toBe(2);
    expect(session.snapshot().hintUsed).toBe(false);
  });

  it('lets a clock question be re-checked in find-it mode even at the same wrong time', () => {
    const clockPack: QuestionPack = {
      ...stubPack,
      id: 'stub-clock',
      generate: (): Question => ({
        kind: 'clock',
        instruction: 'Set the clock to',
        prompt: 'half past 3',
        target: { hours: 3, minutes: 30 },
        start: { hours: 12, minutes: 0 },
        minuteStep: 15,
      }),
    };
    const session = new QuizSession(clockPack, 1, 5, 1);
    const wrong = { kind: 'clock' as const, hours: 3, minutes: 15 };

    expect(session.answer(wrong, { revealOnWrong: false })).toMatchObject({
      wasCorrect: false,
      isFirstAttempt: true,
    });
    expect(session.snapshot().phase).toBe('asking');

    // Re-checking the same time on a clock still gives feedback rather than silently ignoring.
    expect(session.answer(wrong, { revealOnWrong: false })).toMatchObject({
      wasCorrect: false,
      isFirstAttempt: false,
    });
    expect(session.snapshot().attempts).toBe(2);

    // Asking for "Show me" reveals the target against the last wrong time.
    expect(session.revealHint()).toBe(true);
    expect(session.snapshot().phase).toBe('revealing');
    expect(session.snapshot().answer).toEqual(wrong);
  });
});

/**
 * A challenge round: a fixed deck instead of a generator. The retry and
 * first-attempt-only scoring have to behave exactly as they do in a normal
 * round, because that is what makes a perfect score mean anything.
 */
describe('QuizSession with a deck', () => {
  const deck: Question[] = [1, 2, 3, 4, 5].map((n) => ({
    kind: 'choice',
    prompt: `7 x ${n}`,
    choices: [String(7 * n), 'a', 'b', 'c'],
    correctIndex: 0,
  }));

  const deckSession = () => new QuizSession(stubPack, 1, 10, 1, undefined, deck);

  it('takes its length from the deck, not the round default', () => {
    const session = deckSession();
    expect(session.totalQuestions).toBe(5);
    expect(session.snapshot().totalQuestions).toBe(5);
  });

  it('asks every question in the deck exactly once, in order', () => {
    const session = deckSession();
    const asked: string[] = [];
    for (let i = 0; i < 5; i++) {
      asked.push(session.snapshot().question.prompt);
      session.answer(pick(0));
      session.advance();
    }
    expect(asked).toEqual(deck.map((question) => question.prompt));
    expect(session.isFinished).toBe(true);
  });

  it('is perfect only when every answer was right first time', () => {
    const session = deckSession();
    answerAll(session, 0, 5);
    expect(session.isPerfect).toBe(true);
    expect(session.correctCount).toBe(5);
  });

  it('is not perfect when one had to be corrected', () => {
    const session = deckSession();
    answerWrongThenRight(session);
    answerAll(session, 0, 4);
    expect(session.isFinished).toBe(true);
    expect(session.isPerfect).toBe(false);
    expect(session.correctCount).toBe(4);
  });

  it('still puts a wrong question back rather than skipping it', () => {
    const session = deckSession();
    const first = session.snapshot().question.prompt;
    session.answer(pick(1));
    expect(session.snapshot().awaitingRetry).toBe(true);
    session.advance();
    expect(session.snapshot().question.prompt).toBe(first);
  });

  it('is not perfect before the round has finished', () => {
    const session = deckSession();
    answerAll(session, 0, 4);
    expect(session.isPerfect).toBe(false);
  });

  it('ignores an empty deck and generates as usual', () => {
    const session = new QuizSession(stubPack, 1, 10, 1, undefined, []);
    expect(session.totalQuestions).toBe(10);
    expect(session.snapshot().question.prompt).toBe('1 + 1');
  });
});

describe('QuizSession question variety', () => {
  for (const pack of QUESTION_PACKS) {
    it(`never repeats a question back-to-back in ${pack.id}`, () => {
      for (const level of pack.levels) {
        // Long rounds across several seeds: repeats are random, so a short run
        // would pass by luck.
        for (const seed of [1, 7, 99, 12345]) {
          const session = new QuizSession(pack, level.number, 40, seed);
          let previous = questionKey(session.snapshot().question);

          while (!session.isFinished) {
            session.answer(correctAnswer(session.snapshot().question));
            session.advance();
            if (session.isFinished) break;

            const current = questionKey(session.snapshot().question);
            expect(
              current,
              `${pack.id} level ${level.number} seed ${seed} repeated "${current}"`,
            ).not.toBe(previous);
            previous = current;
          }
        }
      }
    });
  }

  it('keeps showing the same question during a retry', () => {
    // The no-repeat rule must not fight the retry rule.
    const session = new QuizSession(findPack('maths')!, 1, 10, 5);
    const asked = session.snapshot().question as ChoiceQuestion;
    const wrong = (asked.correctIndex + 1) % asked.choices.length;

    session.answer(pick(wrong));
    session.advance();
    expect(session.snapshot().question).toBe(asked);
  });
});

describe('game kinds', () => {
  const question: ChoiceQuestion = {
    kind: 'choice',
    prompt: '2 + 2',
    choices: ['3', '4', '5'],
    correctIndex: 1,
  };

  const clockQuestion: ClockQuestion = {
    kind: 'clock',
    instruction: 'Set the clock to',
    prompt: 'half past 3',
    target: { hours: 3, minutes: 30 },
    start: { hours: 12, minutes: 0 },
    minuteStep: 15,
  };

  const spellQuestion: SpellQuestion = {
    kind: 'spell',
    instruction: 'Put the letters in order',
    prompt: '🐱',
    word: 'cat',
    slots: [null, null, null],
    tiles: ['t', 'c', 'a'],
  };

  it('marks a choice by the button picked', () => {
    expect(isCorrect(question, pick(1))).toBe(true);
    expect(isCorrect(question, pick(0))).toBe(false);
    expect(isCorrect(question, { kind: 'clock', hours: 3, minutes: 30 })).toBe(false);
    expect(isCorrect(question, { kind: 'spell', word: 'cat' })).toBe(false);
  });

  it('marks a clock answer by matching hours and minutes', () => {
    expect(isCorrect(clockQuestion, { kind: 'clock', hours: 3, minutes: 30 })).toBe(true);
    expect(isCorrect(clockQuestion, { kind: 'clock', hours: 3, minutes: 15 })).toBe(false);
    expect(isCorrect(clockQuestion, pick(0))).toBe(false);
  });

  it('marks a spell answer case-insensitively against the target word', () => {
    expect(isCorrect(spellQuestion, { kind: 'spell', word: 'cat' })).toBe(true);
    expect(isCorrect(spellQuestion, { kind: 'spell', word: 'CAT' })).toBe(true);
    expect(isCorrect(spellQuestion, { kind: 'spell', word: 'cta' })).toBe(false);
    expect(isCorrect(spellQuestion, pick(0))).toBe(false);
  });

  it('includes the right answer in the key, so a fixed prompt still varies', () => {
    const other: ChoiceQuestion = { ...question, choices: ['3', '5', '4'], correctIndex: 1 };
    expect(questionKey(question)).not.toBe(questionKey(other));
    const otherClock: ClockQuestion = {
      ...clockQuestion,
      target: { hours: 4, minutes: 30 },
    };
    expect(questionKey(clockQuestion)).not.toBe(questionKey(otherClock));
    const otherSpell: SpellQuestion = { ...spellQuestion, word: 'dog', tiles: ['g', 'd', 'o'] };
    expect(questionKey(spellQuestion)).not.toBe(questionKey(otherSpell));
  });

  it('finds what is wrong with a malformed question', () => {
    expect(questionProblems(question)).toEqual([]);
    expect(questionProblems({ ...question, correctIndex: 3 })).toHaveLength(1);
    expect(questionProblems({ ...question, choices: ['4', '4'] })).toHaveLength(1);
    expect(questionProblems({ ...question, prompt: '' })).toContain('an empty prompt');

    expect(questionProblems(clockQuestion)).toEqual([]);
    expect(
      questionProblems({ ...clockQuestion, start: clockQuestion.target }),
    ).toContain('clock starts already set to the target time');
    expect(
      questionProblems({ ...clockQuestion, target: { hours: 3, minutes: 20 } }),
    ).toHaveLength(1);

    expect(questionProblems(spellQuestion)).toEqual([]);
    expect(
      questionProblems({ ...spellQuestion, slots: ['c', 'a', 't'] }),
    ).toContain('spell question has no blank slots to fill');
    expect(
      questionProblems({ ...spellQuestion, tiles: ['x', 'y', 'z'] }),
    ).toContain('tiles cannot build "cat"');
  });

  it('has something to say before every retry', () => {
    expect(choiceKind.retryHint.length).toBeGreaterThan(0);
    expect(clockKind.retryHint.length).toBeGreaterThan(0);
    expect(spellKind.retryHint.length).toBeGreaterThan(0);
  });
});

describe('question packs', () => {
  it('registers six packs with unique ids', () => {
    const ids = QUESTION_PACKS.map((pack) => pack.id);
    expect(ids).toEqual(['counting', 'maths', 'clock', 'english', 'french', 'science']);
    expect(new Set(ids).size).toBe(ids.length);
  });

  for (const pack of QUESTION_PACKS) {
    describe(pack.id, () => {
      it('generates valid questions at every level', () => {
        for (const level of pack.levels) {
          const rng = new Rng(level.number * 977);
          // Many draws per level: the generators are random, so a single
          // sample would not catch an occasional bad question.
          for (let i = 0; i < 200; i++) {
            const question = pack.generate(
              level.number,
              rng,
              defaultSelection(pack),
            );

            // Whatever kind of question it is, its kind's own rules say
            // whether it is well formed — so a new kind is checked here too.
            expect(questionProblems(question), `${pack.id} level ${level.number}`).toEqual(
              [],
            );
          }
        }
      });
    });
  }

  it('never produces a negative answer in maths subtraction', () => {
    const pack = findPack('maths')!;
    const rng = new Rng(4242);
    for (let i = 0; i < 500; i++) {
      const question = pack.generate(3, rng, defaultSelection(pack)) as ChoiceQuestion;
      const answer = Number(question.choices[question.correctIndex]);
      expect(Number.isFinite(answer)).toBe(true);
      expect(answer).toBeGreaterThanOrEqual(0);
    }
  });

  it('shows as many things to count as the right answer, within the level', () => {
    const pack = findPack('counting')!;
    const rng = new Rng(2024);
    for (const [level, max] of [[1, 5], [2, 10], [3, 20]]) {
      const seen = new Set<number>();
      for (let i = 0; i < 300; i++) {
        const question = pack.generate(level, rng, defaultSelection(pack)) as ChoiceQuestion;
        const answer = Number(question.choices[question.correctIndex]);
        expect(question.count?.amount).toBe(answer);
        expect(answer).toBeGreaterThanOrEqual(1);
        expect(answer).toBeLessThanOrEqual(max);
        expect(question.choices.length).toBe(4);
        for (const choice of question.choices) {
          expect(Number(choice)).toBeGreaterThanOrEqual(1);
        }
        seen.add(answer);
      }
      // Every number up to the top of the level turns up.
      expect(seen.size).toBe(max);
    }
  });

  it('offers exactly two options for French le/la', () => {
    const pack = findPack('french')!;
    const rng = new Rng(99);
    for (let i = 0; i < 100; i++) {
      const question = pack.generate(4, rng, defaultSelection(pack)) as ChoiceQuestion;
      expect(question.choices.sort()).toEqual(['la', 'le']);
    }
  });

  it('generates both reading and hand-setting clock questions across English and French', () => {
    const pack = findPack('clock')!;
    const rng = new Rng(2026);
    const kinds = new Set<string>();
    const instructions = new Set<string>();
    for (let i = 0; i < 120; i++) {
      const question = pack.generate(2, rng, defaultSelection(pack));
      kinds.add(question.kind);
      if (question.instruction) instructions.add(question.instruction);
    }
    expect([...kinds].sort()).toEqual(['choice', 'clock']);
    expect(instructions.has('What time is it?')).toBe(true);
    expect(instructions.has('Quelle heure est-il\u00a0?')).toBe(true);
    expect(instructions.has('Set the clock to')).toBe(true);
    expect(instructions.has("Règle l'horloge sur")).toBe(true);
  });

  it('gives Word Play spoken alphabet, guided letter-picking, and unscrambling levels', () => {
    const pack = findPack('english')!;
    const rng = new Rng(101);
    const selection = defaultSelection(pack);

    // Level 1: alphabet starting letter ("C c") with spoken word + starting letter.
    const alpha = pack.generate(1, rng, selection) as ChoiceQuestion;
    expect(alpha.kind).toBe('choice');
    expect(alpha.speech?.utterances.length).toBe(3);
    expect(alpha.choices[alpha.correctIndex]).toMatch(/^[A-Z] [a-z]$/);

    // Level 2: missing letter keeps masked prompt alongside picture and spells it aloud.
    const missing = pack.generate(2, rng, selection) as ChoiceQuestion;
    expect(missing.kind).toBe('choice');
    expect(missing.prompt).toContain('_');
    expect(missing.picture).toBeTruthy();
    expect(missing.speech?.utterances.length).toBeGreaterThan(2);

    // Level 3: guided Pick the letters (some fixed stepping stones + distractors).
    const guided = pack.generate(3, rng, selection) as SpellQuestion;
    expect(guided.kind).toBe('spell');
    expect(guided.slots.some((slot) => slot !== null)).toBe(true);
    expect(guided.slots.some((slot) => slot === null)).toBe(true);
    expect(guided.tiles.length).toBeGreaterThan(
      guided.slots.filter((slot) => slot === null).length,
    );
    expect(guided.speech?.utterances).toEqual([
      guided.word,
      ...guided.word.toUpperCase().split(''),
    ]);

    // Level 4: Build the word (all slots blank, exact letters scrambled).
    const build = pack.generate(4, rng, selection) as SpellQuestion;
    expect(build.kind).toBe('spell');
    expect(build.slots.every((slot) => slot === null)).toBe(true);
    expect(build.tiles.length).toBe(build.word.length);
    expect(build.tiles.join('')).not.toBe(build.word);
    expect(build.speech?.utterances).toEqual([
      build.word,
      ...build.word.toUpperCase().split(''),
    ]);
  });
});

describe('pack options', () => {
  it('gives every option a valid, non-empty default', () => {
    for (const pack of QUESTION_PACKS) {
      for (const option of pack.options ?? []) {
        const values = new Set(option.choices.map((c) => c.value));
        expect(option.defaults.length).toBeGreaterThan(0);
        for (const value of option.defaults) {
          expect(values.has(value), `${pack.id}/${option.id}: ${value}`).toBe(true);
        }
        // Options that name levels must name ones the pack actually has.
        for (const level of option.levels ?? []) {
          expect(pack.levels.some((l) => l.number === level)).toBe(true);
        }
      }
    }
  });

  it('every level is available on the default selection', () => {
    for (const pack of QUESTION_PACKS) {
      const selection = defaultSelection(pack);
      for (const level of pack.levels) {
        expect(
          isLevelAvailable(pack, level.number, selection),
          `${pack.id} level ${level.number}`,
        ).toBe(true);
      }
    }
  });

  it('still generates valid questions with only one value selected', () => {
    // The narrowest possible setting is the one most likely to empty a pool.
    for (const pack of QUESTION_PACKS) {
      for (const option of pack.options ?? []) {
        for (const choice of option.choices) {
          const selection: PackSelection = {
            ...defaultSelection(pack),
            [option.id]: [choice.value],
          };
          const rng = new Rng(31);
          for (const level of pack.levels) {
            for (let i = 0; i < 40; i++) {
              const question = pack.generate(level.number, rng, selection);
              expect(
                questionProblems(question),
                `${pack.id}/${option.id}=${choice.value} level ${level.number}`,
              ).toEqual([]);
            }
          }
        }
      }
    }
  });

  it('restricts maths to the selected times tables', () => {
    const pack = findPack('maths')!;
    const rng = new Rng(7);
    const selection: PackSelection = { ...defaultSelection(pack), tables: ['3'] };

    for (let i = 0; i < 200; i++) {
      const question = pack.generate(5, rng, selection) as ChoiceQuestion;
      const [a] = question.prompt.split(' ');
      expect(a, question.prompt).toBe('3');
      expect(Number(question.choices[question.correctIndex]) % 3).toBe(0);
    }
  });

  it('uses every selected table over enough draws', () => {
    const pack = findPack('maths')!;
    const rng = new Rng(11);
    const selection: PackSelection = {
      ...defaultSelection(pack),
      tables: ['2', '7'],
    };
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      seen.add(pack.generate(5, rng, selection).prompt.split(' ')[0]);
    }
    expect([...seen].sort()).toEqual(['2', '7']);
  });

  it('keeps the mixed maths round to the selected operations', () => {
    const pack = findPack('maths')!;
    const rng = new Rng(3);
    const selection: PackSelection = {
      ...defaultSelection(pack),
      operations: ['multiply'],
    };
    for (let i = 0; i < 100; i++) {
      expect(pack.generate(4, rng, selection).prompt).toContain('×');
    }
  });

  it('restricts the science quiz to the selected topics', () => {
    const pack = findPack('science')!;
    const rng = new Rng(5);
    const selection: PackSelection = { topics: ['space'] };
    const prompts = new Set<string>();
    for (let i = 0; i < 200; i++) {
      prompts.add(pack.generate(1, rng, selection).prompt);
    }
    // Every space prompt, and nothing from the other topics.
    expect(prompts.has('Spider')).toBe(false);
    expect(prompts.has('Your heart')).toBe(false);
    expect(prompts.size).toBeGreaterThan(1);
  });

  it('restricts French vocabulary to the selected topics', () => {
    const pack = findPack('french')!;
    const rng = new Rng(13);
    const selection: PackSelection = { topics: ['colours'] };
    const coloursEn = ['red', 'blue', 'green', 'yellow', 'black', 'purple'];
    const coloursFr = ['rouge', 'bleu', 'vert', 'jaune', 'noir', 'violet'];
    for (let i = 0; i < 100; i++) {
      expect(coloursEn).toContain(pack.generate(1, rng, selection, 'en').prompt);
      expect(coloursFr).toContain(pack.generate(1, rng, selection, 'fr').prompt);
    }
  });

  it('falls back for French le/la when only colours are selected', () => {
    // Colours are adjectives and are excluded from that round, so the
    // selection has to be ignored rather than leaving nothing to ask.
    const pack = findPack('french')!;
    const rng = new Rng(17);
    for (let i = 0; i < 100; i++) {
      const question = pack.generate(4, rng, { topics: ['colours'] }) as ChoiceQuestion;
      expect(question.choices.sort()).toEqual(['la', 'le']);
    }
  });

  it('restricts Telling Time to the chosen activity and language', () => {
    const pack = findPack('clock')!;
    const rng = new Rng(23);
    const setOnlyFr: PackSelection = {
      activities: ['set'],
      formats: ['words'],
      languages: ['fr'],
    };
    for (let i = 0; i < 50; i++) {
      const question = pack.generate(2, rng, setOnlyFr);
      expect(question.kind).toBe('clock');
      expect(question.instruction).toBe("Règle l'horloge sur");
    }
  });
});

describe('resolveSelection', () => {
  const pack = findPack('maths')!;

  it('returns the defaults when nothing is stored', () => {
    expect(resolveSelection(pack, undefined)).toEqual(defaultSelection(pack));
  });

  it('keeps a valid stored selection', () => {
    const stored = { tables: ['3', '4'], operations: ['add'] };
    expect(resolveSelection(pack, stored)).toEqual(stored);
  });

  it('drops values that no longer exist', () => {
    const resolved = resolveSelection(pack, { tables: ['3', '99'] });
    expect(resolved['tables']).toEqual(['3']);
  });

  it('preserves an option that was deliberately emptied', () => {
    // "None of this category" is a real choice and has to survive a reload.
    const resolved = resolveSelection(pack, { tables: [] });
    expect(resolved['tables']).toEqual([]);
  });

  it('fills in options added since it was saved', () => {
    const resolved = resolveSelection(pack, { tables: ['2'] });
    expect(resolved['operations']).toBeDefined();
  });
});

describe('selected', () => {
  const pack = findPack('maths')!;
  const option = pack.options![0];

  it('reads the chosen values', () => {
    expect(selected({ tables: ['5'] }, option)).toEqual(['5']);
  });

  it('falls back to defaults only when the option is absent', () => {
    expect(selected({}, option)).toEqual(option.defaults);
    // An empty option stays empty — that is "none of this", not "unset".
    expect(selected({ tables: [] }, option)).toEqual([]);
  });
});

describe('switching a whole category off', () => {
  it('takes the levels that depend on it out of play', () => {
    const pack = findPack('maths')!;
    const selection: PackSelection = { ...defaultSelection(pack), tables: [] };

    // Times tables is gone; adding and taking away are untouched.
    expect(isLevelAvailable(pack, 5, selection)).toBe(false);
    expect(isLevelAvailable(pack, 1, selection)).toBe(true);
    expect(isLevelAvailable(pack, 3, selection)).toBe(true);
    expect(availableLevels(pack, selection).map((l) => l.number)).toEqual([
      1, 2, 3, 4,
    ]);
  });

  it('drops multiplying from the mixed round when no tables are on', () => {
    const pack = findPack('maths')!;
    const selection: PackSelection = {
      tables: [],
      operations: ['add', 'subtract', 'multiply'],
    };
    const rng = new Rng(21);
    for (let i = 0; i < 200; i++) {
      expect(pack.generate(4, rng, selection).prompt).not.toContain('×');
    }
    expect(isLevelAvailable(pack, 4, selection)).toBe(true);
  });

  it('closes the mixed round when its only operation is impossible', () => {
    // Multiplying is the only thing chosen, but every table is switched off.
    const pack = findPack('maths')!;
    const selection: PackSelection = { tables: [], operations: ['multiply'] };
    expect(isLevelAvailable(pack, 4, selection)).toBe(false);
  });

  it('lets maths drop addition entirely', () => {
    const pack = findPack('maths')!;
    const selection: PackSelection = {
      ...defaultSelection(pack),
      operations: ['subtract', 'multiply'],
    };
    const rng = new Rng(33);
    for (let i = 0; i < 200; i++) {
      expect(pack.generate(4, rng, selection).prompt).not.toContain('+');
    }
  });

  it('closes the French le/la round when only colours are chosen', () => {
    // Colours are adjectives, so that round genuinely cannot be built.
    const pack = findPack('french')!;
    expect(isLevelAvailable(pack, 4, { topics: ['colours'] })).toBe(false);
    expect(isLevelAvailable(pack, 1, { topics: ['colours'] })).toBe(true);
    // Numbers do not use topics at all, so they stay open.
    expect(isLevelAvailable(pack, 3, { topics: [] })).toBe(true);
  });

  it('closes Telling Time when words-and-digital matching has only one format on', () => {
    const pack = findPack('clock')!;
    expect(
      availableLevels(pack, {
        activities: ['match'],
        formats: ['words'],
        languages: ['en'],
      }),
    ).toEqual([]);
    // Keeping "read" on alongside "match" stays playable by dropping "match".
    expect(
      isLevelAvailable(pack, 1, {
        activities: ['read', 'match'],
        formats: ['words'],
        languages: ['en'],
      }),
    ).toBe(true);
  });

  it('can leave a pack with nothing playable at all', () => {
    // Science has one level fed by one option, so emptying it empties the game.
    const pack = findPack('science')!;
    expect(availableLevels(pack, { topics: [] })).toEqual([]);
  });

  it('keeps English rounds that do not use word sets', () => {
    const pack = findPack('english')!;
    const numbers = availableLevels(pack, { wordSets: [] }).map((l) => l.number);
    expect(numbers).toEqual([6, 7]);
  });
});
