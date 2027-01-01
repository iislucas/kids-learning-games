import { Injectable, computed } from '@angular/core';
import { profiledSignal } from './stored-signal';
import {
  HINT_MODE_OPTIONS,
  HintModeSetting,
  isHintModeSetting,
} from './hint-mode';

/**
 * Remembers the active kid's preference for wrong-answer hints (`auto` by default).
 *
 * Scoped to the active profile via `profiledSignal` so each kid can have their
 * own setting, switching profiles updates it live, and resetting a profile
 * clears only that kid's choice.
 */
@Injectable({ providedIn: 'root' })
export class HintModeService {
  private readonly stored = profiledSignal<HintModeSetting>('klg.hintMode', 'auto');

  readonly options = HINT_MODE_OPTIONS;

  readonly setting = computed<HintModeSetting>(() => {
    const raw = this.stored();
    return isHintModeSetting(raw) ? raw : 'auto';
  });

  choose(setting: HintModeSetting): void {
    this.stored.set(setting);
  }
}
