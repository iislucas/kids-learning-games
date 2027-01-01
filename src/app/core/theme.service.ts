import { Injectable, computed, effect } from '@angular/core';
import { profiledSignal } from './stored-signal';
import {
  DEFAULT_THEME_ID,
  THEMES,
  ThemeDef,
  ThemeId,
  resolveThemeId,
  themeById,
} from './themes';

/**
 * Holds the active seasonal theme in `localStorage` (`klg.theme`) and syncs
 * `data-theme` onto `<html>` so every page and component picks up the palette
 * immediately without reloading.
 */
@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly stored = profiledSignal<string>('klg.theme', DEFAULT_THEME_ID);

  readonly themes: readonly ThemeDef[] = THEMES;
  readonly themeId = computed<ThemeId>(() => resolveThemeId(this.stored()));
  readonly theme = computed<ThemeDef>(() => themeById(this.themeId()));

  constructor() {
    effect(() => {
      const id = this.themeId();
      if (typeof document === 'undefined') return;
      if (id === DEFAULT_THEME_ID) {
        delete document.documentElement.dataset['theme'];
      } else {
        document.documentElement.dataset['theme'] = id;
      }
    });
  }

  choose(id: ThemeId): void {
    this.stored.set(id);
  }
}
