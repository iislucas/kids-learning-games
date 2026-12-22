import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DIRECTIONS } from '../explore/explorer';
import {
  BOUNCE_HEIGHT,
  BOUNCER_CORRIDORS,
  createBouncers,
  poseOfBouncer,
  stepBouncer,
} from '../explore/bouncer';
import { MAP_HEIGHT, MAP_WIDTH, buildMapLayout } from '../explore/map-layout';
import { poseCostumeLayout, walkCostumeLayout } from './costume-anchors';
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

  it('commits every theme image asset (decor, costume, bouncers) under public/', () => {
    const files: string[] = [];
    for (const theme of THEMES) {
      files.push(...theme.mapDecor.map((prop) => prop.file));
      if (theme.costume) files.push(theme.costume.hat, theme.costume.boot);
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

describe('character costume anchors', () => {
  it('places hat and two boots for every pose frame of Momo, Kai, and custom characters', () => {
    for (const id of ['momo', 'kai', 'custom']) {
      for (let frame = 0; frame < 8; frame++) {
        const placement = poseCostumeLayout(id, frame);
        expect(placement.hat.width).toBeGreaterThan(30);
        expect(placement.boots).toHaveLength(2);
        for (const piece of placement.boots) {
          expect(piece.width).toBeGreaterThan(15);
          expect(piece.top).toBeGreaterThan(60);
        }
      }
    }
  });

  it('places hat and striding boots across all 8 walk directions and 4 frames', () => {
    for (const id of ['momo', 'kai']) {
      for (const dir of DIRECTIONS) {
        for (let frame = 0; frame < 4; frame++) {
          const placement = walkCostumeLayout(id, dir, frame);
          expect(placement.hat.width).toBeGreaterThan(30);
          expect(placement.boots).toHaveLength(2);
        }
      }
    }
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
