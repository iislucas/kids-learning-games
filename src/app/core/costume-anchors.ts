import { Direction } from '../explore/explorer';

/**
 * Percentage-based head and foot anchor points for seasonal character costumes
 * (Santa hat + winter boots in Christmas mode, witch hat in a future Halloween
 * mode, etc.).
 *
 * Measured directly against the shipped Momo and Kai pose/walk sheets so the
 * hat nests neatly between Momo's ears or over Kai's crest, and the boots
 * follow each stride and happy celebration kick. Any custom character generated
 * in the media studio falls back to sensible centred proportions.
 */

export interface PiecePlacement {
  /** Horizontal centre as a percentage of the sprite box width (0..100). */
  left: number;
  /** Vertical anchor (top for hat, bottom-centre for boot) as % of sprite height. */
  top: number;
  /** Width as a percentage of the sprite box width. */
  width: number;
  /** Rotation in degrees. */
  rotate: number;
  /** Mirror horizontally so the accessory faces left instead of right. */
  flipX: boolean;
}

export interface CostumePlacement {
  hat: PiecePlacement;
  boots: readonly [PiecePlacement, PiecePlacement];
}

function boot(
  left: number,
  top: number,
  width: number,
  flipX: boolean,
  rotate = 0,
): PiecePlacement {
  return { left, top, width, rotate, flipX };
}

function hat(
  left: number,
  top: number,
  width: number,
  rotate = 0,
  flipX = false,
): PiecePlacement {
  return { left, top, width, rotate, flipX };
}

// ── Pose sheets (8 frames: 0-1 idle, 2-3 correct, 4-5 wrong, 6-7 celebrate) ──

const MOMO_POSES: readonly CostumePlacement[] = [
  // 0: idle calm
  { hat: hat(40, 10, 44, -6), boots: [boot(29, 92, 23, true), boot(52, 92, 23, false)] },
  // 1: idle blinking / slight turn
  { hat: hat(39, 13, 43, -4), boots: [boot(35, 92, 22, true), boot(50, 92, 22, false)] },
  // 2: correct arms lifting
  { hat: hat(46, 11, 44, -4), boots: [boot(35, 92, 23, true), boot(58, 92, 23, false)] },
  // 3: correct big cheer
  { hat: hat(46, 10, 44, 3), boots: [boot(33, 92, 23, true), boot(59, 92, 23, false)] },
  // 4: wrong gentle head tilt
  { hat: hat(44, 11, 44, -13), boots: [boot(37, 92, 23, true), boot(58, 92, 23, false)] },
  // 5: wrong thumbs up
  { hat: hat(45, 11, 44, -5), boots: [boot(37, 92, 23, true), boot(57, 92, 23, false)] },
  // 6: celebrate jump
  { hat: hat(47, 9, 44, 4), boots: [boot(38, 86, 22, true, 12), boot(59, 92, 22, false, -6)] },
  // 7: celebrate happy kick
  { hat: hat(48, 9, 44, 8), boots: [boot(48, 92, 22, true), boot(84, 75, 22, false, -42)] },
];

const KAI_POSES: readonly CostumePlacement[] = [
  // 0: idle calm
  { hat: hat(55, 8, 46, 4), boots: [boot(46, 92, 21, true), boot(69, 92, 21, false)] },
  // 1: idle blinking
  { hat: hat(56, 8, 46, 4), boots: [boot(47, 92, 21, true), boot(69, 92, 21, false)] },
  // 2: correct arms lifting
  { hat: hat(51, 8, 46, 2), boots: [boot(40, 92, 21, true), boot(64, 92, 21, false)] },
  // 3: correct big cheer
  { hat: hat(53, 7, 46, 5), boots: [boot(40, 92, 21, true), boot(63, 92, 21, false)] },
  // 4: wrong head tilt
  { hat: hat(46, 10, 46, -10), boots: [boot(39, 92, 21, true), boot(63, 92, 21, false)] },
  // 5: wrong thumbs up
  { hat: hat(48, 8, 46, -4), boots: [boot(38, 92, 21, true), boot(62, 92, 21, false)] },
  // 6: celebrate jump
  { hat: hat(49, 7, 46, 3), boots: [boot(40, 89, 20, true, 10), boot(63, 89, 20, false, -10)] },
  // 7: celebrate happy kick
  { hat: hat(44, 8, 46, -8), boots: [boot(47, 92, 20, true), boot(82, 76, 20, false, -34)] },
];

const GENERIC_POSE: CostumePlacement = {
  hat: hat(50, 8, 46, 0),
  boots: [boot(38, 92, 22, true), boot(62, 92, 22, false)],
};

export function poseCostumeLayout(
  characterId: string,
  frame: number,
): CostumePlacement {
  const table =
    characterId === 'momo'
      ? MOMO_POSES
      : characterId === 'kai'
        ? KAI_POSES
        : null;
  if (!table) return GENERIC_POSE;
  return table[Math.max(0, Math.min(frame, table.length - 1))];
}

// ── Walk sheets (8 directions × 4 stride frames) ────────────────────────────

interface WalkBase {
  headX: number;
  headY: number;
  leftFootX: number;
  rightFootX: number;
  facing: 'front' | 'left' | 'right';
}

const MOMO_WALK: Record<Direction, WalkBase> = {
  s: { headX: 46, headY: 9, leftFootX: 39, rightFootX: 55, facing: 'front' },
  sw: { headX: 40, headY: 11, leftFootX: 34, rightFootX: 52, facing: 'left' },
  w: { headX: 37, headY: 10, leftFootX: 28, rightFootX: 49, facing: 'left' },
  nw: { headX: 44, headY: 11, leftFootX: 36, rightFootX: 51, facing: 'left' },
  n: { headX: 49, headY: 9, leftFootX: 41, rightFootX: 57, facing: 'front' },
  ne: { headX: 44, headY: 11, leftFootX: 36, rightFootX: 52, facing: 'right' },
  e: { headX: 57, headY: 9, leftFootX: 50, rightFootX: 67, facing: 'right' },
  se: { headX: 44, headY: 10, leftFootX: 35, rightFootX: 52, facing: 'right' },
};

const KAI_WALK: Record<Direction, WalkBase> = {
  s: { headX: 50, headY: 8, leftFootX: 40, rightFootX: 60, facing: 'front' },
  sw: { headX: 48, headY: 9, leftFootX: 37, rightFootX: 57, facing: 'left' },
  w: { headX: 54, headY: 9, leftFootX: 42, rightFootX: 64, facing: 'left' },
  nw: { headX: 45, headY: 9, leftFootX: 34, rightFootX: 56, facing: 'left' },
  n: { headX: 50, headY: 8, leftFootX: 40, rightFootX: 60, facing: 'front' },
  ne: { headX: 47, headY: 9, leftFootX: 35, rightFootX: 58, facing: 'right' },
  e: { headX: 55, headY: 8, leftFootX: 45, rightFootX: 66, facing: 'right' },
  se: { headX: 50, headY: 9, leftFootX: 40, rightFootX: 60, facing: 'right' },
};

export function walkCostumeLayout(
  characterId: string,
  direction: Direction,
  frame: number,
): CostumePlacement {
  const table = characterId === 'kai' ? KAI_WALK : MOMO_WALK;
  const base = table[direction];
  const step = frame % 4;
  // Frames 1 and 3 are the left/right stride peaks; 0 and 2 are feet together.
  const leftLift = step === 1 ? -4 : 0;
  const rightLift = step === 3 ? -4 : 0;
  const sideSwing =
    base.facing === 'front' ? 0 : step === 1 ? -5 : step === 3 ? 5 : 0;
  const bob = step === 1 || step === 3 ? -1.5 : 0;

  const flipHat = base.facing === 'left';
  const hatTilt = base.facing === 'left' ? 7 : base.facing === 'right' ? -7 : -3;

  const leftFlip = base.facing === 'right' ? false : true;
  const rightFlip = base.facing === 'left' ? true : false;

  return {
    hat: hat(base.headX, base.headY + bob, 46, hatTilt, flipHat),
    boots: [
      boot(base.leftFootX + sideSwing, 91 + leftLift, 23, leftFlip),
      boot(base.rightFootX - sideSwing, 91 + rightLift, 23, rightFlip),
    ],
  };
}
