/**
 * Enemy spawning, AI, enemy bullets, enemy damage. OWNER: W3 (enemies-stage).
 */
import { WORLD_H, WORLD_W } from './constants'
import { angleTo, clamp } from './math'
import { spawnPickup } from './pickups'
import { rngNext } from './rng'
import { addScore } from './scoring'
import { STAGES } from './stages'
import { spawnBoss } from './boss'
import type {
  Bullet,
  BulletTexture,
  Enemy,
  GameState,
  PickupKind,
  SpawnEvent,
} from './types'

type EnemyKind = Enemy['kind']

interface EnemyStats {
  hp: number
  radius: number
  score: number
}

const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  fighter: { hp: 4, radius: 13, score: 100 },
  diver: { hp: 6, radius: 11, score: 150 },
  heli: { hp: 40, radius: 20, score: 500 },
  turret: { hp: 25, radius: 16, score: 300 },
  tank: { hp: 60, radius: 20, score: 800 },
}

const EXPLOSION_SCALE: Record<EnemyKind, number> = {
  fighter: 0.8,
  diver: 0.9,
  heli: 1.6,
  turret: 1.3,
  tank: 1.8,
}

const HELI_DROP_CYCLE: PickupKind[] = ['red', 'blue', 'missile', 'bomb']

/**
 * Explicit deterministic drop plan encoded in stage1.ts via per-spawn hp markers.
 * Unmarked helis use a deterministic per-GameState drop counter (red -> blue ->
 * missile -> bomb); unmarked tanks keep the RNG drop table. This keeps default
 * spawnEnemy + damageEnemy behavior backwards compatible.
 */
const HELI_DROP_BY_HP: Record<number, PickupKind> = {
  11: 'red',
  12: 'blue',
  13: 'missile',
  14: 'bomb',
}

/** Deterministic per-state powerup-carrier counter for unmarked helis. */
const heliDropCounters = new WeakMap<GameState, number>()
const TANK_DROP_BY_HP: Record<number, PickupKind> = {
  111: 'missile',
  112: 'bomb',
  113: 'medal',
}

/**
 * Stage timeline + boss trigger:
 *  - fire all STAGES[stageIndex].spawns events whose time <= state.stageTime
 *    and not yet fired (state.spawnIndex)
 *  - when state.stageTime >= current stage's bossEnterTime and state.phase ===
 *    'playing': emit { type: 'bossWarn' } once, set state.phase = 'boss',
 *    call spawnBoss(state) (boss HP comes from the current stage definition)
 */
export function updateSpawning(state: GameState, dt: number): void {
  void dt
  const stage = STAGES[state.stageIndex]
  while (
    state.spawnIndex < stage.spawns.length &&
    stage.spawns[state.spawnIndex].time <= state.stageTime
  ) {
    spawnEnemy(state, stage.spawns[state.spawnIndex])
    state.spawnIndex++
  }
  if (state.phase === 'playing' && state.stageTime >= stage.bossEnterTime) {
    state.events.push({ type: 'bossWarn' })
    state.phase = 'boss'
    spawnBoss(state)
  }
}

/** Creates one enemy of the given kind (default stats), pushes to state.enemies. */
export function spawnEnemy(state: GameState, ev: SpawnEvent, x?: number, y?: number): Enemy {
  const stats = ENEMY_STATS[ev.kind]
  const id = state.nextId++
  const maxHp = ev.hp ?? stats.hp
  const enemy: Enemy = {
    id,
    kind: ev.kind,
    x: x ?? ev.x,
    y: y ?? ev.y,
    vx: 0,
    vy: 0,
    hp: maxHp,
    maxHp,
    radius: stats.radius,
    score: stats.score,
    age: 0,
    timer: 0,
    phase: 0,
    // Small deterministic stagger so formations do not all fire on the same frame.
    fireTimer: 0.2 + (id % 4) * 0.1,
    alive: true,
    targetX: ev.targetX ?? ev.x,
    targetY: ev.targetY ?? ev.y,
  }
  state.enemies.push(enemy)
  return enemy
}

function isOnScreen(enemy: Enemy): boolean {
  return (
    enemy.x >= 0 &&
    enemy.x <= WORLD_W &&
    enemy.y >= 0 &&
    enemy.y <= WORLD_H
  )
}

function aimAngleAtPlayer(state: GameState, x: number, y: number): number {
  if (state.player.alive) {
    const a = angleTo(x, y, state.player.x, state.player.y)
    if (Number.isFinite(a)) return a
  }
  return Math.PI / 2
}

function emitEnemyShoot(state: GameState): void {
  state.events.push({ type: 'sfx', name: 'enemy_shoot' })
}

function shootAtPlayer(
  state: GameState,
  enemy: Enemy,
  speed: number,
  texture: BulletTexture,
  radius: number,
  damage: number,
  angleOffset = 0,
): void {
  const angle = aimAngleAtPlayer(state, enemy.x, enemy.y) + angleOffset
  spawnEnemyBullet(
    state,
    enemy.x,
    enemy.y,
    Math.cos(angle) * speed,
    Math.sin(angle) * speed,
    texture,
    radius,
    damage,
  )
}

function updateFighter(state: GameState, enemy: Enemy, dt: number): void {
  if (enemy.phase === 0) {
    // Descend to the formation waypoint.
    const dy = enemy.targetY - enemy.y
    const dx = enemy.targetX - enemy.x
    if (Math.abs(dy) > 0.5 && enemy.y < enemy.targetY) {
      enemy.y += Math.min(Math.abs(dy), 130 * dt)
    }
    if (Math.abs(dx) > 0.5) {
      enemy.x += Math.sign(dx) * Math.min(Math.abs(dx), 100 * dt)
    }
    if (enemy.y >= enemy.targetY - 0.5) {
      enemy.y = enemy.targetY
      if (Math.abs(dx) <= 1) enemy.x = enemy.targetX
      enemy.phase = 1
      enemy.timer = 0
    }
  } else {
    enemy.timer += dt
    enemy.x = clamp(
      enemy.targetX + Math.sin(enemy.age * 1.6 + enemy.id * 0.7) * 18,
      20,
      WORLD_W - 20,
    )
    enemy.y = enemy.targetY + Math.sin(enemy.age * 2.1 + enemy.id) * 4
  }

  enemy.fireTimer -= dt
  if (enemy.fireTimer <= 0 && isOnScreen(enemy)) {
    enemy.fireTimer = 0.85 + rngNext(state.rng) * 0.35
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 195
    for (const offset of [-0.24, 0, 0.24]) {
      const angle = base + offset
      spawnEnemyBullet(
        state,
        enemy.x,
        enemy.y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        'enemy-orb',
        5,
        1,
      )
    }
    if (rngNext(state.rng) < 0.25) emitEnemyShoot(state)
  }

  const lifetime = 11.8 + (enemy.id % 4) * 0.8
  if (
    enemy.age > lifetime ||
    enemy.y > WORLD_H + 60 ||
    enemy.y < -120 ||
    enemy.x < -80 ||
    enemy.x > WORLD_W + 80
  ) {
    enemy.alive = false
  }
}

function updateDiver(state: GameState, enemy: Enemy, dt: number): void {
  if (enemy.phase === 0) {
    enemy.phase = 1
    const side =
      enemy.x < WORLD_W / 2
        ? 1
        : enemy.x > WORLD_W / 2
          ? -1
          : enemy.id % 2 === 0
            ? 1
            : -1
    enemy.vx = side * 100
    enemy.vy = 200
  }

  const sway = Math.sin(enemy.age * 5 + enemy.id * 0.8) * 90
  enemy.x += (enemy.vx + sway) * dt
  enemy.vy = Math.min(320, enemy.vy + 18 * dt)
  enemy.y += enemy.vy * dt

  enemy.fireTimer -= dt
  if (enemy.fireTimer <= 0 && isOnScreen(enemy)) {
    enemy.fireTimer = 0.95 + rngNext(state.rng) * 0.4
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 245
    for (const offset of [-0.08, 0.08]) {
      const angle = base + offset
      spawnEnemyBullet(
        state,
        enemy.x,
        enemy.y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        'enemy-needle',
        4,
        1,
      )
    }
    if (rngNext(state.rng) < 0.25) emitEnemyShoot(state)
  }

  if (
    enemy.y > WORLD_H + 40 ||
    enemy.y < -120 ||
    enemy.x < -80 ||
    enemy.x > WORLD_W + 80
  ) {
    enemy.alive = false
  }
}

function updateHeli(state: GameState, enemy: Enemy, dt: number): void {
  if (enemy.phase === 0) {
    const dy = enemy.targetY - enemy.y
    const dx = enemy.targetX - enemy.x
    if (Math.abs(dy) > 0.5) {
      enemy.y += Math.sign(dy) * Math.min(Math.abs(dy), 80 * dt)
    }
    if (Math.abs(dx) > 0.5) {
      enemy.x += Math.sign(dx) * Math.min(Math.abs(dx), 70 * dt)
    }
    if (Math.abs(enemy.y - enemy.targetY) <= 0.5 && Math.abs(enemy.x - enemy.targetX) <= 0.5) {
      enemy.x = enemy.targetX
      enemy.y = enemy.targetY
      enemy.phase = 1
      enemy.timer = 0
    }
  } else if (enemy.phase === 1) {
    enemy.timer += dt
    enemy.x = clamp(
      enemy.targetX + Math.sin(enemy.age * 0.9 + enemy.id) * 45,
      30,
      WORLD_W - 30,
    )
    enemy.y = enemy.targetY + Math.sin(enemy.age * 1.8 + enemy.id * 0.5) * 5
    // Scripted powerup carriers stay on station until killed so their drop is
    // never lost by flying off the top; default helis still retire at 15s.
    const retireAge = HELI_DROP_BY_HP[enemy.maxHp] !== undefined ? 60 : 15
    if (enemy.age >= retireAge) enemy.phase = 2
  } else {
    // Retire by flying off the top of the screen.
    enemy.y -= 140 * dt
    enemy.x += (clamp(enemy.targetX, 30, WORLD_W - 30) - enemy.x) * Math.min(1, dt * 2)
    if (enemy.y < -80) {
      enemy.alive = false
      return
    }
  }

  enemy.fireTimer -= dt
  if (enemy.phase !== 2 && enemy.fireTimer <= 0 && isOnScreen(enemy)) {
    enemy.fireTimer = 1.05
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 185
    for (const offset of [-0.36, 0, 0.36]) {
      const angle = base + offset
      spawnEnemyBullet(
        state,
        enemy.x,
        enemy.y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        'enemy-orb',
        6,
        1,
      )
    }
    if (rngNext(state.rng) < 0.7) emitEnemyShoot(state)
  }
}

function updateTurret(state: GameState, enemy: Enemy, dt: number): void {
  if (enemy.phase === 0) {
    const dx = enemy.targetX - enemy.x
    const dy = enemy.targetY - enemy.y
    const dist = Math.hypot(dx, dy)
    if (dist <= 0.5) {
      enemy.x = enemy.targetX
      enemy.y = enemy.targetY
      enemy.phase = 1
    } else {
      const step = Math.min(dist, 80 * dt)
      enemy.x += (dx / dist) * step
      enemy.y += (dy / dist) * step
    }
  }

  if (enemy.phase >= 1) {
    enemy.fireTimer -= dt
    if (enemy.phase === 1 && enemy.fireTimer <= 0 && isOnScreen(enemy)) {
      // Burst of 3 needles: phases 4 -> 3 -> 2 -> 1 each fire one shot.
      enemy.phase = 4
      enemy.timer = 0
      enemy.fireTimer = 0.95
    } else if (enemy.phase > 1) {
      enemy.timer -= dt
      if (enemy.timer <= 0 && isOnScreen(enemy)) {
        shootAtPlayer(state, enemy, 265, 'enemy-needle', 4, 1)
        if (rngNext(state.rng) < 0.35) emitEnemyShoot(state)
        enemy.phase -= 1
        enemy.timer = 0.12
      }
    }
  }
}

function updateTank(state: GameState, enemy: Enemy, dt: number): void {
  if (enemy.phase === 0) {
    const dy = enemy.targetY - enemy.y
    const dx = enemy.targetX - enemy.x
    if (Math.abs(dy) > 0.5) {
      enemy.y += Math.sign(dy) * Math.min(Math.abs(dy), 60 * dt)
    }
    if (Math.abs(dx) > 0.5) {
      enemy.x += Math.sign(dx) * Math.min(Math.abs(dx), 50 * dt)
    }
    if (Math.abs(enemy.y - enemy.targetY) <= 0.5) {
      enemy.y = enemy.targetY
      enemy.phase = 1
      const dir =
        enemy.x < enemy.targetX
          ? 1
          : enemy.x > enemy.targetX
            ? -1
            : enemy.id % 2 === 0
              ? 1
              : -1
      enemy.vx = dir * 50
    }
  } else {
    if (enemy.vx === 0) enemy.vx = 50
    enemy.x += enemy.vx * dt
    const minX = enemy.radius + 10
    const maxX = WORLD_W - enemy.radius - 10
    if (enemy.x < minX) {
      enemy.x = minX
      enemy.vx = Math.abs(enemy.vx)
    } else if (enemy.x > maxX) {
      enemy.x = maxX
      enemy.vx = -Math.abs(enemy.vx)
    }
  }

  enemy.fireTimer -= dt
  if (enemy.fireTimer <= 0 && isOnScreen(enemy)) {
    enemy.fireTimer = 1.45
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 150
    for (const offset of [-0.32, -0.16, 0, 0.16, 0.32]) {
      const angle = base + offset
      spawnEnemyBullet(
        state,
        enemy.x,
        enemy.y,
        Math.cos(angle) * speed,
        Math.sin(angle) * speed,
        'enemy-big',
        8,
        1,
      )
    }
    if (rngNext(state.rng) < 0.75) emitEnemyShoot(state)
  }

  if (
    enemy.y > WORLD_H + 80 ||
    enemy.y < -140 ||
    enemy.x < -90 ||
    enemy.x > WORLD_W + 90
  ) {
    enemy.alive = false
  }
}

/** Per-step enemy AI update for every kind: movement, firing, cleanup. */
export function updateEnemies(state: GameState, dt: number): void {
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue
    enemy.age += dt
    switch (enemy.kind) {
      case 'fighter':
        updateFighter(state, enemy, dt)
        break
      case 'diver':
        updateDiver(state, enemy, dt)
        break
      case 'heli':
        updateHeli(state, enemy, dt)
        break
      case 'turret':
        updateTurret(state, enemy, dt)
        break
      case 'tank':
        updateTank(state, enemy, dt)
        break
    }
    // Generic safety net: anything that drifts far off the playfield is culled
    // silently (no score, no explosion).
    if (
      enemy.alive &&
      (enemy.y > WORLD_H + 80 ||
        enemy.y < -160 ||
        enemy.x < -100 ||
        enemy.x > WORLD_W + 100)
    ) {
      enemy.alive = false
    }
  }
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
  if (!enemy.alive) return

  enemy.hp = Math.max(0, enemy.hp - damage)
  state.events.push({ type: 'hit', x: hitX, y: hitY })

  if (enemy.hp > 0) return

  enemy.alive = false
  addScore(state, enemy.score)

  const big = enemy.kind === 'heli' || enemy.kind === 'tank'
  state.events.push({
    type: 'explosion',
    x: enemy.x,
    y: enemy.y,
    scale: EXPLOSION_SCALE[enemy.kind],
  })
  state.events.push({ type: 'sfx', name: big ? 'explosion_big' : 'explosion_small' })

  switch (enemy.kind) {
    case 'fighter':
      if (rngNext(state.rng) < 0.18) {
        spawnPickup(state, enemy.x, enemy.y, 'medal')
      }
      break
    case 'diver':
      if (rngNext(state.rng) < 0.2) {
        spawnPickup(state, enemy.x, enemy.y, 'medal')
      }
      break
    case 'heli': {
      const scripted = HELI_DROP_BY_HP[enemy.maxHp]
      if (scripted) {
        spawnPickup(state, enemy.x, enemy.y, scripted)
        break
      }
      const index = heliDropCounters.get(state) ?? 0
      heliDropCounters.set(state, index + 1)
      spawnPickup(state, enemy.x, enemy.y, HELI_DROP_CYCLE[index % HELI_DROP_CYCLE.length])
      break
    }
    case 'turret':
      if (rngNext(state.rng) < 0.25) {
        spawnPickup(state, enemy.x, enemy.y, 'medal')
      }
      break
    case 'tank': {
      const scripted = TANK_DROP_BY_HP[enemy.maxHp]
      if (scripted) {
        spawnPickup(state, enemy.x, enemy.y, scripted)
        break
      }
      const roll = rngNext(state.rng)
      const kind: PickupKind = roll < 0.5 ? 'missile' : roll < 0.75 ? 'bomb' : 'medal'
      spawnPickup(state, enemy.x, enemy.y, kind)
      break
    }
  }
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
