import { Rng } from '../core/rng';

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz'.split('');

/**
 * Pure rules for the letter-tile spelling game (`kind: 'spell'`), kept
 * Angular-free so slot placement, tile removal, scrambling and validation are
 * directly testable.
 */

/**
 * Shuffles a word's letters for an unscramble round, ensuring the tray does
 * not start already spelled in the right order (whenever the word has at least
 * two distinct letters).
 */
export function scrambleLetters(rng: Rng, word: string): string[] {
  const letters = word.split('');
  if (new Set(letters).size <= 1) return letters;

  for (let i = 0; i < 24; i++) {
    const shuffled = rng.shuffle(letters);
    if (shuffled.join('') !== word) return shuffled;
  }

  // Deterministic fallback if random shuffles keep landing on the original order.
  const swapped = [...letters];
  const firstDifferent = swapped.findIndex((letter) => letter !== swapped[0]);
  if (firstDifferent > 0) {
    [swapped[0], swapped[firstDifferent]] = [swapped[firstDifferent], swapped[0]];
  }
  return swapped;
}

/**
 * Builds a guided "pick the missing letters" puzzle: some letters of `word`
 * are already locked in place as stepping stones, while 2–3 slots stay blank.
 * The tray holds those missing letters plus `extraDistractors` other letters,
 * shuffled.
 */
export function buildGuidedSpell(
  rng: Rng,
  word: string,
  extraDistractors = 2,
): { slots: (string | null)[]; tiles: string[] } {
  const letters = word.split('');
  // Leave at least 1 letter visible as a stepping stone, and 2..3 slots blank
  // so it is a step up from single-missing-letter without being overwhelming.
  const maxBlanks = Math.max(1, letters.length - 1);
  const blankCount = Math.min(maxBlanks, letters.length <= 4 ? 2 : 3);

  const allIndices = letters.map((_, i) => i);
  const blankSet = new Set(rng.sample(allIndices, blankCount));

  const slots: (string | null)[] = letters.map((letter, index) =>
    blankSet.has(index) ? null : letter,
  );
  const needed = letters.filter((_, index) => blankSet.has(index));

  // Prefer distractors not already in the word so there are no confusing extra
  // copies; fall back to excluding only the needed letters for very long words.
  const wordSet = new Set(letters);
  const neededSet = new Set(needed);
  const outsideWord = ALPHABET.filter((letter) => !wordSet.has(letter));
  const pool =
    outsideWord.length >= extraDistractors
      ? outsideWord
      : ALPHABET.filter((letter) => !neededSet.has(letter));
  const distractors = rng.sample(pool, extraDistractors);

  return {
    slots,
    tiles: rng.shuffle([...needed, ...distractors]),
  };
}

/**
 * State of the player's current placements: one entry per slot of the word,
 * holding the index into `tiles` placed there, or `null` when that slot is
 * either fixed (locked) or still empty.
 */
export type SlotPlacements = (number | null)[];

export function emptyPlacements(slots: readonly (string | null)[]): SlotPlacements {
  return slots.map(() => null);
}

/** Index of the first editable slot that does not have a tile yet, or -1. */
export function nextOpenSlot(
  slots: readonly (string | null)[],
  placements: readonly (number | null)[],
): number {
  for (let i = 0; i < slots.length; i++) {
    if (slots[i] === null && placements[i] === null) return i;
  }
  return -1;
}

/** Places `tileIndex` into the first open slot, if unused and a slot is free. */
export function placeTile(
  slots: readonly (string | null)[],
  placements: readonly (number | null)[],
  tileIndex: number,
): SlotPlacements {
  if (placements.includes(tileIndex)) return [...placements];
  const open = nextOpenSlot(slots, placements);
  if (open === -1) return [...placements];
  const next = [...placements];
  next[open] = tileIndex;
  return next;
}

/** Removes the tile placed in `slotIndex` (no-op for fixed or empty slots). */
export function clearSlot(
  slots: readonly (string | null)[],
  placements: readonly (number | null)[],
  slotIndex: number,
): SlotPlacements {
  if (slotIndex < 0 || slotIndex >= slots.length) return [...placements];
  if (slots[slotIndex] !== null || placements[slotIndex] === null) {
    return [...placements];
  }
  const next = [...placements];
  next[slotIndex] = null;
  return next;
}

/** Removes the right-most placed tile (like pressing Backspace). */
export function undoLastPlacement(
  slots: readonly (string | null)[],
  placements: readonly (number | null)[],
): SlotPlacements {
  for (let i = slots.length - 1; i >= 0; i--) {
    if (slots[i] === null && placements[i] !== null) {
      const next = [...placements];
      next[i] = null;
      return next;
    }
  }
  return [...placements];
}

/** True once every blank slot has a tile placed in it. */
export function isSpellComplete(
  slots: readonly (string | null)[],
  placements: readonly (number | null)[],
): boolean {
  return nextOpenSlot(slots, placements) === -1;
}

/** True when at least one tile has been placed in an editable slot. */
export function hasAnyPlacement(
  slots: readonly (string | null)[],
  placements: readonly (number | null)[],
): boolean {
  for (let i = 0; i < slots.length; i++) {
    if (slots[i] === null && placements[i] !== null) return true;
  }
  return false;
}

/** Builds the completed string from fixed slots + placed tiles (empty slots as ''). */
export function assembledWord(
  slots: readonly (string | null)[],
  tiles: readonly string[],
  placements: readonly (number | null)[],
): string {
  return slots
    .map((fixed, i) => {
      if (fixed !== null) return fixed;
      const tileIndex = placements[i];
      return tileIndex !== null ? (tiles[tileIndex] ?? '') : '';
    })
    .join('');
}

/**
 * Checks whether a `SpellQuestion`'s `tiles` contain enough copies of every
 * letter needed to fill its blank (`null`) slots.
 */
export function canBuildWordFromTiles(
  word: string,
  slots: readonly (string | null)[],
  tiles: readonly string[],
): boolean {
  if (slots.length !== word.length) return false;

  const available = new Map<string, number>();
  for (const tile of tiles) {
    const key = tile.toLowerCase();
    available.set(key, (available.get(key) ?? 0) + 1);
  }

  for (let i = 0; i < word.length; i++) {
    const expected = word[i].toLowerCase();
    const fixed = slots[i];
    if (fixed !== null) {
      if (fixed.toLowerCase() !== expected) return false;
    } else {
      const count = available.get(expected) ?? 0;
      if (count <= 0) return false;
      available.set(expected, count - 1);
    }
  }
  return true;
}

/** Spoken cues for a word and its spelling: `['cat', 'C', 'A', 'T']`. */
export function wordAndSpellingUtterances(word: string): string[] {
  return [word, ...word.split('').map((letter) => letter.toUpperCase())];
}

/** Readable hyphenated spelling for explanations, using non-breaking hyphens so it stays on one line. */
export function hyphenatedSpelling(word: string): string {
  return word.split('').join('\u2011');
}
