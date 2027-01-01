/**
 * Supported app languages for bilingual families.
 *
 * Pure and Angular-free so packs, curriculum logic, and tests can import
 * `AppLanguage` and `bcp47For` directly without pulling in Angular.
 */
export type AppLanguage = 'en' | 'fr';

export const APP_LANGUAGES: readonly {
  id: AppLanguage;
  label: string;
  short: string;
  flag: string;
  bcp47: string;
}[] = [
  { id: 'en', label: 'English', short: 'EN', flag: '🇬🇧', bcp47: 'en-GB' },
  { id: 'fr', label: 'Français', short: 'FR', flag: '🇫🇷', bcp47: 'fr-FR' },
] as const;

export function bcp47For(lang: AppLanguage): string {
  return lang === 'fr' ? 'fr-FR' : 'en-GB';
}

export function isAppLanguage(value: unknown): value is AppLanguage {
  return value === 'en' || value === 'fr';
}

/** Picks the English or French string for the active language. */
export function pickText(lang: AppLanguage, en: string, fr: string): string {
  return lang === 'fr' ? fr : en;
}
