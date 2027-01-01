import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { AudioService } from '../../core/audio.service';
import { LanguageService } from '../../core/language.service';
import { SpeechService } from '../../core/speech.service';
import { SpellAnswer, SpellQuestion } from '../../quiz/question.types';
import {
  SlotPlacements,
  assembledWord,
  clearSlot,
  emptyPlacements,
  hasAnyPlacement,
  isSpellComplete,
  nextOpenSlot,
  placeTile,
  undoLastPlacement,
} from '../../quiz/spell-word';

type SlotVisualState = 'fixed' | 'empty' | 'next' | 'filled' | 'right' | 'wrong';

interface SlotView {
  index: number;
  letter: string;
  fixed: boolean;
  state: SlotVisualState;
  canClear: boolean;
}

/**
 * The answer control for a `spell` question: a row of letter slots (some may
 * be pre-filled stepping stones), a tray of chunky tappable letter tiles that
 * speak their letter name when tapped, an undo button, and a Check button.
 *
 * On a wrong answer each slot marks whether its letter matched and the full
 * right spelling appears in green right underneath so the child sees the
 * exact order before retrying.
 */
@Component({
  selector: 'app-spell-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-prize-avoid': '' },
  template: `
    <div class="spellpad">
      <div
        class="slots"
        [class.slots--long]="question().word.length >= 7"
        role="group"
        aria-label="Your word"
      >
        @for (slot of slotViews(); track slot.index) {
          @if (slot.fixed) {
            <span
              class="slot slot--fixed"
              [class.slot--right]="slot.state === 'right'"
              [attr.aria-label]="'Given letter ' + slot.letter"
            >
              {{ slot.letter }}
            </span>
          } @else {
            <button
              type="button"
              class="slot"
              [class.slot--empty]="slot.state === 'empty'"
              [class.slot--next]="slot.state === 'next'"
              [class.slot--filled]="slot.state === 'filled'"
              [class.slot--right]="slot.state === 'right'"
              [class.slot--wrong]="slot.state === 'wrong'"
              [disabled]="!slot.canClear"
              [attr.aria-label]="
                slot.letter
                  ? 'Remove letter ' + slot.letter
                  : 'Empty letter slot ' + (slot.index + 1)
              "
              (click)="removeAt(slot.index)"
            >
              {{ slot.letter }}
            </button>
          }
        }
      </div>

      @if (showCorrection()) {
        <div class="correction" role="status" aria-label="Correct spelling">
          @for (letter of targetLetters(); track $index) {
            <span class="correction__letter">{{ letter }}</span>
          }
        </div>
      } @else {
        <ul class="tiles" aria-label="Letter tiles">
          @for (tile of question().tiles; track $index) {
            <li>
              <button
                type="button"
                class="tile"
                [class.tile--used]="isTileUsed($index)"
                [disabled]="revealed() || isTileUsed($index)"
                [attr.aria-label]="'Letter ' + tile.toUpperCase()"
                (click)="pickTile($index)"
              >
                {{ tile }}
              </button>
            </li>
          }
        </ul>
      }

      <div class="actions">
        <button
          type="button"
          class="btn btn--ghost undobtn"
          [disabled]="revealed() || !canUndo()"
          aria-label="Remove last letter"
          (click)="undo()"
        >
          ⌫
        </button>
        <button
          type="button"
          class="btn checkbtn"
          [class.checkbtn--ready]="!revealed() && complete() && !justMissed()"
          [class.checkbtn--right]="revealOutcome() === 'right'"
          [class.checkbtn--wrong]="revealOutcome() === 'wrong' || justMissed()"
          [class.checkbtn--shake]="justMissed()"
          [disabled]="revealed() || !complete()"
          (click)="submit()"
        >
          @if (revealOutcome() === 'right') {
            {{ isFrench() ? 'Bravo\u00a0! ✓' : 'Spot on! ✓' }}
          } @else if (revealOutcome() === 'wrong') {
            {{ isFrench() ? 'Pas tout à fait' : 'Not quite' }}
          } @else if (justMissed()) {
            {{ isFrench() ? 'Oups, pas tout à fait\u00a0!' : 'Ooh, not quite!' }}
          } @else {
            {{ isFrench() ? 'Vérifier\u00a0! ✓' : 'Check! ✓' }}
          }
        </button>
      </div>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .spellpad {
      display: grid;
      gap: 10px;
    }

    .slots {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
    }

    .slots--long {
      gap: 5px;
    }

    .slot {
      min-width: 48px;
      height: 56px;
      padding: 0 6px;
      border-radius: 16px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: clamp(1.4rem, 6vw, 1.85rem);
      font-weight: 800;
      line-height: 1;
      transition: transform 0.08s ease, box-shadow 0.08s ease, background 0.15s ease,
        border-color 0.15s ease;
    }

    .slots--long .slot {
      min-width: 34px;
      height: 48px;
      border-radius: 12px;
      font-size: clamp(1.15rem, 5vw, 1.5rem);
    }

    .slot--fixed {
      background: rgba(255, 255, 255, 0.92);
      border: 2.5px solid #d5cee8;
      color: var(--ink-soft);
      box-shadow: inset 0 -2px 0 rgba(44, 36, 64, 0.06);
    }

    .slot--empty {
      background: rgba(255, 255, 255, 0.88);
      border: 2.5px dashed rgba(44, 36, 64, 0.34);
      color: transparent;
    }

    .slot--next {
      background: var(--paper);
      border: 3px dashed var(--accent, var(--brand));
      box-shadow: 0 0 0 3px rgba(232, 72, 79, 0.14);
      color: transparent;
    }

    .slot--filled {
      background: var(--paper);
      border: 2.5px solid var(--accent, var(--brand));
      color: var(--ink);
      box-shadow: 0 4px 0 var(--line);
      animation: tilePop 0.2s cubic-bezier(0.2, 1.4, 0.5, 1) both;

      &:active:not(:disabled) {
        transform: translateY(3px);
        box-shadow: none;
      }
    }

    .slot--right {
      background: var(--good);
      border: 2.5px solid var(--good-dark);
      color: #fff;
      box-shadow: 0 4px 0 var(--good-dark);
    }

    .slot--wrong {
      background: var(--bad);
      border: 2.5px solid var(--bad-dark);
      color: #fff;
      box-shadow: 0 4px 0 var(--bad-dark);
      animation: shake 0.4s ease both;
    }

    .slot:disabled {
      cursor: default;
    }

    .correction {
      min-height: var(--tap);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: 8px;
    }

    .correction__letter {
      min-width: 44px;
      height: 48px;
      padding: 0 8px;
      border-radius: 14px;
      background: var(--good);
      color: #fff;
      box-shadow: 0 4px 0 var(--good-dark);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 1.4rem;
      font-weight: 800;
    }

    .tiles {
      list-style: none;
      margin: 0;
      padding: 0;
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
    }

    .tile {
      min-width: var(--tap);
      min-height: var(--tap);
      padding: 0 14px;
      border-radius: 18px;
      background: var(--paper);
      color: var(--ink);
      box-shadow: 0 5px 0 var(--line);
      font-size: clamp(1.45rem, 6vw, 1.85rem);
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.08s ease, box-shadow 0.08s ease, opacity 0.15s ease;

      &:active:not(:disabled) {
        transform: translateY(5px);
        box-shadow: none;
      }

      &:disabled {
        cursor: default;
      }
    }

    .tile--used {
      opacity: 0.25;
      transform: scale(0.92);
      box-shadow: 0 2px 0 var(--line);
    }

    .actions {
      display: flex;
      gap: 10px;
      align-items: stretch;
    }

    .undobtn {
      flex: 0 0 auto;
      min-width: 64px;
      min-height: 60px;
      padding: 0 16px;
      font-size: 1.35rem;
    }

    .checkbtn {
      flex: 1 1 auto;
      min-height: 60px;
      font-size: 1.15rem;
      background: var(--accent, var(--brand));
      box-shadow: 0 5px 0 rgba(44, 36, 64, 0.25);

      &:disabled {
        cursor: default;
      }
    }

    .checkbtn--ready {
      animation: gentlePulse 1.4s ease-in-out infinite;
    }

    .checkbtn--right {
      opacity: 1 !important;
      background: var(--good);
      box-shadow: 0 5px 0 var(--good-dark);
    }

    .checkbtn--wrong {
      opacity: 1 !important;
      background: var(--bad);
      box-shadow: 0 5px 0 var(--bad-dark);
    }

    .checkbtn--shake {
      animation: shake 0.4s ease both;
    }

    @keyframes tilePop {
      from {
        transform: scale(0.75);
      }
      to {
        transform: scale(1);
      }
    }

    @keyframes gentlePulse {
      0%,
      100% {
        transform: scale(1);
      }
      50% {
        transform: scale(1.02);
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
export class SpellAnswerInput {
  private readonly audio = inject(AudioService);
  private readonly speech = inject(SpeechService);
  private readonly lang = inject(LanguageService);

  readonly isFrench = this.lang.isFrench;

  readonly question = input.required<SpellQuestion>();
  readonly answer = input<SpellAnswer | null>(null);
  readonly revealed = input(false);
  /** Incremented on each wrong check in find-it mode to give brief shake feedback. */
  readonly missedPulse = input(0);

  readonly answered = output<SpellAnswer>();

  readonly placements = signal<SlotPlacements>([]);
  readonly justMissed = signal(false);

  private wasRevealed = false;
  private missedTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearMissed());

    // Reset placements when a new question arrives.
    effect(() => {
      const slots = this.question().slots;
      untracked(() => {
        this.placements.set(emptyPlacements(slots));
        this.wasRevealed = false;
        this.clearMissed();
      });
    });

    // Clear placed tiles when leaving a wrong-answer reveal for a fresh retry.
    effect(() => {
      const isRevealed = this.revealed();
      untracked(() => {
        if (this.wasRevealed && !isRevealed) {
          this.placements.set(emptyPlacements(this.question().slots));
        }
        this.wasRevealed = isRevealed;
      });
    });

    effect(() => {
      const pulse = this.missedPulse();
      const isRevealed = this.revealed();
      untracked(() => {
        if (isRevealed || pulse === 0) {
          this.clearMissed();
          return;
        }
        this.clearMissed();
        this.justMissed.set(true);
        this.missedTimer = setTimeout(() => {
          this.missedTimer = null;
          this.justMissed.set(false);
        }, 900);
      });
    });
  }

  readonly targetLetters = computed(() => this.question().word.split(''));

  readonly complete = computed(() =>
    isSpellComplete(this.question().slots, this.placements()),
  );

  readonly canUndo = computed(() =>
    hasAnyPlacement(this.question().slots, this.placements()),
  );

  readonly revealOutcome = computed<'idle' | 'right' | 'wrong'>(() => {
    if (!this.revealed()) return 'idle';
    const ans = this.answer();
    if (!ans) return 'idle';
    return ans.word.trim().toLowerCase() === this.question().word.trim().toLowerCase()
      ? 'right'
      : 'wrong';
  });

  readonly showCorrection = computed(() => this.revealOutcome() === 'wrong');

  readonly slotViews = computed<SlotView[]>(() => {
    const q = this.question();
    const placements = this.placements();
    const isRevealed = this.revealed();
    const submitted = this.answer()?.word ?? '';
    const nextSlot = nextOpenSlot(q.slots, placements);
    const allRight = this.revealOutcome() === 'right';

    return q.slots.map((fixed, index) => {
      if (fixed !== null) {
        return {
          index,
          letter: fixed,
          fixed: true,
          state: isRevealed && allRight ? 'right' : 'fixed',
          canClear: false,
        };
      }

      if (isRevealed) {
        const givenLetter = submitted[index] ?? '';
        const matches =
          givenLetter.toLowerCase() === (q.word[index] ?? '').toLowerCase();
        return {
          index,
          letter: givenLetter,
          fixed: false,
          state: matches ? 'right' : 'wrong',
          canClear: false,
        };
      }

      const tileIndex = placements[index] ?? null;
      const letter = tileIndex !== null ? (q.tiles[tileIndex] ?? '') : '';
      return {
        index,
        letter,
        fixed: false,
        state:
          tileIndex !== null
            ? 'filled'
            : index === nextSlot
              ? 'next'
              : 'empty',
        canClear: tileIndex !== null,
      };
    });
  });

  isTileUsed(tileIndex: number): boolean {
    return this.placements().includes(tileIndex);
  }

  pickTile(tileIndex: number): void {
    if (this.revealed()) return;
    const q = this.question();
    const letter = q.tiles[tileIndex];
    if (!letter) return;

    this.clearMissed();
    const next = placeTile(q.slots, this.placements(), tileIndex);
    if (next.every((value, i) => value === this.placements()[i])) return;

    this.placements.set(next);
    this.audio.play('tap');
    this.speech.speakLetter(letter, q.speech?.lang);
  }

  removeAt(slotIndex: number): void {
    if (this.revealed()) return;
    this.clearMissed();
    const next = clearSlot(this.question().slots, this.placements(), slotIndex);
    this.placements.set(next);
    this.audio.play('tap');
  }

  undo(): void {
    if (this.revealed()) return;
    this.clearMissed();
    const next = undoLastPlacement(this.question().slots, this.placements());
    this.placements.set(next);
    this.audio.play('tap');
  }

  submit(): void {
    if (this.revealed() || !this.complete()) return;
    const q = this.question();
    const word = assembledWord(q.slots, q.tiles, this.placements());
    this.answered.emit({ kind: 'spell', word });
  }

  private clearMissed(): void {
    if (this.missedTimer !== null) {
      clearTimeout(this.missedTimer);
      this.missedTimer = null;
    }
    this.justMissed.set(false);
  }
}
