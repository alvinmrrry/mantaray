/**
 * Shared balance / world constants. OWNER: coordinator (frozen in Phase 1).
 * Tuning happens in Phase 2 by the balance worker.
 */

/** Logical playfield size; Phaser renders at exactly this size and scales to fit. */
export const WORLD_W = 480
export const WORLD_H = 800

/** Fixed simulation timestep (1/60 s). */
export const STEP = 1 / 60

export const PLAYER_SPEED = 320
/** Small "hitbox" radius used for damage taken (bullet-hell convention). */
export const PLAYER_HIT_RADIUS = 6
export const PLAYER_START_X = WORLD_W / 2
export const PLAYER_START_Y = WORLD_H - 80
/** Reserve ships; total attempts = PLAYER_START_LIVES + 1. */
export const PLAYER_START_LIVES = 2
export const PLAYER_MAX_BOMBS = 5
export const PLAYER_START_BOMBS = 2
export const PLAYER_INVULN_ON_RESPAWN = 2.5
export const PLAYER_INVULN_ON_BOMB = 2.0
export const PLAYER_RESPAWN_DELAY = 1.2

export const MAX_WEAPON_LEVEL = 3
export const MAX_MISSILE_LEVEL = 3

/** Bullet culling margin outside the playfield. */
export const CULL_MARGIN = 40

/** Pickup collection radius. */
export const PICKUP_RADIUS = 16
/** Pickup magnet distance: within this radius pickups drift toward the player. */
export const PICKUP_MAGNET_RADIUS = 300
export const PICKUP_MAGNET_SPEED = 340

/** Score values. */
export const SCORE_MEDAL = 500
export const SCORE_BOSS = 100000
