import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { LanguageService } from '../../core/language.service';
import {
  ClockTime,
  angleFromPoint,
  applyDraggedHour,
  applyDraggedMinute,
  handAngles,
  sameClockTime,
  stepHours,
  stepMinutes,
} from '../../quiz/clock-time';
import { ClockAnswer, ClockQuestion } from '../../quiz/question.types';
import { ClockFace, ClockFaceState, ClockHand } from '../clock-face/clock-face';

/**
 * Picks whichever hand (short hour or long minute) is closer to a pointer touch
 * at normalised coordinates `(nx, ny)` relative to the clock centre (radius = 1).
 *
 * Measuring distance to both the hand shaft and tip means even when the two
 * hands overlap (like 12:00), touching closer to the centre grabs the short
 * hour hand and touching closer to the rim grabs the long minute hand.
 */
function pickHandForPoint(nx: number, ny: number, time: ClockTime): ClockHand {
  const { hour, minute } = handAngles(time);
  const distToHand = (angleDeg: number, length: number): number => {
    const rad = ((angleDeg - 90) * Math.PI) / 180;
    const ux = Math.cos(rad);
    const uy = Math.sin(rad);
    // Project touch point onto the segment from the centre to the tip.
    const proj = Math.max(0, Math.min(length, nx * ux + ny * uy));
    const px = ux * proj;
    const py = uy * proj;
    return Math.hypot(nx - px, ny - py);
  };

  const hourDist = distToHand(hour, 0.39);
  const minDist = distToHand(minute, 0.63);
  return hourDist < minDist ? 'hour' : 'minute';
}

/**
 * The answer control for a `clock` question: an interactive analog clock face
 * whose hands can be dragged directly with a finger or stepped with large
 * colour-coded Hour and Minute buttons, plus a chunky Check button below.
 *
 * On a wrong answer the target hands appear in green alongside the five-minute
 * helper badges so she sees straight away where to move them on the retry.
 */
@Component({
  selector: 'app-clock-answer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ClockFace],
  host: { 'data-prize-avoid': '' },
  template: `
    <div class="clockpad">
      <div class="clockpad__dialrow">
        <div class="stepper stepper--hour">
          <button
            type="button"
            class="stepbtn stepbtn--hour"
            [disabled]="revealed()"
            (click)="nudgeHour(1)"
            [attr.aria-label]="
              isFrench()
                ? 'Avancer l’aiguille des heures de 1 heure'
                : 'Move hour hand forward 1 hour'
            "
          >
            +
          </button>
          <span class="stepper__label">
            <span class="dot dot--hour" aria-hidden="true"></span
            >{{ isFrench() ? 'Heure' : 'Hour' }}
          </span>
          <button
            type="button"
            class="stepbtn stepbtn--hour"
            [disabled]="revealed()"
            (click)="nudgeHour(-1)"
            [attr.aria-label]="
              isFrench()
                ? 'Reculer l’aiguille des heures de 1 heure'
                : 'Move hour hand back 1 hour'
            "
          >
            −
          </button>
        </div>

        <div
          #dialBox
          class="clockpad__dial"
          (pointerdown)="onPointerDown($event)"
          (pointermove)="onPointerMove($event)"
          (pointerup)="onPointerUp($event)"
          (pointercancel)="onPointerUp($event)"
        >
          <app-clock-face
            [time]="shownTime()"
            [ghostTime]="ghostTime()"
            [showMinutes]="showMinutes()"
            [interactive]="!revealed()"
            [activeHand]="dragging()"
            [state]="faceState()"
            [ariaLabel]="
              isFrench()
                ? 'Horloge interactive. Fais glisser l’aiguille rouge des heures ou bleue des minutes.'
                : 'Interactive clock face. Drag the red hour hand or blue minute hand.'
            "
          />
        </div>

        <div class="stepper stepper--minute">
          <button
            type="button"
            class="stepbtn stepbtn--minute"
            [disabled]="revealed()"
            (click)="nudgeMinute(1)"
            [attr.aria-label]="
              isFrench()
                ? 'Avancer l’aiguille des minutes de ' + question().minuteStep + ' minutes'
                : 'Move minute hand forward ' + question().minuteStep + ' minutes'
            "
          >
            +
          </button>
          <span class="stepper__label">
            <span class="dot dot--minute" aria-hidden="true"></span>Min
          </span>
          <button
            type="button"
            class="stepbtn stepbtn--minute"
            [disabled]="revealed()"
            (click)="nudgeMinute(-1)"
            [attr.aria-label]="
              isFrench()
                ? 'Reculer l’aiguille des minutes de ' + question().minuteStep + ' minutes'
                : 'Move minute hand back ' + question().minuteStep + ' minutes'
            "
          >
            −
          </button>
        </div>
      </div>

      <button
        type="button"
        class="btn btn--block checkbtn"
        [class.checkbtn--right]="faceState() === 'right'"
        [class.checkbtn--wrong]="faceState() === 'wrong' || justMissed()"
        [class.checkbtn--shake]="justMissed()"
        [disabled]="revealed()"
        (click)="submit()"
      >
        @if (faceState() === 'right') {
          {{ isFrench() ? 'Bravo\u00a0! ✓' : 'Spot on! ✓' }}
        } @else if (faceState() === 'wrong') {
          {{ isFrench() ? 'Pas tout à fait' : 'Not quite' }}
        } @else if (justMissed()) {
          {{ isFrench() ? 'Oups, pas tout à fait\u00a0!' : 'Ooh, not quite!' }}
        } @else {
          {{ isFrench() ? 'Vérifier\u00a0! ✓' : 'Check! ✓' }}
        }
      </button>
    </div>
  `,
  styles: `
    :host {
      display: block;
    }

    .clockpad {
      display: grid;
      gap: 10px;
    }

    .clockpad__dialrow {
      display: grid;
      grid-template-columns: auto minmax(0, 1fr) auto;
      align-items: center;
      gap: 10px;
    }

    .clockpad__dial {
      width: min(198px, 52vw);
      margin: 0 auto;
      touch-action: none;
    }

    .stepper {
      display: grid;
      justify-items: center;
      gap: 6px;
    }

    .stepper__label {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      font-size: 0.8rem;
      font-weight: 800;
      color: var(--ink);
      background: var(--paper);
      padding: 2px 9px;
      border-radius: 999px;
      box-shadow: 0 2px 0 var(--line);
    }

    .dot {
      width: 9px;
      height: 9px;
      border-radius: 999px;
      display: inline-block;
    }

    .dot--hour {
      background: #e85d3f;
    }

    .dot--minute {
      background: #2d7ff9;
    }

    .stepbtn {
      width: var(--tap);
      height: var(--tap);
      border-radius: 18px;
      background: var(--paper);
      font-size: 1.75rem;
      font-weight: 800;
      line-height: 1;
      display: grid;
      place-items: center;
      transition: transform 0.08s ease, box-shadow 0.08s ease;

      &:active:not(:disabled) {
        transform: translateY(4px);
        box-shadow: none;
      }

      &:disabled {
        opacity: 0.45;
        cursor: default;
      }
    }

    .stepbtn--hour {
      color: #c9462b;
      border: 2.5px solid #f4b7a9;
      box-shadow: 0 4px 0 #e5a393;
    }

    .stepbtn--minute {
      color: #1c65d6;
      border: 2.5px solid #aecbf9;
      box-shadow: 0 4px 0 #95baef;
    }

    .checkbtn {
      min-height: 60px;
      font-size: 1.15rem;
      background: var(--accent, var(--brand));
      box-shadow: 0 5px 0 rgba(44, 36, 64, 0.25);

      &:disabled {
        opacity: 1;
        cursor: default;
      }
    }

    .checkbtn--right {
      background: var(--good);
      box-shadow: 0 5px 0 var(--good-dark);
    }

    .checkbtn--wrong {
      background: var(--bad);
      box-shadow: 0 5px 0 var(--bad-dark);
    }

    .checkbtn--shake {
      animation: clock-shake 0.4s ease both;
    }

    @keyframes clock-shake {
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
export class ClockAnswerInput {
  readonly isFrench = inject(LanguageService).isFrench;

  readonly question = input.required<ClockQuestion>();
  /** The answer being revealed, or null while she is still setting the hands. */
  readonly answer = input<ClockAnswer | null>(null);
  readonly revealed = input(false);
  /** Incremented on each wrong check in find-it mode to give brief shake feedback. */
  readonly missedPulse = input(0);

  readonly answered = output<ClockAnswer>();

  private readonly dialBox = viewChild<ElementRef<HTMLElement>>('dialBox');

  /** Current interactive hand positions; reset whenever a new question arrives. */
  readonly dialTime = signal<ClockTime>({ hours: 12, minutes: 0 });
  readonly dragging = signal<ClockHand | null>(null);
  /** Transient coral shake on the Check button after a miss in find-it mode. */
  readonly justMissed = signal(false);

  private activePointerId: number | null = null;
  private missedTimer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.clearMissed());

    // Reset to the question's starting hands when a *new* question arrives,
    // leaving her hands where she put them when retrying the same question.
    effect(() => {
      const start = this.question().start;
      untracked(() => {
        this.dialTime.set({ hours: start.hours, minutes: start.minutes });
        this.dragging.set(null);
        this.activePointerId = null;
        this.clearMissed();
      });
    });

    effect(() => {
      const pulse = this.missedPulse();
      const revealed = this.revealed();
      untracked(() => {
        if (revealed || pulse === 0) {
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

  readonly shownTime = computed<ClockTime>(() => {
    const ans = this.answer();
    return this.revealed() && ans
      ? { hours: ans.hours, minutes: ans.minutes }
      : this.dialTime();
  });

  readonly faceState = computed<ClockFaceState>(() => {
    if (!this.revealed()) return 'idle';
    const ans = this.answer();
    if (!ans) return 'idle';
    return sameClockTime(this.question().target, ans) ? 'right' : 'wrong';
  });

  readonly ghostTime = computed<ClockTime | null>(() =>
    this.faceState() === 'wrong' ? this.question().target : null,
  );

  /** Light up the 00..55 helper badges when teaching after a wrong answer. */
  readonly showMinutes = computed(() => this.faceState() === 'wrong');

  nudgeHour(delta: number): void {
    if (this.revealed()) return;
    this.clearMissed();
    this.dialTime.update((t) => stepHours(t, delta));
  }

  nudgeMinute(direction: 1 | -1): void {
    if (this.revealed()) return;
    this.clearMissed();
    const step = this.question().minuteStep;
    this.dialTime.update((t) => stepMinutes(t, direction * step));
  }

  onPointerDown(event: PointerEvent): void {
    if (this.revealed()) return;
    const box = this.dialBox()?.nativeElement;
    if (!box) return;

    const pt = this.normalisedPoint(box, event);
    if (!pt) return;

    this.clearMissed();
    const hand = pickHandForPoint(pt.nx, pt.ny, this.dialTime());
    this.dragging.set(hand);
    this.activePointerId = event.pointerId;
    box.setPointerCapture?.(event.pointerId);
    this.applyDragAngle(hand, angleFromPoint(pt.nx, pt.ny));
  }

  private clearMissed(): void {
    if (this.missedTimer !== null) {
      clearTimeout(this.missedTimer);
      this.missedTimer = null;
    }
    this.justMissed.set(false);
  }

  onPointerMove(event: PointerEvent): void {
    const hand = this.dragging();
    if (!hand || this.revealed() || event.pointerId !== this.activePointerId) return;
    const box = this.dialBox()?.nativeElement;
    if (!box) return;

    const pt = this.normalisedPoint(box, event);
    if (!pt) return;
    this.applyDragAngle(hand, angleFromPoint(pt.nx, pt.ny));
  }

  onPointerUp(event: PointerEvent): void {
    if (event.pointerId !== this.activePointerId) return;
    const box = this.dialBox()?.nativeElement;
    if (box?.hasPointerCapture?.(event.pointerId)) {
      box.releasePointerCapture(event.pointerId);
    }
    this.dragging.set(null);
    this.activePointerId = null;
  }

  submit(): void {
    if (this.revealed()) return;
    const { hours, minutes } = this.dialTime();
    this.answered.emit({ kind: 'clock', hours, minutes });
  }

  private normalisedPoint(
    box: HTMLElement,
    event: PointerEvent,
  ): { nx: number; ny: number } | null {
    const rect = box.getBoundingClientRect();
    const radius = rect.width / 2;
    if (radius <= 0) return null;
    const nx = (event.clientX - (rect.left + radius)) / radius;
    const ny = (event.clientY - (rect.top + rect.height / 2)) / radius;
    // Ignore dead-centre touches where direction is undefined.
    if (Math.hypot(nx, ny) < 0.06) return null;
    return { nx, ny };
  }

  private applyDragAngle(hand: ClockHand, angleDeg: number): void {
    const step = this.question().minuteStep;
    this.dialTime.update((prev) =>
      hand === 'minute'
        ? applyDraggedMinute(prev, angleDeg, step)
        : applyDraggedHour(prev, angleDeg),
    );
  }
}
