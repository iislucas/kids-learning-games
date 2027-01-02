import { Injectable, computed, inject } from '@angular/core';
import { LanguageService } from '../core/language.service';
import { profiledSignal } from '../core/stored-signal';
import { Rng } from '../core/rng';
import { PackOptionsService } from '../quiz/pack-options.service';
import {
  AdventureHistory,
  MAX_TRAIL_TIER,
  MIN_TRAIL_TIER,
  PlannedEncounter,
  TrailSuggestion,
  TrailTier,
  clampTier,
  emptyAdventureHistory,
  pickNextEncounter,
  recordEncounterOutcome,
  satchelByCreature,
  totalTreasureCount,
  trailSuggestion,
  zoneForTier,
} from './curriculum';
import { CreatureDef, CreatureTreasure, pickTreasure } from './creatures';

/**
 * Persists a kid's Mountain Trail Adventure progress under their active
 * profile (`klg.adventure`) and coordinates curriculum encounters and satchel
 * treasures.
 */
@Injectable({ providedIn: 'root' })
export class AdventureService {
  private readonly packOptions = inject(PackOptionsService);
  private readonly lang = inject(LanguageService);
  private readonly state = profiledSignal<AdventureHistory>(
    'klg.adventure',
    emptyAdventureHistory(),
  );

  readonly history = computed(() => this.state());
  readonly tier = computed<TrailTier>(() => clampTier(this.state().tier));
  readonly zone = computed(() => zoneForTier(this.tier()));
  readonly canGoEasier = computed(() => this.tier() > MIN_TRAIL_TIER);
  readonly canGoHarder = computed(() => this.tier() < MAX_TRAIL_TIER);
  readonly suggestion = computed<TrailSuggestion>(() =>
    trailSuggestion(this.state()),
  );
  readonly treasureCount = computed(() =>
    totalTreasureCount(this.state().treasures),
  );
  readonly satchel = computed(() => satchelByCreature(this.state().treasures));
  readonly encountersWon = computed(() => this.state().encountersWon);
  readonly stepsWalked = computed(() => this.state().stepsWalked);

  /** Heads downhill to a gentler trail tier. */
  goEasier(): boolean {
    if (!this.canGoEasier()) return false;
    const next = clampTier(this.tier() - 1);
    this.state.update((s) => ({ ...s, tier: next, tierMomentum: 0 }));
    return true;
  }

  /** Climbs uphill to a harder trail tier. */
  goHarder(): boolean {
    if (!this.canGoHarder()) return false;
    const next = clampTier(this.tier() + 1);
    this.state.update((s) => ({ ...s, tier: next, tierMomentum: 0 }));
    return true;
  }

  /** Generates the next creature encounter for the current tier and language. */
  nextEncounter(excludeCreatureIds?: readonly string[]): PlannedEncounter | null {
    return pickNextEncounter(
      this.state(),
      new Rng(),
      (pack) => this.packOptions.selectionFor(pack),
      this.lang.language(),
      excludeCreatureIds,
    );
  }

  /** Re-rolls the same creature's puzzle in the active language (e.g. after toggling EN/FR). */
  regenerateEncounter(enc: PlannedEncounter): PlannedEncounter {
    return {
      ...enc,
      question: enc.pack.generate(
        enc.level,
        new Rng(),
        this.packOptions.selectionFor(enc.pack),
        this.lang.language(),
      ),
    };
  }

  /** Records a right or wrong encounter answer, awarding a treasure on a win. */
  recordOutcome(creature: CreatureDef, won: boolean): CreatureTreasure | null {
    const treasure = won ? pickTreasure(creature, this.state().treasures) : null;
    this.state.update((s) =>
      recordEncounterOutcome(s, creature.id, won, treasure?.id),
    );
    return treasure;
  }

  /**
   * Awards a signature treasure from `creature` into the player's satchel
   * (used when a child finds the right answer on a retry so every solved
   * riddle is still rewarded by the creature who asked it).
   */
  grantTreasure(creature: CreatureDef): CreatureTreasure {
    const treasure = pickTreasure(creature, this.state().treasures);
    this.state.update((s) => ({
      ...s,
      treasures: {
        ...s.treasures,
        [treasure.id]: (s.treasures[treasure.id] ?? 0) + 1,
      },
    }));
    return treasure;
  }

  addSteps(steps: number): void {
    if (steps <= 0) return;
    this.state.update((s) => ({ ...s, stepsWalked: s.stepsWalked + steps }));
  }
}
