/**
 * Occasional playful visitors (like bouncing snowmen in Christmas mode) that
 * hop across open corridors of the map now and then.
 *
 * Pure and Angular-free so paths, parabolic bounce arcs, and rest/hop
 * transitions are unit-tested directly without timers or DOM.
 */

export interface BouncerCorridor {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  hops: number;
  duration: number;
}

/**
 * Scenic open-ground corridors across the 1700×1800 map — threading the snowy
 * gaps between regions and near the crossroads so a hopping snowman often
 * crosses into view as she explores.
 */
export const BOUNCER_CORRIDORS: readonly BouncerCorridor[] = [
  // Across the upper snowy corridor right through the crossroads
  { x1: 90, y1: 480, x2: 1610, y2: 495, hops: 11, duration: 8.5 },
  // Across the middle snowy corridor between caves/wood and village/meadow
  { x1: 1610, y1: 945, x2: 90, y2: 935, hops: 11, duration: 8.5 },
  // Across the lower snowy corridor above Counting Beach & Clockwork Garden
  { x1: 90, y1: 1380, x2: 1610, y2: 1385, hops: 11, duration: 8.5 },
  // Down the central north-south avenue past the crossroads
  { x1: 865, y1: 140, x2: 875, y2: 1480, hops: 10, duration: 8.0 },
  // Diagonal hop near the crossroads (shorter, cheerful visit)
  { x1: 580, y1: 420, x2: 1160, y2: 560, hops: 5, duration: 4.5 },
  { x1: 1150, y1: 980, x2: 600, y2: 890, hops: 5, duration: 4.5 },
];

export interface BouncerState {
  id: number;
  phase: 'resting' | 'hopping';
  /** Seconds elapsed in the current phase. */
  elapsed: number;
  /** Total duration of the current phase in seconds. */
  duration: number;
  startX: number;
  startY: number;
  endX: number;
  endY: number;
  hops: number;
}

export interface BouncerPose {
  id: number;
  visible: boolean;
  /** Ground contact x/y in map pixels. */
  x: number;
  y: number;
  /** Vertical bounce height above the ground (>= 0, in px). */
  lift: number;
  /** Horizontal scale (negative when hopping left). */
  scaleX: number;
  /** Vertical squash-and-stretch factor around 1.0. */
  scaleY: number;
  /** Slight playful tilt in degrees while mid-air. */
  tilt: number;
  /** Fade in/out at the ends of a visit so it arrives and leaves softly. */
  opacity: number;
}

/** Max height of one hop in map pixels. */
export const BOUNCE_HEIGHT = 34;

/**
 * Creates `count` staggered bouncers. The first one begins hopping soon after
 * opening the map so you notice it right away, while the others take turns.
 */
export function createBouncers(
  count: number,
  random: () => number = Math.random,
): BouncerState[] {
  return Array.from({ length: count }, (_, i) => {
    const rest = i === 0 ? 1.2 : 4 + i * 4.5 + random() * 3;
    return {
      id: i,
      phase: 'resting',
      elapsed: 0,
      duration: rest,
      startX: 0,
      startY: 0,
      endX: 0,
      endY: 0,
      hops: 6,
    };
  });
}

/** Advances one bouncer by `dt` seconds, starting a new hop when rest ends. */
export function stepBouncer(
  state: BouncerState,
  dt: number,
  random: () => number = Math.random,
): BouncerState {
  const nextElapsed = state.elapsed + Math.max(0, dt);
  if (nextElapsed < state.duration) {
    return { ...state, elapsed: nextElapsed };
  }

  if (state.phase === 'resting') {
    const corridor =
      BOUNCER_CORRIDORS[Math.floor(random() * BOUNCER_CORRIDORS.length) % BOUNCER_CORRIDORS.length];
    const reverse = random() > 0.5;
    return {
      id: state.id,
      phase: 'hopping',
      elapsed: 0,
      duration: corridor.duration,
      startX: reverse ? corridor.x2 : corridor.x1,
      startY: reverse ? corridor.y2 : corridor.y1,
      endX: reverse ? corridor.x1 : corridor.x2,
      endY: reverse ? corridor.y1 : corridor.y2,
      hops: corridor.hops,
    };
  }

  // Finished hopping across: take a calm breather before hopping out again.
  return {
    ...state,
    phase: 'resting',
    elapsed: 0,
    duration: 5 + random() * 8,
  };
}

/** Computes the visual position, bounce arc, and squash/stretch for a bouncer. */
export function poseOfBouncer(state: BouncerState): BouncerPose {
  if (state.phase === 'resting' || state.duration <= 0) {
    return {
      id: state.id,
      visible: false,
      x: state.startX,
      y: state.startY,
      lift: 0,
      scaleX: 1,
      scaleY: 1,
      tilt: 0,
      opacity: 0,
    };
  }

  const t = Math.max(0, Math.min(1, state.elapsed / state.duration));
  const x = state.startX + (state.endX - state.startX) * t;
  const y = state.startY + (state.endY - state.startY) * t;

  const hopProgress = (t * state.hops) % 1;
  const arc = Math.sin(hopProgress * Math.PI);
  const lift = Math.round(arc * BOUNCE_HEIGHT);

  // Squash slightly on landing, stretch slightly at takeoff/peak.
  const stretch = arc < 0.15 ? -0.1 : arc > 0.7 ? 0.06 : 0;
  const goingLeft = state.endX < state.startX;
  const dir = goingLeft ? -1 : 1;
  const scaleX = dir * (1 - stretch * 0.7);
  const scaleY = 1 + stretch;
  const tilt = dir * Math.round((0.5 - hopProgress) * 14 * arc);

  // Soft fade in/out during the first and last 8% of the journey.
  const edge = Math.min(t, 1 - t);
  const opacity = Math.min(1, edge / 0.08);

  return {
    id: state.id,
    visible: true,
    x: Math.round(x),
    y: Math.round(y),
    lift,
    scaleX,
    scaleY,
    tilt,
    opacity,
  };
}
