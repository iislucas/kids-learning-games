import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  output,
} from '@angular/core';
import { TrailZone } from '../../adventure/curriculum';
import {
  TrailStageState,
  WorldCreature,
} from '../../adventure/trail-physics';
import { assetUrl } from '../../media/default-pack';
import { CharacterDef } from '../../media/media.types';
import { WalkSprite } from '../walk-sprite/walk-sprite';

export type StageMood = 'exploring' | 'puzzle' | 'celebrating' | 'frowning';

/**
 * The tall, interactive side-scrolling platformer viewport for Mountain Trail
 * Adventure.
 *
 * Claims most of the screen while exploring (so kids have generous vertical
 * space to jump across stepping ledges and over creatures), then smoothly
 * zooms in to frame the player and creature face-to-face during a riddle.
 */
@Component({
  selector: 'app-trail-stage',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [WalkSprite],
  template: `
    <section
      class="trail-stage"
      [class.trail-stage--zoomed]="zoomed()"
      [class.trail-stage--snowy]="snowy()"
      [class.trail-stage--dark]="zone().darkSky"
      [style.--sky-top]="zone().skyTop"
      [style.--sky-bottom]="zone().skyBottom"
      [style.--mt-far]="zone().mountainFar"
      [style.--mt-near]="zone().mountainNear"
      [style.--ground]="zone().ground"
      [style.--path]="zone().path"
      (click)="onStageClick()"
    >
      @if (banner(); as text) {
        <div class="trail-banner" role="status">{{ text }}</div>
      }

      @if (!zoomed() && nextWaitingHint(); as hint) {
        <div
          class="ahead-hint"
          [class.ahead-hint--left]="hint === 'left'"
          aria-hidden="true"
        >
          {{
            hint === 'right'
              ? french()
                ? 'Ami devant →'
                : 'Friend ahead →'
              : french()
                ? '← Ami derrière'
                : '← Friend back here'
          }}
        </div>
      }

      @if (zone().darkSky) {
        <div class="sky-stars" aria-hidden="true"></div>
      }

      <!-- Zooming camera wrapper: zooms cleanly around the pair during an encounter. -->
      <div class="camera" [class.camera--zoomed]="zoomed()">
        <!-- Drifting soft clouds -->
        <div
          class="clouds"
          aria-hidden="true"
          [style.transform]="'translateX(' + cloudOffset() + 'px)'"
        ></div>

        <!-- Distant & mid parallax mountains -->
        <div
          class="parallax parallax--far"
          aria-hidden="true"
          [style.transform]="'translateX(' + farOffset() + 'px)'"
        ></div>
        <div
          class="parallax parallax--near"
          aria-hidden="true"
          [style.transform]="'translateX(' + nearOffset() + 'px)'"
        ></div>

        <!-- Cozy trailhead wooden post near x = -55 -->
        @if (trailheadVisible()) {
          <div
            class="trailhead"
            aria-hidden="true"
            [style.left]="'calc(50% + ' + trailheadOffset() + 'px)'"
          >
            🏡
          </div>
        }

        <!-- Multi-tier stepping-stone ledges -->
        @for (plat of visiblePlatforms(); track plat.id) {
          <div
            class="ledge"
            aria-hidden="true"
            [style.left]="'calc(50% + ' + plat.screenPx + 'px)'"
            [style.bottom.px]="38 + plat.elevation"
            [style.width.px]="plat.width"
          ></div>
        }

        <!-- Floating trail sparkles to jump for -->
        @for (sp of visibleSparkles(); track sp.id) {
          <span
            class="trail-sparkle"
            aria-hidden="true"
            [style.left]="'calc(50% + ' + sp.screenPx + 'px)'"
            [style.bottom.px]="40 + sp.y"
            >{{ sp.emoji }}</span
          >
        }

        <!-- Persistent creatures along the trail (walk past or jump over them!) -->
        @for (c of visibleCreatures(); track c.uid) {
          <div
            class="creature"
            [class.creature--active]="c.status === 'active'"
            [class.creature--happy]="
              c.status === 'active' && mood() === 'celebrating'
            "
            [class.creature--frown]="
              (c.status === 'active' && mood() === 'frowning') ||
              c.status === 'missed'
            "
            [class.creature--solved]="c.status === 'solved'"
            [class.creature--face-right]="c.facing === 'right'"
            [style.left]="'calc(50% + ' + c.screenPx + 'px)'"
          >
            @if (c.status === 'waiting') {
              <span class="creature__badge" aria-hidden="true">❓</span>
            } @else if (c.status === 'active' && mood() === 'puzzle') {
              <span class="creature__badge" aria-hidden="true">💬</span>
            } @else if (c.status === 'active' && mood() === 'celebrating') {
              <span class="creature__badge creature__badge--happy" aria-hidden="true">
                {{ giftEmoji() ?? '🎉' }}
              </span>
            } @else if (
              (c.status === 'active' && mood() === 'frowning') ||
              c.status === 'missed'
            ) {
              <span class="creature__badge creature__badge--frown" aria-hidden="true">
                😔
              </span>
            } @else if (c.status === 'solved') {
              <span class="creature__badge creature__badge--solved" aria-hidden="true">
                {{ c.giftEmoji ?? '✨' }}
              </span>
            }

            <img
              class="creature__sprite"
              [src]="img(c.encounter.creature.file)"
              [alt]="c.encounter.creature.name + ', ' + c.encounter.creature.title"
            />
          </div>
        }

        <!-- Ground path strip -->
        <div class="trail-ground" aria-hidden="true">
          <div
            class="trail-ground__pebbles"
            [style.transform]="'translateX(' + groundOffset() + 'px)'"
          ></div>
        </div>

        <!-- Player character (freely walking left/right and jumping over ledges & creatures!) -->
        <div
          class="hero"
          [class.hero--tappable]="mood() === 'puzzle'"
          [style.left]="'calc(50% + ' + heroOffset() + 'px)'"
          [style.bottom.px]="30 + stage().playerY"
          [style.transform]="
            'translateX(-50%) scale(' + playerScaleX() + ', ' + stage().squashY + ')'
          "
          (click)="onHeroClick($event)"
        >
          <app-walk-sprite
            [character]="character()"
            [direction]="stage().facing"
            [moving]="stage().moving"
            [size]="82"
          />
        </div>
      </div>
    </section>
  `,
  styles: `
    :host {
      display: flex;
      flex: 1 1 auto;
      min-height: 0;
    }

    :host(.stage-host--zoomed) {
      flex: 0 0 auto;
    }

    .trail-stage {
      position: relative;
      flex: 1 1 auto;
      width: 100%;
      min-height: 290px;
      border-radius: var(--radius);
      overflow: hidden;
      background: linear-gradient(180deg, var(--sky-top), var(--sky-bottom));
      box-shadow:
        inset 0 2px 12px rgba(44, 36, 64, 0.14),
        0 4px 0 var(--line);
      cursor: pointer;
      user-select: none;
      touch-action: manipulation;
      transition: min-height 0.35s cubic-bezier(0.22, 1, 0.36, 1);
    }

    .trail-stage--zoomed {
      min-height: 172px;
      height: 172px;
      cursor: default;
    }

    .trail-stage--snowy {
      background: linear-gradient(180deg, #b8dcfb, #eef7ff);
      --mt-far: #a5c6e4;
      --mt-near: #86b0d8;
      --ground: #cfe5f8;
      --path: #ffffff;
    }

    .trail-stage--dark.trail-stage--snowy {
      background: linear-gradient(180deg, #2d3e76, #7a98cf);
      --mt-far: #758dc4;
      --mt-near: #5c75b0;
      --ground: #9bb8e2;
      --path: #eef5ff;
    }

    .camera {
      position: absolute;
      inset: 0;
      transform-origin: 50% 88%;
      transition: transform 0.42s cubic-bezier(0.22, 1, 0.36, 1);
    }

    .camera--zoomed {
      transform: scale(1.26);
    }

    .trail-banner {
      position: absolute;
      top: 10px;
      left: 50%;
      transform: translateX(-50%);
      z-index: 14;
      padding: 5px 14px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.94);
      font-weight: 800;
      font-size: 0.88rem;
      box-shadow: 0 3px 10px rgba(31, 42, 61, 0.18);
      white-space: nowrap;
    }

    .ahead-hint {
      position: absolute;
      top: 10px;
      right: 10px;
      z-index: 12;
      padding: 4px 10px;
      border-radius: 999px;
      background: rgba(255, 255, 255, 0.86);
      font-weight: 800;
      font-size: 0.78rem;
      color: var(--ink);
      box-shadow: 0 2px 6px rgba(31, 42, 61, 0.14);
      pointer-events: none;
    }

    .ahead-hint--left {
      right: auto;
      left: 10px;
    }

    .sky-stars {
      position: absolute;
      inset: 0 0 42% 0;
      background-image:
        radial-gradient(2px 2px at 14% 22%, #fff, transparent),
        radial-gradient(2px 2px at 38% 15%, #fff7cc, transparent),
        radial-gradient(2px 2px at 66% 28%, #fff, transparent),
        radial-gradient(1.5px 1.5px at 84% 18%, #fff, transparent),
        radial-gradient(2px 2px at 52% 38%, #fff7cc, transparent);
      opacity: 0.85;
      pointer-events: none;
    }

    .clouds {
      position: absolute;
      top: 22px;
      left: -360px;
      width: calc(100% + 720px);
      height: 54px;
      background-image:
        radial-gradient(36px 18px at 80px 30px, rgba(255, 255, 255, 0.72) 95%, transparent),
        radial-gradient(26px 14px at 105px 24px, rgba(255, 255, 255, 0.72) 95%, transparent),
        radial-gradient(42px 20px at 260px 26px, rgba(255, 255, 255, 0.65) 95%, transparent);
      background-size: 360px 54px;
      background-repeat: repeat-x;
      pointer-events: none;
    }

    .parallax {
      position: absolute;
      left: -360px;
      width: calc(100% + 720px);
      pointer-events: none;
      background-repeat: repeat-x;
    }

    .parallax--far {
      bottom: 44px;
      height: 150px;
      background-image:
        radial-gradient(135px 124px at 95px 100%, var(--mt-far) 98%, transparent),
        radial-gradient(155px 144px at 265px 100%, var(--mt-far) 98%, transparent);
      background-size: 360px 150px;
      opacity: 0.85;
    }

    .parallax--near {
      bottom: 34px;
      height: 92px;
      background-image:
        radial-gradient(120px 80px at 70px 100%, var(--mt-near) 98%, transparent),
        radial-gradient(140px 88px at 245px 100%, var(--mt-near) 98%, transparent);
      background-size: 360px 92px;
    }

    .trailhead {
      position: absolute;
      bottom: 34px;
      transform: translateX(-50%);
      font-size: 2.1rem;
      line-height: 1;
      z-index: 2;
      pointer-events: none;
      filter: drop-shadow(0 3px 2px rgba(44, 36, 64, 0.2));
    }

    .trail-ground {
      position: absolute;
      inset: auto 0 0;
      height: 40px;
      background: linear-gradient(180deg, var(--path) 0 19px, var(--ground) 19px 100%);
      border-top: 3px solid rgba(255, 255, 255, 0.55);
      overflow: hidden;
      z-index: 3;
    }

    .trail-ground__pebbles {
      position: absolute;
      top: 6px;
      left: -64px;
      width: calc(100% + 192px);
      height: 10px;
      background-image:
        radial-gradient(4px 2.5px at 14px 5px, rgba(44, 36, 64, 0.14) 90%, transparent),
        radial-gradient(3px 2px at 44px 7px, rgba(44, 36, 64, 0.11) 90%, transparent);
      background-size: 64px 10px;
      background-repeat: repeat-x;
    }

    .ledge {
      position: absolute;
      height: 15px;
      border-radius: 999px;
      background: linear-gradient(180deg, #ffffff 0 4px, var(--ground) 4px 100%);
      box-shadow: 0 4px 0 rgba(44, 36, 64, 0.22);
      pointer-events: none;
      z-index: 3;
    }

    .trail-sparkle {
      position: absolute;
      transform: translate(-50%, 0);
      font-size: 1.3rem;
      z-index: 4;
      pointer-events: none;
      animation: floatSparkle 1.3s ease-in-out infinite alternate;
      filter: drop-shadow(0 2px 3px rgba(44, 36, 64, 0.22));
    }

    @keyframes floatSparkle {
      to {
        transform: translate(-50%, -8px);
      }
    }

    .hero {
      position: absolute;
      z-index: 6;
      transform-origin: 50% 100%;
      filter: drop-shadow(0 4px 3px rgba(44, 36, 64, 0.25));
      pointer-events: none;
    }

    .hero--tappable {
      pointer-events: auto;
      cursor: pointer;
    }

    .creature {
      position: absolute;
      bottom: 30px;
      z-index: 5;
      transform: translateX(-50%);
      display: grid;
      justify-items: center;
      pointer-events: none;
    }

    .creature__sprite {
      height: 86px;
      width: auto;
      display: block;
      filter: drop-shadow(0 4px 3px rgba(44, 36, 64, 0.25));
      animation: creatureBob 2s ease-in-out infinite;
    }

    .creature--face-right .creature__sprite {
      transform: scaleX(-1);
    }

    .creature--happy .creature__sprite {
      animation: creatureJoy 0.4s ease-in-out infinite alternate;
    }

    .creature--frown .creature__sprite {
      animation: none;
      filter: saturate(0.84) drop-shadow(0 3px 2px rgba(44, 36, 64, 0.2));
    }

    .creature--solved .creature__sprite {
      animation: creatureBob 2.6s ease-in-out infinite;
    }

    @keyframes creatureBob {
      50% {
        transform: translateY(-4px);
      }
    }

    @keyframes creatureJoy {
      to {
        transform: translateY(-12px) scale(1.06);
      }
    }

    .creature__badge {
      margin-bottom: -3px;
      padding: 2px 7px;
      border-radius: 999px;
      background: #fff;
      font-size: 0.92rem;
      box-shadow: 0 2px 6px rgba(44, 36, 64, 0.18);
    }

    .creature__badge--happy,
    .creature__badge--solved {
      background: #fff7d6;
    }

    .creature__badge--frown {
      background: #ffeef0;
    }

    @media (prefers-reduced-motion: reduce) {
      .camera,
      .trail-stage {
        transition: none;
      }
      .trail-sparkle,
      .creature__sprite {
        animation: none;
      }
    }
  `,
})
export class TrailStage {
  readonly stage = input.required<TrailStageState>();
  readonly character = input.required<CharacterDef>();
  readonly zone = input.required<TrailZone>();
  readonly mood = input<StageMood>('exploring');
  readonly zoomed = input(false);
  readonly snowy = input(false);
  readonly french = input(false);
  readonly banner = input<string | null>(null);
  readonly giftEmoji = input<string | null>(null);

  readonly jumpRequested = output<void>();
  readonly heroTapped = output<void>();

  readonly cloudOffset = computed(() => -(((this.stage().cameraX * 0.08) % 360 + 360) % 360));
  readonly farOffset = computed(() => -(((this.stage().cameraX * 0.18) % 360 + 360) % 360));
  readonly nearOffset = computed(() => -(((this.stage().cameraX * 0.42) % 360 + 360) % 360));
  readonly groundOffset = computed(() => -(((this.stage().cameraX) % 64 + 64) % 64));

  readonly heroOffset = computed(
    () => Math.round((this.stage().playerX - this.stage().cameraX) * 10) / 10,
  );

  readonly trailheadOffset = computed(() => Math.round(-62 - this.stage().cameraX));
  readonly trailheadVisible = computed(
    () => Math.abs(this.trailheadOffset()) < 360,
  );

  readonly playerScaleX = computed(() => {
    const sy = this.stage().squashY;
    return Math.round((2 - sy) * 100) / 100;
  });

  readonly visiblePlatforms = computed(() => {
    const cam = this.stage().cameraX;
    return this.stage()
      .platforms.map((p) => ({ ...p, screenPx: Math.round(p.x - cam) }))
      .filter((p) => p.screenPx > -380 && p.screenPx < 380);
  });

  readonly visibleSparkles = computed(() => {
    const cam = this.stage().cameraX;
    return this.stage()
      .sparkles.filter((s) => !s.collected)
      .map((s) => ({ ...s, screenPx: Math.round(s.x - cam) }))
      .filter((s) => s.screenPx > -360 && s.screenPx < 360);
  });

  readonly visibleCreatures = computed(() => {
    const cam = this.stage().cameraX;
    return this.stage()
      .creatures.map((c: WorldCreature) => ({
        ...c,
        screenPx: Math.round(c.x - cam),
      }))
      .filter((c) => c.screenPx > -380 && c.screenPx < 380);
  });

  /** Gently points toward the nearest waiting creature if it's currently off-screen. */
  readonly nextWaitingHint = computed<'left' | 'right' | null>(() => {
    const cam = this.stage().cameraX;
    const waiting = this.stage().creatures.find((c) => c.status === 'waiting');
    if (!waiting) return null;
    const dx = waiting.x - cam;
    if (dx > 185) return 'right';
    if (dx < -185) return 'left';
    return null;
  });

  img(file: string): string {
    return assetUrl(file);
  }

  onStageClick(): void {
    if (!this.zoomed()) {
      this.jumpRequested.emit();
    }
  }

  onHeroClick(event: Event): void {
    if (this.mood() !== 'puzzle') return;
    event.stopPropagation();
    this.heroTapped.emit();
  }
}
