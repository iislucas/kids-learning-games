/**
 * Lightweight side-scrolling platform trail physics for Adventure mode.
 *
 * Keeps the adventure playful and kinetic without ever frustrating a young
 * child: tapping "Walk On" (or the trail) strolls Momo/Kai rightward across
 * mossy stepping stones toward the next waiting creature; tapping Jump (or
 * Space/Up) leaps in a bouncy arc to hop over ledges and snatch floating trail
 * sparkles!
 *
 * Pure and Angular-free so jump arcs, platform landings, sparkle pickups, and
 * creature arrival/walk-away animations are unit-tested directly.
 */

export const TRAIL_WALK_SPEED = 230;
export const JUMP_VELOCITY = 430;
export const TRAIL_GRAVITY = 1320;
/** Horizontal distance between one creature encounter and the next. */
export const STRETCH_DISTANCE = 340;
/** Screen-relative X where the player stands on the trail (0..100%). */
export const PLAYER_SCREEN_X = 24;
/** Screen-relative X where an encountered creature stands facing the player. */
export const CREATURE_MEET_X = 72;

export interface TrailPlatform {
  id: number;
  /** World X coordinate of the platform's left edge (px). */
  x: number;
  /** Width in pixels. */
  width: number;
  /** Height above main ground path (px). */
  elevation: number;
}

export interface TrailSparkle {
  id: number;
  /** World X coordinate (px). */
  x: number;
  /** Height above ground path (px). */
  y: number;
  collected: boolean;
  emoji: string;
}

export interface TrailStageState {
  /** Total distance walked forward along the mountain trail (px). */
  worldX: number;
  /** World X where the next creature is waiting. */
  nextCreatureX: number;
  /** Player height above ground level (px, >= 0). */
  playerY: number;
  /** Player vertical velocity (px/s, positive = upward). */
  playerVy: number;
  /** True while player is moving forward toward the next creature. */
  walking: boolean;
  /** Squash/stretch visual factor on jump takeoff and landing. */
  squashY: number;
  /** World-space stepping ledges ahead & behind. */
  platforms: TrailPlatform[];
  /** Floating collectible sparkles above platforms for fun jumping. */
  sparkles: TrailSparkle[];
  /** Running count of sparkles snatched in this session. */
  sparklesPicked: number;
  nextId: number;
}

const SPARKLE_EMOJIS = ['✨', '⭐', '🌸', '🍀', '💫'] as const;

export function createTrailStage(
  random: () => number = Math.random,
): TrailStageState {
  const initial: TrailStageState = {
    worldX: 0,
    nextCreatureX: STRETCH_DISTANCE,
    playerY: 0,
    playerVy: 0,
    walking: false,
    squashY: 1,
    platforms: [],
    sparkles: [],
    sparklesPicked: 0,
    nextId: 1,
  };
  return populateStretch(initial, 80, STRETCH_DISTANCE - 70, random);
}

/** Schedules the next stretch of trail with platforms and floating sparkles. */
export function startNextStretch(
  state: TrailStageState,
  random: () => number = Math.random,
): TrailStageState {
  const nextCreatureX = state.worldX + STRETCH_DISTANCE;
  const pruned: TrailStageState = {
    ...state,
    nextCreatureX,
    walking: true,
    platforms: state.platforms.filter((p) => p.x + p.width > state.worldX - 180),
    sparkles: state.sparkles.filter((s) => !s.collected && s.x > state.worldX - 120),
  };
  return populateStretch(
    pruned,
    state.worldX + 75,
    nextCreatureX - 75,
    random,
  );
}

function populateStretch(
  state: TrailStageState,
  fromX: number,
  toX: number,
  random: () => number,
): TrailStageState {
  const platforms = [...state.platforms];
  const sparkles = [...state.sparkles];
  let nextId = state.nextId;

  const span = toX - fromX;
  if (span > 110) {
    const mid1 = fromX + span * (0.28 + random() * 0.14);
    const elev1 = 22 + Math.round(random() * 14);
    platforms.push({ id: nextId++, x: Math.round(mid1), width: 76, elevation: elev1 });
    sparkles.push({
      id: nextId++,
      x: Math.round(mid1 + 38),
      y: elev1 + 42,
      collected: false,
      emoji: SPARKLE_EMOJIS[nextId % SPARKLE_EMOJIS.length],
    });

    if (span > 170) {
      const mid2 = fromX + span * (0.68 + random() * 0.12);
      const elev2 = 34 + Math.round(random() * 16);
      platforms.push({ id: nextId++, x: Math.round(mid2), width: 70, elevation: elev2 });
      sparkles.push({
        id: nextId++,
        x: Math.round(mid2 + 35),
        y: elev2 + 48,
        collected: false,
        emoji: SPARKLE_EMOJIS[nextId % SPARKLE_EMOJIS.length],
      });
    }
  }

  return { ...state, platforms, sparkles, nextId };
}

/** Triggers a bouncy jump whenever the character is grounded (on path or platform). */
export function triggerJump(state: TrailStageState): TrailStageState {
  const floor = floorHeightAt(state.platforms, state.worldX);
  if (state.playerY > floor + 2) return state;
  return {
    ...state,
    playerVy: JUMP_VELOCITY,
    squashY: 1.14,
  };
}

/** Ground or stepping-stone elevation directly beneath `worldX`. */
export function floorHeightAt(
  platforms: readonly TrailPlatform[],
  worldX: number,
): number {
  let height = 0;
  for (const p of platforms) {
    if (worldX >= p.x - 10 && worldX <= p.x + p.width + 10) {
      if (p.elevation > height) height = p.elevation;
    }
  }
  return height;
}

export interface TrailStepResult {
  state: TrailStageState;
  reachedCreature: boolean;
  sparkleJustPicked: boolean;
}

/** Advances the trail character and jump physics by `dt` seconds. */
export function stepTrailStage(
  state: TrailStageState,
  dtSeconds: number,
): TrailStepResult {
  const dt = Math.max(0, Math.min(dtSeconds, 0.08));
  let worldX = state.worldX;
  let walking = state.walking;
  let reachedCreature = false;

  if (walking) {
    const nextX = worldX + TRAIL_WALK_SPEED * dt;
    if (nextX >= state.nextCreatureX) {
      worldX = state.nextCreatureX;
      walking = false;
      reachedCreature = true;
    } else {
      worldX = nextX;
    }
  }

  const prevFloor = floorHeightAt(state.platforms, state.worldX);
  const nextFloor = floorHeightAt(state.platforms, worldX);

  let playerY = state.playerY;
  let playerVy = state.playerVy;
  let squashY = state.squashY + (1 - state.squashY) * Math.min(1, dt * 12);

  // Automatic gentle hop when strolling onto a stepping stone so young kids
  // never snag on a ledge, while manual jumps soar higher for sparkles!
  if (walking && nextFloor > prevFloor && playerY <= prevFloor + 2) {
    playerVy = Math.max(playerVy, 260);
    squashY = 1.1;
  }

  if (playerY > nextFloor || playerVy > 0) {
    playerVy -= TRAIL_GRAVITY * dt;
    playerY += playerVy * dt;
    if (playerY <= nextFloor) {
      playerY = nextFloor;
      if (playerVy < -140) squashY = 0.86;
      playerVy = 0;
    }
  } else {
    playerY = nextFloor;
    playerVy = 0;
  }

  // Pick up any floating trail sparkle within reach of the character.
  let sparkleJustPicked = false;
  let sparklesPicked = state.sparklesPicked;
  const sparkles = state.sparkles.map((s) => {
    if (s.collected) return s;
    const dx = Math.abs(s.x - worldX);
    const dy = Math.abs(s.y - (playerY + 42));
    if (dx < 34 && dy < 44) {
      sparkleJustPicked = true;
      sparklesPicked++;
      return { ...s, collected: true };
    }
    return s;
  });

  return {
    reachedCreature,
    sparkleJustPicked,
    state: {
      ...state,
      worldX,
      walking,
      playerY,
      playerVy,
      squashY,
      sparkles,
      sparklesPicked,
    },
  };
}
