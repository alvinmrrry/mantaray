/**
 * Stage 1 boss: entry, multi-phase attack patterns, damage, death. OWNER: W3 (enemies-stage).
 */
import { SCORE_BOSS, WORLD_W } from './constants'
import { angleTo, clamp } from './math'
import { rngNext } from './rng'
import { addScore } from './scoring'
import { spawnEnemyBullet } from './enemies'
import { STAGES } from './stages'
import type { BossState, GameState } from './types'

const BOSS_MAX_HP = 3600
const BOSS_RADIUS = 56
const BOSS_START_Y = -90
const BOSS_ENTRY_Y = 130
const BOSS_ENTRY_DURATION = 2
const BOSS_STRAFE_AMPLITUDE = 80

/** Creates the boss at the top of the playfield and stores it in state.boss. */
export function spawnBoss(state: GameState): void {
  const maxHp = STAGES[state.stageIndex].bossMaxHp ?? BOSS_MAX_HP
  state.boss = {
    x: WORLD_W / 2,
    y: BOSS_START_Y,
    hp: maxHp,
    maxHp: maxHp,
    phase: 0,
    timer: 0,
    fireTimer: 0,
    age: 0,
    alive: true,
    radius: BOSS_RADIUS,
  }
}

function desiredAttackPhase(boss: BossState): number {
  const ratio = boss.maxHp > 0 ? boss.hp / boss.maxHp : 0
  if (ratio > 0.66) return 1
  if (ratio > 0.33) return 2
  return 3
}

/**
 * Moves the boss to the HP-appropriate attack phase and emits the transition
 * events exactly once per change. No-op during entry (phase 0).
 */
function syncBossPhase(state: GameState, boss: BossState): void {
  if (boss.phase < 1) return
  const next = desiredAttackPhase(boss)
  if (next === boss.phase) return
  boss.phase = next
  boss.timer = 0
  boss.fireTimer = 0
  state.events.push({ type: 'bossPhase', phase: next })
  state.events.push({ type: 'sfx', name: 'boss_warn' })
}

function aimAngleAtPlayer(state: GameState, x: number, y: number): number {
  if (state.player.alive) {
    const a = angleTo(x, y, state.player.x, state.player.y)
    if (Number.isFinite(a)) return a
  }
  return Math.PI / 2
}

function bossVolleySfx(state: GameState, probability: number): void {
  if (rngNext(state.rng) < probability) {
    state.events.push({ type: 'sfx', name: 'enemy_shoot' })
  }
}

function firePhaseOne(state: GameState, muzzleX: number, muzzleY: number, base: number): void {
  // Wide 13-bullet fan spanning ±52 degrees.
  const count = 13
  const spread = (104 * Math.PI) / 180
  const speed = 160
  for (let i = 0; i < count; i++) {
    const angle = base - spread / 2 + (i * spread) / (count - 1)
    spawnEnemyBullet(
      state,
      muzzleX,
      muzzleY,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed,
      'enemy-orb',
      6,
      1,
    )
  }
  bossVolleySfx(state, 0.65)
}

function firePhaseTwo(state: GameState, muzzleX: number, muzzleY: number, base: number): void {
  // Aimed 4-needle fan plus six slow heavy orbs.
  const needleSpeed = 290
  for (const offset of [-0.24, -0.08, 0.08, 0.24]) {
    const angle = base + offset
    spawnEnemyBullet(
      state,
      muzzleX,
      muzzleY,
      Math.cos(angle) * needleSpeed,
      Math.sin(angle) * needleSpeed,
      'enemy-needle',
      4,
      1,
    )
  }
  const bigSpeed = 130
  for (const offset of [-0.5, -0.3, -0.1, 0.1, 0.3, 0.5]) {
    const angle = base + offset
    spawnEnemyBullet(
      state,
      muzzleX,
      muzzleY,
      Math.cos(angle) * bigSpeed,
      Math.sin(angle) * bigSpeed,
      'enemy-big',
      9,
      1,
    )
  }
  bossVolleySfx(state, 0.7)
}

function firePhaseThree(
  state: GameState,
  muzzleX: number,
  muzzleY: number,
  base: number,
  timer: number,
): void {
  // Rotating 26-bullet radial ring plus a narrow aimed needle fan.
  const ringCount = 26
  const spin = timer * 0.95
  const orbSpeed = 135
  for (let i = 0; i < ringCount; i++) {
    const angle = spin + (i * Math.PI * 2) / ringCount
    spawnEnemyBullet(
      state,
      muzzleX,
      muzzleY,
      Math.cos(angle) * orbSpeed,
      Math.sin(angle) * orbSpeed,
      'enemy-orb',
      6,
      1,
    )
  }
  const needleSpeed = 290
  const needles = 4
  const spread = 0.48
  for (let i = 0; i < needles; i++) {
    const angle = base - spread / 2 + (i * spread) / (needles - 1)
    spawnEnemyBullet(
      state,
      muzzleX,
      muzzleY,
      Math.cos(angle) * needleSpeed,
      Math.sin(angle) * needleSpeed,
      'enemy-needle',
      4,
      1,
    )
  }
  bossVolleySfx(state, 0.75)
}

/** Per-step boss update: entry movement, phase transitions (emit bossPhase), bullet patterns. */
export function updateBoss(state: GameState, dt: number): void {
  const boss = state.boss
  if (!boss || !boss.alive) return

  boss.age += dt
  boss.timer += dt
  boss.fireTimer += dt

  if (boss.phase === 0) {
    const t = clamp(boss.age / BOSS_ENTRY_DURATION, 0, 1)
    const eased = 1 - Math.pow(1 - t, 3)
    boss.x = WORLD_W / 2
    boss.y = BOSS_START_Y + (BOSS_ENTRY_Y - BOSS_START_Y) * eased
    if (t >= 1) {
      boss.y = BOSS_ENTRY_Y
      boss.phase = 1
      boss.timer = 0
      boss.fireTimer = 0
      state.events.push({ type: 'bossPhase', phase: 1 })
      state.events.push({ type: 'sfx', name: 'boss_warn' })
    }
    return
  }

  syncBossPhase(state, boss)

  // Slow side-to-side strafing within x = 160..320 (inside the 120..360 window).
  const strafeRate = boss.phase === 1 ? 0.75 : boss.phase === 2 ? 0.9 : 1.1
  boss.x = clamp(
    WORLD_W / 2 + Math.sin(boss.timer * strafeRate) * BOSS_STRAFE_AMPLITUDE,
    WORLD_W / 2 - BOSS_STRAFE_AMPLITUDE,
    WORLD_W / 2 + BOSS_STRAFE_AMPLITUDE,
  )
  if (!Number.isFinite(boss.y)) boss.y = BOSS_ENTRY_Y

  const muzzleX = boss.x
  const muzzleY = boss.y + boss.radius * 0.6
  const base = aimAngleAtPlayer(state, muzzleX, muzzleY)

  if (boss.phase === 1 && boss.fireTimer >= 0.85) {
    boss.fireTimer = 0
    firePhaseOne(state, muzzleX, muzzleY, base)
  } else if (boss.phase === 2 && boss.fireTimer >= 0.85) {
    boss.fireTimer = 0
    firePhaseTwo(state, muzzleX, muzzleY, base)
  } else if (boss.phase === 3 && boss.fireTimer >= 0.85) {
    firePhaseThree(state, muzzleX, muzzleY, base, boss.timer)
    boss.fireTimer = 0
  }
}

/**
 * Applies damage to state.boss.
 * - emits { type: 'hit', ... }
 * - on death: alive = false, explosion events, big sfx, add SCORE_BOSS score
 *   (phase transition to 'clear' is handled by engine.ts)
 */
export function damageBoss(
  state: GameState,
  boss: BossState,
  damage: number,
  hitX: number,
  hitY: number,
): void {
  // Boss is invulnerable during its entry (phase 0) so phase transitions cannot
  // be skipped or emitted twice before the fight properly starts.
  if (!boss.alive || boss.phase === 0) return

  boss.hp = Math.max(0, boss.hp - damage)
  state.events.push({ type: 'hit', x: hitX, y: hitY })

  if (boss.hp > 0) {
    syncBossPhase(state, boss)
    return
  }

  boss.alive = false
  const blasts = [
    { dx: 0, dy: 0, scale: 2.5 },
    { dx: -28, dy: -12, scale: 1.9 },
    { dx: 30, dy: 8, scale: 2.1 },
    { dx: -14, dy: 24, scale: 1.6 },
    { dx: 18, dy: -26, scale: 1.8 },
  ]
  for (const blast of blasts) {
    state.events.push({
      type: 'explosion',
      x: boss.x + blast.dx,
      y: boss.y + blast.dy,
      scale: blast.scale,
    })
  }
  state.events.push({ type: 'sfx', name: 'explosion_big' })
  state.events.push({ type: 'shake', intensity: 0.02 })
  addScore(state, SCORE_BOSS)
}
