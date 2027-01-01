import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
} from '@angular/core';
import { SpeechService } from '../../core/speech.service';
import { ChoiceAnswer, ChoiceQuestion } from '../../quiz/question.types';

type ChoiceState = 'idle' | 'right' | 'wrong' | 'tried' | 'dimmed';

/**
 * The answer buttons for a `choice` question: a two-by-two grid at the bottom
 * of the screen, in thumb reach.
 *
 * Each kind of question has a component like this that takes its answer. It
 * knows nothing about rounds or stars — it shows the question's options, says
 * which one was picked, dims already-tried wrong choices in find-it mode, and
 * colours them in once the answer is revealed. When `SpeechService` reads the
 * choices aloud, the currently spoken button glows gently so pre-readers can
 * match what they hear to where to tap.
 */
@Component({
  selector: 'app-choice-answers',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-prize-avoid': '' },
  template: `
    <ul class="choices">
      @for (choice of question().choices; track $index) {
        <li>
          <button
            type="button"
            class="choice"
            [class.choice--speaking]="!revealed() && speakingIndex() === $index"
            [class.choice--right]="states()[$index] === 'right'"
            [class.choice--wrong]="states()[$index] === 'wrong'"
            [class.choice--tried]="states()[$index] === 'tried'"
            [class.choice--dimmed]="states()[$index] === 'dimmed'"
            [disabled]="revealed() || states()[$index] === 'tried'"
            (click)="answered.emit({ kind: 'choice', index: $index })"
          >
            {{ choice }}
          </button>
        </li>
      }
    </ul>
  `,
  styles: `
    :host {
      display: block;
    }

    .choices {
      list-style: none;
      /* Pinned to the bottom: that is where thumbs are. */
      margin: 0;
      padding: 0;
      display: grid;
      gap: 12px;
      grid-template-columns: 1fr 1fr;
    }

    .choice {
      width: 100%;
      /* Big enough to hit reliably with a small finger in a moving car. */
      min-height: 76px;
      padding: 12px 10px;
      border-radius: var(--radius);
      background: var(--paper);
      box-shadow: 0 5px 0 var(--line);
      font-size: clamp(1.15rem, 5vw, 1.5rem);
      font-weight: 800;
      color: var(--ink);
      word-break: break-word;
      transition: transform 0.08s ease, box-shadow 0.08s ease, background 0.15s ease,
        opacity 0.15s ease;

      &:active:not(:disabled) {
        transform: translateY(5px);
        box-shadow: none;
      }

      &:disabled {
        /* Overrides the global disabled fade; the reveal colours carry the meaning. */
        opacity: 1;
        cursor: default;
      }
    }

    .choice--speaking {
      background: #fff8de;
      box-shadow:
        0 5px 0 #e6b84c,
        0 0 0 3px var(--gold);
      transform: translateY(-2px);
    }

    .choice--right {
      background: var(--good);
      color: #fff;
      box-shadow: 0 5px 0 var(--good-dark);
      animation: pop 0.35s cubic-bezier(0.2, 1.5, 0.5, 1) both;
    }

    .choice--wrong {
      background: var(--bad);
      color: #fff;
      box-shadow: 0 5px 0 var(--bad-dark);
      animation: shake 0.4s ease both;
    }

    .choice.choice--tried {
      background: var(--bad);
      color: #fff;
      box-shadow: 0 2px 0 var(--bad-dark);
      opacity: 0.45;
      transform: translateY(3px);
      animation: shake 0.4s ease both;
    }

    .choice.choice--dimmed {
      opacity: 0.4;
    }

    @keyframes pop {
      from {
        transform: scale(0.5);
        opacity: 0;
      }
      to {
        transform: scale(1);
        opacity: 1;
      }
    }

    @keyframes shake {
      0%,
      100% {
        transform: translateX(0);
      }
      20% {
        transform: translateX(-7px);
      }
      40% {
        transform: translateX(7px);
      }
      60% {
        transform: translateX(-4px);
      }
      80% {
        transform: translateX(4px);
      }
    }
  `,
})
export class ChoiceAnswers {
  private readonly speech = inject(SpeechService);

  readonly question = input.required<ChoiceQuestion>();
  /** The answer being revealed, or null while she is still choosing. */
  readonly answer = input<ChoiceAnswer | null>(null);
  readonly revealed = input(false);
  /** Choice indices already tried and wrong on this question (in find-it mode). */
  readonly wrongIndices = input<readonly number[]>([]);

  readonly answered = output<ChoiceAnswer>();

  readonly speakingIndex = this.speech.activeChoiceIndex;

  /**
   * While asking in find-it mode: already-tried wrong choices stay dimmed red,
   * others stay active. Once revealed: right is green, picked wrong is red,
   * previously tried wrongs stay dimmed red, the rest faded.
   */
  readonly states = computed<ChoiceState[]>(() => {
    const question = this.question();
    const picked = this.answer()?.index ?? null;
    const tried = new Set(this.wrongIndices());
    return question.choices.map((_, index) => {
      if (!this.revealed()) {
        return tried.has(index) ? 'tried' : 'idle';
      }
      if (index === question.correctIndex) return 'right';
      if (index === picked) return 'wrong';
      if (tried.has(index)) return 'tried';
      return 'dimmed';
    });
  });
}
