import { Injectable, computed } from '@angular/core';
import { storedSignal } from './stored-signal';
import {
  HINT_MODE_OPTIONS,
  HintModeSetting,
  isHintModeSetting,
} from './hint-mode';

/**
 * Remembers the global preference for wrong-answer hints (`auto` by default).
 *
 * Stored under `klg.` so `eraseForFreshStart` resets it automatically alongside
 * every other game setting.
 */
@Injectable({ providedIn: 'root' })
export class HintModeService {
  private readonly stored = storedSignal<HintModeSetting>('klg.hintMode', 'auto');

  readonly options = HINT_MODE_OPTIONS;

  readonly setting = computed<HintModeSetting>(() => {
    const raw = this.stored();
    return isHintModeSetting(raw) ? raw : 'auto';
  });

  choose(setting: HintModeSetting): void {
    this.stored.set(setting);
  }
}
