import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ClockTime, handAngles } from '../../quiz/clock-time';

export type ClockFaceState = 'idle' | 'right' | 'wrong';
export type ClockHand = 'hour' | 'minute';

interface DialMark {
  index: number;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  major: boolean;
  quarter: boolean;
}

interface DialNumber {
  value: number;
  x: number;
  y: number;
  quarter: boolean;
  minuteLabel: string;
  mx: number;
  my: number;
}

const CX = 125;
const CY = 125;

function polar(radius: number, deg: number): { x: number; y: number } {
  const rad = ((deg - 90) * Math.PI) / 180;
  return {
    x: Math.round((CX + radius * Math.cos(rad)) * 100) / 100,
    y: Math.round((CY + radius * Math.sin(rad)) * 100) / 100,
  };
}

const TICKS: DialMark[] = Array.from({ length: 60 }, (_, i) => {
  const deg = i * 6;
  const major = i % 5 === 0;
  const quarter = i % 15 === 0;
  const inner = quarter ? 84 : major ? 86 : 90;
  const outer = 95;
  const start = polar(inner, deg);
  const end = polar(outer, deg);
  return {
    index: i,
    x1: start.x,
    y1: start.y,
    x2: end.x,
    y2: end.y,
    major,
    quarter,
  };
});

const NUMBERS: DialNumber[] = Array.from({ length: 12 }, (_, i) => {
  const value = i === 0 ? 12 : i;
  const deg = i * 30;
  const pos = polar(66, deg);
  const minPos = polar(110, deg);
  return {
    value,
    x: pos.x,
    y: pos.y,
    quarter: value % 3 === 0,
    minuteLabel: String((i * 5) % 60).padStart(2, '0'),
    mx: minPos.x,
    my: minPos.y,
  };
});

/**
 * A clear, storybook-styled 12-hour analog clock face.
 *
 * Colour-codes the hands — short coral hour hand, long blue minute hand — so a
 * seven-year-old can tell them apart at a glance. Shared by both "Read the
 * clock" (inside `app-question-prompt`) and "Set the hands" (inside
 * `app-clock-answer`).
 */
@Component({
  selector: 'app-clock-face',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg
      class="dial"
      [class.dial--right]="state() === 'right'"
      [class.dial--wrong]="state() === 'wrong'"
      [class.dial--interactive]="interactive()"
      viewBox="0 0 250 250"
      role="img"
      [attr.aria-label]="ariaLabel()"
    >
      <!-- Outer wooden/golden bezel -->
      <circle class="dial__bezel" cx="125" cy="125" r="120" />
      <circle class="dial__bezel-hi" cx="125" cy="125" r="114" />

      <!-- Creamy clock face -->
      <circle class="dial__face" cx="125" cy="125" r="99" />

      <!-- 60 minute ticks -->
      @for (tick of ticks; track tick.index) {
        <line
          class="dial__tick"
          [class.dial__tick--major]="tick.major"
          [class.dial__tick--quarter]="tick.quarter"
          [attr.x1]="tick.x1"
          [attr.y1]="tick.y1"
          [attr.x2]="tick.x2"
          [attr.y2]="tick.y2"
        />
      }

      <!-- 1..12 hour numerals -->
      @for (num of numbers; track num.value) {
        <text
          class="dial__num"
          [class.dial__num--quarter]="num.quarter"
          [attr.x]="num.x"
          [attr.y]="num.y"
          text-anchor="middle"
          dominant-baseline="central"
        >
          {{ num.value }}
        </text>
      }

      <!-- Teaching helper: 5-minute badges around the bezel after a wrong answer -->
      @if (showMinutes()) {
        @for (num of numbers; track num.value) {
          <g class="dial__minbadge">
            <circle [attr.cx]="num.mx" [attr.cy]="num.my" r="11" />
            <text
              [attr.x]="num.mx"
              [attr.y]="num.my"
              text-anchor="middle"
              dominant-baseline="central"
            >
              {{ num.minuteLabel }}
            </text>
          </g>
        }
      }

      <!-- Ghost target hands, shown in green after a wrong clock-setting attempt -->
      @if (ghostAngles(); as ghost) {
        <g class="dial__ghost">
          <line
            class="hand hand--ghost-hour"
            x1="125"
            y1="135"
            x2="125"
            y2="79"
            [attr.transform]="'rotate(' + ghost.hour + ' 125 125)'"
          />
          <line
            class="hand hand--ghost-minute"
            x1="125"
            y1="138"
            x2="125"
            y2="41"
            [attr.transform]="'rotate(' + ghost.minute + ' 125 125)'"
          />
        </g>
      }

      <!-- Short coral hour hand -->
      <g
        class="dial__handgroup"
        [attr.transform]="'rotate(' + angles().hour + ' 125 125)'"
      >
        <line class="hand hand--shadow" x1="125" y1="137" x2="125" y2="81" />
        <line
          class="hand hand--hour"
          [class.hand--active]="activeHand() === 'hour'"
          x1="125"
          y1="135"
          x2="125"
          y2="79"
        />
        @if (interactive()) {
          <circle
            class="knob knob--hour"
            [class.knob--active]="activeHand() === 'hour'"
            cx="125"
            cy="79"
            r="6.5"
          />
        }
      </g>

      <!-- Long blue minute hand -->
      <g
        class="dial__handgroup"
        [attr.transform]="'rotate(' + angles().minute + ' 125 125)'"
      >
        <line class="hand hand--shadow-min" x1="125" y1="140" x2="125" y2="43" />
        <line
          class="hand hand--minute"
          [class.hand--active]="activeHand() === 'minute'"
          x1="125"
          y1="138"
          x2="125"
          y2="41"
        />
        @if (interactive()) {
          <circle
            class="knob knob--minute"
            [class.knob--active]="activeHand() === 'minute'"
            cx="125"
            cy="41"
            r="6.5"
          />
        }
      </g>

      <!-- Brass centre pivot -->
      <circle class="dial__hub" cx="125" cy="125" r="8.5" />
      <circle class="dial__hub-dot" cx="125" cy="125" r="3.5" />
    </svg>
  `,
  styles: `
    :host {
      display: block;
    }

    .dial {
      display: block;
      width: 100%;
      height: auto;
      user-select: none;
      -webkit-user-select: none;
      overflow: visible;
    }

    .dial--interactive {
      touch-action: none;
      cursor: grab;

      &:active {
        cursor: grabbing;
      }
    }

    .dial__bezel {
      fill: #e39b48;
      stroke: #b57025;
      stroke-width: 3;
      transition: fill 0.2s ease, stroke 0.2s ease;
    }

    .dial__bezel-hi {
      fill: #f6c46d;
      transition: fill 0.2s ease;
    }

    .dial--right {
      animation: clockPop 0.35s cubic-bezier(0.2, 1.5, 0.5, 1) both;

      .dial__bezel {
        fill: var(--good-dark);
        stroke: var(--good-dark);
      }
      .dial__bezel-hi {
        fill: var(--good);
      }
    }

    .dial--wrong {
      animation: clockShake 0.4s ease both;

      .dial__bezel {
        fill: var(--bad-dark);
        stroke: var(--bad-dark);
      }
      .dial__bezel-hi {
        fill: var(--bad);
      }
    }

    .dial__face {
      fill: #fffdf7;
      stroke: #dfd3be;
      stroke-width: 2;
    }

    .dial__tick {
      stroke: #c4b8a6;
      stroke-width: 1.8;
      stroke-linecap: round;
    }

    .dial__tick--major {
      stroke: #7a6f8a;
      stroke-width: 2.8;
    }

    .dial__tick--quarter {
      stroke: var(--ink);
      stroke-width: 3.6;
    }

    .dial__num {
      font-family: var(--font);
      font-size: 19px;
      font-weight: 800;
      fill: var(--ink);
    }

    .dial__num--quarter {
      font-size: 22px;
    }

    .dial__minbadge {
      circle {
        fill: #2d7ff9;
        stroke: #fff;
        stroke-width: 1.5;
      }

      text {
        font-family: var(--font);
        font-size: 10.5px;
        font-weight: 800;
        fill: #fff;
      }
    }

    .hand {
      stroke-linecap: round;
    }

    .hand--shadow {
      stroke: rgba(44, 36, 64, 0.14);
      stroke-width: 10.5;
    }

    .hand--shadow-min {
      stroke: rgba(44, 36, 64, 0.14);
      stroke-width: 7;
    }

    .hand--hour {
      stroke: #e85d3f;
      stroke-width: 10;
    }

    .hand--minute {
      stroke: #2d7ff9;
      stroke-width: 6.5;
    }

    .hand--ghost-hour {
      stroke: var(--good);
      stroke-width: 11;
      opacity: 0.72;
    }

    .hand--ghost-minute {
      stroke: var(--good);
      stroke-width: 7.5;
      opacity: 0.82;
    }

    .knob {
      stroke: #fff;
      stroke-width: 2.5;
      transition: r 0.12s ease;
    }

    .knob--hour {
      fill: #e85d3f;
    }

    .knob--minute {
      fill: #2d7ff9;
    }

    .knob--active {
      stroke: var(--gold);
      stroke-width: 4;
    }

    .dial__hub {
      fill: #f0b238;
      stroke: #9c6218;
      stroke-width: 2;
    }

    .dial__hub-dot {
      fill: #fff4d1;
    }

    @keyframes clockPop {
      from {
        transform: scale(0.92);
      }
      to {
        transform: scale(1);
      }
    }

    @keyframes clockShake {
      0%,
      100% {
        transform: translateX(0);
      }
      20% {
        transform: translateX(-6px);
      }
      40% {
        transform: translateX(6px);
      }
      60% {
        transform: translateX(-3px);
      }
      80% {
        transform: translateX(3px);
      }
    }
  `,
})
export class ClockFace {
  readonly time = input.required<ClockTime>();
  /** Target hands overlaid in green after a wrong answer. */
  readonly ghostTime = input<ClockTime | null>(null);
  /** Show the 00..55 five-minute helper badges around the bezel. */
  readonly showMinutes = input(false);
  /** Show draggable tip knobs on the hands. */
  readonly interactive = input(false);
  /** Highlight whichever hand is currently being dragged. */
  readonly activeHand = input<ClockHand | null>(null);
  readonly state = input<ClockFaceState>('idle');
  readonly ariaLabel = input('Analog clock face');

  readonly ticks = TICKS;
  readonly numbers = NUMBERS;

  readonly angles = computed(() => handAngles(this.time()));
  readonly ghostAngles = computed(() => {
    const ghost = this.ghostTime();
    return ghost ? handAngles(ghost) : null;
  });
}
