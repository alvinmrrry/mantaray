/**
 * Player movement, respawn, invulnerability, bomb trigger. OWNER: W2 (player-weapons).
 */
import type { GameState, InputState } from './types'
import { useBomb } from './weapons'

/**
 * Per-step player update:
 *  - move with 8-direction input at PLAYER_SPEED, clamped inside the playfield
 *    (keep the ship fully visible; hitbox uses PLAYER_HIT_RADIUS)
 *  - tick invuln down to 0
 *  - if dead: tick respawnTimer; when it reaches <= 0 and lives remain, respawn at
 *    PLAYER_START_X / PLAYER_START_Y with PLAYER_INVULN_ON_RESPAWN, alive = true
 *  - if input.bomb and alive and bombs > 0: call useBomb(state)
 */
export function updatePlayer(state: GameState, input: InputState, dt: number): void {
  // TODO(W2)
  const p = state.player
  if (!p.alive) return
  const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
  const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0)
  const len = Math.hypot(dx, dy) || 1
  p.x = Math.max(20, Math.min(460, p.x + (dx / len) * 320 * dt))
  p.y = Math.max(20, Math.min(760, p.y + (dy / len) * 320 * dt))
}

/**
 * Called when an enemy bullet / enemy body / boss body hits the player.
 * - no effect if player is dead or invuln > 0
 * - emit { type: 'playerHit' } and { type: 'sfx', name: 'player_hit' }, explosion event
 * - if state.lives > 0: state.lives--, player.alive = false, respawnTimer = PLAYER_RESPAWN_DELAY
 * - else: player.alive = false, state.gameOver = true
 *   (caller/engine handles saving hiScore; see engine.ts)
 */
export function hitPlayer(state: GameState): void {
  // TODO(W2)
}
