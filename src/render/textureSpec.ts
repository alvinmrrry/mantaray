/**
 * Pure texture metadata shared by the renderer and the Node test-suite.
 *
 * This module intentionally has NO Phaser / DOM imports so it can be imported
 * from vitest (node environment) without pulling in Phaser's `window` usage.
 * OWNER: W4 (render-audio).
 */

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
