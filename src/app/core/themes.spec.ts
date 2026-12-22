import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BOUNCE_HEIGHT,
  BOUNCER_CORRIDORS,
  createBouncers,
  poseOfBouncer,
  stepBouncer,
} from '../explore/bouncer';
import { MAP_HEIGHT, MAP_WIDTH, buildMapLayout } from '../explore/map-layout';
import { CharacterDef } from '../media/media.types';
import {
  DEFAULT_THEME_ID,
  THEMES,
  applyThemeToCharacter,
  isThemeId,
  placeThemeDecor,
  resolveThemeId,
  themeById,
} from './themes';

const layout = buildMapLayout();

function makeCharacter(id: string, poseSrc: string, walkSrc: string): CharacterDef {
  return {
    id,
    name: id === 'momo' ? 'Momo' : 'Kai',
    sheet: { src: poseSrc, cellWidth: 262, cellHeight: 340, cols: 4, rows: 2, frameCount: 8 },
    animations: {
      idle: { frames: [0, 1], fps: 1.4, loop: true },
      correct: { frames: [2, 3], fps: 6, loop: false },
      wrong: { frames: [4, 5], fps: 2.5, loop: false },
      celebrate: { frames: [6, 7], fps: 5, loop: true },
    },
    walk: {
      sheet: { src: walkSrc, cellWidth: 129, cellHeight: 154, cols: 4, rows: 8, frameCount: 32 },
      directions: ['s', 'sw', 'w', 'nw', 'n', 'ne', 'e', 'se'],
      fps: 8,
    },
  };
}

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

  it('commits every theme image asset (decor, character sheets, bouncers) under public/', () => {
    const files: string[] = [];
    for (const theme of THEMES) {
      files.push(...theme.mapDecor.map((prop) => prop.file));
      for (const entry of Object.values(theme.characterSheets)) {
        if (!entry) continue;
        files.push(entry.sheet.file, entry.walk.file);
        expect(entry.sheet.cols * entry.sheet.rows).toBe(entry.sheet.frameCount);
        expect(entry.walk.cols * entry.walk.rows).toBe(entry.walk.frameCount);
        expect(entry.sheet.cellWidth).toBeGreaterThan(0);
        expect(entry.sheet.cellHeight).toBeGreaterThan(0);
        expect(entry.walk.cellWidth).toBeGreaterThan(0);
        expect(entry.walk.cellHeight).toBeGreaterThan(0);
      }
      if (theme.bouncers) files.push(theme.bouncers.file);
    }
    const missing = files.filter((file) => !existsSync(`public/${file}`));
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

describe('themed character sprite sheets', () => {
  const resolve = (path: string) => `/${path}`;

  it('swaps pose and walk sheets for Momo and Kai in Christmas theme', () => {
    const xmas = themeById('christmas');
    const momo = makeCharacter('momo', '/media/characters/fox-poses.webp', '/media/characters/fox-walk.webp');
    const kai = makeCharacter('kai', '/media/characters/dragon-poses.webp', '/media/characters/dragon-walk.webp');

    const xmasMomo = applyThemeToCharacter(momo, xmas, resolve);
    expect(xmasMomo.sheet.src).toBe('/media/themes/christmas/fox-poses.webp');
    expect(xmasMomo.walk?.sheet.src).toBe('/media/themes/christmas/fox-walk.webp');
    expect(xmasMomo.walk?.directions).toEqual(momo.walk?.directions);

    const xmasKai = applyThemeToCharacter(kai, xmas, resolve);
    expect(xmasKai.sheet.src).toBe('/media/themes/christmas/dragon-poses.webp');
    expect(xmasKai.walk?.sheet.src).toBe('/media/themes/christmas/dragon-walk.webp');
  });

  it('leaves characters unchanged under Classic theme or when using custom data-URI art', () => {
    const classic = themeById('default');
    const xmas = themeById('christmas');
    const momo = makeCharacter('momo', '/media/characters/fox-poses.webp', '/media/characters/fox-walk.webp');
    expect(applyThemeToCharacter(momo, classic, resolve)).toBe(momo);

    const customMomo = makeCharacter(
      'momo',
      'data:image/webp;base64,AAA',
      'data:image/webp;base64,BBB',
    );
    expect(applyThemeToCharacter(customMomo, xmas, resolve)).toBe(customMomo);

    const unknown = makeCharacter('custom-cat', '/cat.webp', '/cat-walk.webp');
    expect(applyThemeToCharacter(unknown, xmas, resolve)).toBe(unknown);
  });
});

describe('bouncing map snowmen', () => {
  it('keeps every corridor inside the map bounds', () => {
    for (const c of BOUNCER_CORRIDORS) {
      expect(c.x1).toBeGreaterThan(0);
      expect(c.x1).toBeLessThan(MAP_WIDTH);
      expect(c.x2).toBeGreaterThan(0);
      expect(c.x2).toBeLessThan(MAP_WIDTH);
      expect(c.y1).toBeGreaterThan(0);
      expect(c.y1).toBeLessThan(MAP_HEIGHT);
      expect(c.y2).toBeGreaterThan(0);
      expect(c.y2).toBeLessThan(MAP_HEIGHT);
    }
  });

  it('transitions from resting to hopping and bounces in a positive arc', () => {
    const [initial] = createBouncers(1, () => 0.2);
    expect(initial.phase).toBe('resting');
    expect(poseOfBouncer(initial).visible).toBe(false);

    // Advance past rest duration -> begins hopping along a corridor.
    const hopping = stepBouncer(initial, initial.duration + 0.1, () => 0.1);
    expect(hopping.phase).toBe('hopping');

    // Halfway through the first hop -> lifted off the ground and visible.
    const halfHop = hopping.duration / (hopping.hops * 2);
    const midHop = stepBouncer(hopping, halfHop);
    const pose = poseOfBouncer(midHop);
    expect(pose.visible).toBe(true);
    expect(pose.lift).toBeGreaterThan(BOUNCE_HEIGHT * 0.8);

    // Finishing the corridor returns to resting.
    const done = stepBouncer(hopping, hopping.duration + 0.1, () => 0.5);
    expect(done.phase).toBe('resting');
  });
});
