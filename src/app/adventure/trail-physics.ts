/**
 * Free-roaming side-scrolling platformer physics for Mountain Trail Adventure.
 *
 * Players control left/right movement and jump freely anytime (including a
 * playful mid-air second hop) across multi-height mossy stepping stones to
 * catch floating sparkles. Friendly storybook creatures wait along the trail;
 * walking close to a waiting creature zooms in for its riddle, and afterwards
 * the creature remains in the world so the player can walk past or jump right
 * over it on the way to the next friend.
 *
 * Pure and Angular-free so movement, one-way platforms, double-jumping,
 * proximity encounter triggers, and persistent creatures are unit-tested
 * directly.
 */

import { PlannedEncounter } from './curriculum';

export const TRAIL_MOVE_SPEED = 245;
export const JUMP_VELOCITY = 500;
export const DOUBLE_JUMP_VELOCITY = 435;
export const TRAIL_GRAVITY = 1360;

/** Distance between consecutive waiting creatures along the trail (px). */
export const CREATURE_SPACING = 440;
/** Distance at which approaching a waiting creature triggers its encounter. */
export const ENCOUNTER_TRIGGER_DIST = 66;
/** Left-most world boundary so the player cannot wander off into empty space. */
export const TRAIL_MIN_X = -120;
/** How far a disappointed creature shuffles away on a wrong answer (px). */
export const CREATURE_SULK_DISTANCE = 85;
/** Shuffle speed of a disappointed creature walking a bit away (px/s). */
export const CREATURE_SULK_SPEED = 110;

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

export type WorldCreatureStatus = 'waiting' | 'active' | 'solved' | 'missed';

export interface WorldCreature {
  uid: number;
  encounter: PlannedEncounter;
  /** World X position along the trail. */
  x: number;
  /** Which way the creature faces ('left' looks back toward incoming hero). */
  facing: 'left' | 'right';
  status: WorldCreatureStatus;
  /** Treasure emoji displayed proudly after being solved. */
  giftEmoji?: string;
  /** Optional target X when shuffling a bit away after a missed riddle. */
  sulkTargetX?: number;
}

export interface TrailStageState {
  /** Player world X coordinate along the trail (px). */
  playerX: number;
  /** Smooth camera center X coordinate (px). */
  cameraX: number;
  /** Player height above main ground path (px, >= 0). */
  playerY: number;
  /** Player vertical velocity (px/s, positive = upward). */
  playerVy: number;
  /** Player horizontal velocity (px/s). */
  playerVx: number;
  /** Current facing direction for the walk sprite. */
  facing: 'e' | 'w';
  /** True while walking along the ground or moving horizontally. */
  moving: boolean;
  /** Remaining jumps before touching ground/platform (max 2 for fun mid-air hop). */
  jumpsRemaining: number;
  /** Brief grace period after stepping off a ledge where ground jump still works. */
  coyoteTimer: number;
  /** Squash/stretch visual factor on jump takeoff and landing. */
  squashY: number;
  /** World-space stepping ledges (one-way platforms you can jump up through). */
  platforms: TrailPlatform[];
  /** Floating collectible sparkles above platforms and along arcs. */
  sparkles: TrailSparkle[];
  /** Persistent storybook creatures standing along the trail. */
  creatures: WorldCreature[];
  /** Furthest world X populated with terrain/platforms so far. */
  generatedToX: number;
  /** Running count of sparkles snatched in this session. */
  sparklesPicked: number;
  nextId: number;
}

const SPARKLE_EMOJIS = ['✨', '⭐', '🌸', '🍀', '💫'] as const;

/** Creates a fresh trail starting at x=0 with multi-tier platforms and the first creature ahead. */
export function createTrailStage(
  firstEncounter: PlannedEncounter | null,
  random: () => number = Math.random,
): TrailStageState {
  let state: TrailStageState = {
    playerX: 0,
    cameraX: 70,
    playerY: 0,
    playerVy: 0,
    playerVx: 0,
    facing: 'e',
    moving: false,
    jumpsRemaining: 2,
    coyoteTimer: 0,
    squashY: 1,
    platforms: [],
    sparkles: [],
    creatures: [],
    generatedToX: 0,
    sparklesPicked: 0,
    nextId: 1,
  };

  // Seed initial playground platforms & sparkles right in front of the player.
  state = populatePlatforms(state, 95, 360, random);
  state = { ...state, generatedToX: 390 };

  if (firstEncounter) {
    state = placeWaitingCreature(state, firstEncounter, 370);
  }
  return state;
}

/** Places a new waiting creature on the trail and populates platforms leading up to it. */
export function spawnNextCreatureAhead(
  state: TrailStageState,
  encounter: PlannedEncounter,
  random: () => number = Math.random,
): TrailStageState {
  const furthestCreatureX = state.creatures.reduce(
    (max, c) => Math.max(max, c.x),
    state.playerX,
  );
  const targetX = Math.max(furthestCreatureX, state.playerX) + CREATURE_SPACING;
  const fromX = Math.max(state.generatedToX, targetX - CREATURE_SPACING + 90);
  let next = populatePlatforms(state, fromX, targetX - 75, random);
  next = { ...next, generatedToX: Math.max(next.generatedToX, targetX + 60) };
  // Prune platforms/sparkles far behind to keep DOM light on long journeys.
  const keepAfter = state.playerX - 900;
  next = {
    ...next,
    platforms: next.platforms.filter((p) => p.x + p.width > keepAfter),
    sparkles: next.sparkles.filter((s) => !s.collected && s.x > keepAfter),
    creatures: next.creatures.filter((c) => c.x > keepAfter - 300),
  };
  return placeWaitingCreature(next, encounter, targetX);
}

function placeWaitingCreature(
  state: TrailStageState,
  encounter: PlannedEncounter,
  x: number,
): TrailStageState {
  const creature: WorldCreature = {
    uid: state.nextId,
    encounter,
    x: Math.round(x),
    facing: 'left',
    status: 'waiting',
  };
  return {
    ...state,
    nextId: state.nextId + 1,
    creatures: [...state.creatures, creature],
  };
}

function populatePlatforms(
  state: TrailStageState,
  fromX: number,
  toX: number,
  random: () => number,
): TrailStageState {
  const platforms = [...state.platforms];
  const sparkles = [...state.sparkles];
  let nextId = state.nextId;

  const span = toX - fromX;
  if (span < 90) return state;

  // Low stepping ledge
  const x1 = Math.round(fromX + span * (0.12 + random() * 0.12));
  const elev1 = 50 + Math.round(random() * 18);
  platforms.push({ id: nextId++, x: x1, width: 88, elevation: elev1 });
  sparkles.push({
    id: nextId++,
    x: x1 + 44,
    y: elev1 + 44,
    collected: false,
    emoji: SPARKLE_EMOJIS[nextId % SPARKLE_EMOJIS.length],
  });

  // Higher floating ledge reachable via stepping stone or double jump!
  if (span >= 170) {
    const x2 = Math.round(fromX + span * (0.5 + random() * 0.14));
    const elev2 = 104 + Math.round(random() * 26);
    platforms.push({ id: nextId++, x: x2, width: 84, elevation: elev2 });
    sparkles.push({
      id: nextId++,
      x: x2 + 42,
      y: elev2 + 48,
      collected: false,
      emoji: SPARKLE_EMOJIS[nextId % SPARKLE_EMOJIS.length],
    });
  }

  // Optional low hop sparkle right near ground level for easy early wins
  const groundSparkleX = Math.round(fromX + span * 0.85);
  sparkles.push({
    id: nextId++,
    x: groundSparkleX,
    y: 52 + Math.round(random() * 22),
    collected: false,
    emoji: SPARKLE_EMOJIS[nextId % SPARKLE_EMOJIS.length],
  });

  return { ...state, platforms, sparkles, nextId };
}

/**
 * Triggers a bouncy jump anytime the player wants — first jump from ground or
 * ledge (with forgiving coyote time), plus one joyful mid-air flutter hop!
 */
export function triggerJump(state: TrailStageState): TrailStageState {
  const onGround = state.jumpsRemaining === 2 || state.coyoteTimer > 0;
  if (onGround) {
    return {
      ...state,
      playerVy: JUMP_VELOCITY,
      jumpsRemaining: 1,
      coyoteTimer: 0,
      squashY: 1.15,
    };
  }
  if (state.jumpsRemaining > 0) {
    return {
      ...state,
      playerVy: DOUBLE_JUMP_VELOCITY,
      jumpsRemaining: state.jumpsRemaining - 1,
      squashY: 1.12,
    };
  }
  return state;
}

/** Marks a creature as solved (stays happily on the trail to walk past / jump over). */
export function markCreatureSolved(
  state: TrailStageState,
  uid: number,
  giftEmoji?: string,
): TrailStageState {
  return {
    ...state,
    creatures: state.creatures.map((c) =>
      c.uid === uid
        ? { ...c, status: 'solved', giftEmoji, facing: c.x >= state.playerX ? 'left' : 'right' }
        : c,
    ),
  };
}

/** Marks a creature as missed: frowns, turns away, and shuffles a bit further down the trail. */
export function markCreatureMissed(
  state: TrailStageState,
  uid: number,
): TrailStageState {
  return {
    ...state,
    creatures: state.creatures.map((c) => {
      if (c.uid !== uid) return c;
      const awayDir = c.x >= state.playerX ? 1 : -1;
      return {
        ...c,
        status: 'missed',
        facing: awayDir > 0 ? 'right' : 'left',
        sulkTargetX: c.x + awayDir * CREATURE_SULK_DISTANCE,
      };
    }),
  };
}

/** Replaces any still-waiting creature ahead with a fresh encounter (e.g. after switching trail tier). */
export function refreshWaitingCreature(
  state: TrailStageState,
  encounter: PlannedEncounter,
): TrailStageState {
  const hasWaiting = state.creatures.some((c) => c.status === 'waiting');
  if (!hasWaiting) {
    return spawnNextCreatureAhead(state, encounter);
  }
  return {
    ...state,
    creatures: state.creatures.map((c) =>
      c.status === 'waiting' ? { ...c, encounter } : c,
    ),
  };
}

/** Finds the highest one-way platform floor directly beneath `x` that the player is at or above. */
export function landingFloorAt(
  platforms: readonly TrailPlatform[],
  x: number,
  prevY: number,
  nextY: number,
): number {
  let floor = 0;
  for (const p of platforms) {
    if (x >= p.x - 14 && x <= p.x + p.width + 14) {
      // One-way platform: only catches the player when descending from at or above its top.
      if (prevY >= p.elevation - 6 && nextY <= p.elevation && p.elevation > floor) {
        floor = p.elevation;
      }
    }
  }
  return floor;
}

export interface TrailStepInput {
  /** Desired horizontal direction: -1 (left), 0 (still), or 1 (right). */
  moveDir: -1 | 0 | 1;
  /** True while a creature riddle is zoomed in (freezes roaming, animates creature reactions). */
  encounterLocked: boolean;
  /** Elapsed seconds since previous frame. */
  dt: number;
}

export interface TrailStepResult {
  state: TrailStageState;
  /** Newly triggered waiting creature if the player just walked close to it. */
  triggeredCreature: WorldCreature | null;
  sparkleJustPicked: boolean;
}

/** Advances player physics, camera tracking, sparkles, and persistent creatures by `dt` seconds. */
export function stepTrailStage(
  state: TrailStageState,
  input: TrailStepInput,
): TrailStepResult {
  const dt = Math.max(0, Math.min(input.dt, 0.06));
  const moveDir = input.encounterLocked ? 0 : input.moveDir;

  let playerX = state.playerX;
  let playerVx = moveDir * TRAIL_MOVE_SPEED;
  let facing = state.facing;
  if (moveDir > 0) facing = 'e';
  else if (moveDir < 0) facing = 'w';

  if (moveDir !== 0) {
    playerX = Math.max(TRAIL_MIN_X, playerX + playerVx * dt);
    if (playerX === TRAIL_MIN_X && moveDir < 0) playerVx = 0;
  }

  // Vertical jump & one-way platform landing physics
  const prevY = state.playerY;
  let playerVy = state.playerVy;
  let playerY = prevY;
  let jumpsRemaining = state.jumpsRemaining;
  let coyoteTimer = Math.max(0, state.coyoteTimer - dt);
  let squashY = state.squashY + (1 - state.squashY) * Math.min(1, dt * 12);

  // Check if still supported when walking off a ledge
  const supportNow = landingFloorAt(state.platforms, playerX, prevY, prevY);
  const groundedBefore = prevY <= supportNow + 0.5 && playerVy <= 0;

  if (groundedBefore && prevY > supportNow) {
    // Stepped off a platform edge -> start brief coyote grace timer & fall naturally.
    coyoteTimer = 0.1;
  }

  if (playerY > supportNow || playerVy > 0) {
    playerVy -= TRAIL_GRAVITY * dt;
    const candidateY = playerY + playerVy * dt;
    const floor =
      playerVy <= 0
        ? landingFloorAt(state.platforms, playerX, prevY, candidateY)
        : 0;
    if (candidateY <= floor && playerVy <= 0) {
      playerY = floor;
      if (playerVy < -160) squashY = 0.85;
      playerVy = 0;
      jumpsRemaining = 2;
      coyoteTimer = 0.1;
    } else {
      playerY = Math.max(0, candidateY);
    }
  } else {
    playerY = supportNow;
    playerVy = 0;
    jumpsRemaining = 2;
    coyoteTimer = 0.1;
  }

  // Collect floating sparkles within generous kid-friendly reach.
  let sparkleJustPicked = false;
  let sparklesPicked = state.sparklesPicked;
  const sparkles = state.sparkles.map((s) => {
    if (s.collected) return s;
    const dx = Math.abs(s.x - playerX);
    const dy = Math.abs(s.y - (playerY + 42));
    if (dx < 38 && dy < 48) {
      sparkleJustPicked = true;
      sparklesPicked++;
      return { ...s, collected: true };
    }
    return s;
  });

  // Update creature sulking shuffles and check proximity to any waiting creature.
  let triggeredCreature: WorldCreature | null = null;
  let creatures = state.creatures.map((c) => {
    if (c.status === 'missed' && c.sulkTargetX !== undefined) {
      const diff = c.sulkTargetX - c.x;
      if (Math.abs(diff) <= 2) {
        return { ...c, x: c.sulkTargetX, sulkTargetX: undefined };
      }
      const step = Math.sign(diff) * Math.min(Math.abs(diff), CREATURE_SULK_SPEED * dt);
      return { ...c, x: c.x + step };
    }
    return c;
  });

  if (!input.encounterLocked) {
    const hit = creatures.find(
      (c) =>
        c.status === 'waiting' &&
        Math.abs(c.x - playerX) <= ENCOUNTER_TRIGGER_DIST &&
        playerY <= 72,
    );
    if (hit) {
      // Stop smoothly face-to-face with the creature and trigger zoom-in!
      const faceRight = hit.x >= playerX;
      facing = faceRight ? 'e' : 'w';
      const activeHit: WorldCreature = {
        ...hit,
        status: 'active',
        facing: faceRight ? 'left' : 'right',
      };
      triggeredCreature = activeHit;
      creatures = creatures.map((c) => (c.uid === hit.uid ? activeHit : c));
      playerVx = 0;
    }
  }

  // Smooth camera tracking: look slightly ahead while roaming, center between pair when active.
  const activeCreature = creatures.find((c) => c.status === 'active') ?? null;
  const targetCamX = activeCreature
    ? (playerX + activeCreature.x) / 2
    : playerX + (facing === 'e' ? 56 : -56);
  const cameraX = state.cameraX + (targetCamX - state.cameraX) * Math.min(1, dt * 7);

  return {
    triggeredCreature,
    sparkleJustPicked,
    state: {
      ...state,
      playerX,
      cameraX,
      playerY,
      playerVy,
      playerVx,
      facing,
      moving: Math.abs(playerVx) > 5,
      jumpsRemaining,
      coyoteTimer,
      squashY,
      sparkles,
      creatures,
      sparklesPicked,
    },
  };
}
