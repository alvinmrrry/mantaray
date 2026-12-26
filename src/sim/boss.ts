/**
 * Stage 1 boss: entry, multi-phase attack patterns, damage, death. OWNER: W3 (enemies-stage).
 */
import { SCORE_BOSS, WORLD_W } from './constants'
import { angleTo, clamp } from './math'
import { rngNext } from './rng'
import { addScore } from './scoring'
import { spawnEnemyBullet } from './enemies'
import { STAGES } from './stages'
import type { BossState, GameState, StageTheme } from './types'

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

/**
 * Per-theme boss skill modifiers. Bullet DENSITY stays at the stage-1
 * baseline (fan/ring counts, speeds, cadence) so the autopilot balance
 * holds; skills vary via fan spread, ring spin rate and strafe movement.
 */
interface BossSkillMod {
  /** seconds between successive volleys (baseline 0.85) */
  fireInterval: number
  /** multiplier applied to every bullet speed */
  speedMul: number
  /** bullet count of the phase-1 aimed fan */
  fanCount: number
  /** fan spread in degrees (phase 1) */
  fanSpread: number
  /** extra heavy-orb pairs added to the phase-2 fan */
  extraHeavyOrbs: number
  /** bullet count of the phase-3 radial ring */
  ringCount: number
  /** multiplier for the phase-3 ring spin rate */
  spinMul: number
}

const THEME_BOSS_SKILLS: Record<StageTheme, BossSkillMod> = {
  coast: { fireInterval: 0.85, speedMul: 1, fanCount: 13, fanSpread: 104, extraHeavyOrbs: 0, ringCount: 26, spinMul: 1 },
  sea: { fireInterval: 0.85, speedMul: 1, fanCount: 13, fanSpread: 112, extraHeavyOrbs: 0, ringCount: 26, spinMul: 1.05 },
  storm: { fireInterval: 0.85, speedMul: 1, fanCount: 13, fanSpread: 120, extraHeavyOrbs: 0, ringCount: 26, spinMul: 1.1 },
  reef: { fireInterval: 0.85, speedMul: 1, fanCount: 13, fanSpread: 108, extraHeavyOrbs: 0, ringCount: 27, spinMul: 1.05 },
  trench: { fireInterval: 0.85, speedMul: 1, fanCount: 13, fanSpread: 116, extraHeavyOrbs: 0, ringCount: 26, spinMul: 1.15 },
  nest: { fireInterval: 0.85, speedMul: 1, fanCount: 13, fanSpread: 124, extraHeavyOrbs: 0, ringCount: 27, spinMul: 1.1 },
}

/** Per-theme boss strafing movement pattern (rate/amplitude multipliers). */
const THEME_BOSS_STRAFE: Record<StageTheme, { rateMul: number; ampMul: number }> = {
  coast: { rateMul: 1, ampMul: 1 },
  sea: { rateMul: 1.1, ampMul: 1 },
  storm: { rateMul: 1.15, ampMul: 1.1 },
  reef: { rateMul: 1.2, ampMul: 1.05 },
  trench: { rateMul: 1.25, ampMul: 1.1 },
  nest: { rateMul: 1.3, ampMul: 1.15 },
}

/** Reads the skill modifier set for the current stage's theme. */
function bossSkillMod(state: GameState): BossSkillMod {
  const theme = STAGES[state.stageIndex].theme ?? 'coast'
  return THEME_BOSS_SKILLS[theme]
}

function firePhaseOne(state: GameState, muzzleX: number, muzzleY: number, base: number, mod: BossSkillMod): void {
  // Wide aimed fan spanning ±fanSpread/2 degrees.
  const count = mod.fanCount
  const spread = (mod.fanSpread * Math.PI) / 180
  const speed = 160 * mod.speedMul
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

function firePhaseTwo(state: GameState, muzzleX: number, muzzleY: number, base: number, mod: BossSkillMod): void {
  // Aimed 4-needle fan plus slow heavy orbs (plus theme extra pairs).
  const needleSpeed = 290 * mod.speedMul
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
  const bigSpeed = 130 * mod.speedMul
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
  // Theme-specific extra heavy-orb pairs (wider sweep).
  for (let i = 0; i < mod.extraHeavyOrbs; i++) {
    const extra = 0.7 + 0.2 * i
    for (const offset of [-extra, extra]) {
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
  }
  bossVolleySfx(state, 0.7)
}

function firePhaseThree(
  state: GameState,
  muzzleX: number,
  muzzleY: number,
  base: number,
  timer: number,
  mod: BossSkillMod,
): void {
  // Rotating radial ring plus a narrow aimed needle fan.
  const ringCount = mod.ringCount
  const spin = timer * 0.95 * mod.spinMul
  const orbSpeed = 135 * mod.speedMul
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
  const needleSpeed = 290 * mod.speedMul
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
  // Movement pattern varies per stage theme (rate/amplitude multipliers).
  const strafe = THEME_BOSS_STRAFE[STAGES[state.stageIndex].theme ?? 'coast']
  const strafeRate = (boss.phase === 1 ? 0.75 : boss.phase === 2 ? 0.9 : 1.1) * strafe.rateMul
  const amplitude = BOSS_STRAFE_AMPLITUDE * strafe.ampMul
  boss.x = clamp(
    WORLD_W / 2 + Math.sin(boss.timer * strafeRate) * amplitude,
    WORLD_W / 2 - amplitude,
    WORLD_W / 2 + amplitude,
  )
  if (!Number.isFinite(boss.y)) boss.y = BOSS_ENTRY_Y

  const muzzleX = boss.x
  const muzzleY = boss.y + boss.radius * 0.6
  const base = aimAngleAtPlayer(state, muzzleX, muzzleY)

  const mod = bossSkillMod(state)

  if (boss.phase === 1 && boss.fireTimer >= mod.fireInterval) {
    boss.fireTimer = 0
    firePhaseOne(state, muzzleX, muzzleY, base, mod)
  } else if (boss.phase === 2 && boss.fireTimer >= mod.fireInterval) {
    boss.fireTimer = 0
    firePhaseTwo(state, muzzleX, muzzleY, base, mod)
  } else if (boss.phase === 3 && boss.fireTimer >= mod.fireInterval) {
    firePhaseThree(state, muzzleX, muzzleY, base, boss.timer, mod)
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
