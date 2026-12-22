import { MapLayout } from '../explore/map-layout';
import { CharacterDef } from '../media/media.types';

/**
 * Seasonal and visual themes for the whole game.
 *
 * Adding a new seasonal theme (such as Halloween or Spring) takes one entry
 * here, its `[data-theme="<id>"]` palette tokens in `styles.scss` (and any
 * map/play tweaks), and optional decorative props or festive character sheets
 * committed under `public/media/themes/<id>/`. Everything else — persistence,
 * the Settings picker, confetti, ambient effects, character sprites, and map
 * decorations — picks it up automatically.
 *
 * Angular-free, so every rule is unit-tested directly.
 */

export type ThemeAmbient = 'none' | 'snow';

export interface ThemeMapPropDef {
  /** Key within the theme, e.g. `tree`, `snowman`, `presents`. */
  id: string;
  /** Asset path relative to `public/`. */
  file: string;
  /** Rendered width in map pixels. */
  width: number;
}

export interface PlacedThemeProp {
  id: string;
  file: string;
  x: number;
  y: number;
  width: number;
}

export interface ThemeSpriteSheetDef {
  /** Sprite sheet path relative to `public/`. */
  file: string;
  cellWidth: number;
  cellHeight: number;
  cols: number;
  rows: number;
  frameCount: number;
}

export interface ThemeCharacterSheets {
  /** Pose sheet (4×2) for idle, correct, wrong, and celebrate animations. */
  sheet: ThemeSpriteSheetDef;
  /** Eight-direction walk sheet (4×8) for walking around the map. */
  walk: ThemeSpriteSheetDef;
}

export interface ThemeBouncerDef {
  /** Sprite image path relative to `public/`. */
  file: string;
  /** Rendered width in map pixels. */
  width: number;
  /** How many occasional visitors can hop across the map. */
  count: number;
}

export interface ThemeDef {
  id: ThemeId;
  name: string;
  emoji: string;
  description: string;
  /** Three preview colours shown on the theme card in Settings. */
  swatches: readonly [string, string, string];
  /** Top-bar brand emoji override, if any. */
  brandEmoji: string;
  /** Map top-bar title emoji. */
  mapEmoji: string;
  /** Celebratory confetti palette and emoji on right answers and finishes. */
  confetti: {
    colours: readonly string[];
    emoji: readonly string[];
  };
  /** Gentle ambient overlay effect (respects `prefers-reduced-motion`). */
  ambient: ThemeAmbient;
  /** Optional festive decorations placed on open ground across the map. */
  mapDecor: readonly ThemeMapPropDef[];
  /** Optional themed sprite sheets keyed by shipped character id (e.g. `momo`, `kai`). */
  characterSheets: Partial<Record<string, ThemeCharacterSheets>>;
  /** Optional playful visitors (like bouncing snowmen) that occasionally hop across the map. */
  bouncers: ThemeBouncerDef | null;
}

const THEME_TABLE = {
  default: {
    id: 'default',
    name: 'Classic',
    emoji: '☀️',
    description: 'Bright everyday colours and sunny skies.',
    swatches: ['#dff1ff', '#7a5cf0', '#ffc53f'],
    brandEmoji: '🦊',
    mapEmoji: '🗺️',
    confetti: {
      colours: ['#ffc53f', '#7a5cf0', '#1fa97a', '#e8484f', '#4f8ff7', '#ff8fc7'],
      emoji: ['⭐', '✨', '🎉', '💫'],
    },
    ambient: 'none',
    mapDecor: [],
    characterSheets: {},
    bouncers: null,
  },
  christmas: {
    id: 'christmas',
    name: 'Christmas',
    emoji: '🎄',
    description: 'Snowy wonderland, twinkling lights and holiday cheer.',
    swatches: ['#c9333b', '#1e8f55', '#ffca3a'],
    brandEmoji: '🎄',
    mapEmoji: '🎄',
    confetti: {
      colours: ['#c9333b', '#1e8f55', '#ffca3a', '#7cc6ff', '#ffffff', '#e85d75'],
      emoji: ['🎄', '❄️', '⭐', '🎁', '✨'],
    },
    ambient: 'snow',
    mapDecor: [
      { id: 'tree', file: 'media/themes/christmas/tree.webp', width: 108 },
      { id: 'snowman', file: 'media/themes/christmas/snowman.webp', width: 78 },
      { id: 'presents', file: 'media/themes/christmas/presents.webp', width: 64 },
    ],
    characterSheets: {
      momo: {
        sheet: {
          file: 'media/themes/christmas/fox-poses.webp',
          cellWidth: 200,
          cellHeight: 259,
          cols: 4,
          rows: 2,
          frameCount: 8,
        },
        walk: {
          file: 'media/themes/christmas/fox-walk.webp',
          cellWidth: 89,
          cellHeight: 119,
          cols: 4,
          rows: 8,
          frameCount: 32,
        },
      },
      kai: {
        sheet: {
          file: 'media/themes/christmas/dragon-poses.webp',
          cellWidth: 200,
          cellHeight: 260,
          cols: 4,
          rows: 2,
          frameCount: 8,
        },
        walk: {
          file: 'media/themes/christmas/dragon-walk.webp',
          cellWidth: 83,
          cellHeight: 119,
          cols: 4,
          rows: 8,
          frameCount: 32,
        },
      },
    },
    bouncers: {
      file: 'media/themes/christmas/snowman.webp',
      width: 68,
      count: 3,
    },
  },
} as const satisfies Record<string, Omit<ThemeDef, 'id'> & { id: string }>;

export type ThemeId = keyof typeof THEME_TABLE;

export const DEFAULT_THEME_ID: ThemeId = 'default';

export const THEMES: readonly ThemeDef[] = Object.values(THEME_TABLE);

export function isThemeId(value: string): value is ThemeId {
  return Object.prototype.hasOwnProperty.call(THEME_TABLE, value);
}

/** Resolves a stored theme string, falling back cleanly to `default`. */
export function resolveThemeId(stored: string | null | undefined): ThemeId {
  return stored && isThemeId(stored) ? stored : DEFAULT_THEME_ID;
}

export function themeById(id: ThemeId): ThemeDef {
  return THEME_TABLE[id];
}

/**
 * Open-ground anchor points across the map where seasonal decorations stand —
 * around the central crossroads and in the snowy clearings between regions,
 * well clear of every challenge spot and the player's starting point.
 */
const MAP_DECOR_ANCHORS: readonly { x: number; y: number; kindIndex: number }[] = [
  // Grand centrepiece just above the crossroads where she starts (870, 490)
  { x: 870, y: 315, kindIndex: 0 },
  // Flanking the crossroads
  { x: 760, y: 510, kindIndex: 2 },
  { x: 980, y: 505, kindIndex: 1 },
  // Between Row 2 and Row 3 along the centre corridor
  { x: 870, y: 940, kindIndex: 0 },
  { x: 785, y: 965, kindIndex: 2 },
  // Between Row 3 and Row 4
  { x: 870, y: 1375, kindIndex: 1 },
  { x: 955, y: 1395, kindIndex: 2 },
  // Outer corners of the map
  { x: 110, y: 485, kindIndex: 1 },
  { x: 1590, y: 485, kindIndex: 0 },
  { x: 110, y: 950, kindIndex: 0 },
  { x: 1590, y: 950, kindIndex: 1 },
  { x: 120, y: 1385, kindIndex: 2 },
  { x: 1585, y: 1385, kindIndex: 0 },
];

/** Minimum distance from any challenge spot or the walker's start. */
const DECOR_CLEARANCE = 76;

/**
 * Places a theme's decorative map props onto open ground, automatically
 * skipping any anchor that sits too close to a challenge spot or start point.
 */
export function placeThemeDecor(
  theme: ThemeDef,
  layout: MapLayout,
): PlacedThemeProp[] {
  if (theme.mapDecor.length === 0) return [];
  const placed: PlacedThemeProp[] = [];
  for (let i = 0; i < MAP_DECOR_ANCHORS.length; i++) {
    const anchor = MAP_DECOR_ANCHORS[i];
    if (
      anchor.x < 40 ||
      anchor.x > layout.width - 40 ||
      anchor.y < 40 ||
      anchor.y > layout.height - 40
    ) {
      continue;
    }
    const nearSpot = layout.spots.some(
      (spot) => Math.hypot(spot.x - anchor.x, spot.y - anchor.y) < DECOR_CLEARANCE,
    );
    const nearStart =
      Math.hypot(layout.start.x - anchor.x, layout.start.y - anchor.y) < DECOR_CLEARANCE;
    if (nearSpot || nearStart) continue;

    const def = theme.mapDecor[anchor.kindIndex % theme.mapDecor.length];
    placed.push({
      id: `${theme.id}-decor-${i}`,
      file: def.file,
      x: anchor.x,
      y: anchor.y,
      width: def.width,
    });
  }
  return placed.sort((a, b) => a.y - b.y);
}

/**
 * Applies a theme's festive sprite sheets (pose sheet and 8-direction walk
 * sheet) to a character when the theme defines them and the character is still
 * using shipped assets rather than a custom `data:` URI from the media studio.
 */
export function applyThemeToCharacter(
  character: CharacterDef,
  theme: ThemeDef,
  resolveUrl: (path: string) => string,
): CharacterDef {
  const themed = theme.characterSheets[character.id];
  if (!themed) return character;

  const customPose = character.sheet.src.startsWith('data:');
  const customWalk = character.walk?.sheet.src.startsWith('data:') ?? false;
  if (customPose && (!character.walk || customWalk)) return character;

  const sheet = customPose
    ? character.sheet
    : {
        src: resolveUrl(themed.sheet.file),
        cellWidth: themed.sheet.cellWidth,
        cellHeight: themed.sheet.cellHeight,
        cols: themed.sheet.cols,
        rows: themed.sheet.rows,
        frameCount: themed.sheet.frameCount,
      };

  const walk =
    character.walk && !customWalk
      ? {
          ...character.walk,
          sheet: {
            src: resolveUrl(themed.walk.file),
            cellWidth: themed.walk.cellWidth,
            cellHeight: themed.walk.cellHeight,
            cols: themed.walk.cols,
            rows: themed.walk.rows,
            frameCount: themed.walk.frameCount,
          },
        }
      : character.walk;

  return { ...character, sheet, walk };
}
