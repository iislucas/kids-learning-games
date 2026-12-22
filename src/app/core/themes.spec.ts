import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { buildMapLayout } from '../explore/map-layout';
import {
  DEFAULT_THEME_ID,
  THEMES,
  isThemeId,
  placeThemeDecor,
  resolveThemeId,
  themeById,
} from './themes';

const layout = buildMapLayout();

describe('seasonal themes', () => {
  it('registers Classic and Christmas themes with unique ids', () => {
    const ids = THEMES.map((theme) => theme.id);
    expect(ids).toContain('default');
    expect(ids).toContain('christmas');
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('resolves valid theme ids and falls back to default for anything unknown', () => {
    expect(resolveThemeId('christmas')).toBe('christmas');
    expect(resolveThemeId('default')).toBe('default');
    expect(resolveThemeId('halloween')).toBe(DEFAULT_THEME_ID);
    expect(resolveThemeId('')).toBe(DEFAULT_THEME_ID);
    expect(resolveThemeId(undefined)).toBe(DEFAULT_THEME_ID);
    expect(isThemeId('christmas')).toBe(true);
    expect(isThemeId('not-a-theme')).toBe(false);
  });

  it('gives every theme swatches and confetti colours', () => {
    for (const theme of THEMES) {
      expect(theme.name.length).toBeGreaterThan(0);
      expect(theme.swatches).toHaveLength(3);
      expect(theme.confetti.colours.length).toBeGreaterThan(0);
      expect(theme.confetti.emoji.length).toBeGreaterThan(0);
    }
  });

  it('commits every theme map decoration image under public/', () => {
    const missing = THEMES.flatMap((theme) => theme.mapDecor)
      .map((prop) => prop.file)
      .filter((file) => !existsSync(`public/${file}`));
    expect(missing).toEqual([]);
  });

  it('places Christmas map decorations inside the map and clear of spots and start', () => {
    expect(placeThemeDecor(themeById('default'), layout)).toEqual([]);

    const decor = placeThemeDecor(themeById('christmas'), layout);
    expect(decor.length).toBeGreaterThan(5);
    for (const prop of decor) {
      expect(prop.x).toBeGreaterThan(40);
      expect(prop.x).toBeLessThan(layout.width - 40);
      expect(prop.y).toBeGreaterThan(40);
      expect(prop.y).toBeLessThan(layout.height - 40);
      expect(Math.hypot(layout.start.x - prop.x, layout.start.y - prop.y)).toBeGreaterThanOrEqual(76);
      for (const spot of layout.spots) {
        expect(
          Math.hypot(spot.x - prop.x, spot.y - prop.y),
          `${prop.id} too close to ${spot.challengeId}`,
        ).toBeGreaterThanOrEqual(76);
      }
    }
  });
});
