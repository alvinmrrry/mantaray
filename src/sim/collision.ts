/**
 * Collision resolution between all simulation entities. OWNER: W1 (core-systems).
 * Called once per step by engine.ts after all movement/update phases.
 */
import type { GameState } from './types'

/** Circle-vs-circle overlap test. */
export function circleHit(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): boolean {
  const dx = ax - bx
  const dy = ay - by
  const r = ar + br
  return dx * dx + dy * dy <= r * r
}

/**
 * Resolves, in this order:
 *  1. player bullets vs enemies / boss   (calls damageEnemy / damageBoss from enemies.ts / boss.ts)
 *  2. enemy bullets vs player            (calls hitPlayer from player.ts)
 *  3. enemies / boss body vs player      (calls hitPlayer from player.ts)
 *  4. pickups vs player                  (calls collectPickup from pickups.ts)
 *
 * Damage application order and pierce semantics are documented in docs/ARCHITECTURE.md.
 */
export function resolveCollisions(state: GameState): void {
  // TODO(W1)
}
