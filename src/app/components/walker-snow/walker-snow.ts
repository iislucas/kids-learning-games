import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import {
  FootSnowPuff,
  SnowClump,
  SnowFootprint,
} from '../../explore/walker-snow';

/**
 * Renders the walker's interactive snow effects directly inside the map world:
 * soft bootprints behind the character (`z-index: 4`) and accumulated/shed snow
 * clumps plus kicked-up foot snow puffs in front (`z-index: 6`).
 *
 * `display: contents` keeps each layer in `.world`'s stacking context so
 * `.walker` (`z-index: 5`) naturally sandwiches between prints and snow.
 */
@Component({
  selector: 'app-walker-snow',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (fp of footprints(); track fp.id) {
      <span
        class="snow-print"
        aria-hidden="true"
        [style.left.px]="fp.x"
        [style.top.px]="fp.y"
        [style.opacity]="fp.opacity"
        [style.transform]="'translate(-50%, -50%) rotate(' + fp.angleDeg + 'deg)'"
      ></span>
    }

    @for (clump of clumps(); track clump.id) {
      <span
        class="snow-clump"
        [class.snow-clump--sparkle]="clump.sparkle"
        [class.snow-clump--clinging]="clump.phase === 'clinging'"
        aria-hidden="true"
        [style.left.px]="clump.x"
        [style.top.px]="clump.y"
        [style.width.px]="clump.size"
        [style.height.px]="clump.size"
        [style.opacity]="clump.opacity"
        [style.transform]="
          'translate(-50%, -50%) scale(' +
          clump.scaleX +
          ', ' +
          clump.scaleY +
          ') rotate(' +
          clump.rotation +
          'deg)'
        "
      ></span>
    }

    @for (puff of footPuffs(); track puff.id) {
      <span
        class="snow-puff"
        [class.snow-puff--sparkle]="puff.sparkle"
        aria-hidden="true"
        [style.left.px]="puff.x"
        [style.top.px]="puff.y"
        [style.width.px]="puff.size"
        [style.height.px]="puff.size"
        [style.opacity]="puff.opacity"
        [style.transform]="'translate(-50%, -50%) scale(' + puff.scale + ')'"
      ></span>
    }
  `,
  styles: `
    :host {
      display: contents;
    }

    .snow-print {
      position: absolute;
      width: 15px;
      height: 9px;
      border-radius: 50%;
      pointer-events: none;
      z-index: 4;
      background: rgba(108, 154, 206, 0.36);
      box-shadow:
        inset 0 1.5px 2px rgba(48, 88, 138, 0.36),
        0 1px 0 rgba(255, 255, 255, 0.88);
    }

    .snow-clump,
    .snow-puff {
      position: absolute;
      pointer-events: none;
      z-index: 6;
      will-change: transform, opacity;
    }

    .snow-clump {
      border-radius: 54% 46% 48% 52% / 56% 48% 52% 44%;
      background: radial-gradient(circle at 35% 30%, #ffffff 55%, #dff0ff 100%);
      box-shadow:
        0 1.5px 3px rgba(45, 92, 150, 0.4),
        inset 0 -1px 1.5px rgba(164, 206, 245, 0.78);
    }

    .snow-puff {
      border-radius: 50%;
      background: radial-gradient(circle at 38% 35%, #ffffff 48%, #d4ebff 100%);
      box-shadow: 0 1.5px 3px rgba(48, 96, 156, 0.42);
    }

    .snow-clump--sparkle,
    .snow-puff--sparkle {
      border-radius: 0;
      background: #ffffff;
      box-shadow: none;
      clip-path: polygon(
        50% 0%,
        64% 36%,
        100% 50%,
        64% 64%,
        50% 100%,
        36% 64%,
        0% 50%,
        36% 36%
      );
      filter: drop-shadow(0 0 2px rgba(56, 120, 198, 0.85));
    }
  `,
})
export class WalkerSnow {
  readonly clumps = input<readonly SnowClump[]>([]);
  readonly footPuffs = input<readonly FootSnowPuff[]>([]);
  readonly footprints = input<readonly SnowFootprint[]>([]);
}
