import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AudioService } from '../../core/audio.service';
import { LanguageService } from '../../core/language.service';
import { SpeechService } from '../../core/speech.service';
import { MediaService } from '../../media/media.service';
import { Question, QuestionBase } from '../../quiz/question.types';
import { ClockFace } from '../clock-face/clock-face';

/**
 * What a question shows, for any kind of question: things to count, a clock
 * face, a drawn picture, or the prompt text — plus an optional speaker button
 * when the question can be read aloud.
 *
 * Shared by every kind, because what is being asked is independent of how it
 * is answered. With `numbered`, the teaching view appears after a wrong answer:
 * things to count get their numbers under them, and a clock face lights up its
 * five-minute helper badges around the rim.
 */
@Component({
  selector: 'app-question-prompt',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ClockFace],
  template: `
    @if (countItems().length > 0) {
      <!-- Rows of five, the way counting is taught with a ten frame. -->
      <ul
        class="things"
        [class.things--numbered]="numbered()"
        [style.--cols]="countItems().length < 5 ? countItems().length : 5"
        [attr.aria-label]="question().instruction"
      >
        @for (item of countItems(); track item.number) {
          <li class="things__item">
            <span class="things__emoji" aria-hidden="true">{{ item.emoji }}</span>
            @if (numbered()) {
              <span class="things__number">{{ item.number }}</span>
            }
          </li>
        }
      </ul>
    } @else if (question().clock; as clockTime) {
      <app-clock-face
        class="clock"
        [time]="clockTime"
        [showMinutes]="numbered()"
        [ariaLabel]="question().instruction ?? 'Clock face showing a time'"
      />
    } @else if (!numbered()) {
      @if (picture(); as src) {
        <img
          class="picture"
          [class.picture--compact]="showPromptText() || !!question().speech"
          [src]="src"
          [attr.alt]="question().instruction ?? 'The picture to answer'"
        />
      }
      @if (showPromptText()) {
        <p class="prompt">{{ question().prompt }}</p>
      }
    }
    @if (!numbered() && question().speech; as spoken) {
      <button
        type="button"
        class="speakbtn"
        [class.speakbtn--speaking]="speaking()"
        [disabled]="!soundsEnabled()"
        [attr.aria-label]="spoken.label ?? defaultHearLabel()"
        (click)="hear()"
      >
        <span class="speakbtn__icon" aria-hidden="true">{{ soundsEnabled() ? '🔊' : '🔇' }}</span>
        <span>{{ soundsEnabled() ? (spoken.label ?? defaultHearLabel()) : mutedLabel() }}</span>
      </button>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .picture {
      display: block;
      width: min(176px, 44vw);
      height: auto;
      margin: 4px auto 0;
    }

    .picture--compact {
      width: min(104px, 28vw);
    }

    .clock {
      display: block;
      width: min(172px, 44vw);
      margin: 6px auto 0;
    }

    .prompt {
      margin: 4px 0 0;
      font-size: clamp(1.45rem, 7vw, 2.25rem);
      font-weight: 800;
      line-height: 1.15;
      word-break: break-word;
    }

    .speakbtn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      margin: 6px auto 0;
      min-height: 44px;
      padding: 6px 16px;
      border-radius: 999px;
      background: rgba(122, 92, 240, 0.1);
      color: var(--ink);
      font-size: 0.9rem;
      font-weight: 800;
      white-space: nowrap;
      box-shadow: 0 3px 0 var(--line);
      transition: transform 0.08s ease, box-shadow 0.08s ease, background 0.15s ease;

      &:active:not(:disabled) {
        transform: translateY(3px);
        box-shadow: none;
      }

      &:disabled {
        opacity: 0.55;
        cursor: default;
      }
    }

    .speakbtn--speaking {
      background: rgba(31, 169, 122, 0.16);
      color: var(--good-dark);
      box-shadow: 0 3px 0 rgba(31, 169, 122, 0.35);
    }

    .speakbtn__icon {
      font-size: 1.1rem;
      line-height: 1;
    }

    .things {
      display: grid;
      grid-template-columns: repeat(var(--cols, 5), minmax(0, 2.4rem));
      justify-content: center;
      gap: 4px 2px;
      margin: 6px 0 0;
      padding: 0;
      list-style: none;
    }

    .things__item {
      display: grid;
      justify-items: center;
    }

    .things__emoji {
      font-size: clamp(1.35rem, 6.6vw, 2rem);
      line-height: 1.15;
    }

    .things__number {
      min-width: 1.4rem;
      border-radius: 999px;
      background: var(--good);
      color: #fff;
      font-size: 0.75rem;
      font-weight: 800;
      line-height: 1.4;
    }
  `,
})
export class QuestionPrompt {
  private readonly media = inject(MediaService);
  private readonly audio = inject(AudioService);
  private readonly speech = inject(SpeechService);
  private readonly lang = inject(LanguageService);

  readonly question = input.required<QuestionBase | Question>();
  /**
   * The teaching view after a wrong answer: numbers each thing to count, or
   * lights up the five-minute helper ring on a clock face. Shows nothing for
   * plain text/picture prompts.
   */
  readonly numbered = input(false);

  readonly soundsEnabled = this.audio.soundsEnabled;
  readonly speaking = this.speech.speaking;
  readonly defaultHearLabel = computed(() =>
    this.lang.isFrench() ? 'Écouter' : 'Hear it',
  );
  readonly mutedLabel = computed(() =>
    this.lang.isFrench() ? 'Son coupé' : 'Sound off',
  );

  /**
   * The drawing for this question, when the media pack has one. Spelling asks
   * "how do you write this?", so the picture *is* the question.
   */
  readonly picture = computed(() => {
    const id = this.question().picture;
    return id ? (this.media.picture(id) ?? null) : null;
  });

  /**
   * Show the text prompt when there is no picture, OR when the prompt carries
   * real text beyond the emoji stand-in (like `c _ t` in Missing letter).
   */
  readonly showPromptText = computed(() => {
    const q = this.question();
    if (!this.picture()) return true;
    const prompt = q.prompt.trim();
    return prompt.length > 0 && prompt !== q.emoji;
  });

  /** The things to count, one entry each, numbered from 1. */
  readonly countItems = computed(() => {
    const count = this.question().count;
    if (!count) return [];
    return Array.from({ length: count.amount }, (_, i) => ({
      number: i + 1,
      emoji: count.emoji,
    }));
  });

  hear(): void {
    this.speech.speakQuestion(this.question(), this.lang.bcp47());
  }
}
