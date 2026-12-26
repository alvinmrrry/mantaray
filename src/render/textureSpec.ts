/**
 * Pure texture metadata shared by the renderer and the Node test-suite.
 *
 * This module intentionally has NO Phaser / DOM imports so it can be imported
 * from vitest (node environment) without pulling in Phaser's `window` usage.
 * OWNER: W4 (render-audio).
 */
import type { StageTheme } from '../sim/types'

/**
 * HD supersampling factor for gameplay sprites: textures are painted at 2x
 * logical resolution for crisp anti-aliased hard-surface detail and rendered
 * at SPRITE_DISPLAY_SCALE (0.5) in world space.
 */
export const SPRITE_HD_SCALE = 2
export const SPRITE_DISPLAY_SCALE = 1 / SPRITE_HD_SCALE

/** Texture keys required by the simulation contract. */
export const REQUIRED_TEXTURES = [
  'player',
  'bullet-vulcan',
  'bullet-laser',
  'missile',
  'enemy-orb',
  'enemy-needle',
  'enemy-big',
  'enemy-fighter',
  'enemy-diver',
  'enemy-heli',
  'enemy-turret',
  'enemy-tank',
  'boss',
  'pickup-red',
  'pickup-blue',
  'pickup-missile',
  'pickup-bomb',
  'pickup-medal',
] as const

export type RequiredTexture = (typeof REQUIRED_TEXTURES)[number]

/** Extra procedural keys created by buildTextures() for effects/background/bosses. */
export const EXTRA_TEXTURES = [
  'particle',
  'glow',
  'spark',
  'shockwave',
  'explosion',
  'bg-water',
  'bg-mid',
  'bg-clouds',
  'title-emblem',
  'boss-sea',
  'boss-storm',
  'boss-reef',
  'boss-trench',
  'boss-nest',
] as const

export type ExtraTexture = (typeof EXTRA_TEXTURES)[number]

/** Logical display sizes of every procedural texture (world pixels). */
export const TEXTURE_SIZES: Record<string, readonly [number, number]> = {
  player: [28, 32],
  'bullet-vulcan': [6, 12],
  'bullet-laser': [6, 22],
  missile: [8, 16],
  'enemy-orb': [10, 10],
  'enemy-needle': [6, 14],
  'enemy-big': [18, 18],
  'enemy-fighter': [26, 26],
  'enemy-diver': [22, 24],
  'enemy-heli': [34, 28],
  'enemy-turret': [28, 28],
  'enemy-tank': [34, 26],
  boss: [160, 110],
  'pickup-red': [20, 20],
  'pickup-blue': [20, 20],
  'pickup-missile': [20, 20],
  'pickup-bomb': [20, 20],
  'pickup-medal': [20, 20],
  particle: [4, 4],
  glow: [32, 32],
  spark: [12, 12],
  shockwave: [64, 64],
  explosion: [32, 32],
  'bg-water': [480, 256],
  'bg-mid': [480, 1600],
  'bg-clouds': [480, 1200],
  'title-emblem': [360, 140],
  'boss-sea': [160, 110],
  'boss-storm': [160, 110],
  'boss-reef': [160, 110],
  'boss-trench': [160, 110],
  'boss-nest': [160, 110],
}

/** Derives the base enemy sprite key from an Enemy['kind'] (excluding boss). */
export function enemyTextureKey(kind: string): string {
  return `enemy-${kind}`
}

/** Derives the per-stage themed enemy sprite key. Stage 1 ('coast') uses base keys. */
export function enemyThemeTextureKey(kind: string, theme: StageTheme): string {
  return theme === 'coast' ? `enemy-${kind}` : `enemy-${kind}-${theme}`
}

/** Derives the pickup sprite key from a Pickup['kind']. */
export function pickupTextureKey(kind: string): string {
  return `pickup-${kind}`
}

/** Pickup kinds that must have a matching `pickup-*` texture. */
export const PICKUP_KINDS = ['red', 'blue', 'missile', 'bomb', 'medal'] as const

/** Enemy kinds that must have a matching `enemy-*` texture. */
export const ENEMY_KINDS = ['fighter', 'diver', 'heli', 'turret', 'tank'] as const

/** All 6 stage themes in campaign order. */
export const STAGE_THEMES: readonly StageTheme[] = [
  'coast',
  'sea',
  'storm',
  'reef',
  'trench',
  'nest',
] as const

/** Bullet texture keys required by the simulation's BulletTexture union. */
export const BULLET_TEXTURES = [
  'bullet-vulcan',
  'bullet-laser',
  'missile',
  'enemy-orb',
  'enemy-needle',
  'enemy-big',
] as const

/** Boss texture key per stage theme (each has a completely unique HD hull design). */
export const BOSS_THEME_TEXTURES: Record<StageTheme, string> = {
  coast: 'boss',
  sea: 'boss-sea',
  storm: 'boss-storm',
  reef: 'boss-reef',
  trench: 'boss-trench',
  nest: 'boss-nest',
}

/** Dedicated 3-layer parallax texture keys per stage theme. */
export const BG_THEME_TEXTURES: Record<
  StageTheme,
  { base: string; mid: string; top: string }
> = {
  coast: { base: 'bg-water', mid: 'bg-mid', top: 'bg-clouds' },
  sea: { base: 'bg-sea-base', mid: 'bg-sea-mid', top: 'bg-sea-top' },
  storm: { base: 'bg-storm-base', mid: 'bg-storm-mid', top: 'bg-storm-top' },
  reef: { base: 'bg-reef-base', mid: 'bg-reef-mid', top: 'bg-reef-top' },
  trench: { base: 'bg-trench-base', mid: 'bg-trench-mid', top: 'bg-trench-top' },
  nest: { base: 'bg-nest-base', mid: 'bg-nest-mid', top: 'bg-nest-top' },
}

/** Background layer tint metadata (kept for backwards test compatibility; each theme now has bespoke art). */
export const THEME_BG_TINTS: Record<StageTheme, number | undefined> = {
  coast: undefined,
  sea: 0xcfe4ff,
  storm: 0x98a8b8,
  reef: 0x88e8c0,
  trench: 0x9888c8,
  nest: 0xe898a8,
}

/** Enemy sprite tint metadata (kept for contract compatibility; each theme uses bespoke HD variants). */
export const THEME_ENEMY_TINTS: Record<StageTheme, number | undefined> = {
  coast: undefined,
  sea: 0x98c8ff,
  storm: 0xc8d0d8,
  reef: 0x98f0c8,
  trench: 0xc8a8e8,
  nest: 0xf098a8,
}

/** Boss sprite scale multiplier per stage theme (on top of SPRITE_DISPLAY_SCALE). */
export const THEME_BOSS_SCALES: Record<StageTheme, number> = {
  coast: 1.0,
  sea: 1.06,
  storm: 1.02,
  reef: 1.06,
  trench: 1.1,
  nest: 1.18,
}
