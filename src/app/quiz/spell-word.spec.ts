import { describe, expect, it } from 'vitest';
import { Rng } from '../core/rng';
import {
  assembledWord,
  buildGuidedSpell,
  canBuildWordFromTiles,
  clearSlot,
  emptyPlacements,
  hasAnyPlacement,
  hyphenatedSpelling,
  isSpellComplete,
  nextOpenSlot,
  placeTile,
  scrambleLetters,
  undoLastPlacement,
  wordAndSpellingUtterances,
} from './spell-word';

describe('spell-word helpers', () => {
  it('scrambles letters so the tray never starts in the exact right order', () => {
    const words = ['cat', 'dog', 'tree', 'apple', 'butterfly', 'strawberry'];
    for (const word of words) {
      const rng = new Rng(word.length * 131);
      for (let i = 0; i < 40; i++) {
        const tiles = scrambleLetters(rng, word);
        expect(tiles.length).toBe(word.length);
        expect([...tiles].sort()).toEqual(word.split('').sort());
        expect(tiles.join('')).not.toBe(word);
      }
    }
  });

  it('builds guided puzzles with fixed stepping stones, blanks, and distractors', () => {
    const words = ['cat', 'fish', 'apple', 'butterfly'];
    for (const word of words) {
      const rng = new Rng(word.length * 97);
      for (let i = 0; i < 30; i++) {
        const { slots, tiles } = buildGuidedSpell(rng, word, 2);
        expect(slots.length).toBe(word.length);
        const blanks = slots.filter((s) => s === null).length;
        const fixed = slots.filter((s) => s !== null).length;
        expect(fixed).toBeGreaterThanOrEqual(1);
        expect(blanks).toBeGreaterThanOrEqual(2);
        expect(tiles.length).toBe(blanks + 2);
        expect(canBuildWordFromTiles(word, slots, tiles)).toBe(true);
      }
    }
  });

  it('places, clears, and undoes letter tiles cleanly including duplicate letters', () => {
    // Word: "tree" with fixed 't' and 'r', two blank 'e' slots
    const slots: (string | null)[] = ['t', 'r', null, null];
    const tiles = ['e', 'a', 'e', 'm'];

    let placements = emptyPlacements(slots);
    expect(nextOpenSlot(slots, placements)).toBe(2);
    expect(hasAnyPlacement(slots, placements)).toBe(false);
    expect(isSpellComplete(slots, placements)).toBe(false);

    // Place first 'e' (tile 0)
    placements = placeTile(slots, placements, 0);
    expect(placements).toEqual([null, null, 0, null]);
    expect(hasAnyPlacement(slots, placements)).toBe(true);

    // Re-tapping the same tile index is a no-op
    expect(placeTile(slots, placements, 0)).toEqual([null, null, 0, null]);

    // Place second 'e' (tile 2)
    placements = placeTile(slots, placements, 2);
    expect(isSpellComplete(slots, placements)).toBe(true);
    expect(assembledWord(slots, tiles, placements)).toBe('tree');

    // Clearing a fixed slot is a no-op
    expect(clearSlot(slots, placements, 0)).toEqual([null, null, 0, 2]);

    // Clearing an editable slot opens just that slot
    placements = clearSlot(slots, placements, 2);
    expect(placements).toEqual([null, null, null, 2]);
    expect(nextOpenSlot(slots, placements)).toBe(2);

    // Undo removes the right-most placed tile
    placements = undoLastPlacement(slots, placements);
    expect(placements).toEqual([null, null, null, null]);
    expect(hasAnyPlacement(slots, placements)).toBe(false);
  });

  it('checks whether a tile tray can actually build the word', () => {
    expect(canBuildWordFromTiles('cat', [null, null, null], ['t', 'c', 'a'])).toBe(true);
    expect(canBuildWordFromTiles('tree', [null, null, null, null], ['t', 'r', 'e', 'a'])).toBe(
      false,
    );
    expect(canBuildWordFromTiles('cat', ['d', null, null], ['a', 't'])).toBe(false);
  });

  it('builds spoken utterances and hyphenated spelling explanations', () => {
    expect(wordAndSpellingUtterances('cat')).toEqual(['cat', 'C', 'A', 'T']);
    expect(hyphenatedSpelling('cat')).toBe('c\u2011a\u2011t');
  });
});
