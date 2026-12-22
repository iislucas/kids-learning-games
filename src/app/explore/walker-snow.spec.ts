import { describe, expect, it } from 'vitest';
import {
  HIGH_STICKINESS_THRESHOLD,
  LOOSE_STICKINESS_THRESHOLD,
  MAX_FOOTPRINTS,
  MAX_FOOT_PUFFS,
  MAX_PERCHED_CLUMPS,
  clingDurationForStickiness,
  createWalkerSnowState,
  footOffsetY,
  stepWalkerSnow,
} from './walker-snow';

/** Deterministic pseudo-random sequence for repeatable physics tests. */
function makeRng(seed = 1): () => number {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

describe('walker snow accumulation and foot animation', () => {
  it('accumulates snow clumps on the character while standing still up to the cap', () => {
    const rng = makeRng(42);
    let state = createWalkerSnowState();
    const pos = { x: 870, y: 490 };

    // Immediately on load (before idle delay), no clumps have spawned yet.
    state = stepWalkerSnow(state, { position: pos, moving: false, walkerHeight: 150, dt: 0.1 }, rng);
    expect(state.clumps).toHaveLength(0);

    // Stand still for 15 seconds in 50ms steps -> clumps accumulate and settle, capped at MAX_PERCHED_CLUMPS.
    for (let i = 0; i < 300; i++) {
      state = stepWalkerSnow(
        state,
        { position: pos, moving: false, walkerHeight: 150, dt: 0.05 },
        rng,
      );
    }

    expect(state.clumps.length).toBe(MAX_PERCHED_CLUMPS);
    const settled = state.clumps.filter((c) => c.phase === 'settled');
    expect(settled.length).toBeGreaterThan(20);
    // Clumps perch near hat/shoulders/boots (above the feet, never way off the character).
    for (const c of settled) {
      expect(Math.abs(c.offsetX)).toBeLessThanOrEqual(34);
      expect(c.offsetY).toBeGreaterThan(-120);
      expect(c.offsetY).toBeLessThan(35);
    }
  });

  it('drops loose snow immediately when walking starts while stickier clumps cling longer', () => {
    const rng = makeRng(7);
    let state = createWalkerSnowState();
    const pos = { x: 500, y: 500 };

    // Stand still long enough to accumulate a full set of settled clumps with varied stickiness.
    for (let i = 0; i < 240; i++) {
      state = stepWalkerSnow(
        state,
        { position: pos, moving: false, walkerHeight: 150, dt: 0.05 },
        rng,
      );
    }

    const looseIds = new Set(
      state.clumps
        .filter((c) => c.phase === 'settled' && c.stickiness < LOOSE_STICKINESS_THRESHOLD)
        .map((c) => c.id),
    );
    const stickyIds = new Set(
      state.clumps
        .filter((c) => c.phase === 'settled' && c.stickiness >= HIGH_STICKINESS_THRESHOLD)
        .map((c) => c.id),
    );
    expect(looseIds.size).toBeGreaterThan(3);
    expect(stickyIds.size).toBeGreaterThan(0);

    // Start walking for 0.1s (two 50ms steps).
    let x = pos.x;
    for (let i = 0; i < 2; i++) {
      x += 20;
      state = stepWalkerSnow(
        state,
        { position: { x, y: pos.y }, moving: true, walkerHeight: 150, dt: 0.05 },
        rng,
      );
    }

    // Every loose clump has already detached and started falling!
    for (const id of looseIds) {
      const clump = state.clumps.find((c) => c.id === id);
      expect(clump?.phase === 'falling' || clump?.phase === 'grounded' || clump === undefined).toBe(true);
    }
    // Every extra-sticky clump is still clinging to the moving character!
    for (const id of stickyIds) {
      const clump = state.clumps.find((c) => c.id === id);
      expect(clump?.phase).toBe('clinging');
      expect(Math.abs((clump?.x ?? 0) - x)).toBeLessThan(45);
    }

    // Continue walking for 2.5s -> even the stickiest clumps eventually shake loose and fade out.
    for (let i = 0; i < 60; i++) {
      x += 18;
      state = stepWalkerSnow(
        state,
        { position: { x, y: pos.y }, moving: true, walkerHeight: 150, dt: 0.05 },
        rng,
      );
    }
    const stillClinging = state.clumps.filter((c) => c.phase === 'clinging' || c.phase === 'settled');
    expect(stillClinging).toHaveLength(0);
  });

  it('lets sticky clumps re-settle if the character stops before they shake off', () => {
    const rng = makeRng(19);
    let state = createWalkerSnowState();
    const pos = { x: 400, y: 400 };

    // Build up clumps while still.
    for (let i = 0; i < 200; i++) {
      state = stepWalkerSnow(
        state,
        { position: pos, moving: false, walkerHeight: 150, dt: 0.05 },
        rng,
      );
    }

    // Take one quick step (0.05s) then stop immediately.
    state = stepWalkerSnow(
      state,
      { position: { x: 418, y: 400 }, moving: true, walkerHeight: 150, dt: 0.05 },
      rng,
    );
    const clingingIds = state.clumps.filter((c) => c.phase === 'clinging').map((c) => c.id);
    expect(clingingIds.length).toBeGreaterThan(0);

    state = stepWalkerSnow(
      state,
      { position: { x: 418, y: 400 }, moving: false, walkerHeight: 150, dt: 0.05 },
      rng,
    );
    for (const id of clingingIds) {
      const c = state.clumps.find((clump) => clump.id === id);
      expect(c?.phase).toBe('settled');
    }
  });

  it('orders cling durations monotonically from loose to extra-sticky snow', () => {
    const fixed = () => 0.5;
    const loose = clingDurationForStickiness(0.1, fixed);
    const medium = clingDurationForStickiness(0.8, fixed);
    const sticky = clingDurationForStickiness(0.95, fixed);
    expect(loose).toBe(0);
    expect(medium).toBeGreaterThan(0.2);
    expect(sticky).toBeGreaterThan(medium);
  });

  it('kicks up snow puffs and stamps fading snowy bootprints around the feet while walking', () => {
    const rng = makeRng(99);
    let state = createWalkerSnowState();
    const walkerHeight = 150;
    const expectedFootY = 600 + footOffsetY(walkerHeight);

    // Prime at start.
    state = stepWalkerSnow(
      state,
      { position: { x: 400, y: 600 }, moving: false, walkerHeight, dt: 0.05 },
      rng,
    );
    expect(state.footPuffs).toHaveLength(0);
    expect(state.footprints).toHaveLength(0);

    // Walk east for 1.5 seconds (30 steps of 20px = 600px).
    let x = 400;
    for (let i = 0; i < 30; i++) {
      x += 20;
      state = stepWalkerSnow(
        state,
        { position: { x, y: 600 }, moving: true, walkerHeight, dt: 0.05 },
        rng,
      );
    }

    expect(state.footPuffs.length).toBeGreaterThan(0);
    expect(state.footPuffs.length).toBeLessThanOrEqual(MAX_FOOT_PUFFS);
    expect(state.footprints.length).toBeGreaterThan(0);
    expect(state.footprints.length).toBeLessThanOrEqual(MAX_FOOTPRINTS);

    // Footprints sit right around the character's boot level.
    for (const fp of state.footprints) {
      expect(Math.abs(fp.y - expectedFootY)).toBeLessThan(15);
    }

    // Stand still for 3 seconds -> all foot puffs and old footprints fade away cleanly.
    for (let i = 0; i < 60; i++) {
      state = stepWalkerSnow(
        state,
        { position: { x, y: 600 }, moving: false, walkerHeight, dt: 0.05 },
        rng,
      );
    }
    expect(state.footPuffs).toHaveLength(0);
    expect(state.footprints).toHaveLength(0);
  });
});
