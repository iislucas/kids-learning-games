import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { ThemeService } from '../../core/theme.service';

interface Flake {
  id: number;
  left: number;
  size: number;
  duration: number;
  delay: number;
  drift: number;
  glyph: string;
}

interface Bulb {
  id: number;
  left: number;
  colour: string;
  delay: number;
}

/** Deterministic flake distribution so the snowfall feels organic without Math.random in SSR/tests. */
const FLAKES: readonly Flake[] = Array.from({ length: 22 }, (_, i) => ({
  id: i,
  left: ((i * 37 + 11) % 96) + 2,
  size: i % 3 === 0 ? 15 : i % 2 === 0 ? 11 : 8,
  duration: 7.5 + ((i * 19) % 70) / 10,
  delay: -(((i * 23) % 100) / 10),
  drift: ((i % 2 === 0 ? 1 : -1) * (14 + ((i * 7) % 24))),
  glyph: i % 4 === 0 ? '❄' : '•',
}));

const BULB_COLOURS = ['#e8484f', '#ffca3a', '#1e8f55', '#58b4ff'];
const BULBS: readonly Bulb[] = Array.from({ length: 14 }, (_, i) => ({
  id: i,
  left: (i + 0.5) * (100 / 14),
  colour: BULB_COLOURS[i % BULB_COLOURS.length],
  delay: (i % 4) * 0.45,
}));

/**
 * Lightweight, pointer-transparent seasonal decorations layered over the app
 * when a themed ambient effect is active (gentle snowfall + twinkling fairy
 * lights for Christmas).
 *
 * Uses pure CSS animations on a small fixed set of elements and turns motion
 * off automatically when `prefers-reduced-motion` is set.
 */
@Component({
  selector: 'app-theme-overlay',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (ambient() === 'snow') {
      <div class="garland" aria-hidden="true">
        <div class="garland__wire"></div>
        @for (bulb of bulbs; track bulb.id) {
          <span
            class="garland__bulb"
            [style.left.%]="bulb.left"
            [style.--bulb]="bulb.colour"
            [style.animation-delay.s]="bulb.delay"
          ></span>
        }
      </div>

      <div class="snow" aria-hidden="true">
        @for (flake of flakes; track flake.id) {
          <span
            class="snow__flake"
            [style.left.%]="flake.left"
            [style.font-size.px]="flake.size"
            [style.animation-duration.s]="flake.duration"
            [style.animation-delay.s]="flake.delay"
            [style.--drift.px]="flake.drift"
            >{{ flake.glyph }}</span
          >
        }
      </div>
    }
  `,
  styles: `
    .garland {
      position: fixed;
      top: 0;
      left: 0;
      right: 0;
      height: 18px;
      pointer-events: none;
      z-index: 40;
      overflow: hidden;
    }

    .garland__wire {
      position: absolute;
      top: -6px;
      left: -4px;
      right: -4px;
      height: 12px;
      border-bottom: 2px solid rgba(30, 82, 54, 0.45);
      border-radius: 50%;
    }

    .garland__bulb {
      position: absolute;
      top: 4px;
      width: 7px;
      height: 9px;
      border-radius: 50% 50% 55% 55%;
      background: var(--bulb);
      box-shadow: 0 0 8px 2px color-mix(in srgb, var(--bulb) 75%, white);
      transform: translateX(-50%);
      animation: twinkle 2.4s ease-in-out infinite alternate;
    }

    .snow {
      position: fixed;
      inset: 0;
      overflow: hidden;
      pointer-events: none;
      z-index: 35;
    }

    .snow__flake {
      position: absolute;
      top: -24px;
      color: #ffffff;
      text-shadow: 0 1px 4px rgba(84, 142, 204, 0.55);
      opacity: 0.85;
      line-height: 1;
      will-change: transform;
      animation-name: snowfall;
      animation-timing-function: linear;
      animation-iteration-count: infinite;
    }

    @keyframes twinkle {
      from {
        opacity: 0.55;
        transform: translateX(-50%) scale(0.92);
      }
      to {
        opacity: 1;
        transform: translateX(-50%) scale(1.08);
      }
    }

    @keyframes snowfall {
      0% {
        transform: translate3d(0, -10px, 0) rotate(0deg);
        opacity: 0;
      }
      10% {
        opacity: 0.85;
      }
      85% {
        opacity: 0.8;
      }
      100% {
        transform: translate3d(var(--drift, 18px), 104vh, 0) rotate(220deg);
        opacity: 0;
      }
    }

    @media (prefers-reduced-motion: reduce) {
      .snow {
        display: none;
      }
      .garland__bulb {
        animation: none;
        opacity: 0.9;
      }
    }
  `,
})
export class ThemeOverlay {
  private readonly themeService = inject(ThemeService);

  readonly ambient = computed(() => this.themeService.theme().ambient);
  readonly flakes = FLAKES;
  readonly bulbs = BULBS;
}
