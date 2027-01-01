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
  TRAIL_MIN_X,
  createTrailStage,
  markCreatureMissed,
  markCreatureSolved,
  spawnNextCreatureAhead,
  stepTrailStage,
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

describe('adventure free-roaming platform trail physics', () => {
  const sampleEncounter = () => pickNextEncounter(emptyAdventureHistory(), new Rng(9))!;

  it('moves freely left and right while clamping at the left trail edge', () => {
    let stage = createTrailStage(sampleEncounter(), () => 0.4);
    stage = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.05 }).state;
    expect(stage.playerX).toBeGreaterThan(0);
    expect(stage.facing).toBe('e');
    expect(stage.moving).toBe(true);

    // Walk left past 0 -> faces west and clamps cleanly at TRAIL_MIN_X.
    for (let i = 0; i < 40; i++) {
      stage = stepTrailStage(stage, { moveDir: -1, encounterLocked: false, dt: 0.05 }).state;
    }
    expect(stage.facing).toBe('w');
    expect(stage.playerX).toBe(TRAIL_MIN_X);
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

  it('triggers encounter on proximity and keeps solved/missed creatures on the trail to walk past', () => {
    const first = sampleEncounter();
    const second = pickNextEncounter(emptyAdventureHistory(), new Rng(99))!;
    let stage = createTrailStage(first, () => 0.4);

    // Walk right until the waiting creature triggers.
    let hit = null;
    for (let i = 0; i < 50 && !hit; i++) {
      const res = stepTrailStage(stage, { moveDir: 1, encounterLocked: false, dt: 0.05 });
      stage = res.state;
      hit = res.triggeredCreature;
    }
    expect(hit).not.toBeNull();
    expect(hit!.status).toBe('active');

    // Mark solved and spawn the next creature ahead -> old creature stays on the trail!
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
    expect(stage.playerX).toBeGreaterThan(stage.creatures[0].x + 40);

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
});
