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
  STRETCH_DISTANCE,
  createTrailStage,
  startNextStretch,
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

describe('adventure side-scrolling trail physics', () => {
  it('walks forward along the stretch and signals creature arrival', () => {
    let stage = startNextStretch(createTrailStage(() => 0.4), () => 0.4);
    expect(stage.walking).toBe(true);
    let arrived = false;
    for (let i = 0; i < 60 && !arrived; i++) {
      const res = stepTrailStage(stage, 0.05);
      stage = res.state;
      arrived = res.reachedCreature;
    }
    expect(arrived).toBe(true);
    expect(stage.walking).toBe(false);
    expect(stage.worldX).toBe(STRETCH_DISTANCE);
  });

  it('jumps in a smooth arc and lands back on the ground', () => {
    let stage = createTrailStage(() => 0.5);
    stage = triggerJump(stage);
    expect(stage.playerVy).toBeGreaterThan(300);

    let maxHeight = 0;
    for (let i = 0; i < 40; i++) {
      stage = stepTrailStage(stage, 0.025).state;
      if (stage.playerY > maxHeight) maxHeight = stage.playerY;
    }
    expect(maxHeight).toBeGreaterThan(45);
    expect(stage.playerY).toBe(0);
    expect(stage.playerVy).toBe(0);
  });
});
