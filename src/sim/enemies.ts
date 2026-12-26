/**
 * Enemy spawning, AI, per-stage theme evolution, enemy bullets, enemy damage.
 * OWNER: W3 (enemies-stage).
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
  StageTheme,
} from './types'

type EnemyKind = Enemy['kind']

/**
 * Per-theme enemy behavior modifiers: fire cadence multiplier, movement speed
 * multiplier, sway amplitude, and pattern variant. Stage 1 ('coast') keeps the
 * baseline; Stages 2-6 escalate with distinct firing & movement patterns.
 */
interface EnemyThemeMod {
  theme: StageTheme
  fireMul: number
  speedMul: number
  swayMul: number
  turretBurst: number
}

const THEME_ENEMY_MODIFIERS: Record<StageTheme, EnemyThemeMod> = {
  coast: { theme: 'coast', fireMul: 1.0, speedMul: 1.0, swayMul: 1.0, turretBurst: 3 },
  sea: { theme: 'sea', fireMul: 0.98, speedMul: 1.06, swayMul: 1.25, turretBurst: 3 },
  storm: { theme: 'storm', fireMul: 0.96, speedMul: 1.12, swayMul: 1.4, turretBurst: 4 },
  reef: { theme: 'reef', fireMul: 0.96, speedMul: 1.08, swayMul: 1.3, turretBurst: 3 },
  trench: { theme: 'trench', fireMul: 0.94, speedMul: 1.12, swayMul: 1.2, turretBurst: 4 },
  nest: { theme: 'nest', fireMul: 0.92, speedMul: 1.15, swayMul: 1.35, turretBurst: 4 },
}

/** Reads the behavior modifier set for the current stage's theme. */
function enemyThemeMod(state: GameState): EnemyThemeMod {
  const theme = STAGES[state.stageIndex]?.theme ?? 'coast'
  return THEME_ENEMY_MODIFIERS[theme]
}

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
 * Explicit deterministic drop plan encoded in stage1.ts / stages.ts via per-spawn
 * hp markers. Unmarked helis use a deterministic per-GameState drop counter
 * (red -> blue -> missile -> bomb); unmarked tanks keep the RNG drop table.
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
 *    call spawnBoss(state)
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

function updateFighter(state: GameState, enemy: Enemy, dt: number, mod: EnemyThemeMod): void {
  if (enemy.phase === 0) {
    // Descend to the formation waypoint.
    const dy = enemy.targetY - enemy.y
    const dx = enemy.targetX - enemy.x
    const entrySpeedY = 130 * mod.speedMul
    const entrySpeedX = 100 * mod.speedMul
    if (Math.abs(dy) > 0.5 && enemy.y < enemy.targetY) {
      enemy.y += Math.min(Math.abs(dy), entrySpeedY * dt)
    }
    if (Math.abs(dx) > 0.5) {
      enemy.x += Math.sign(dx) * Math.min(Math.abs(dx), entrySpeedX * dt)
    }
    if (enemy.y >= enemy.targetY - 0.5) {
      enemy.y = enemy.targetY
      if (Math.abs(dx) <= 1) enemy.x = enemy.targetX
      enemy.phase = 1
      enemy.timer = 0
    }
  } else {
    enemy.timer += dt
    const swayAmp = 18 * mod.swayMul
    const swayFreq = 1.6 * mod.speedMul
    enemy.x = clamp(
      enemy.targetX + Math.sin(enemy.age * swayFreq + enemy.id * 0.7) * swayAmp,
      20,
      WORLD_W - 20,
    )
    // Storm & nest fighters weave vertically with more presence.
    const bobAmp = mod.theme === 'storm' || mod.theme === 'nest' ? 10 : 4
    enemy.y = enemy.targetY + Math.sin(enemy.age * 2.1 + enemy.id) * bobAmp
  }

  enemy.fireTimer -= dt
  if (enemy.fireTimer <= 0 && isOnScreen(enemy)) {
    enemy.fireTimer = (0.85 + rngNext(state.rng) * 0.35) * mod.fireMul
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 195
    if (mod.theme === 'storm') {
      // Storm interceptors: fast twin angled needles + center orb
      spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(base) * speed, Math.sin(base) * speed, 'enemy-orb', 5, 1)
      for (const offset of [-0.28, 0.28]) {
        const a = base + offset
        spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(a) * 235, Math.sin(a) * 235, 'enemy-needle', 4, 1)
      }
    } else if (mod.theme === 'reef') {
      // Reef fighters: alternating wide crescent / focused volley
      const wide = Math.floor(enemy.age * 2) % 2 === 0
      const offsets = wide ? [-0.36, -0.12, 0.12, 0.36] : [-0.18, 0, 0.18]
      for (const offset of offsets) {
        const a = base + offset
        spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(a) * speed, Math.sin(a) * speed, 'enemy-orb', 5, 1)
      }
    } else if (mod.theme === 'nest') {
      // Citadel elite fighters: crisp 4-way fan
      for (const offset of [-0.3, -0.1, 0.1, 0.3]) {
        const a = base + offset
        spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(a) * 205, Math.sin(a) * 205, 'enemy-orb', 5, 1)
      }
    } else {
      // Coast / Sea / Trench: aimed 3-way spread (trench slightly wider & sharper)
      const spread = mod.theme === 'trench' ? 0.3 : mod.theme === 'sea' ? 0.27 : 0.24
      for (const offset of [-spread, 0, spread]) {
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

function updateDiver(state: GameState, enemy: Enemy, dt: number, mod: EnemyThemeMod): void {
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
    enemy.vx = side * 100 * mod.speedMul
    enemy.vy = 200 * mod.speedMul
  }

  const sway = Math.sin(enemy.age * 5 * mod.speedMul + enemy.id * 0.8) * 90 * mod.swayMul
  enemy.x += (enemy.vx + sway) * dt
  enemy.vy = Math.min(340, enemy.vy + 18 * mod.speedMul * dt)
  enemy.y += enemy.vy * dt

  enemy.fireTimer -= dt
  if (enemy.fireTimer <= 0 && isOnScreen(enemy)) {
    enemy.fireTimer = (0.95 + rngNext(state.rng) * 0.4) * mod.fireMul
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 245
    const offsets =
      mod.theme === 'storm' || mod.theme === 'trench' || mod.theme === 'nest'
        ? [-0.15, 0, 0.15]
        : [-0.08, 0.08]
    for (const offset of offsets) {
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

function updateHeli(state: GameState, enemy: Enemy, dt: number, mod: EnemyThemeMod): void {
  if (enemy.phase === 0) {
    const dy = enemy.targetY - enemy.y
    const dx = enemy.targetX - enemy.x
    if (Math.abs(dy) > 0.5) {
      enemy.y += Math.sign(dy) * Math.min(Math.abs(dy), 85 * mod.speedMul * dt)
    }
    if (Math.abs(dx) > 0.5) {
      enemy.x += Math.sign(dx) * Math.min(Math.abs(dx), 75 * mod.speedMul * dt)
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
      enemy.targetX + Math.sin(enemy.age * 0.9 * mod.speedMul + enemy.id) * 45 * mod.swayMul,
      30,
      WORLD_W - 30,
    )
    enemy.y = enemy.targetY + Math.sin(enemy.age * 1.8 + enemy.id * 0.5) * 6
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
    enemy.fireTimer = 1.05 * mod.fireMul
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 185
    if (mod.theme === 'sea') {
      // Naval assault gunship: 4-way naval broadside
      for (const offset of [-0.42, -0.14, 0.14, 0.42]) {
        const angle = base + offset
        spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(angle) * speed, Math.sin(angle) * speed, 'enemy-orb', 6, 1)
      }
    } else if (mod.theme === 'reef' || mod.theme === 'nest') {
      // Reef / Citadel heavy drone: pulsing radial mini-ring (5 or 6 orbs)
      const count = mod.theme === 'nest' ? 6 : 5
      const spin = enemy.age * 0.7
      for (let i = 0; i < count; i++) {
        const angle = spin + (i * Math.PI * 2) / count
        spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(angle) * 165, Math.sin(angle) * 165, 'enemy-orb', 6, 1)
      }
    } else if (mod.theme === 'trench') {
      // Trench gunship: aimed 3-way orb + center fast needle
      for (const offset of [-0.36, 0, 0.36]) {
        const angle = base + offset
        spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(angle) * speed, Math.sin(angle) * speed, 'enemy-orb', 6, 1)
      }
      spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(base) * 250, Math.sin(base) * 250, 'enemy-needle', 4, 1)
    } else {
      // Coast / Storm: 3-way aimed spread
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
    }
    if (rngNext(state.rng) < 0.7) emitEnemyShoot(state)
  }
}

function updateTurret(state: GameState, enemy: Enemy, dt: number, mod: EnemyThemeMod): void {
  if (enemy.phase === 0) {
    const dx = enemy.targetX - enemy.x
    const dy = enemy.targetY - enemy.y
    const dist = Math.hypot(dx, dy)
    if (dist <= 0.5) {
      enemy.x = enemy.targetX
      enemy.y = enemy.targetY
      enemy.phase = 1
    } else {
      const step = Math.min(dist, 95 * mod.speedMul * dt)
      enemy.x += (dx / dist) * step
      enemy.y += (dy / dist) * step
    }
  }

  if (enemy.phase >= 1) {
    enemy.fireTimer -= dt
    if (enemy.phase === 1 && enemy.fireTimer <= 0 && isOnScreen(enemy)) {
      // Burst of `turretBurst` needles: phases (burst+1) -> ... -> 2 -> 1 each fire one shot.
      enemy.phase = mod.turretBurst + 1
      enemy.timer = 0
      enemy.fireTimer = 0.95 * mod.fireMul
    } else if (enemy.phase > 1) {
      enemy.timer -= dt
      if (enemy.timer <= 0 && isOnScreen(enemy)) {
        const offset =
          mod.theme === 'reef' || mod.theme === 'nest'
            ? (enemy.phase % 2 === 0 ? -0.07 : 0.07)
            : 0
        shootAtPlayer(state, enemy, 265, 'enemy-needle', 4, 1, offset)
        if (rngNext(state.rng) < 0.35) emitEnemyShoot(state)
        enemy.phase -= 1
        enemy.timer = 0.11
      }
    }
  }
}

function updateTank(state: GameState, enemy: Enemy, dt: number, mod: EnemyThemeMod): void {
  if (enemy.phase === 0) {
    const dy = enemy.targetY - enemy.y
    const dx = enemy.targetX - enemy.x
    if (Math.abs(dy) > 0.5) {
      enemy.y += Math.sign(dy) * Math.min(Math.abs(dy), 85 * mod.speedMul * dt)
    }
    if (Math.abs(dx) > 0.5) {
      enemy.x += Math.sign(dx) * Math.min(Math.abs(dx), 60 * mod.speedMul * dt)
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
      enemy.vx = dir * 52 * mod.speedMul
    }
  } else {
    if (enemy.vx === 0) enemy.vx = 52 * mod.speedMul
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
    enemy.fireTimer = 1.45 * mod.fireMul
    const base = aimAngleAtPlayer(state, enemy.x, enemy.y)
    const speed = 150
    const spread =
      mod.theme === 'trench' || mod.theme === 'nest'
        ? [-0.42, -0.21, 0, 0.21, 0.42]
        : [-0.32, -0.16, 0, 0.16, 0.32]
    for (const offset of spread) {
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
    if (mod.theme === 'nest') {
      // Citadel siege tank adds a fast center sniper needle
      spawnEnemyBullet(state, enemy.x, enemy.y, Math.cos(base) * 245, Math.sin(base) * 245, 'enemy-needle', 4, 1)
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
  const mod = enemyThemeMod(state)
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue
    enemy.age += dt
    switch (enemy.kind) {
      case 'fighter':
        updateFighter(state, enemy, dt, mod)
        break
      case 'diver':
        updateDiver(state, enemy, dt, mod)
        break
      case 'heli':
        updateHeli(state, enemy, dt, mod)
        break
      case 'turret':
        updateTurret(state, enemy, dt, mod)
        break
      case 'tank':
        updateTank(state, enemy, dt, mod)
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
