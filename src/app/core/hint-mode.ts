/**
 * Deciding whether a wrong answer shows the right one or asks the player to
 * keep looking and find it herself.
 *
 * Kept pure and Angular-free so the automatic rule (helper mode while learning
 * a challenge, then find-it-yourself once the ⭐ Gold star is earned) is
 * directly testable.
 */

export type HintModeSetting = 'auto' | 'show' | 'find';
export type ResolvedHintMode = 'show' | 'find';

export interface HintModeOption {
  id: HintModeSetting;
  emoji: string;
  name: string;
  description: string;
}

export const HINT_MODE_OPTIONS: readonly HintModeOption[] = [
  {
    id: 'auto',
    emoji: '⭐',
    name: 'Automatic',
    description:
      'Show the answer while learning (Level 1 / before the gold star), then find it yourself.',
  },
  {
    id: 'show',
    emoji: '💡',
    name: 'Show the answer (easier)',
    description: 'Always highlight the right answer after a mistake.',
  },
  {
    id: 'find',
    emoji: '🔍',
    name: 'Find it myself (harder)',
    description: 'Say "Ooh, not quite!" and let me keep looking.',
  },
];

export function isHintModeSetting(value: unknown): value is HintModeSetting {
  return value === 'auto' || value === 'show' || value === 'find';
}

/**
 * Resolves the effective wrong-answer mode for the current round.
 *
 * - A per-round override (from tapping the character) always wins.
 * - Otherwise an explicit global setting (`show` / `find`) applies everywhere.
 * - In `auto` mode:
 *   - On a map challenge, winning the ⭐ Gold star (`hasClearedChallenge`)
 *     switches that place to `find` while going for the 👑 Crown.
 *   - On an ordinary round (no challenge), Level 1 shows the answer and higher
 *     levels ask her to find it herself.
 */
export function resolveHintMode(options: {
  setting: HintModeSetting;
  override: ResolvedHintMode | null;
  isChallenge: boolean;
  hasClearedChallenge: boolean;
  level: number;
}): ResolvedHintMode {
  if (options.override) return options.override;
  if (options.setting !== 'auto') return options.setting;
  if (options.isChallenge) {
    return options.hasClearedChallenge ? 'find' : 'show';
  }
  return options.level > 1 ? 'find' : 'show';
}
