/**
 * Pickup spawning, drifting, collecting. OWNER: W1 (core-systems).
 */
import type { GameState, Pickup, PickupKind } from './types'

/** Creates a pickup at (x, y). Called by enemies/boss on drops and by tests. */
export function spawnPickup(state: GameState, x: number, y: number, kind: PickupKind): Pickup {
  // TODO(W1): create Pickup with id = state.nextId++, slight drift, alive = true, push to state.pickups
  const pickup: Pickup = {
    id: state.nextId++,
    kind,
    x,
    y,
    vx: 0,
    vy: 60,
    age: 0,
    alive: true,
  }
  state.pickups.push(pickup)
  return pickup
}

/** Moves pickups, applies magnet toward the player, culls those far below the screen. */
export function updatePickups(state: GameState, dt: number): void {
  // TODO(W1): drift, magnet within PICKUP_MAGNET_RADIUS, cull below WORLD_H + margin
  for (const p of state.pickups) {
    p.age += dt
    p.x += p.vx * dt
    p.y += p.vy * dt
  }
  state.pickups = state.pickups.filter((p) => p.alive && p.y < 900)
}

/** Applies the pickup effect to the player and emits events. */
export function collectPickup(state: GameState, pickup: Pickup): void {
  // TODO(W1): apply effect per kind (red/blue/missile/bomb/medal), clamp levels/bombs,
  // mark pickup.alive = false, emit { type: 'powerup', ... } and { type: 'sfx', name: 'powerup' }
  pickup.alive = false
}
