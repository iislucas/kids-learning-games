/**
 * Interactive snow physics for the character exploring the winter map:
 *
 *  1. While standing still, soft snow drifts onto her Santa hat, brim,
 *     shoulders and boot cuffs — keeping her face clear — and piles up gently.
 *  2. Each clump has a stickiness value: the moment she starts walking, loose
 *     snow cascades off all at once and tumbles down to the ground, while
 *     stickier clumps cling and jiggle on her hat/shoulders for a few steps
 *     before shaking loose too.
 *  3. Every stride kicks up powdery snow puffs around her boots and leaves
 *     soft snowy bootprints behind her that slowly fade away.
 *
 * Pure and Angular-free so accumulation, sticky shedding, gravity arcs, and
 * footstep emissions are unit-tested directly without timers or DOM.
 */

import { Point } from './explorer';

/** Maximum perched snow clumps on the character at once. */
export const MAX_PERCHED_CLUMPS = 28;
/** Maximum footprints kept on the ground at once. */
export const MAX_FOOTPRINTS = 20;
/** Maximum kicked-up snow puffs alive at once. */
export const MAX_FOOT_PUFFS = 36;

/** Clumps with stickiness below this cascade off all at once when walking begins (~72%). */
export const LOOSE_STICKINESS_THRESHOLD = 0.72;
/** Clumps at or above this are extra sticky and hang on longest while walking (~12%). */
export const HIGH_STICKINESS_THRESHOLD = 0.88;

/** Seconds standing still before the first snowflake lands on the character. */
export const IDLE_ACCUMULATION_DELAY = 0.45;
/** Average seconds between newly arriving flakes while standing still. */
export const ACCUMULATION_INTERVAL = 0.3;

/** Pixels walked between kicked-up snow puff bursts. */
export const PUFF_STEP_DISTANCE = 22;
/** Pixels walked between stamped snowy footprints. */
export const FOOTPRINT_STEP_DISTANCE = 32;

const GRAVITY = 440;
const PUFF_GRAVITY = 320;
const LANDING_DURATION = 0.45;
const GROUNDED_FADE_DURATION = 0.65;
const FOOTPRINT_LIFETIME = 2.4;

export type ClumpPhase = 'landing' | 'settled' | 'clinging' | 'falling' | 'grounded';

export type ClumpZone = 'hat-crown' | 'hat-brim' | 'shoulders' | 'boots';

export interface SnowClump {
  id: number;
  phase: ClumpPhase;
  zone: ClumpZone;
  /** Perched offset relative to walker (position.x, position.y). */
  offsetX: number;
  offsetY: number;
  /** World-space position used for rendering (follows walker until falling). */
  x: number;
  y: number;
  /** World-space velocity while falling (px/s). */
  vx: number;
  vy: number;
  /** Ground contact y where a falling clump lands. */
  groundY: number;
  /** Diameter in map pixels. */
  size: number;
  /** 0 = shakes off immediately on move; 1 = clings stubbornly for ~2s. */
  stickiness: number;
  /** Remaining seconds of walking before a clinging clump shakes loose. */
  clingRemaining: number;
  /** Time spent in the current phase (seconds). */
  phaseAge: number;
  /** Visual wobble / squash-stretch / fade. */
  scaleX: number;
  scaleY: number;
  opacity: number;
  rotation: number;
  /** Tiny crystalline sparkle vs soft rounded snow clump. */
  sparkle: boolean;
}

export interface FootSnowPuff {
  id: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  age: number;
  lifetime: number;
  opacity: number;
  scale: number;
  sparkle: boolean;
}

export interface SnowFootprint {
  id: number;
  x: number;
  y: number;
  angleDeg: number;
  age: number;
  lifetime: number;
  opacity: number;
}

export interface WalkerSnowState {
  nextId: number;
  /** Continuous seconds spent standing still. */
  idleTime: number;
  /** Countdown to next arriving snow clump while idle. */
  spawnCooldown: number;
  /** Whether the character was moving on the previous tick. */
  wasMoving: boolean;
  /** Last known character position, for computing travel distance & velocity. */
  lastPos: Point | null;
  /** Last non-zero movement unit vector, for aiming puffs & footprints. */
  lastDir: Point;
  /** Accumulated walk distance toward next foot-puff burst. */
  puffDistance: number;
  /** Accumulated walk distance toward next footprint stamp. */
  printDistance: number;
  /** Alternates -1 (left boot) and +1 (right boot). */
  footSide: -1 | 1;
  clumps: SnowClump[];
  footPuffs: FootSnowPuff[];
  footprints: SnowFootprint[];
}

export interface WalkerSnowInput {
  position: Point;
  moving: boolean;
  /** Rendered height of the walk sprite in map pixels (typically ~147–158). */
  walkerHeight: number;
  /** Elapsed seconds since previous frame. */
  dt: number;
}

/**
 * Perch zones on the character silhouette, expressed as fractions of the
 * sprite height `H` (with `.walker` anchored via `translate(-50%, -76%)`) and
 * horizontal half-width in pixels. Deliberately leaves the face clear!
 */
interface PerchZoneSpec {
  zone: ClumpZone;
  weight: number;
  yMinFrac: number;
  yMaxFrac: number;
  xSpan: number;
  /** Curved arch factor: higher near centre, slightly lower toward the edges. */
  arch: number;
  sizeMin: number;
  sizeMax: number;
}

const PERCH_ZONES: readonly PerchZoneSpec[] = [
  // Top crown of the Santa hat — catches the most snow!
  {
    zone: 'hat-crown',
    weight: 0.44,
    yMinFrac: 0.04,
    yMaxFrac: 0.12,
    xSpan: 22,
    arch: 7,
    sizeMin: 7,
    sizeMax: 13,
  },
  // Fluffy hat brim & ears
  {
    zone: 'hat-brim',
    weight: 0.24,
    yMinFrac: 0.15,
    yMaxFrac: 0.23,
    xSpan: 31,
    arch: 4,
    sizeMin: 6,
    sizeMax: 11,
  },
  // Outer shoulders / scarf / wing tips (kept away from centre face)
  {
    zone: 'shoulders',
    weight: 0.22,
    yMinFrac: 0.48,
    yMaxFrac: 0.58,
    xSpan: 32,
    arch: 2,
    sizeMin: 6,
    sizeMax: 10,
  },
  // Boot cuffs near her feet
  {
    zone: 'boots',
    weight: 0.1,
    yMinFrac: 0.86,
    yMaxFrac: 0.92,
    xSpan: 20,
    arch: 0,
    sizeMin: 5,
    sizeMax: 8,
  },
];

/** Ground contact offset below `position.y` given `.walker` uses `translate(-50%, -76%)`. */
export function footOffsetY(walkerHeight: number): number {
  return Math.round(walkerHeight * 0.2);
}

/** Creates an empty snow simulation state. */
export function createWalkerSnowState(): WalkerSnowState {
  return {
    nextId: 1,
    idleTime: 0,
    spawnCooldown: IDLE_ACCUMULATION_DELAY,
    wasMoving: false,
    lastPos: null,
    lastDir: { x: 0, y: 1 },
    puffDistance: 0,
    printDistance: 0,
    footSide: 1,
    clumps: [],
    footPuffs: [],
    footprints: [],
  };
}

/**
 * Computes how long (in seconds of walking) a clump clings before shaking loose.
 * Loose clumps detach almost immediately (0..0.05s) so the bulk falls at once;
 * stickier clumps hang on progressively longer.
 */
export function clingDurationForStickiness(
  stickiness: number,
  random: () => number = Math.random,
): number {
  if (stickiness < LOOSE_STICKINESS_THRESHOLD) {
    return 0;
  }
  if (stickiness < HIGH_STICKINESS_THRESHOLD) {
    const t =
      (stickiness - LOOSE_STICKINESS_THRESHOLD) /
      (HIGH_STICKINESS_THRESHOLD - LOOSE_STICKINESS_THRESHOLD);
    return 0.22 + t * 0.45 + random() * 0.08;
  }
  const t = (stickiness - HIGH_STICKINESS_THRESHOLD) / (1 - HIGH_STICKINESS_THRESHOLD);
  return 0.75 + t * 0.95 + random() * 0.2;
}

/** Advances snow accumulation, shedding, foot puffs, and footprints by `dt` seconds. */
export function stepWalkerSnow(
  state: WalkerSnowState,
  input: WalkerSnowInput,
  random: () => number = Math.random,
): WalkerSnowState {
  const dt = Math.max(0, Math.min(input.dt, 0.1));
  const { position, moving, walkerHeight } = input;
  const footY = footOffsetY(walkerHeight);

  let nextId = state.nextId;
  let idleTime = state.idleTime;
  let spawnCooldown = state.spawnCooldown;
  let puffDistance = state.puffDistance;
  let printDistance = state.printDistance;
  let footSide = state.footSide;

  const prev = state.lastPos ?? position;
  const dx = position.x - prev.x;
  const dy = position.y - prev.y;
  const movedDist = Math.hypot(dx, dy);

  let lastDir = state.lastDir;
  if (movedDist > 0.25) {
    lastDir = { x: dx / movedDist, y: dy / movedDist };
  }

  const startedMoving = moving && !state.wasMoving;
  const stoppedMoving = !moving && state.wasMoving;

  const nextClumps: SnowClump[] = [];
  const nextPuffs: FootSnowPuff[] = [];
  const nextPrints: SnowFootprint[] = [];

  // ── 1. Update existing snow clumps on & falling off the character ─────────
  for (const c of state.clumps) {
    if (c.phase === 'landing') {
      if (moving) {
        // Started moving mid-landing: turn into a loose falling flake right away.
        nextClumps.push(detachClump(c, position, lastDir, footY, random));
        continue;
      }
      const age = c.phaseAge + dt;
      if (age >= LANDING_DURATION) {
        nextClumps.push({
          ...c,
          phase: 'settled',
          phaseAge: 0,
          x: position.x + c.offsetX,
          y: position.y + c.offsetY,
          scaleX: 1,
          scaleY: 1,
          opacity: 0.96,
        });
      } else {
        const t = age / LANDING_DURATION;
        const ease = 1 - (1 - t) * (1 - t);
        const dropOffset = (1 - ease) * 32;
        const sway = Math.sin(t * Math.PI * 2) * 3 * (1 - t);
        nextClumps.push({
          ...c,
          phaseAge: age,
          x: position.x + c.offsetX + sway,
          y: position.y + c.offsetY - dropOffset,
          scaleX: 0.7 + 0.3 * ease,
          scaleY: 0.7 + 0.3 * ease,
          opacity: Math.min(0.96, t * 1.6),
        });
      }
      continue;
    }

    if (c.phase === 'settled') {
      if (startedMoving || moving) {
        const cling = clingDurationForStickiness(c.stickiness, random);
        if (cling <= dt) {
          // Loose snow cascades off all at once on the very first step!
          nextClumps.push(detachClump(c, position, lastDir, footY, random));
        } else {
          nextClumps.push({
            ...c,
            phase: 'clinging',
            phaseAge: 0,
            clingRemaining: cling - dt,
            x: position.x + c.offsetX,
            y: position.y + c.offsetY,
          });
        }
        continue;
      }
      // Standing still: clump stays perched and plumps up gently.
      const age = c.phaseAge + dt;
      const plump = 1 + Math.min(age / 2.2, 1) * 0.18;
      nextClumps.push({
        ...c,
        phaseAge: age,
        x: position.x + c.offsetX,
        y: position.y + c.offsetY,
        scaleX: plump,
        scaleY: plump * 0.92,
        opacity: 0.96,
      });
      continue;
    }

    if (c.phase === 'clinging') {
      if (stoppedMoving || !moving) {
        // Stopped before this sticky clump shook off — it stays put!
        nextClumps.push({
          ...c,
          phase: 'settled',
          phaseAge: 0.5,
          x: position.x + c.offsetX,
          y: position.y + c.offsetY,
          scaleX: 1.08,
          scaleY: 1,
          opacity: 0.96,
        });
        continue;
      }
      const remaining = c.clingRemaining - dt;
      if (remaining <= 0) {
        nextClumps.push(detachClump(c, position, lastDir, footY, random));
      } else {
        const age = c.phaseAge + dt;
        // Playful stride jiggle so you can see sticky clumps hanging on!
        const jiggleX = Math.sin(age * 28 + c.id) * 2.2;
        const jiggleY = Math.cos(age * 22 + c.id) * 1.4;
        nextClumps.push({
          ...c,
          phaseAge: age,
          clingRemaining: remaining,
          x: position.x + c.offsetX + jiggleX,
          y: position.y + c.offsetY + jiggleY,
          opacity: 0.95,
        });
      }
      continue;
    }

    if (c.phase === 'falling') {
      const nextVy = c.vy + GRAVITY * dt;
      const nextX = c.x + c.vx * dt;
      const nextY = c.y + nextVy * dt;
      if (nextY >= c.groundY) {
        nextClumps.push({
          ...c,
          phase: 'grounded',
          phaseAge: 0,
          x: nextX,
          y: c.groundY,
          vx: 0,
          vy: 0,
          scaleX: 1.3,
          scaleY: 0.6,
          opacity: 0.88,
        });
      } else {
        nextClumps.push({
          ...c,
          phaseAge: c.phaseAge + dt,
          x: nextX,
          y: nextY,
          vx: c.vx * Math.max(0, 1 - 1.2 * dt),
          vy: nextVy,
          rotation: c.rotation + c.vx * dt * 1.6,
          scaleX: 1,
          scaleY: 1,
          opacity: 0.94,
        });
      }
      continue;
    }

    // phase === 'grounded': tiny snow pile settles and melts away cleanly.
    const age = c.phaseAge + dt;
    if (age < GROUNDED_FADE_DURATION) {
      const t = age / GROUNDED_FADE_DURATION;
      nextClumps.push({
        ...c,
        phaseAge: age,
        scaleX: 1.3 + t * 0.25,
        scaleY: 0.6 * (1 - t * 0.45),
        opacity: 0.88 * (1 - t),
      });
    }
  }

  // ── 2. Accumulate fresh snow while standing still ─────────────────────────
  if (moving) {
    idleTime = 0;
    spawnCooldown = IDLE_ACCUMULATION_DELAY;
  } else {
    idleTime += dt;
    spawnCooldown -= dt;
    const perchedCount = nextClumps.filter(
      (c) => c.phase === 'landing' || c.phase === 'settled' || c.phase === 'clinging',
    ).length;

    if (spawnCooldown <= 0 && perchedCount < MAX_PERCHED_CLUMPS) {
      const clump = spawnSnowClump(nextId++, position, walkerHeight, random);
      nextClumps.push(clump);
      // Slight natural variation so snow doesn't look metronomic.
      spawnCooldown = ACCUMULATION_INTERVAL * (0.7 + random() * 0.65);
    }
  }

  // ── 3. Update existing foot snow puffs & footprints ────────────────────────
  for (const puff of state.footPuffs) {
    const age = puff.age + dt;
    if (age >= puff.lifetime) continue;
    const t = age / puff.lifetime;
    const nextVy = puff.vy + PUFF_GRAVITY * dt;
    const drag = Math.max(0, 1 - 2.6 * dt);
    nextPuffs.push({
      ...puff,
      age,
      x: puff.x + puff.vx * dt,
      y: puff.y + nextVy * dt,
      vx: puff.vx * drag,
      vy: nextVy,
      scale: 0.75 + t * 0.75,
      opacity: (1 - t) * (1 - t * 0.35) * 0.92,
    });
  }

  for (const fp of state.footprints) {
    const age = fp.age + dt;
    if (age >= fp.lifetime) continue;
    const fadeStart = fp.lifetime * 0.35;
    const opacity =
      age < fadeStart ? 0.55 : 0.55 * (1 - (age - fadeStart) / (fp.lifetime - fadeStart));
    nextPrints.push({ ...fp, age, opacity: Math.max(0, opacity) });
  }

  // ── 4. Emit snow puffs & snowy bootprints while walking ───────────────────
  if (moving) {
    // Perpendicular vector to alternate left and right boots.
    const perpX = -lastDir.y;
    const perpY = lastDir.x;

    // Kick up a cheerful launch burst right as she takes her first step!
    if (startedMoving) {
      const launchCount = 3;
      for (let i = 0; i < launchCount; i++) {
        nextPuffs.push(
          createFootPuff(nextId++, position, lastDir, footY, i % 2 === 0 ? -1 : 1, random),
        );
      }
      puffDistance = 0;
    }

    puffDistance += movedDist;
    while (puffDistance >= PUFF_STEP_DISTANCE) {
      puffDistance -= PUFF_STEP_DISTANCE;
      footSide = footSide === 1 ? -1 : 1;
      const burst = 2 + (random() > 0.45 ? 1 : 0);
      for (let i = 0; i < burst; i++) {
        nextPuffs.push(
          createFootPuff(nextId++, position, lastDir, footY, footSide, random),
        );
      }
    }

    printDistance += movedDist;
    while (printDistance >= FOOTPRINT_STEP_DISTANCE) {
      printDistance -= FOOTPRINT_STEP_DISTANCE;
      const side: -1 | 1 = footSide;
      const angleDeg = Math.round((Math.atan2(lastDir.y, lastDir.x) * 180) / Math.PI);
      nextPrints.push({
        id: nextId++,
        x: Math.round((position.x + perpX * side * 9) * 10) / 10,
        y: Math.round((position.y + footY + perpY * side * 3) * 10) / 10,
        angleDeg,
        age: 0,
        lifetime: FOOTPRINT_LIFETIME,
        opacity: 0.55,
      });
    }
  } else {
    puffDistance = 0;
    printDistance = 0;
  }

  // Trim to caps (keep newest).
  const trimmedPuffs =
    nextPuffs.length > MAX_FOOT_PUFFS
      ? nextPuffs.slice(nextPuffs.length - MAX_FOOT_PUFFS)
      : nextPuffs;
  const trimmedPrints =
    nextPrints.length > MAX_FOOTPRINTS
      ? nextPrints.slice(nextPrints.length - MAX_FOOTPRINTS)
      : nextPrints;

  return {
    nextId,
    idleTime,
    spawnCooldown,
    wasMoving: moving,
    lastPos: { ...position },
    lastDir,
    puffDistance,
    printDistance,
    footSide,
    clumps: nextClumps,
    footPuffs: trimmedPuffs,
    footprints: trimmedPrints,
  };
}

function pickPerchZone(random: () => number): PerchZoneSpec {
  let r = random();
  for (const spec of PERCH_ZONES) {
    r -= spec.weight;
    if (r <= 0) return spec;
  }
  return PERCH_ZONES[0];
}

function spawnSnowClump(
  id: number,
  position: Point,
  walkerHeight: number,
  random: () => number,
): SnowClump {
  const spec = pickPerchZone(random);
  // Horizontal position (-1..1); for shoulders, bias away from the center chest/face.
  let u = random() * 2 - 1;
  if (spec.zone === 'shoulders') {
    const sign = u < 0 ? -1 : 1;
    u = sign * (0.45 + random() * 0.55);
  }
  const offsetX = Math.round(u * spec.xSpan * 10) / 10;
  const baseFrac = spec.yMinFrac + random() * (spec.yMaxFrac - spec.yMinFrac);
  // Gently follow the rounded curve of the hat/shoulders.
  const archDrop = u * u * spec.arch;
  const offsetY = Math.round(((baseFrac - 0.76) * walkerHeight + archDrop) * 10) / 10;

  const size = Math.round((spec.sizeMin + random() * (spec.sizeMax - spec.sizeMin)) * 10) / 10;
  const stickiness = random();
  const footY = footOffsetY(walkerHeight);

  return {
    id,
    phase: 'landing',
    zone: spec.zone,
    offsetX,
    offsetY,
    x: position.x + offsetX,
    y: position.y + offsetY - 32,
    vx: 0,
    vy: 0,
    groundY: position.y + footY + (random() * 8 - 4),
    size,
    stickiness,
    clingRemaining: 0,
    phaseAge: 0,
    scaleX: 0.7,
    scaleY: 0.7,
    opacity: 0.1,
    rotation: Math.round(random() * 360),
    sparkle: random() < 0.22,
  };
}

function detachClump(
  clump: SnowClump,
  position: Point,
  moveDir: Point,
  footY: number,
  random: () => number,
): SnowClump {
  // Pop slightly outward from the character's centreline and opposite walking direction.
  const outward = clump.offsetX >= 0 ? 1 : -1;
  const vx =
    outward * (24 + random() * 44) - moveDir.x * (20 + random() * 25) + (random() - 0.5) * 20;
  const vy = -(30 + random() * 55);
  return {
    ...clump,
    phase: 'falling',
    phaseAge: 0,
    clingRemaining: 0,
    x: position.x + clump.offsetX,
    y: position.y + clump.offsetY,
    vx,
    vy,
    groundY: position.y + footY + (random() * 10 - 3),
    scaleX: 1,
    scaleY: 1,
    opacity: 0.95,
  };
}

function createFootPuff(
  id: number,
  position: Point,
  moveDir: Point,
  footY: number,
  side: -1 | 1,
  random: () => number,
): FootSnowPuff {
  const perpX = -moveDir.y;
  const perpY = moveDir.x;
  const spread = (random() - 0.5) * 12;
  const x = position.x + perpX * (side * 10 + spread * 0.4) - moveDir.x * (4 + random() * 6);
  const y = position.y + footY + perpY * (side * 4) + (random() * 6 - 3);

  // Kick slightly behind and outward from the striding boot with a crisp hop up.
  const backSpeed = 32 + random() * 52;
  const sideSpeed = side * (14 + random() * 30) + (random() - 0.5) * 22;
  const vx = -moveDir.x * backSpeed + perpX * sideSpeed;
  const vy = -(52 + random() * 68) - moveDir.y * 12;

  return {
    id,
    x,
    y,
    vx,
    vy,
    size: Math.round((6 + random() * 6.5) * 10) / 10,
    age: 0,
    lifetime: 0.38 + random() * 0.28,
    opacity: 0.94,
    scale: 0.8,
    sparkle: random() < 0.25,
  };
}
