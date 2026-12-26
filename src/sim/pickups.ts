/**
 * Pickup spawning, drifting, collecting. OWNER: W1 (core-systems).
 */
import {
  MAX_MISSILE_LEVEL,
  MAX_WEAPON_LEVEL,
  PICKUP_MAGNET_RADIUS,
  PICKUP_MAGNET_SPEED,
  PLAYER_MAX_BOMBS,
  SCORE_MEDAL,
  WORLD_H,
  WORLD_W,
} from './constants'
import { addScore } from './scoring'
import type { GameState, Pickup, PickupKind } from './types'

const PICKUP_DRIFT_SPEED = 55
const MEDAL_DRIFT_SPEED = 70
const PICKUP_CULL_MARGIN_X = 60
const PICKUP_CULL_MARGIN_Y = 40
const FULL_PICKUP_BONUS = 1000

/** Creates a pickup at (x, y). Called by enemies/boss on drops and by tests. */
export function spawnPickup(state: GameState, x: number, y: number, kind: PickupKind): Pickup {
  const pickup: Pickup = {
    id: state.nextId++,
    kind,
    x,
    y,
    vx: 0,
    vy: kind === 'medal' ? MEDAL_DRIFT_SPEED : PICKUP_DRIFT_SPEED,
    age: 0,
    alive: true,
  }
  state.pickups.push(pickup)
  return pickup
}

/** Moves pickups, applies magnet toward the player, culls those far below the screen. */
export function updatePickups(state: GameState, dt: number): void {
  const player = state.player
  for (const p of state.pickups) {
    if (!p.alive) continue
    p.age += dt

    let magnetized = false
    const inPlayfield =
      p.x >= 0 && p.x <= WORLD_W && p.y >= 0 && p.y <= WORLD_H
    if (player.alive && inPlayfield) {
      const dx = player.x - p.x
      const dy = player.y - p.y
      const d2 = dx * dx + dy * dy
      if (d2 <= PICKUP_MAGNET_RADIUS * PICKUP_MAGNET_RADIUS) {
        magnetized = true
        const dist = Math.sqrt(d2)
        if (dist > 0) {
          const step = Math.min(dist, PICKUP_MAGNET_SPEED * dt)
          p.x += (dx / dist) * step
          p.y += (dy / dist) * step
        }
      }
    }

    if (!magnetized) {
      p.x += p.vx * dt
      p.y += p.vy * dt
    }

    if (
      p.y > WORLD_H + PICKUP_CULL_MARGIN_Y ||
      p.x < -PICKUP_CULL_MARGIN_X ||
      p.x > WORLD_W + PICKUP_CULL_MARGIN_X
    ) {
      p.alive = false
    }
  }
}

/** Applies the pickup effect to the player and emits events. */
export function collectPickup(state: GameState, pickup: Pickup): void {
  if (!pickup.alive) return
  const p = state.player

  switch (pickup.kind) {
    case 'red':
      if (p.weapon === 'vulcan') {
        if (p.weaponLevel >= MAX_WEAPON_LEVEL) {
          p.weaponLevel = MAX_WEAPON_LEVEL
          addScore(state, FULL_PICKUP_BONUS)
        } else {
          p.weaponLevel += 1
        }
      } else {
        // Switching weapons preserves the current weapon level so accidental pickup
        // collection never downgrades a maxed-out ship back to Lv1.
        p.weapon = 'vulcan'
      }
      break
    case 'blue':
      if (p.weapon === 'laser') {
        if (p.weaponLevel >= MAX_WEAPON_LEVEL) {
          p.weaponLevel = MAX_WEAPON_LEVEL
          addScore(state, FULL_PICKUP_BONUS)
        } else {
          p.weaponLevel += 1
        }
      } else {
        p.weapon = 'laser'
      }
      break
    case 'missile':
      if (p.missileLevel >= MAX_MISSILE_LEVEL) {
        p.missileLevel = MAX_MISSILE_LEVEL
        addScore(state, FULL_PICKUP_BONUS)
      } else {
        p.missileLevel += 1
      }
      break
    case 'bomb':
      if (p.bombs >= PLAYER_MAX_BOMBS) {
        p.bombs = PLAYER_MAX_BOMBS
        addScore(state, FULL_PICKUP_BONUS)
      } else {
        p.bombs += 1
      }
      break
    case 'medal':
      addScore(state, SCORE_MEDAL)
      break
  }

  pickup.alive = false
  state.events.push({ type: 'powerup', x: pickup.x, y: pickup.y, kind: pickup.kind })
  state.events.push({ type: 'sfx', name: 'powerup' })
}
