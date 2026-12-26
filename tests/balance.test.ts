import { describe, expect, it } from 'vitest'
import { STEP } from '../src/sim/constants'
import { resolveCollisions } from '../src/sim/collision'
import { createGame, stepGame, updateBullets } from '../src/sim/engine'
import { TOTAL_STAGES } from '../src/sim/stages'
import { updatePlayerWeapons } from '../src/sim/weapons'
import type { GameState, InputState, PickupKind, WeaponType } from '../src/sim/types'
import { emptyInput } from '../src/sim/types'

interface RunStats {
  seed: number
  outcome: 'clear' | 'gameOver' | 'timeout'
  totalTime: number
  bossSpawnTimes: number[]
  bossDeathTimes: number[]
  stagesCleared: number
  reachedPhase3: boolean
  finalScore: number
  lives: number
  bombs: number
  weapon: string
  weaponLevel: number
  maxWeaponLevelReached: number
  missileLevel: number
  pickups: Record<PickupKind, number>
  maxBullets: number
  maxStageBullets: number
  maxBossBullets: number
  bombsUsed: number
  hitsTaken: number
}

const CANDIDATES: Array<[number, number]> = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
]

/** Deterministic competent autopilot: stays low, tracks nearest target, dodges bullets, panic-bombs. */
function autopilotInput(state: GameState, allowBomb = true): InputState {
  const p = state.player
  const input: InputState = {
    up: false,
    down: false,
    left: false,
    right: false,
    fire: true,
    bomb: false,
  }
  if (!p.alive) return input

  // Home position in the lower area.
  const homeY = 680
  let targetX = 240

  // Nearest on-screen target (enemy or boss) to aim at.
  let bestD2 = Infinity
  let hasTarget = false
  for (const enemy of state.enemies) {
    if (!enemy.alive) continue
    // Ignore targets that are off-screen or already below the ship (bullets fly up).
    if (enemy.y > 660 || enemy.x < 0 || enemy.x > 480) continue
    const dx = enemy.x - p.x
    const dy = enemy.y - p.y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      bestD2 = d2
      targetX = enemy.x
      hasTarget = true
    }
  }
  if (state.boss && state.boss.alive) {
    const dx = state.boss.x - p.x
    const dy = state.boss.y - p.y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      bestD2 = d2
      targetX = state.boss.x
      hasTarget = true
    }
  }
  if (!hasTarget) targetX = 240

  // Nearby enemy bullets (current + three look-ahead positions) are the threats.
  const threats: Array<{
    x0: number
    y0: number
    x1: number
    y1: number
    x2: number
    y2: number
    x3: number
    y3: number
  }> = []
  let nearestBullet = Infinity
  for (const b of state.bullets) {
    if (!b.alive || b.owner !== 'enemy') continue
    const dx = p.x - b.x
    const dy = p.y - b.y
    const d2 = dx * dx + dy * dy
    if (d2 < nearestBullet) nearestBullet = d2
    if (d2 < 240 * 240) {
      threats.push({
        x0: b.x,
        y0: b.y,
        x1: b.x + b.vx * 0.1,
        y1: b.y + b.vy * 0.1,
        x2: b.x + b.vx * 0.22,
        y2: b.y + b.vy * 0.22,
        x3: b.x + b.vx * 0.35,
        y3: b.y + b.vy * 0.35,
      })
    }
  }

  // Choose the best of 9 movement directions by simulated next-step safety.
  const stepDist = 320 * STEP
  let bestScore = -Infinity
  let bestDx = 0
  let bestDy = 0
  for (const [cx, cy] of CANDIDATES) {
    let nx = p.x
    let ny = p.y
    if (cx !== 0 || cy !== 0) {
      const len = Math.hypot(cx, cy)
      nx = Math.max(16, Math.min(480 - 16, p.x + (cx / len) * stepDist))
      ny = Math.max(24, Math.min(800 - 24, p.y + (cy / len) * stepDist))
    }
    let danger = 0
    for (const t of threats) {
      const d0 = Math.hypot(nx - t.x0, ny - t.y0)
      const d1 = Math.hypot(nx - t.x1, ny - t.y1)
      const d2 = Math.hypot(nx - t.x2, ny - t.y2)
      const d3 = Math.hypot(nx - t.x3, ny - t.y3)
      const d = Math.min(d0, d1, d2, d3)
      if (d < 70) {
        const w = (70 - d) / 70
        danger += w * w * 100
      }
    }
    const align = Math.abs(nx - targetX)
    const depth = Math.abs(ny - homeY)
    // Avoid getting cornered at the playfield edges.
    const edge = Math.max(0, 54 - nx) + Math.max(0, nx - (480 - 54))
    const bottom = Math.max(0, ny - 740)
    const score =
      -danger - align * 0.02 - depth * 0.03 - edge * edge * 0.03 - bottom * bottom * 0.05
    if (score > bestScore) {
      bestScore = score
      bestDx = nx - p.x
      bestDy = ny - p.y
    }
  }

  if (bestDx > 0.5) input.right = true
  else if (bestDx < -0.5) input.left = true
  if (bestDy > 0.5) input.down = true
  else if (bestDy < -0.5) input.up = true

  // Emergency bomb when an enemy bullet is about to touch the ship.
  if (allowBomb && nearestBullet < 34 * 34 && p.bombs > 0) {
    input.bomb = true
  }

  return input
}

function assertFinite(value: unknown, path = 'state'): void {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) throw new Error(`non-finite number at ${path}: ${value}`)
    return
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) assertFinite(value[i], `${path}[${i}]`)
    return
  }
  if (value && typeof value === 'object') {
    for (const [key, child] of Object.entries(value)) {
      assertFinite(child, `${path}.${key}`)
    }
  }
}

function runAutopilot(seed: number, maxSeconds = 1200, allowBomb = true): RunStats {
  const state = createGame(seed)
  const pickups: Record<PickupKind, number> = {
    red: 0,
    blue: 0,
    missile: 0,
    bomb: 0,
    medal: 0,
  }
  const bossSpawnTimes: number[] = []
  const bossDeathTimes: number[] = []
  let stagesCleared = 0
  let reachedPhase3 = false
  let maxBullets = 0
  let maxStageBullets = 0
  let maxBossBullets = 0
  let hitsTaken = 0
  let maxWeaponLevelReached = state.player.weaponLevel

  const maxSteps = Math.ceil(maxSeconds / STEP)
  let steps = 0
  while (steps < maxSteps) {
    const phaseBefore: string = state.phase
    if (state.gameOver || phaseBefore === 'clear') break
    const input = autopilotInput(state, allowBomb)
    stepGame(state, input, STEP)
    steps++

    if (state.player.weaponLevel > maxWeaponLevelReached) {
      maxWeaponLevelReached = state.player.weaponLevel
    }

    // Consume events like the renderer does.
    for (const ev of state.events) {
      if (ev.type === 'powerup') pickups[ev.kind]++
      else if (ev.type === 'bossPhase' && ev.phase === 3) reachedPhase3 = true
      else if (ev.type === 'playerHit') hitsTaken++
      else if (ev.type === 'stageAdvance') stagesCleared++
      else if (ev.type === 'stageClear') bossDeathTimes.push(state.time)
    }
    state.events.length = 0

    const phaseNow: string = state.phase
    // New boss fight begins when phase flips from playing to boss.
    if (phaseBefore === 'playing' && phaseNow === 'boss' && state.boss) {
      bossSpawnTimes.push(state.time)
    }
    // Final stage boss death clears the whole run.
    if (phaseNow === 'clear') stagesCleared++
    if (phaseNow === 'boss') {
      if (state.bullets.length > maxBossBullets) maxBossBullets = state.bullets.length
    } else if (state.bullets.length > maxStageBullets) {
      maxStageBullets = state.bullets.length
    }
    if (state.bullets.length > maxBullets) maxBullets = state.bullets.length
    if (steps % 120 === 0) assertFinite(state)
  }

  assertFinite(state)
  const finalPhase: string = state.phase
  const outcome: RunStats['outcome'] =
    finalPhase === 'clear' ? 'clear' : state.gameOver ? 'gameOver' : 'timeout'
  return {
    seed,
    outcome,
    totalTime: state.time,
    bossSpawnTimes,
    bossDeathTimes,
    stagesCleared,
    reachedPhase3,
    finalScore: state.score,
    lives: state.lives,
    bombs: state.player.bombs,
    weapon: state.player.weapon,
    weaponLevel: state.player.weaponLevel,
    maxWeaponLevelReached,
    missileLevel: state.player.missileLevel,
    pickups,
    maxBullets,
    maxStageBullets,
    maxBossBullets,
    bombsUsed: state.bombsUsed,
    hitsTaken,
  }
}

function measureWeaponDamageOnBoss(
  weapon: WeaponType,
  level: number,
  seconds = 8,
): number {
  const state = createGame(1)
  state.phase = 'boss'
  state.player.x = 240
  state.player.y = 680
  state.player.weapon = weapon
  state.player.weaponLevel = level
  state.player.missileLevel = 0
  state.player.fireCooldown = 0
  state.player.missileCooldown = 0
  const initialHp = 1_000_000_000
  state.boss = {
    x: 240,
    y: 130,
    hp: initialHp,
    maxHp: initialHp,
    phase: 1,
    timer: 0,
    fireTimer: 0,
    age: 0,
    alive: true,
    radius: 56,
  }
  const input: InputState = { ...emptyInput(), fire: true }
  const steps = Math.round(seconds / STEP)
  for (let i = 0; i < steps; i++) {
    updatePlayerWeapons(state, input, STEP)
    updateBullets(state, STEP)
    resolveCollisions(state)
    state.bullets = state.bullets.filter((b) => b.alive)
    state.events.length = 0
  }
  return initialHp - state.boss.hp
}

describe('balance targets (autopilot)', () => {
  const SEEDS = [1, 2, 3, 4, 5, 424242]

  it('clears every seed within the target pace, progression and density bands', () => {
    for (const seed of SEEDS) {
      const stats = runAutopilot(seed)
      expect(stats.outcome, `seed ${seed} clear`).toBe('clear')
      expect(stats.bossSpawnTimes.length, `seed ${seed} boss spawns`).toBe(TOTAL_STAGES)
      expect(stats.bossSpawnTimes[0], `seed ${seed} stage 1 boss spawn`).toBeGreaterThanOrEqual(60)
      expect(stats.bossSpawnTimes[0], `seed ${seed} stage 1 boss spawn`).toBeLessThanOrEqual(75)
      expect(stats.bossDeathTimes.length, `seed ${seed} boss deaths`).toBe(TOTAL_STAGES)
      expect(stats.stagesCleared, `seed ${seed} stages cleared`).toBe(TOTAL_STAGES)
      expect(stats.totalTime, `seed ${seed} total time`).toBeGreaterThanOrEqual(500)
      expect(stats.totalTime, `seed ${seed} total time`).toBeLessThanOrEqual(1100)
      expect(stats.reachedPhase3, `seed ${seed} phase 3`).toBe(true)

      // Progression: red/blue carriers both collected, main weapon reached Lv2-3,
      // homing missiles upgraded (Lv2+).
      expect(stats.pickups.red, `seed ${seed} red pickups`).toBeGreaterThanOrEqual(2)
      expect(stats.pickups.blue, `seed ${seed} blue pickups`).toBeGreaterThanOrEqual(2)
      expect(stats.maxWeaponLevelReached, `seed ${seed} weapon level`).toBeGreaterThanOrEqual(2)
      expect(stats.missileLevel, `seed ${seed} missile level`).toBeGreaterThanOrEqual(2)

      // Difficulty: reserves stay in 0..2 (never gameOver) and the run is not passive.
      expect(stats.lives).toBeGreaterThanOrEqual(0)
      expect(stats.lives).toBeLessThanOrEqual(2)
      expect(stats.finalScore).toBeGreaterThan(100_000)

      // Perf/density sanity: bullet count on screen stays in a sane band.
      expect(stats.maxBullets).toBeLessThanOrEqual(350)
      expect(stats.maxBullets).toBeGreaterThanOrEqual(60)
    }
  }, 30_000)

  it('is not untouched across the seed set and tolerates a no-bomb boss kill', () => {
    const runs = SEEDS.map((seed) => runAutopilot(seed))
    expect(runs.some((r) => r.hitsTaken > 0), 'at least one seed takes a hit').toBe(true)
    expect(runs.some((r) => r.lives < 2), 'at least one seed loses a reserve ship').toBe(true)

    // Boss must be beatable without using any bombs by a competent bot.
    const noBomb = runAutopilot(3, 1200, false)
    expect(noBomb.outcome).toBe('clear')
    expect(noBomb.bombsUsed).toBe(0)
    expect(noBomb.reachedPhase3).toBe(true)
  }, 30_000)

  it('Vulcan L3 out-damages L1 and L2 against the boss (homing outer streams)', () => {
    const v1 = measureWeaponDamageOnBoss('vulcan', 1)
    const v2 = measureWeaponDamageOnBoss('vulcan', 2)
    const v3 = measureWeaponDamageOnBoss('vulcan', 3)
    expect(v1).toBeGreaterThan(0)
    expect(v2).toBeGreaterThan(v1)
    expect(v3).toBeGreaterThan(v2)
  })
})
