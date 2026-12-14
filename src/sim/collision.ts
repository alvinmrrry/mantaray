/**
 * Collision resolution between all simulation entities. OWNER: W1 (core-systems).
 * Called once per step by engine.ts after all movement/update phases.
 */
import { PICKUP_RADIUS, PLAYER_HIT_RADIUS } from './constants'
import { damageBoss } from './boss'
import { damageEnemy } from './enemies'
import { hitPlayer } from './player'
import { collectPickup } from './pickups'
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
  // 1. player bullets vs live enemies, then live boss.
  for (const bullet of state.bullets) {
    if (!bullet.alive || bullet.owner !== 'player') continue

    for (const enemy of state.enemies) {
      if (!bullet.alive) break
      if (!enemy.alive) continue
      if (circleHit(bullet.x, bullet.y, bullet.radius, enemy.x, enemy.y, enemy.radius)) {
        damageEnemy(state, enemy, bullet.damage, bullet.x, bullet.y)
        if (!bullet.pierce) {
          bullet.alive = false
          break
        }
      }
    }

    if (bullet.alive && state.boss && state.boss.alive) {
      if (
        circleHit(
          bullet.x,
          bullet.y,
          bullet.radius,
          state.boss.x,
          state.boss.y,
          state.boss.radius,
        )
      ) {
        damageBoss(state, state.boss, bullet.damage, bullet.x, bullet.y)
        if (!bullet.pierce) bullet.alive = false
      }
    }
  }

  // 2. enemy bullets vs live player.
  if (state.player.alive) {
    for (const bullet of state.bullets) {
      if (!bullet.alive || bullet.owner !== 'enemy') continue
      if (!state.player.alive) break
      if (
        circleHit(
          bullet.x,
          bullet.y,
          bullet.radius,
          state.player.x,
          state.player.y,
          PLAYER_HIT_RADIUS,
        )
      ) {
        bullet.alive = false
        hitPlayer(state)
      }
    }
  }

  // 3. enemy bodies / boss body vs live player.
  if (state.player.alive) {
    for (const enemy of state.enemies) {
      if (!enemy.alive) continue
      if (!state.player.alive) break
      if (
        circleHit(
          enemy.x,
          enemy.y,
          enemy.radius,
          state.player.x,
          state.player.y,
          PLAYER_HIT_RADIUS,
        )
      ) {
        hitPlayer(state)
        enemy.alive = false
        state.events.push({ type: 'explosion', x: enemy.x, y: enemy.y, scale: 0.8 })
        state.events.push({ type: 'sfx', name: 'explosion_small' })
      }
    }

    if (
      state.player.alive &&
      state.boss &&
      state.boss.alive &&
      circleHit(
        state.boss.x,
        state.boss.y,
        state.boss.radius,
        state.player.x,
        state.player.y,
        PLAYER_HIT_RADIUS,
      )
    ) {
      hitPlayer(state)
    }
  }

  // 4. pickups vs live player.
  if (state.player.alive) {
    for (const pickup of state.pickups) {
      if (!pickup.alive) continue
      if (!state.player.alive) break
      if (
        circleHit(
          pickup.x,
          pickup.y,
          PICKUP_RADIUS,
          state.player.x,
          state.player.y,
          PLAYER_HIT_RADIUS,
        )
      ) {
        collectPickup(state, pickup)
      }
    }
  }
}
