/**
 * Enemy spawning, AI, enemy bullets, enemy damage. OWNER: W3 (enemies-stage).
 */
import type {
  Bullet,
  BulletTexture,
  Enemy,
  GameState,
  SpawnEvent,
} from './types'

/**
 * Stage timeline + boss trigger:
 *  - fire all STAGE1.spawns events whose time <= state.time and not yet fired (state.spawnIndex);
 *    supports count/interval (spawn count enemies spaced by interval seconds)
 *  - when state.time >= STAGE1.bossEnterTime and state.phase === 'playing':
 *    emit { type: 'bossWarn' } once, set state.phase = 'boss', call spawnBoss(state)
 *    (a short warning delay is fine as long as phase/state stay consistent)
 */
export function updateSpawning(state: GameState, dt: number): void {
  // TODO(W3)
}

/** Creates one enemy of the given kind (default stats), pushes to state.enemies. */
export function spawnEnemy(state: GameState, ev: SpawnEvent, x?: number, y?: number): Enemy {
  // TODO(W3)
  const enemy: Enemy = {
    id: state.nextId++,
    kind: ev.kind,
    x: x ?? ev.x,
    y: y ?? ev.y,
    vx: 0,
    vy: 0,
    hp: 1,
    maxHp: 1,
    radius: 12,
    score: 100,
    age: 0,
    timer: 0,
    phase: 0,
    fireTimer: 0,
    alive: true,
    targetX: ev.targetX ?? ev.x,
    targetY: ev.targetY ?? ev.y,
  }
  state.enemies.push(enemy)
  return enemy
}

/** Per-step enemy AI update for every kind: movement, firing, cleanup. */
export function updateEnemies(state: GameState, dt: number): void {
  // TODO(W3)
}

/**
 * Applies damage to a non-boss enemy.
 * - emits { type: 'hit', x: hitX, y: hitY }
 * - when hp <= 0: alive = false, add score, explosion event + sfx, and roll drops
 *   via spawnPickup(state, x, y, kind) from ./pickups
 */
export function damageEnemy(
  state: GameState,
  enemy: Enemy,
  damage: number,
  hitX: number,
  hitY: number,
): void {
  // TODO(W3)
}

/** Helper for enemy/boss bullet patterns. Pushes a bullet and returns it. */
export function spawnEnemyBullet(
  state: GameState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  texture: BulletTexture,
  radius: number,
  damage: number,
): Bullet {
  const bullet: Bullet = {
    id: state.nextId++,
    owner: 'enemy',
    x,
    y,
    vx,
    vy,
    radius,
    damage,
    texture,
    pierce: false,
    homing: false,
    age: 0,
    alive: true,
  }
  state.bullets.push(bullet)
  return bullet
}
