/**
 * Pure texture metadata shared by the renderer and the Node test-suite.
 *
 * This module intentionally has NO Phaser / DOM imports so it can be imported
 * from vitest (node environment) without pulling in Phaser's `window` usage.
 * OWNER: W4 (render-audio).
 */
import type { StageTheme } from '../sim/types'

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

/** Extra procedural keys created by buildTextures() for effects/background. */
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

/** Sizes of every procedural texture (pixels). */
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

/** Derives the enemy sprite key from an Enemy['kind'] (excluding boss). */
export function enemyTextureKey(kind: string): string {
  return `enemy-${kind}`
}

/** Derives the pickup sprite key from a Pickup['kind']. */
export function pickupTextureKey(kind: string): string {
  return `pickup-${kind}`
}

/** Pickup kinds that must have a matching `pickup-*` texture. */
export const PICKUP_KINDS = ['red', 'blue', 'missile', 'bomb', 'medal'] as const

/** Enemy kinds that must have a matching `enemy-*` texture. */
export const ENEMY_KINDS = ['fighter', 'diver', 'heli', 'turret', 'tank'] as const

/** Bullet texture keys required by the simulation's BulletTexture union. */
export const BULLET_TEXTURES = [
  'bullet-vulcan',
  'bullet-laser',
  'missile',
  'enemy-orb',
  'enemy-needle',
  'enemy-big',
] as const

/** Boss texture key per stage theme (distinct boss style per stage). */
export const BOSS_THEME_TEXTURES: Record<StageTheme, string> = {
  coast: 'boss',
  sea: 'boss-sea',
  storm: 'boss-storm',
  reef: 'boss-reef',
  trench: 'boss-trench',
  nest: 'boss-nest',
}

/** Background layer tint per stage theme (undefined = original palette). */
export const THEME_BG_TINTS: Record<StageTheme, number | undefined> = {
  coast: undefined,
  sea: 0xcfe4ff,
  storm: 0x98a8b8,
  reef: 0x88e8c0,
  trench: 0x9888c8,
  nest: 0xe898a8,
}

/** Enemy sprite tint per stage theme (undefined = original palette). */
export const THEME_ENEMY_TINTS: Record<StageTheme, number | undefined> = {
  coast: undefined,
  sea: 0x98c8ff,
  storm: 0xc8d0d8,
  reef: 0x98f0c8,
  trench: 0xc8a8e8,
  nest: 0xf098a8,
}

/** Boss sprite scale per stage theme (style size variation). */
export const THEME_BOSS_SCALES: Record<StageTheme, number> = {
  coast: 1,
  sea: 1.05,
  storm: 0.95,
  reef: 1.1,
  trench: 1.15,
  nest: 1.3,
}
