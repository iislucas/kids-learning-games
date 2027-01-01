import { AppLanguage } from '../core/language';
import { Rng } from '../core/rng';
import { eliminatesWrong, isCorrect, questionKey, sameAnswer } from './game-kinds';
import {
  Answer,
  PackSelection,
  Question,
  QuestionPack,
  defaultSelection,
} from './question.types';

export const QUESTIONS_PER_ROUND = 10;

export type QuizPhase = 'asking' | 'revealing' | 'finished';

export interface AnswerRecord {
  question: Question;
  answer: Answer;
  wasCorrect: boolean;
}

export interface AnswerResult {
  wasCorrect: boolean;
  streak: number;
  /**
   * False when this was a retry of a question already answered wrongly. Only
   * first attempts count towards stars, streaks and the score.
   */
  isFirstAttempt: boolean;
}

export interface AnswerOptions {
  /**
   * When true (default), a wrong answer enters the teaching reveal showing the
   * right answer before retrying. When false (find-it mode), the session stays
   * in the `asking` phase so she can keep looking right away.
   */
  revealOnWrong?: boolean;
}

export interface QuizSnapshot {
  phase: QuizPhase;
  question: Question;
  questionNumber: number;
  totalQuestions: number;
  streak: number;
  correctCount: number;
  /** The answer being revealed, or null while asking. */
  answer: Answer | null;
  /** Revealing a wrong answer — advancing returns to the same question. */
  awaitingRetry: boolean;
  /** How many times the current question has been answered. */
  attempts: number;
  /** Wrong answers already tried on the current question (in find-it mode). */
  wrongAnswers: readonly Answer[];
  /** True once a teaching reveal (auto or via "Show me") was shown for this question. */
  hintUsed: boolean;
  /** True while the current reveal was opened via `revealHint()` ("Show me"). */
  showingRequestedHint: boolean;
  /**
   * Context while in `asking` after at least one wrong attempt:
   * - `'missed'`: she just tried a wrong answer in find-it mode ("Ooh, not quite!")
   * - `'hinted'`: she just returned from a teaching reveal ("Have another go!")
   */
  retryState: 'missed' | 'hinted' | null;
}

/** How many times to re-draw before accepting a repeat of the last question. */
const MAX_REDRAWS = 12;

/**
 * The rules of a round, with no Angular and no side effects, so the awkward
 * parts — streak accounting, when an answer is allowed, when the round ends —
 * are testable directly. It works on any kind of question: marking an answer
 * and telling questions apart are left to `game-kinds.ts`.
 *
 * A round is a fixed number of questions rather than open-ended: a clear finish
 * line gives a natural stopping point and something to celebrate, which is
 * better for a seven-year-old than a session that just trails off.
 *
 * A wrong answer does not skip ahead. In helper mode the correct choice is
 * shown, then the same question comes back to be answered properly; in find-it
 * mode the tried wrong choice is dimmed and she keeps looking right away (with
 * `revealHint()` available if she asks for help). Retries earn nothing, so a
 * wrong answer still costs the streak.
 */
export class QuizSession {
  private readonly rng: Rng;
  private questionIndex = 0;
  private current: Question;
  private phase: QuizPhase = 'asking';
  private given: Answer | null = null;
  private awaitingRetry = false;
  private attempts = 0;
  private wrongAnswers: Answer[] = [];
  private hintUsed = false;
  private showingRequestedHint = false;
  private retryState: 'missed' | 'hinted' | null = null;
  /** Identity of the previous question, to avoid drawing it twice running. */
  private lastKey: string | null = null;

  readonly answers: AnswerRecord[] = [];
  streak = 0;
  correctCount = 0;

  private readonly selection: PackSelection;
  private readonly lang: AppLanguage | undefined;

  readonly totalQuestions: number;

  /**
   * A fixed set of questions to ask, one each, instead of generating them.
   * See `Challenge`: this is what lets a round mean "the whole 7× table" rather
   * than "ten multiplication questions".
   */
  private readonly deck: Question[] | null;

  constructor(
    readonly pack: QuestionPack,
    readonly level: number,
    totalQuestions: number = QUESTIONS_PER_ROUND,
    seed?: number,
    selection?: PackSelection,
    deck?: Question[],
    lang?: AppLanguage,
  ) {
    this.rng = new Rng(seed);
    this.selection = selection ?? defaultSelection(pack);
    this.lang = lang;
    this.deck = deck && deck.length > 0 ? deck : null;
    // A deck is the round: its length decides how many questions there are, so
    // a five-fact topic is a five-question round rather than one padded to ten.
    this.totalQuestions = this.deck ? this.deck.length : totalQuestions;
    this.current = this.drawQuestion();
  }

  /**
   * Draws a question that is not a repeat of the previous one. Small packs can
   * exhaust their pool, so this gives up after a bounded number of tries rather
   * than looping forever.
   */
  private drawQuestion(): Question {
    if (this.deck) {
      // Already shuffled and already distinct, so it is simply dealt in order.
      const question = this.deck[Math.min(this.questionIndex, this.deck.length - 1)];
      this.lastKey = questionKey(question);
      return question;
    }
    let question = this.pack.generate(this.level, this.rng, this.selection, this.lang);
    for (let i = 0; i < MAX_REDRAWS && questionKey(question) === this.lastKey; i++) {
      question = this.pack.generate(this.level, this.rng, this.selection, this.lang);
    }
    this.lastKey = questionKey(question);
    return question;
  }

  snapshot(): QuizSnapshot {
    return {
      phase: this.phase,
      question: this.current,
      questionNumber: Math.min(this.questionIndex + 1, this.totalQuestions),
      totalQuestions: this.totalQuestions,
      streak: this.streak,
      correctCount: this.correctCount,
      answer: this.given,
      awaitingRetry: this.awaitingRetry,
      attempts: this.attempts,
      wrongAnswers: [...this.wrongAnswers],
      hintUsed: this.hintUsed,
      showingRequestedHint: this.showingRequestedHint,
      retryState: this.retryState,
    };
  }

  /**
   * Records an answer. Returns null if the tap should be ignored — a second tap
   * while the result is showing, an already-eliminated choice in find-it mode,
   * or after the round is over. Without this guard, an excited child mashing
   * buttons inflates the streak.
   */
  answer(answer: Answer, options?: AnswerOptions): AnswerResult | null {
    if (this.phase !== 'asking') return null;

    const revealOnWrong = options?.revealOnWrong ?? true;
    if (
      !revealOnWrong &&
      eliminatesWrong(this.current) &&
      this.wrongAnswers.some((prev) => sameAnswer(this.current, prev, answer))
    ) {
      return null;
    }

    const wasCorrect = isCorrect(this.current, answer);
    const isFirstAttempt = this.attempts === 0;
    this.attempts++;

    // Only the first attempt scores. Otherwise getting it wrong then correcting
    // it would pay the same as knowing it, and the streak would mean nothing.
    if (isFirstAttempt) {
      this.streak = wasCorrect ? this.streak + 1 : 0;
      if (wasCorrect) this.correctCount++;
      this.answers.push({
        question: this.current,
        answer,
        wasCorrect,
      });
    }

    if (wasCorrect) {
      this.given = answer;
      this.phase = 'revealing';
      this.awaitingRetry = false;
      this.showingRequestedHint = false;
      this.retryState = null;
    } else if (revealOnWrong) {
      this.given = answer;
      this.phase = 'revealing';
      this.awaitingRetry = true;
      this.hintUsed = true;
      this.showingRequestedHint = false;
      this.retryState = null;
    } else {
      // Find-it mode: record the miss and stay in `asking` so she can try
      // another answer right away without a "Try again" pause.
      if (!this.wrongAnswers.some((prev) => sameAnswer(this.current, prev, answer))) {
        this.wrongAnswers.push(answer);
      }
      this.given = null;
      this.phase = 'asking';
      this.awaitingRetry = false;
      this.showingRequestedHint = false;
      this.retryState = 'missed';
    }

    return { wasCorrect, streak: this.streak, isFirstAttempt };
  }

  /**
   * Opens the teaching reveal on request ("Show me 💡") after a wrong attempt
   * in find-it mode. Advancing from it returns to the same question so she
   * still enters the right answer herself.
   */
  revealHint(): boolean {
    if (this.phase !== 'asking' || this.attempts === 0) return false;
    this.given = this.wrongAnswers[this.wrongAnswers.length - 1] ?? null;
    this.phase = 'revealing';
    this.awaitingRetry = true;
    this.hintUsed = true;
    this.showingRequestedHint = true;
    this.retryState = null;
    return true;
  }

  /**
   * Leaves the reveal: back to the same question after a wrong answer,
   * otherwise on to the next one (or the end of the round).
   */
  advance(): void {
    if (this.phase !== 'revealing') return;

    if (this.awaitingRetry) {
      this.awaitingRetry = false;
      this.given = null;
      this.showingRequestedHint = false;
      this.retryState = 'hinted';
      this.phase = 'asking';
      return;
    }

    this.questionIndex++;
    this.given = null;
    this.attempts = 0;
    this.wrongAnswers = [];
    this.hintUsed = false;
    this.showingRequestedHint = false;
    this.retryState = null;

    if (this.questionIndex >= this.totalQuestions) {
      this.phase = 'finished';
      return;
    }
    this.current = this.drawQuestion();
    this.phase = 'asking';
  }

  get isFinished(): boolean {
    return this.phase === 'finished';
  }

  /**
   * Every question answered correctly first time.
   *
   * `correctCount` only ever counts first attempts, so a question that was got
   * wrong and then corrected does not qualify — which is exactly what makes a
   * perfect challenge round mean the whole set is known.
   */
  get isPerfect(): boolean {
    return this.isFinished && this.correctCount === this.totalQuestions;
  }

  /** 0..1, for the round progress bar. */
  get progress(): number {
    return this.questionIndex / this.totalQuestions;
  }

  /**
   * Whether the player did well enough to move up a level. Judged on first
   * attempts only, so corrected answers do not count towards it.
   */
  get earnedLevelUp(): boolean {
    return (
      this.isFinished && this.correctCount >= Math.ceil(this.totalQuestions * 0.9)
    );
  }
}
