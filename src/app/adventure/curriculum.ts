/**
 * Mountain Trail curriculum engine for Adventure mode.
 *
 * Instead of picking subjects or levels from a menu, kids wander along a
 * mountain trail across 5 elevation zones:
 *   1. Sunny Meadow      (easiest)
 *   2. Whispering Woods
 *   3. Breezy Hills
 *   4. Starry Ridge
 *   5. Crystal Summit    (hardest)
 *
 * At any time they can take the "Easier Path" downhill or the "Harder Path"
 * uphill. The curriculum selects which creature steps onto the trail next,
 * balancing across all available subjects and gently revisiting subjects that
 * were missed earlier — while strictly respecting each profile's pack options.
 *
 * Pure and Angular-free so tier mapping, creature selection, and suggestions
 * are unit-tested directly.
 */

import { AppLanguage } from '../core/language';
import { Rng } from '../core/rng';
import { findPack } from '../quiz/pack-registry';
import {
  PackSelection,
  Question,
  QuestionPack,
  availableLevels,
  defaultSelection,
} from '../quiz/question.types';
import { CREATURES, CreatureDef, creatureById } from './creatures';

export type TrailTier = 1 | 2 | 3 | 4 | 5;

export const MIN_TRAIL_TIER: TrailTier = 1;
export const MAX_TRAIL_TIER: TrailTier = 5;

export interface TrailZone {
  tier: TrailTier;
  name: string;
  nameFr: string;
  emoji: string;
  elevation: string;
  tagline: string;
  taglineFr: string;
  skyTop: string;
  skyBottom: string;
  mountainFar: string;
  mountainNear: string;
  ground: string;
  path: string;
  darkSky: boolean;
}

export const TRAIL_ZONES: readonly TrailZone[] = [
  {
    tier: 1,
    name: 'Sunny Meadow',
    nameFr: 'Pré Ensoleillé',
    emoji: '🌼',
    elevation: '100 m',
    tagline: 'Gentle valley trail',
    taglineFr: 'Doux sentier fleuri',
    skyTop: '#9cd6ff',
    skyBottom: '#ebf8ff',
    mountainFar: '#94cfa0',
    mountainNear: '#6eb979',
    ground: '#5ca960',
    path: '#efe0b7',
    darkSky: false,
  },
  {
    tier: 2,
    name: 'Whispering Woods',
    nameFr: 'Bois Chantant',
    emoji: '🌲',
    elevation: '450 m',
    tagline: 'Leafy forest path',
    taglineFr: 'Sentier en forêt',
    skyTop: '#8cc9f8',
    skyBottom: '#ddf5ee',
    mountainFar: '#69ad88',
    mountainNear: '#478f69',
    ground: '#3f7f58',
    path: '#e4cf9f',
    darkSky: false,
  },
  {
    tier: 3,
    name: 'Breezy Hills',
    nameFr: 'Collines du Vent',
    emoji: '⛰️',
    elevation: '900 m',
    tagline: 'Winding hillside climb',
    taglineFr: 'Sentier des collines',
    skyTop: '#7cb8f5',
    skyBottom: '#dceeff',
    mountainFar: '#7b9bc6',
    mountainNear: '#5b82a8',
    ground: '#5a8a68',
    path: '#dfd3b6',
    darkSky: false,
  },
  {
    tier: 4,
    name: 'Starry Ridge',
    nameFr: 'Crête Étoilée',
    emoji: '🏔️',
    elevation: '1,500 m',
    tagline: 'High mountain ridge',
    taglineFr: 'Haute crête alpine',
    skyTop: '#4458a8',
    skyBottom: '#93a8e6',
    mountainFar: '#596aa8',
    mountainNear: '#41528b',
    ground: '#55698f',
    path: '#d2dcf0',
    darkSky: true,
  },
  {
    tier: 5,
    name: 'Crystal Summit',
    nameFr: 'Sommet Cristal',
    emoji: '✨',
    elevation: '2,200 m',
    tagline: 'Sparkling peak top',
    taglineFr: 'Sommet étincelant',
    skyTop: '#293573',
    skyBottom: '#6f7ec8',
    mountainFar: '#6375bc',
    mountainNear: '#4a5a9e',
    ground: '#667bb0',
    path: '#e6eeff',
    darkSky: true,
  },
];

export function zoneForTier(tier: TrailTier): TrailZone {
  return TRAIL_ZONES[tier - 1] ?? TRAIL_ZONES[0];
}

export function clampTier(tier: number): TrailTier {
  const rounded = Math.round(tier);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded as TrailTier;
}

/**
 * Target pack level for each (Mountain Trail tier, packId).
 *
 * Designed as a smooth progressive curriculum across all six subjects:
 * - Tier 1: counting to 5, adding to 10, o'clock/half past, alphabet letters, basic French, science.
 * - Tier 2: counting to 10, adding to 20, o'clock/half past, guided letter picking, say in French, science.
 * - Tier 3: counting to 20, taking away, quarter hours, building words, French numbers, science.
 * - Tier 4: mixed sums, every 5 minutes, full spelling, le/la, counting to 20, science.
 * - Tier 5: times tables, to the minute, tricky sight words, le/la, science.
 */
const CURRICULUM_TABLE: Record<TrailTier, Partial<Record<string, number>>> = {
  1: { counting: 1, maths: 1, clock: 1, english: 1, french: 1, science: 1 },
  2: { counting: 2, maths: 2, clock: 1, english: 3, french: 2, science: 1 },
  3: { counting: 3, maths: 3, clock: 2, english: 4, french: 3, science: 1 },
  4: { counting: 3, maths: 4, clock: 3, english: 5, french: 4, science: 1 },
  5: { maths: 5, clock: 4, english: 7, french: 4, science: 1 },
};

export interface AdventureHistory {
  tier: TrailTier;
  /** Most recent creature ids encountered (newest last). */
  recentCreatureIds: string[];
  /** Per-creature encounter counters for gentle curriculum balancing. */
  creatureStats: Record<string, { seen: number; won: number; missed: number }>;
  /** Owned collectible treasures, keyed by `CreatureTreasure.id` -> count. */
  treasures: Record<string, number>;
  /** Total puzzles solved on the trail. */
  encountersWon: number;
  /** Total creatures met on the trail. */
  encountersTotal: number;
  /** Current streak of right answers (positive) or misses (negative) at this tier. */
  tierMomentum: number;
  /** Trail distance walked (for fun milestone display). */
  stepsWalked: number;
}

export function emptyAdventureHistory(): AdventureHistory {
  return {
    tier: 1,
    recentCreatureIds: [],
    creatureStats: {},
    treasures: {},
    encountersWon: 0,
    encountersTotal: 0,
    tierMomentum: 0,
    stepsWalked: 0,
  };
}

export interface PlannedEncounter {
  creature: CreatureDef;
  pack: QuestionPack;
  level: number;
  question: Question;
}

/** Resolves the nearest available level in `pack` for the requested tier, or null if switched off. */
export function levelForPackAtTier(
  pack: QuestionPack,
  tier: TrailTier,
  selection: PackSelection,
): number | null {
  const levels = availableLevels(pack, selection);
  if (levels.length === 0) return null;
  const requested = CURRICULUM_TABLE[tier][pack.id];
  if (requested === undefined) return null;
  if (levels.some((l) => l.number === requested)) return requested;
  return levels.reduce((best, l) =>
    Math.abs(l.number - requested) < Math.abs(best.number - requested) ? l : best,
  ).number;
}

/**
 * Picks the next creature and generates its puzzle for the current Mountain
 * Trail tier, balancing across all available subjects without repeating
 * back-to-back and giving gentle priority to subjects missed recently.
 */
export function pickNextEncounter(
  history: AdventureHistory,
  rng: Rng,
  selectionForPack: (pack: QuestionPack) => PackSelection = defaultSelection,
  lang?: AppLanguage,
  excludeCreatureIds?: readonly string[],
): PlannedEncounter | null {
  const tier = clampTier(history.tier);
  const candidates: { creature: CreatureDef; pack: QuestionPack; level: number }[] = [];

  for (const creature of CREATURES) {
    const pack = findPack(creature.packId);
    if (!pack) continue;
    const selection = selectionForPack(pack);
    const level = levelForPackAtTier(pack, tier, selection);
    if (level !== null) {
      candidates.push({ creature, pack, level });
    }
  }

  // Fallback: if all tier-listed packs were disabled (e.g. tier 5 has no counting
  // and everything else was disabled), include any creature with any available level.
  if (candidates.length === 0) {
    for (const creature of CREATURES) {
      const pack = findPack(creature.packId);
      if (!pack) continue;
      const levels = availableLevels(pack, selectionForPack(pack));
      if (levels.length > 0) {
        candidates.push({ creature, pack, level: levels[levels.length - 1].number });
      }
    }
  }

  if (candidates.length === 0) return null;

  // Prefer characters not already standing nearby on the trail so a roaming
  // child encounters a lively mix of all six friends.
  let pool = candidates;
  if (excludeCreatureIds && excludeCreatureIds.length > 0 && candidates.length > 1) {
    const excluded = new Set(excludeCreatureIds);
    const distinct = candidates.filter((c) => !excluded.has(c.creature.id));
    if (distinct.length > 0) {
      pool = distinct;
    } else {
      // If every enabled creature is already somewhere on the trail, at least
      // avoid duplicating the most recently spawned neighbor.
      const lastExcluded = excludeCreatureIds[excludeCreatureIds.length - 1];
      const notLast = candidates.filter((c) => c.creature.id !== lastExcluded);
      if (notLast.length > 0) pool = notLast;
    }
  }

  // Avoid immediate repeats from encounter history when other choices remain.
  const lastId = history.recentCreatureIds[history.recentCreatureIds.length - 1];
  const prevId = history.recentCreatureIds[history.recentCreatureIds.length - 2];
  if (pool.length > 1 && lastId) {
    const withoutLast = pool.filter((c) => c.creature.id !== lastId);
    if (withoutLast.length > 0) pool = withoutLast;
  }
  if (pool.length > 2 && prevId) {
    const fresher = pool.filter((c) => c.creature.id !== prevId);
    if (fresher.length > 0) pool = fresher;
  }

  // Weight toward creatures seen less often and subjects with recent misses.
  const minSeen = Math.min(
    ...pool.map((c) => history.creatureStats[c.creature.id]?.seen ?? 0),
  );
  const weights = pool.map((c) => {
    const stat = history.creatureStats[c.creature.id];
    const seen = stat?.seen ?? 0;
    const missed = stat?.missed ?? 0;
    const freshness = Math.max(0.4, 2.2 - (seen - minSeen) * 0.55);
    const reviewBoost = missed > (stat?.won ?? 0) ? 1.5 : 1;
    return freshness * reviewBoost;
  });

  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  let roll = rng.next() * totalWeight;
  let chosen = pool[0];
  for (let i = 0; i < pool.length; i++) {
    roll -= weights[i];
    if (roll <= 0) {
      chosen = pool[i];
      break;
    }
  }

  const question = chosen.pack.generate(
    chosen.level,
    rng,
    selectionForPack(chosen.pack),
    lang,
  );
  return {
    creature: chosen.creature,
    pack: chosen.pack,
    level: chosen.level,
    question,
  };
}

/** Updates adventure history after a creature encounter completes. */
export function recordEncounterOutcome(
  history: AdventureHistory,
  creatureId: string,
  won: boolean,
  treasureId?: string,
): AdventureHistory {
  const prevStat = history.creatureStats[creatureId] ?? {
    seen: 0,
    won: 0,
    missed: 0,
  };
  const nextRecent = [...history.recentCreatureIds, creatureId].slice(-6);
  const nextTreasures = { ...history.treasures };
  if (won && treasureId) {
    nextTreasures[treasureId] = (nextTreasures[treasureId] ?? 0) + 1;
  }

  const nextMomentum = won
    ? history.tierMomentum >= 0
      ? history.tierMomentum + 1
      : 1
    : history.tierMomentum <= 0
      ? history.tierMomentum - 1
      : -1;

  return {
    ...history,
    recentCreatureIds: nextRecent,
    creatureStats: {
      ...history.creatureStats,
      [creatureId]: {
        seen: prevStat.seen + 1,
        won: prevStat.won + (won ? 1 : 0),
        missed: prevStat.missed + (won ? 0 : 1),
      },
    },
    treasures: nextTreasures,
    encountersWon: history.encountersWon + (won ? 1 : 0),
    encountersTotal: history.encountersTotal + 1,
    tierMomentum: nextMomentum,
  };
}

export type TrailSuggestion = 'harder' | 'easier' | null;

/**
 * Optional friendly signpost nudge when the kid is cruising or struggling.
 * Never forces a change — the child always chooses the trail themselves!
 */
export function trailSuggestion(history: AdventureHistory): TrailSuggestion {
  if (history.tier < MAX_TRAIL_TIER && history.tierMomentum >= 4) {
    return 'harder';
  }
  if (history.tier > MIN_TRAIL_TIER && history.tierMomentum <= -2) {
    return 'easier';
  }
  return null;
}

/** Total count of collectible treasures gathered in the satchel. */
export function totalTreasureCount(treasures: Record<string, number>): number {
  return Object.values(treasures).reduce((sum, n) => sum + (n > 0 ? n : 0), 0);
}

/** Unique creature treasure entries grouped by creature for the satchel drawer. */
export function satchelByCreature(treasures: Record<string, number>) {
  return CREATURES.map((creature) => ({
    creature,
    items: creature.treasures.map((t) => ({
      ...t,
      count: treasures[t.id] ?? 0,
    })),
    ownedUnique: creature.treasures.filter((t) => (treasures[t.id] ?? 0) > 0).length,
  }));
}

export { creatureById };
