/**
 * Weapon patterns, firing, bombs. OWNER: W2 (player-weapons).
 */
import type { GameState, InputState, ShotSpec } from './types'

/** Upward-spreading red shot pattern for weapon level 1..3. */
export function vulcanPattern(level: number): ShotSpec[] {
  // TODO(W2)
  return []
}

/** Fast, low-spread blue laser pattern with pierce for weapon level 1..3. */
export function laserPattern(level: number): ShotSpec[] {
  // TODO(W2)
  return []
}

/** Homing missiles for secondary level 0..3 (level 0 returns []). */
export function missilePattern(level: number): ShotSpec[] {
  // TODO(W2)
  return []
}

/**
 * Per-step weapon update:
 *  - tick fireCooldown / missileCooldown down
 *  - while input.fire and player alive and fireCooldown <= 0: spawn main weapon bullets
 *    from the current pattern (origin: player position + offsetX, slightly above the ship),
 *    reset cooldown, emit shoot sfx
 *  - while input.fire and player alive and missileLevel > 0 and missileCooldown <= 0:
 *    spawn homing missiles, reset cooldown, emit 'shoot_missile'
 *  - bullets get id = state.nextId++ and are pushed to state.bullets
 *  - firing cadence and damage values are up to W2 (document them in docs/NOTES-player.md)
 */
export function updatePlayerWeapons(state: GameState, input: InputState, dt: number): void {
  // TODO(W2)
}

/**
 * Bomb: consumes one bomb, emits { type: 'bomb', x, y } + sfx, clears all enemy bullets,
 * deals heavy damage to every enemy on screen and to the boss, grants
 * PLAYER_INVULN_ON_BOMB seconds of invulnerability.
 */
export function useBomb(state: GameState): void {
  // TODO(W2)
}
