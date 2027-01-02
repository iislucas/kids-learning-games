import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import { questionProblems } from '../quiz/game-kinds';
import { findPack } from '../quiz/pack-registry';
import { defaultSelection } from '../quiz/question.types';
import { CREATURES, pickTreasure } from './creatures';
import {
  MAX_TRAIL_TIER,
  MIN_TRAIL_TIER,
  TRAIL_ZONES,
  TrailTier,
  emptyAdventureHistory,
  levelForPackAtTier,
  pickNextEncounter,
  recordEncounterOutcome,
  satchelByCreature,
  totalTreasureCount,
  trailSuggestion,
} from './curriculum';
import {
  CHUNK_WIDTH,
  ENCOUNTER_MIN_GAP,
  MAX_CAMERA_LAG,
  MAX_PLAYER_Y,
  TRAIL_BIOMES,
  biomeForChunk,
  createTrailStage,
  ensureWorldChunks,
  markCreatureMissed,
  markCreatureSkipped,
  markCreatureSolved,
  spawnNextCreatureAhead,
  stepTrailStage,
  triggerCelebrateHop,
  triggerJump,
} from './trail-physics';

describe('adventure creatures and Mountain Trail curriculum', () => {
  it('commits every creature WebP sprite under public/ and links each to a real pack', () => {
    expect(CREATURES.length).toBe(6);
    for (const c of CREATURES) {
      expect(existsSync(`public/${c.file}`), `missing ${c.file}`).toBe(true);
      expect(findPack(c.packId), `unknown pack ${c.packId}`).toBeDefined();
      expect(c.treasures.length).toBeGreaterThanOrEqual(4);
    }
  });

  it('produces valid encounters across all 5 Mountain Trail tiers without immediate repeats', () => {
    const rng = new Rng(123);
    for (const zone of TRAIL_ZONES) {
      let history = { ...emptyAdventureHistory(), tier: zone.tier as TrailTier };
      let lastCreatureId = '';
      for (let i = 0; i < 8; i++) {
        const enc = pickNextEncounter(history, rng);
        expect(enc).not.toBeNull();
        expect(enc!.creature.id).not.toBe(lastCreatureId);
        expect(questionProblems(enc!.question)).toEqual([]);
        lastCreatureId = enc!.creature.id;
        history = recordEncounterOutcome(history, enc!.creature.id, true);
      }
    }
  });

  it('progresses Word Play from alphabet to guided letter-building to full spelling across tiers', () => {
    const english = findPack('english')!;
    const selection = defaultSelection(english);
    const rng = new Rng(77);
    const kindsByTier = TRAIL_ZONES.map((zone) => {
      const level = levelForPackAtTier(english, zone.tier as TrailTier, selection);
      expect(level).not.toBeNull();
      const q = english.generate(level!, rng, selection);
      expect(questionProblems(q)).toEqual([]);
      return q.kind;
    });
    expect(kindsByTier).toEqual(['choice', 'spell', 'spell', 'choice', 'choice']);
  });

  it('respects pack options when a subject is switched off', () => {
    const rng = new Rng(55);
    const history = emptyAdventureHistory();
    const maths = findPack('maths')!;
    const noMathsSelection = Object.fromEntries(
      (maths.options ?? []).map((o) => [o.id, [] as string[]]),
    );

    for (let i = 0; i < 12; i++) {
      const enc = pickNextEncounter(history, rng, (pack) =>
        pack.id === 'maths' ? noMathsSelection : defaultSelection(pack),
      );
      expect(enc).not.toBeNull();
      expect(enc!.creature.packId).not.toBe('maths');
    }
  });

  it('suggests Harder Path after a 4-win streak and Easier Path after 2 misses', () => {
    let history = { ...emptyAdventureHistory(), tier: 2 as TrailTier };
    expect(trailSuggestion(history)).toBeNull();

    for (let i = 0; i < 4; i++) {
      history = recordEncounterOutcome(history, 'pip', true, 'pip.strawberry');
    }
    expect(trailSuggestion(history)).toBe('harder');

    // Never suggests harder at the summit.
    expect(trailSuggestion({ ...history, tier: MAX_TRAIL_TIER })).toBeNull();

    // Two misses suggest the easier path, unless already at Meadow tier 1.
    history = recordEncounterOutcome(history, 'hoot', false);
    expect(trailSuggestion(history)).toBeNull();
    history = recordEncounterOutcome(history, 'ticktock', false);
    expect(trailSuggestion(history)).toBe('easier');
    expect(trailSuggestion({ ...history, tier: MIN_TRAIL_TIER })).toBeNull();
  });

  it('prefers unowned treasures and tracks satchel counts accurately', () => {
    const pip = CREATURES[0];
    let history = emptyAdventureHistory();
    const picked = new Set<string>();
    for (let i = 0; i < pip.treasures.length; i++) {
      const t = pickTreasure(pip, history.treasures, () => 0);
      picked.add(t.id);
      history = recordEncounterOutcome(history, pip.id, true, t.id);
    }
    expect(picked.size).toBe(pip.treasures.length);
    expect(totalTreasureCount(history.treasures)).toBe(pip.treasures.length);
    expect(satchelByCreature(history.treasures)[0].ownedUnique).toBe(pip.treasures.length);
  });
});

describe('adventure auto-generating living platform world', () => {
  const makeSupplier = (seed = 9) => {
    const rng = new Rng(seed);
    const history = emptyAdventureHistory();
    return (exclude: readonly string[]) =>
      pickNextEncounter(history, rng, defaultSelection, 'en', exclude);
  };

  it('commits every biome scenery prop WebP under public/ and loops biomes cleanly', () => {
    expect(TRAIL_BIOMES.length).toBe(6);
    for (const biome of TRAIL_BIOMES) {
      expect(biome.props.length).toBeGreaterThanOrEqual(5);
      for (const prop of biome.props) {
        expect(existsSync(`public/${prop.file}`), `missing ${prop.file}`).toBe(true);
      }
    }
    // Biomes loop smoothly in both positive and negative chunk directions.
    expect(biomeForChunk(0).id).toBe(biomeForChunk(12).id);
    expect(biomeForChunk(-1).id).toBe(biomeForChunk(11).id);
  });

  it('auto-generates chunks with varied characters in both left and right directions', () => {
    const supply = makeSupplier(12);
    let stage = createTrailStage(supply, () => 0.4);

    // Pre-populated with multiple distinct characters right away (ahead and behind!).
    expect(stage.creatures.length).toBeGreaterThanOrEqual(5);
    const uniqueSpecies = new Set(stage.creatures.map((c) => c.encounter.creature.id));
    expect(uniqueSpecies.size).toBeGreaterThanOrEqual(4);
    expect(stage.props.length).toBeGreaterThan(0);
    expect(stage.critters.length).toBeGreaterThan(0);

    // Walk left past x=0 -> streams fresh negative chunks seamlessly without hitting a wall!
    for (let i = 0; i < 60; i++) {
      const res = stepTrailStage(stage, { moveDir: -1, encounterLocked: false, dt: 0.05 });
      stage = ensureWorldChunks(res.state, supply, () => 0.4);
      if (res.triggeredCreature) {
        stage = markCreatureSolved(stage, res.triggeredCreature.uid, '⭐');
      }
    }
    expect(stage.facing).toBe('w');
    expect(stage.playerX).toBeLessThan(-400);
    expect(Math.min(...stage.populatedChunks)).toBeLessThanOrEqual(-3);
  });

  it('supports jumping anytime including a mid-air double jump and lands cleanly', () => {
    let stage = createTrailStage(null, () => 0.5);
    stage = triggerJump(stage);
    expect(stage.playerVy).toBeGreaterThan(400);
    expect(stage.jumpsRemaining).toBe(1);

    // Step upward briefly then fire a second mid-air flutter hop!
    for (let i = 0; i < 6; i++) {
      stage = stepTrailStage(stage, { moveDir: 0, encounterLocked: false, dt: 0.025 }).state;
    }
    const heightBeforeDouble = stage.playerY;
    stage = triggerJump(stage);
    expect(stage.jumpsRemaining).toBe(0);

    let peak = heightBeforeDouble;
    for (let i = 0; i < 60; i++) {
      stage = stepTrailStage(stage, { moveDir: 0, encounterLocked: false, dt: 0.025 }).state;
      if (stage.playerY > peak) peak = stage.playerY;
    }
    expect(peak).toBeGreaterThan(heightBeforeDouble + 45);
    expect(stage.playerY).toBe(0);
    expect(stage.jumpsRemaining).toBe(2);
  });

  it('lets creatures walk around their patrol area and freezes them during zoomed encounters', () => {
    const supply = makeSupplier(33);
    let stage = createTrailStage(supply, () => 0.35);
    const initialPositions = new Map(stage.creatures.map((c) => [c.uid, c.x]));

    // Advance time while player stands still — creatures actively wander within bounds!
    for (let i = 0; i < 40; i++) {
      stage = stepTrailStage(stage, { moveDir: 0, encounterLocked: false, dt: 0.05 }).state;
    }
    let movedCount = 0;
    for (const c of stage.creatures) {
      expect(c.x).toBeGreaterThanOrEqual(c.patrolMinX);
      expect(c.x).toBeLessThanOrEqual(c.patrolMaxX);
      if (Math.abs(c.x - (initialPositions.get(c.uid) ?? c.x)) > 5) {
        movedCount++;
      }
    }
    expect(movedCount).toBeGreaterThanOrEqual(3);

    // When encounterLocked is true, creatures pause cleanly in place.
    const lockedSnapshot = new Map(stage.creatures.map((c) => [c.uid, c.x]));
    stage = stepTrailStage(stage, { moveDir: 0, encounterLocked: true, dt: 0.05 }).state;
    for (const c of stage.creatures) {
      expect(c.x).toBe(lockedSnapshot.get(c.uid));
    }
  });

  it('streams fresh world and new characters forever even when running right past creatures', () => {
    const supply = makeSupplier(77);
    let stage = createTrailStage(supply, () => 0.45);
    const seenSpecies = new Set<string>();

    // Run 3,500+ px right, jumping frequently and clearing encounters as we go.
    for (let i = 0; i < 320; i++) {
      if (i % 12 === 0) stage = triggerJump(stage);
      const res = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.05 });
      stage = ensureWorldChunks(res.state, supply, () => 0.45);
      for (const c of stage.creatures) seenSpecies.add(c.encounter.creature.id);
      if (res.triggeredCreature) {
        stage = markCreatureSolved(stage, res.triggeredCreature.uid, '🍓');
      }
    }

    expect(stage.playerX).toBeGreaterThan(CHUNK_WIDTH * 6);
    // Met all 6 different storybook characters along the journey!
    expect(seenSpecies.size).toBe(6);
    // World stays bounded by chunk pruning rather than leaking memory.
    expect(stage.populatedChunks.length).toBeLessThanOrEqual(11);
    expect(stage.creatures.length).toBeLessThanOrEqual(11);
    // Always has waiting friends ahead!
    expect(
      stage.creatures.some((c) => c.status === 'waiting' && c.x > stage.playerX),
    ).toBe(true);
  });

  it('triggers encounter on proximity and keeps solved/missed creatures on the trail to walk past', () => {
    const first = pickNextEncounter(emptyAdventureHistory(), new Rng(9))!;
    const second = pickNextEncounter(emptyAdventureHistory(), new Rng(99))!;
    let stage = createTrailStage(first, () => 0.4);

    // Walk right until the waiting creature triggers.
    let hit = null;
    for (let i = 0; i < 60 && !hit; i++) {
      const res = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.05 });
      stage = res.state;
      hit = res.triggeredCreature;
    }
    expect(hit).not.toBeNull();
    expect(hit!.status).toBe('active');

    // Mark solved and spawn another creature ahead -> old creature stays on the trail!
    stage = markCreatureSolved(stage, hit!.uid, '🍓');
    stage = spawnNextCreatureAhead(stage, second, () => 0.4);
    expect(stage.creatures).toHaveLength(2);
    expect(stage.creatures[0].status).toBe('solved');
    expect(stage.creatures[0].giftEmoji).toBe('🍓');

    // Player walks right past the solved creature without re-triggering it!
    for (let i = 0; i < 20; i++) {
      const res = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.05 });
      stage = res.state;
      expect(res.triggeredCreature).toBeNull();
    }
    expect(stage.playerX).toBeGreaterThan(stage.creatures[0].x + 30);

    // A missed creature shuffles slightly away and remains persistently on the trail.
    const secondUid = stage.creatures[1].uid;
    const secondStartX = stage.creatures[1].x;
    stage = markCreatureMissed(stage, secondUid);
    for (let i = 0; i < 30; i++) {
      stage = stepTrailStage(stage, { moveDir: 0, encounterLocked: false, dt: 0.05 }).state;
    }
    const missed = stage.creatures.find((c) => c.uid === secondUid)!;
    expect(missed.status).toBe('missed');
    expect(missed.x).toBeGreaterThan(secondStartX + 40);
  });

  it('keeps the hero always inside visible stage bounds during high double-jumps, camera turns, and celebration hops', () => {
    const supply = makeSupplier(51);
    let stage = createTrailStage(supply, () => 0.4);
    // Place the hero high up on a tall ledge and fire both jump + double jump.
    stage = { ...stage, playerY: 128, jumpsRemaining: 2 };
    stage = triggerJump(stage);
    for (let i = 0; i < 6; i++) {
      stage = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.03 }).state;
      expect(stage.playerY).toBeLessThanOrEqual(MAX_PLAYER_Y);
      expect(Math.abs(stage.playerX - stage.cameraX)).toBeLessThanOrEqual(MAX_CAMERA_LAG);
    }
    stage = triggerJump(stage);
    for (let i = 0; i < 25; i++) {
      stage = stepTrailStage(stage, { moveDir: -1, encounterLocked: false, dt: 0.03 }).state;
      expect(stage.playerY).toBeLessThanOrEqual(MAX_PLAYER_Y);
      expect(Math.abs(stage.playerX - stage.cameraX)).toBeLessThanOrEqual(MAX_CAMERA_LAG);
    }

    // Celebration hop stays compact so it never clips out of the zoomed encounter frame.
    let hopStage = triggerCelebrateHop({ ...stage, playerY: 0, playerVy: 0 });
    let hopPeak = 0;
    for (let i = 0; i < 30; i++) {
      hopStage = stepTrailStage(hopStage, { moveDir: 0, encounterLocked: true, dt: 0.025 }).state;
      if (hopStage.playerY > hopPeak) hopPeak = hopStage.playerY;
    }
    expect(hopPeak).toBeGreaterThan(10);
    expect(hopPeak).toBeLessThan(35);
    expect(hopStage.playerY).toBe(0);
  });

  it('allows skipping a creature encounter cleanly without re-triggering and settles hero face-to-face', () => {
    const supply = makeSupplier(88);
    let stage = createTrailStage(supply, () => 0.4);

    // Walk right into the first waiting creature.
    let hit = null;
    for (let i = 0; i < 60 && !hit; i++) {
      const res = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.05 });
      stage = ensureWorldChunks(res.state, supply, () => 0.4);
      hit = res.triggeredCreature;
    }
    expect(hit).not.toBeNull();
    // Hero is grounded and spaced cleanly face-to-face with the creature.
    expect(stage.playerY).toBe(0);
    expect(Math.abs(hit!.x - stage.playerX)).toBeGreaterThanOrEqual(ENCOUNTER_MIN_GAP);

    // Skip the encounter -> creature waves ('skipped') and never re-triggers as we walk past it!
    stage = markCreatureSkipped(stage, hit!.uid);
    const skipped = stage.creatures.find((c) => c.uid === hit!.uid)!;
    expect(skipped.status).toBe('skipped');

    for (let i = 0; i < 20; i++) {
      const res = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.05 });
      stage = ensureWorldChunks(res.state, supply, () => 0.4);
      if (res.triggeredCreature) {
        expect(res.triggeredCreature.uid).not.toBe(hit!.uid);
        break;
      }
    }
    expect(stage.playerX).toBeGreaterThan(skipped.x);
  });
});
