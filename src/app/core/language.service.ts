import { Injectable, computed } from '@angular/core';
import { APP_LANGUAGES, AppLanguage, bcp47For, isAppLanguage } from './language';
import { profiledSignal } from './stored-signal';

/**
 * Active language for the current kid profile (`'en'` or `'fr'`).
 *
 * Stored per profile so siblings in a bilingual home can each play and hear
 * questions read aloud in whichever language they are practising today, or
 * switch back and forth in one tap.
 */
@Injectable({ providedIn: 'root' })
export class LanguageService {
  readonly languages = APP_LANGUAGES;
  readonly language = profiledSignal<AppLanguage>('klg.language', 'en');

  readonly isFrench = computed(() => this.language() === 'fr');
  readonly bcp47 = computed(() => bcp47For(this.language()));
  readonly flag = computed(() => (this.language() === 'fr' ? '🇫🇷' : '🇬🇧'));
  readonly shortLabel = computed(() => (this.language() === 'fr' ? 'FR' : 'EN'));

  set(lang: AppLanguage): void {
    if (!isAppLanguage(lang)) return;
    this.language.set(lang);
  }

  toggle(): void {
    this.language.set(this.language() === 'fr' ? 'en' : 'fr');
  }
}
