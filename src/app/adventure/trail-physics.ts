/**
 * Free-roaming, auto-generating side-scrolling platformer world for Mountain
 * Trail Adventure.
 *
 * As players run left or right and jump across varied stepping-stone ledges,
 * new storybook chunks stream in continuously ahead and behind — cycling
 * through illustrated scenic biomes (meadow hamlet, whispering woods, pondside
 * clearing, clockwork village, sunny cove, crystal foothills) populated with
 * floating sparkles, drifting sky critters, and a lively cast of wandering
 * storybook creatures!
 *
 * Jumping over a creature lets you keep running freely to meet the next friend
 * ahead; walking up to any waiting creature zooms in for its riddle, and
 * solved/missed friends stay happily living in the world as you explore.
 *
 * Pure and Angular-free so streaming chunks, biome looping, wandering AI,
 * one-way platforms, double-jumping, and encounters are unit-tested directly.
 */

import { PlannedEncounter } from './curriculum';

export const TRAIL_MOVE_SPEED = 245;
export const JUMP_VELOCITY = 500;
export const DOUBLE_JUMP_VELOCITY = 435;
/** Gentle celebration hop inside the shorter zoomed encounter frame. */
export const CELEBRATE_HOP_VELOCITY = 230;
export const TRAIL_GRAVITY = 1360;
/** Soft sky ceiling so double-jumping off high ledges never leaves the stage. */
export const MAX_PLAYER_Y = 168;
/** Maximum horizontal distance cameraX may lag behind playerX so hero never leaves a 375px screen. */
export const MAX_CAMERA_LAG = 105;

/** Width of each procedurally generated world chunk (px). */
export const CHUNK_WIDTH = 440;
/** Distance between consecutive waiting creatures along the trail (px). */
export const CREATURE_SPACING = CHUNK_WIDTH;
/** Distance at which approaching a waiting creature triggers its encounter. */
export const ENCOUNTER_TRIGGER_DIST = 66;
/** Maximum hero height above ground that triggers an encounter (standing on a ledge skips cleanly). */
export const ENCOUNTER_TRIGGER_MAX_Y = 36;
/** Minimum face-to-face spacing between hero and creature when zoomed in. */
export const ENCOUNTER_MIN_GAP = 54;
/** How many chunks ahead of the player stay populated at all times. */
export const GENERATE_AHEAD_CHUNKS = 3;
/** How many chunks behind the player stay populated (including negative X). */
export const GENERATE_BEHIND_CHUNKS = 2;
/** Chunks further than this many chunks from the player are pruned cleanly. */
export const PRUNE_CHUNK_DISTANCE = 5;
/** How far a disappointed creature shuffles away on a wrong answer (px). */
export const CREATURE_SULK_DISTANCE = 85;
/** Shuffle speed of a disappointed creature walking a bit away (px/s). */
export const CREATURE_SULK_SPEED = 110;

export interface TrailPlatform {
  id: number;
  chunkIndex: number;
  /** World X coordinate of the platform's left edge (px). */
  x: number;
  /** Width in pixels. */
  width: number;
  /** Height above main ground path (px). */
  elevation: number;
}

export interface TrailSparkle {
  id: number;
  chunkIndex: number;
  /** World X coordinate (px). */
  x: number;
  /** Height above ground path (px). */
  y: number;
  collected: boolean;
  emoji: string;
}

export interface TrailPropSpec {
  /** Path relative to `public/`. */
  file: string;
  /** Rendered height in pixels. */
  height: number;
  /** Layer depth behind the path: 'back' sits slightly higher and softer. */
  depth: 'back' | 'mid';
}

export interface TrailBiome {
  id: string;
  name: string;
  nameFr: string;
  props: readonly TrailPropSpec[];
  critters: readonly string[];
}

/**
 * Six looping storybook neighborhoods built from the app's illustrated map
 * props so running down the trail feels like traveling through a living world.
 */
export const TRAIL_BIOMES: readonly TrailBiome[] = [
  {
    id: 'meadow',
    name: 'Meadow Hamlet',
    nameFr: 'Hameau Fleuri',
    props: [
      { file: 'media/map/prop-cottage.webp', height: 86, depth: 'back' },
      { file: 'media/map/prop-windmill.webp', height: 108, depth: 'back' },
      { file: 'media/map/prop-tree.webp', height: 92, depth: 'back' },
      { file: 'media/map/prop-sunflower.webp', height: 52, depth: 'mid' },
      { file: 'media/map/prop-flower.webp', height: 42, depth: 'mid' },
      { file: 'media/map/prop-sheep.webp', height: 48, depth: 'mid' },
      { file: 'media/map/prop-beehive.webp', height: 52, depth: 'mid' },
      { file: 'media/map/prop-well.webp', height: 60, depth: 'mid' },
    ],
    critters: ['🦋', '🐝', '🐦'],
  },
  {
    id: 'woods',
    name: 'Whispering Woods',
    nameFr: 'Bois Enchanté',
    props: [
      { file: 'media/map/prop-oak.webp', height: 104, depth: 'back' },
      { file: 'media/map/prop-pine.webp', height: 98, depth: 'back' },
      { file: 'media/map/prop-logcabin.webp', height: 84, depth: 'back' },
      { file: 'media/map/prop-mushrooms.webp', height: 46, depth: 'mid' },
      { file: 'media/map/prop-scarecrow.webp', height: 66, depth: 'mid' },
      { file: 'media/map/prop-tree.webp', height: 88, depth: 'back' },
    ],
    critters: ['🦋', '🐦', '🍃'],
  },
  {
    id: 'pond',
    name: 'Pondside Clearing',
    nameFr: 'Clairière de l’Étang',
    props: [
      { file: 'media/map/prop-duckhouse.webp', height: 78, depth: 'back' },
      { file: 'media/map/prop-pond.webp', height: 56, depth: 'mid' },
      { file: 'media/map/prop-lilypad.webp', height: 42, depth: 'mid' },
      { file: 'media/map/prop-tree.webp', height: 92, depth: 'back' },
      { file: 'media/map/prop-flower.webp', height: 42, depth: 'mid' },
      { file: 'media/map/prop-well.webp', height: 58, depth: 'mid' },
    ],
    critters: ['🦋', '🐝', '🐦'],
  },
  {
    id: 'village',
    name: 'Clockwork Village',
    nameFr: 'Village Horloge',
    props: [
      { file: 'media/map/prop-clocktower.webp', height: 112, depth: 'back' },
      { file: 'media/map/prop-townhouse.webp', height: 90, depth: 'back' },
      { file: 'media/map/prop-fruitstall.webp', height: 70, depth: 'mid' },
      { file: 'media/map/prop-cuckoo.webp', height: 68, depth: 'mid' },
      { file: 'media/map/prop-sundial.webp', height: 54, depth: 'mid' },
      { file: 'media/map/prop-topiary.webp', height: 66, depth: 'mid' },
      { file: 'media/map/prop-hourglass.webp', height: 56, depth: 'mid' },
    ],
    critters: ['🐦', '✨', '🦋'],
  },
  {
    id: 'cove',
    name: 'Sunny Cove',
    nameFr: 'Crique Ensoleillée',
    props: [
      { file: 'media/map/prop-lighthouse.webp', height: 110, depth: 'back' },
      { file: 'media/map/prop-palm.webp', height: 98, depth: 'back' },
      { file: 'media/map/prop-parasol.webp', height: 64, depth: 'mid' },
      { file: 'media/map/prop-sandcastle.webp', height: 54, depth: 'mid' },
      { file: 'media/map/prop-rowboat.webp', height: 50, depth: 'mid' },
      { file: 'media/map/prop-shells.webp', height: 40, depth: 'mid' },
    ],
    critters: ['🐦', '🦋', '✨'],
  },
  {
    id: 'foothills',
    name: 'Crystal Foothills',
    nameFr: 'Collines de Cristal',
    props: [
      { file: 'media/map/prop-cave.webp', height: 88, depth: 'back' },
      { file: 'media/map/prop-haybarn.webp', height: 86, depth: 'back' },
      { file: 'media/map/prop-pine.webp', height: 96, depth: 'back' },
      { file: 'media/map/prop-crystals.webp', height: 56, depth: 'mid' },
      { file: 'media/map/prop-boulder.webp', height: 54, depth: 'mid' },
      { file: 'media/map/prop-minecart.webp', height: 58, depth: 'mid' },
    ],
    critters: ['✨', '🦋', '🐦'],
  },
];

export interface TrailProp {
  id: number;
  chunkIndex: number;
  /** World X center coordinate (px). */
  x: number;
  file: string;
  height: number;
  depth: 'back' | 'mid';
  flipped: boolean;
}

export interface TrailCritter {
  id: number;
  chunkIndex: number;
  /** Anchor world X coordinate (px). */
  baseX: number;
  /** Current world X coordinate (px). */
  x: number;
  /** Base height above ground (px). */
  baseY: number;
  /** Current height above ground (px). */
  y: number;
  /** Drift range around baseX (px). */
  driftRange: number;
  speed: number;
  phase: number;
  emoji: string;
  facing: 'left' | 'right';
}

export type WorldCreatureStatus =
  | 'waiting'
  | 'active'
  | 'solved'
  | 'missed'
  | 'skipped';

export interface WorldCreature {
  uid: number;
  chunkIndex: number;
  encounter: PlannedEncounter;
  /** World X position along the trail. */
  x: number;
  /** Center of this creature's patrol area (px). */
  homeX: number;
  /** Leftmost patrol bound (px). */
  patrolMinX: number;
  /** Rightmost patrol bound (px). */
  patrolMaxX: number;
  /** Gentle walking speed unique to the creature's personality (px/s). */
  walkSpeed: number;
  /** Active stroll direction: -1 left, 0 resting/looking around, 1 right. */
  walkDir: -1 | 0 | 1;
  /** Seconds remaining in current pause before starting to walk again. */
  pauseTimer: number;
  /** Seconds remaining in current walk before pausing curiously. */
  strollTimer: number;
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
  /** Elapsed animation clock for wandering AI and drifting sky critters (s). */
  worldTime: number;
  /** Sorted indices of currently populated procedural chunks around the player. */
  populatedChunks: number[];
  /** World-space stepping ledges (one-way platforms you can jump up through). */
  platforms: TrailPlatform[];
  /** Floating collectible sparkles above platforms and along arcs. */
  sparkles: TrailSparkle[];
  /** Background storybook scenery props generated per biome chunk. */
  props: TrailProp[];
  /** Gentle fluttering ambient critters drifting through the sky. */
  critters: TrailCritter[];
  /** Persistent wandering storybook creatures roaming along the trail. */
  creatures: WorldCreature[];
  /** Running count of sparkles snatched in this session. */
  sparklesPicked: number;
  nextId: number;
}

export type EncounterSupplier = (
  excludeCreatureIds: readonly string[],
) => PlannedEncounter | null;

const SPARKLE_EMOJIS = ['✨', '⭐', '🌸', '🍀', '💫'] as const;

/** Creature-specific strolling speeds (px/s) for distinct storybook personalities. */
const CREATURE_WALK_SPEEDS: Readonly<Record<string, number>> = {
  pip: 56,
  grenouille: 50,
  bramble: 44,
  nova: 40,
  hoot: 36,
  ticktock: 26,
};

/** Returns the chunk index containing world coordinate `x`. */
export function chunkIndexForX(x: number): number {
  return Math.floor(x / CHUNK_WIDTH);
}

/** Loops smoothly through the 6 storybook biomes every 2 chunks in either direction. */
export function biomeForChunk(chunkIndex: number): TrailBiome {
  const band = Math.floor(chunkIndex / 2);
  const idx = ((band % TRAIL_BIOMES.length) + TRAIL_BIOMES.length) % TRAIL_BIOMES.length;
  return TRAIL_BIOMES[idx];
}

function normalizeSupplier(
  source: EncounterSupplier | PlannedEncounter | null,
): EncounterSupplier {
  if (typeof source === 'function') return source;
  let used = false;
  return () => {
    if (!source || used) return null;
    used = true;
    return source;
  };
}

/**
 * Creates a fresh living storybook trail centered at x=0, pre-populated with
 * chunks both ahead and behind so kids immediately enter a vibrant world full
 * of platforms, scenery props, sparkles, and wandering characters.
 */
export function createTrailStage(
  encounterSource: EncounterSupplier | PlannedEncounter | null,
  random: () => number = Math.random,
): TrailStageState {
  const initial: TrailStageState = {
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
    worldTime: 0,
    populatedChunks: [],
    platforms: [],
    sparkles: [],
    props: [],
    critters: [],
    creatures: [],
    sparklesPicked: 0,
    nextId: 1,
  };

  return ensureWorldChunks(initial, normalizeSupplier(encounterSource), random);
}

/**
 * Streams in new procedural chunks ahead and behind the player and prunes
 * far-away chunks so the world feels endless in both directions while staying
 * lightweight in memory and DOM nodes.
 */
export function ensureWorldChunks(
  state: TrailStageState,
  supplyEncounter: EncounterSupplier,
  random: () => number = Math.random,
): TrailStageState {
  const centerChunk = chunkIndexForX(state.playerX);
  const minWanted = centerChunk - GENERATE_BEHIND_CHUNKS;
  const maxWanted = centerChunk + GENERATE_AHEAD_CHUNKS;
  const existing = new Set(state.populatedChunks);

  // Order newly needed chunks closest to the player first (0, 1, -1, 2, -2, 3...)
  // so single-encounter callers place their first creature right in front (chunk 0).
  const missing: number[] = [];
  for (let c = minWanted; c <= maxWanted; c++) {
    if (!existing.has(c)) missing.push(c);
  }
  missing.sort((a, b) => {
    const da = Math.abs(a - centerChunk);
    const db = Math.abs(b - centerChunk);
    if (da !== db) return da - db;
    // Prefer ahead (higher index) on ties.
    return b - a;
  });

  let next = state;
  for (const chunkIndex of missing) {
    next = generateChunk(next, chunkIndex, supplyEncounter, random);
  }

  // Prune chunks far outside the active window (never pruning an active creature).
  const minKeep = centerChunk - PRUNE_CHUNK_DISTANCE;
  const maxKeep = centerChunk + PRUNE_CHUNK_DISTANCE;
  const needsPrune = next.populatedChunks.some((c) => c < minKeep || c > maxKeep);
  if (!needsPrune) return next;

  const keepChunk = (c: number) => c >= minKeep && c <= maxKeep;
  return {
    ...next,
    populatedChunks: next.populatedChunks.filter(keepChunk),
    platforms: next.platforms.filter((p) => keepChunk(p.chunkIndex)),
    sparkles: next.sparkles.filter((s) => !s.collected && keepChunk(s.chunkIndex)),
    props: next.props.filter((p) => keepChunk(p.chunkIndex)),
    critters: next.critters.filter((cr) => keepChunk(cr.chunkIndex)),
    creatures: next.creatures.filter(
      (cr) => cr.status === 'active' || keepChunk(cr.chunkIndex),
    ),
  };
}

/** Places a new waiting creature further down the trail if none is nearby ahead. */
export function spawnNextCreatureAhead(
  state: TrailStageState,
  encounter: PlannedEncounter,
  random: () => number = Math.random,
): TrailStageState {
  const furthestChunk = state.populatedChunks.reduce(
    (max, c) => Math.max(max, c),
    chunkIndexForX(state.playerX),
  );
  const targetChunk = furthestChunk + 1;
  return generateChunk(state, targetChunk, () => encounter, random);
}

function generateChunk(
  state: TrailStageState,
  chunkIndex: number,
  supplyEncounter: EncounterSupplier,
  random: () => number,
): TrailStageState {
  const startX = chunkIndex * CHUNK_WIDTH;
  const biome = biomeForChunk(chunkIndex);
  const platforms = [...state.platforms];
  const sparkles = [...state.sparkles];
  const props = [...state.props];
  const critters = [...state.critters];
  const creatures = [...state.creatures];
  let nextId = state.nextId;

  // 1. Scenic illustrated props along the chunk's backdrop (keep clear of cottage at x=-62).
  const propSlots = [0.14, 0.44, 0.72, 0.92];
  for (let i = 0; i < propSlots.length; i++) {
    // Occasional gentle breathing room so scenery feels hand-placed, not crowded.
    if (i === 3 && random() < 0.45) continue;
    const x = Math.round(startX + CHUNK_WIDTH * (propSlots[i] + (random() - 0.5) * 0.08));
    // Leave room around the cozy starting cottage at x = -62.
    if (Math.abs(x - -62) < 58) continue;
    const spec = biome.props[Math.floor(random() * biome.props.length) % biome.props.length];
    props.push({
      id: nextId++,
      chunkIndex,
      x,
      file: spec.file,
      height: spec.height,
      depth: spec.depth,
      flipped: random() < 0.5,
    });
  }

  // 2. Gentle ambient sky critter(s) fluttering across this stretch.
  const critterCount = random() < 0.65 ? 1 : 2;
  for (let i = 0; i < critterCount; i++) {
    const baseX = Math.round(startX + CHUNK_WIDTH * (0.25 + i * 0.48 + random() * 0.14));
    const baseY = 128 + Math.round(random() * 68);
    const emoji =
      biome.critters[Math.floor(random() * biome.critters.length) % biome.critters.length];
    const phase = random() * Math.PI * 2;
    critters.push({
      id: nextId++,
      chunkIndex,
      baseX,
      x: baseX,
      baseY,
      y: baseY,
      driftRange: 38 + Math.round(random() * 34),
      speed: 0.7 + random() * 0.6,
      phase,
      emoji,
      facing: 'right',
    });
  }

  // 3. Varied kid-friendly platform & sparkle layouts (5 playful patterns).
  const pattern =
    chunkIndex === 0
      ? 0
      : Math.floor(random() * 5) % 5;
  nextId = populateChunkPlatforms(
    platforms,
    sparkles,
    chunkIndex,
    startX,
    pattern,
    nextId,
    random,
  );

  // 4. Spawn a living wandering storybook creature in this chunk, preferring
  //    species different from nearby creatures so kids meet lots of characters!
  const nearbyIds = creatures
    .filter((c) => Math.abs(c.chunkIndex - chunkIndex) <= 3)
    .sort((a, b) => Math.abs(b.chunkIndex - chunkIndex) - Math.abs(a.chunkIndex - chunkIndex))
    .map((c) => c.encounter.creature.id);

  const encounter = supplyEncounter(nearbyIds);
  if (encounter) {
    // Keep chunk 0's first creature comfortably ahead of spawn x=0.
    const homeOffset =
      chunkIndex === 0
        ? 0.78
        : chunkIndex === -1
          ? 0.34
          : 0.56 + (random() - 0.5) * 0.18;
    const homeX = Math.round(startX + CHUNK_WIDTH * homeOffset);
    const patrolRadius = chunkIndex === 0 ? 58 : 74 + Math.round(random() * 24);
    const patrolMinX = chunkIndex === 0 ? Math.max(245, homeX - patrolRadius) : homeX - patrolRadius;
    const patrolMaxX = homeX + patrolRadius;
    const walkSpeed = CREATURE_WALK_SPEEDS[encounter.creature.id] ?? 42;
    const startDir: -1 | 1 = random() < 0.5 ? -1 : 1;

    creatures.push({
      uid: nextId++,
      chunkIndex,
      encounter,
      x: homeX,
      homeX,
      patrolMinX,
      patrolMaxX,
      walkSpeed,
      walkDir: startDir,
      pauseTimer: 0,
      strollTimer: 1.4 + random() * 1.6,
      facing: startDir > 0 ? 'right' : 'left',
      status: 'waiting',
    });
  }

  const populatedChunks = [...state.populatedChunks, chunkIndex].sort((a, b) => a - b);

  return {
    ...state,
    populatedChunks,
    platforms,
    sparkles,
    props,
    critters,
    creatures,
    nextId,
  };
}

function populateChunkPlatforms(
  platforms: TrailPlatform[],
  sparkles: TrailSparkle[],
  chunkIndex: number,
  startX: number,
  pattern: number,
  startId: number,
  random: () => number,
): number {
  let nextId = startId;
  const pickEmoji = () => SPARKLE_EMOJIS[nextId % SPARKLE_EMOJIS.length];

  if (pattern === 0) {
    // Stepping climb: low ledge -> high treasure ledge + ground hop sparkle
    const x1 = Math.round(startX + 76 + random() * 24);
    const e1 = 52 + Math.round(random() * 14);
    platforms.push({ id: nextId++, chunkIndex, x: x1, width: 88, elevation: e1 });
    sparkles.push({ id: nextId++, chunkIndex, x: x1 + 44, y: e1 + 44, collected: false, emoji: pickEmoji() });

    const x2 = Math.round(startX + 206 + random() * 24);
    const e2 = 108 + Math.round(random() * 20);
    platforms.push({ id: nextId++, chunkIndex, x: x2, width: 92, elevation: e2 });
    sparkles.push({ id: nextId++, chunkIndex, x: x2 + 28, y: e2 + 46, collected: false, emoji: pickEmoji() });
    sparkles.push({ id: nextId++, chunkIndex, x: x2 + 64, y: e2 + 46, collected: false, emoji: pickEmoji() });
  } else if (pattern === 1) {
    // Twin sky bridges with a jump-arc sparkle floating in between!
    const x1 = Math.round(startX + 64 + random() * 18);
    const e1 = 68 + Math.round(random() * 16);
    const x2 = Math.round(startX + 242 + random() * 22);
    const e2 = 76 + Math.round(random() * 20);
    platforms.push({ id: nextId++, chunkIndex, x: x1, width: 92, elevation: e1 });
    platforms.push({ id: nextId++, chunkIndex, x: x2, width: 92, elevation: e2 });
    sparkles.push({ id: nextId++, chunkIndex, x: x1 + 46, y: e1 + 42, collected: false, emoji: pickEmoji() });
    sparkles.push({
      id: nextId++,
      chunkIndex,
      x: Math.round((x1 + 92 + x2) / 2),
      y: Math.max(e1, e2) + 56,
      collected: false,
      emoji: pickEmoji(),
    });
    sparkles.push({ id: nextId++, chunkIndex, x: x2 + 46, y: e2 + 42, collected: false, emoji: pickEmoji() });
  } else if (pattern === 2) {
    // Triple hop stones: playful low-high-low rhythm
    const s1x = Math.round(startX + 48 + random() * 16);
    const s2x = Math.round(startX + 168 + random() * 16);
    const s3x = Math.round(startX + 292 + random() * 18);
    platforms.push({ id: nextId++, chunkIndex, x: s1x, width: 72, elevation: 50 });
    platforms.push({ id: nextId++, chunkIndex, x: s2x, width: 78, elevation: 96 });
    platforms.push({ id: nextId++, chunkIndex, x: s3x, width: 72, elevation: 54 });
    sparkles.push({ id: nextId++, chunkIndex, x: s1x + 36, y: 92, collected: false, emoji: pickEmoji() });
    sparkles.push({ id: nextId++, chunkIndex, x: s2x + 39, y: 142, collected: false, emoji: pickEmoji() });
    sparkles.push({ id: nextId++, chunkIndex, x: s3x + 36, y: 96, collected: false, emoji: pickEmoji() });
  } else if (pattern === 3) {
    // High lookout perch with a step-up stone and 3-sparkle crown
    const stepX = Math.round(startX + 68 + random() * 18);
    const perchX = Math.round(startX + 186 + random() * 24);
    const perchE = 112 + Math.round(random() * 16);
    platforms.push({ id: nextId++, chunkIndex, x: stepX, width: 74, elevation: 56 });
    platforms.push({ id: nextId++, chunkIndex, x: perchX, width: 118, elevation: perchE });
    sparkles.push({ id: nextId++, chunkIndex, x: perchX + 24, y: perchE + 44, collected: false, emoji: pickEmoji() });
    sparkles.push({ id: nextId++, chunkIndex, x: perchX + 59, y: perchE + 58, collected: false, emoji: pickEmoji() });
    sparkles.push({ id: nextId++, chunkIndex, x: perchX + 94, y: perchE + 44, collected: false, emoji: pickEmoji() });
  } else {
    // Meadow jump arc: forgiving ground-hop sparkle rainbow + cozy mid ledge
    const arcCenter = Math.round(startX + 140 + random() * 24);
    sparkles.push({ id: nextId++, chunkIndex, x: arcCenter - 46, y: 54, collected: false, emoji: pickEmoji() });
    sparkles.push({ id: nextId++, chunkIndex, x: arcCenter, y: 86, collected: false, emoji: pickEmoji() });
    sparkles.push({ id: nextId++, chunkIndex, x: arcCenter + 46, y: 54, collected: false, emoji: pickEmoji() });

    const ledgeX = Math.round(startX + 258 + random() * 24);
    const ledgeE = 74 + Math.round(random() * 22);
    platforms.push({ id: nextId++, chunkIndex, x: ledgeX, width: 92, elevation: ledgeE });
    sparkles.push({ id: nextId++, chunkIndex, x: ledgeX + 46, y: ledgeE + 44, collected: false, emoji: pickEmoji() });
  }

  return nextId;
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

/** Gentle celebration hop on a right answer so the hero stays framed while zoomed in. */
export function triggerCelebrateHop(state: TrailStageState): TrailStageState {
  return {
    ...state,
    playerY: 0,
    playerVy: CELEBRATE_HOP_VELOCITY,
    jumpsRemaining: 1,
    coyoteTimer: 0,
    squashY: 1.1,
  };
}

/** Marks a creature as solved (proudly keeps strolling with its treasure badge). */
export function markCreatureSolved(
  state: TrailStageState,
  uid: number,
  giftEmoji?: string,
): TrailStageState {
  return {
    ...state,
    creatures: state.creatures.map((c) =>
      c.uid === uid
        ? {
            ...c,
            status: 'solved',
            giftEmoji,
            facing: c.x >= state.playerX ? 'left' : 'right',
            walkDir: 0,
            pauseTimer: 1.1,
          }
        : c,
    ),
  };
}

/**
 * Marks a creature as gently skipped so the player can walk right past it
 * without re-triggering the riddle or causing any frown/penalty.
 */
export function markCreatureSkipped(
  state: TrailStageState,
  uid: number,
): TrailStageState {
  return {
    ...state,
    creatures: state.creatures.map((c) =>
      c.uid === uid
        ? {
            ...c,
            status: 'skipped',
            facing: c.x >= state.playerX ? 'left' : 'right',
            walkDir: 0,
            pauseTimer: 1.2,
          }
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
      const targetX = c.x + awayDir * CREATURE_SULK_DISTANCE;
      return {
        ...c,
        status: 'missed',
        facing: awayDir > 0 ? 'right' : 'left',
        walkDir: awayDir,
        sulkTargetX: targetX,
      };
    }),
  };
}

/** Refreshes every still-waiting creature in the world (e.g. after switching trail tier). */
export function refreshWaitingCreature(
  state: TrailStageState,
  encounterOrSupplier: EncounterSupplier | PlannedEncounter,
): TrailStageState {
  const supply =
    typeof encounterOrSupplier === 'function'
      ? encounterOrSupplier
      : () => encounterOrSupplier;
  const usedIds: string[] = [];
  let updatedAny = false;
  const creatures = state.creatures.map((c) => {
    if (c.status !== 'waiting') return c;
    const fresh = supply(usedIds);
    if (!fresh) return c;
    updatedAny = true;
    usedIds.push(fresh.creature.id);
    return {
      ...c,
      encounter: fresh,
      walkSpeed: CREATURE_WALK_SPEEDS[fresh.creature.id] ?? 42,
    };
  });

  if (!updatedAny) {
    const fresh = supply([]);
    return fresh ? spawnNextCreatureAhead(state, fresh) : state;
  }
  return { ...state, creatures };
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

function deterministicUnit(seed: number): number {
  const s = Math.sin(seed * 12.9898 + 78.233) * 43758.5453;
  return s - Math.floor(s);
}

/** Advances player physics, camera tracking, sparkles, ambient critters, and wandering creatures. */
export function stepTrailStage(
  state: TrailStageState,
  input: TrailStepInput,
): TrailStepResult {
  const dt = Math.max(0, Math.min(input.dt, 0.06));
  const moveDir = input.encounterLocked ? 0 : input.moveDir;
  const worldTime = state.worldTime + dt;

  let playerX = state.playerX;
  let playerVx = moveDir * TRAIL_MOVE_SPEED;
  let facing = state.facing;
  if (moveDir > 0) facing = 'e';
  else if (moveDir < 0) facing = 'w';

  if (moveDir !== 0) {
    playerX = playerX + playerVx * dt;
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
    } else if (candidateY >= MAX_PLAYER_Y) {
      playerY = MAX_PLAYER_Y;
      if (playerVy > 0) playerVy = 0;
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

  // Drift ambient sky critters gently along smooth figure-eight / sine curves.
  const critters = input.encounterLocked
    ? state.critters
    : state.critters.map((cr) => {
        const theta = worldTime * cr.speed + cr.phase;
        const nextX = cr.baseX + Math.sin(theta) * cr.driftRange;
        const nextY = cr.baseY + Math.sin(theta * 2.1) * 14;
        const dx = nextX - cr.x;
        return {
          ...cr,
          x: nextX,
          y: nextY,
          facing: Math.abs(dx) > 0.01 ? (dx > 0 ? 'right' : 'left') : cr.facing,
        };
      });

  // Animate creature sulking shuffles and lively patrol wandering!
  let triggeredCreature: WorldCreature | null = null;
  let creatures = state.creatures.map((c) => {
    // 1. Missed creature shuffling away immediately after a miss
    if (c.status === 'missed' && c.sulkTargetX !== undefined) {
      const diff = c.sulkTargetX - c.x;
      if (Math.abs(diff) <= 2) {
        const settledX = c.sulkTargetX;
        return {
          ...c,
          x: settledX,
          homeX: settledX,
          patrolMinX: settledX - 64,
          patrolMaxX: settledX + 64,
          walkDir: 0 as const,
          pauseTimer: 1.6,
          sulkTargetX: undefined,
        };
      }
      const step = Math.sign(diff) * Math.min(Math.abs(diff), CREATURE_SULK_SPEED * dt);
      return {
        ...c,
        x: c.x + step,
        walkDir: (Math.sign(diff) as -1 | 1),
        facing: diff > 0 ? ('right' as const) : ('left' as const),
      };
    }

    // 2. Freeze roaming while a puzzle card is zoomed in (or for the active friend).
    if (input.encounterLocked || c.status === 'active') {
      return c.walkDir === 0 ? c : { ...c, walkDir: 0 as const };
    }

    // 3. Natural wandering patrol with gentle curious pauses!
    if (c.walkDir === 0) {
      const remaining = c.pauseTimer - dt;
      if (remaining > 0) {
        return { ...c, pauseTimer: remaining };
      }
      const roll = deterministicUnit(c.uid * 31 + Math.round(worldTime * 10));
      let nextDir: -1 | 1;
      if (c.x <= c.patrolMinX + 8) {
        nextDir = 1;
      } else if (c.x >= c.patrolMaxX - 8) {
        nextDir = -1;
      } else {
        nextDir = roll < 0.5 ? -1 : 1;
      }
      return {
        ...c,
        walkDir: nextDir,
        facing: nextDir > 0 ? ('right' as const) : ('left' as const),
        pauseTimer: 0,
        strollTimer: 1.5 + roll * 1.8,
      };
    }

    const nextX = c.x + c.walkDir * c.walkSpeed * dt;
    const nextStroll = c.strollTimer - dt;
    const hitLeft = nextX <= c.patrolMinX;
    const hitRight = nextX >= c.patrolMaxX;
    if (hitLeft || hitRight || nextStroll <= 0) {
      const clampedX = Math.max(c.patrolMinX, Math.min(c.patrolMaxX, nextX));
      const roll = deterministicUnit(c.uid * 17 + Math.round(worldTime * 13));
      return {
        ...c,
        x: clampedX,
        walkDir: 0 as const,
        pauseTimer: 0.8 + roll * 1.3,
        strollTimer: 0,
      };
    }

    return {
      ...c,
      x: nextX,
      strollTimer: nextStroll,
      facing: c.walkDir > 0 ? ('right' as const) : ('left' as const),
    };
  });

  if (!input.encounterLocked) {
    const hit = creatures.find(
      (c) =>
        c.status === 'waiting' &&
        Math.abs(c.x - playerX) <= ENCOUNTER_TRIGGER_DIST &&
        playerY <= ENCOUNTER_TRIGGER_MAX_Y,
    );
    if (hit) {
      // Settle smoothly on the ground face-to-face with the creature so neither
      // character overlaps or clips out of the zoomed encounter viewport.
      const faceRight = hit.x >= playerX;
      facing = faceRight ? 'e' : 'w';
      if (Math.abs(hit.x - playerX) < ENCOUNTER_MIN_GAP) {
        playerX = faceRight ? hit.x - ENCOUNTER_MIN_GAP : hit.x + ENCOUNTER_MIN_GAP;
      }
      playerY = 0;
      playerVy = 0;
      jumpsRemaining = 2;
      squashY = 1;
      const activeHit: WorldCreature = {
        ...hit,
        status: 'active',
        walkDir: 0,
        facing: faceRight ? 'left' : 'right',
      };
      triggeredCreature = activeHit;
      creatures = creatures.map((c) => (c.uid === hit.uid ? activeHit : c));
      playerVx = 0;
    }
  }

  // Smooth camera tracking: look slightly ahead while roaming, center between pair when active.
  // Clamp lag so the hero can never slip off a narrow 375px screen.
  const activeCreature = creatures.find((c) => c.status === 'active') ?? null;
  const targetCamX = activeCreature
    ? (playerX + activeCreature.x) / 2
    : playerX + (facing === 'e' ? 56 : -56);
  const rawCameraX = state.cameraX + (targetCamX - state.cameraX) * Math.min(1, dt * 7);
  const cameraX = Math.max(
    playerX - MAX_CAMERA_LAG,
    Math.min(playerX + MAX_CAMERA_LAG, rawCameraX),
  );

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
      worldTime,
      sparkles,
      critters,
      creatures,
      sparklesPicked,
    },
  };
}
