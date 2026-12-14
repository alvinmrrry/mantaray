/**
 * Player movement, respawn, invulnerability, bomb trigger. OWNER: W2 (player-weapons).
 */
import {
  PLAYER_INVULN_ON_RESPAWN,
  PLAYER_RESPAWN_DELAY,
  PLAYER_SPEED,
  PLAYER_START_X,
  PLAYER_START_Y,
  WORLD_H,
  WORLD_W,
} from './constants'
import type { GameState, InputState } from './types'
import { useBomb } from './weapons'

/** Horizontal/vertical margin keeping the ship fully inside the playfield. */
const PLAYER_MARGIN_X = 16
const PLAYER_MARGIN_Y = 24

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
  const p = state.player

  // Invulnerability always ticks down (even while dead, though it is zeroed on hit).
  p.invuln = Math.max(0, p.invuln - dt)

  if (p.alive) {
    const dx = (input.right ? 1 : 0) - (input.left ? 1 : 0)
    const dy = (input.down ? 1 : 0) - (input.up ? 1 : 0)
    if (dx !== 0 || dy !== 0) {
      const len = Math.hypot(dx, dy)
      p.x += (dx / len) * PLAYER_SPEED * dt
      p.y += (dy / len) * PLAYER_SPEED * dt
    }
    p.x = Math.max(PLAYER_MARGIN_X, Math.min(WORLD_W - PLAYER_MARGIN_X, p.x))
    p.y = Math.max(PLAYER_MARGIN_Y, Math.min(WORLD_H - PLAYER_MARGIN_Y, p.y))

    if (input.bomb && p.bombs > 0) useBomb(state)
    return
  }

  if (state.gameOver) return

  p.respawnTimer = Math.max(0, p.respawnTimer - dt)
  if (p.respawnTimer <= 0 && state.lives >= 0) {
    p.x = PLAYER_START_X
    p.y = PLAYER_START_Y
    p.alive = true
    p.invuln = PLAYER_INVULN_ON_RESPAWN
    p.fireCooldown = 0
    p.missileCooldown = 0
  }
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
  const p = state.player
  if (!p.alive || p.invuln > 0 || state.gameOver) return

  state.events.push({ type: 'playerHit', x: p.x, y: p.y })
  state.events.push({ type: 'explosion', x: p.x, y: p.y, scale: 1.6 })
  state.events.push({ type: 'sfx', name: 'player_hit' })
  state.events.push({ type: 'shake', intensity: 0.012 })

  p.invuln = 0
  p.alive = false

  if (state.lives > 0) {
    state.lives -= 1
    p.respawnTimer = PLAYER_RESPAWN_DELAY
  } else {
    p.respawnTimer = 0
    state.gameOver = true
  }
}
