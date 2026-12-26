/**
 * Stage 1..6 bosses: entry, distinct per-stage attack patterns & movement, damage, death.
 * OWNER: W3 (enemies-stage).
 */
import { SCORE_BOSS, WORLD_W } from './constants'
import { angleTo, clamp } from './math'
import { rngNext } from './rng'
import { addScore } from './scoring'
import { spawnEnemyBullet } from './enemies'
import { STAGES } from './stages'
import type { BossState, GameState, StageTheme } from './types'

const BOSS_MAX_HP = 3600
const BOSS_START_Y = -90
const BOSS_ENTRY_Y = 130
const BOSS_ENTRY_DURATION = 2
const BOSS_STRAFE_AMPLITUDE = 80

export interface BossProfile {
  name: string
  subtitle: string
  radius: number
}

/** Unique identity & hitbox radius for each stage's boss. */
export const BOSS_PROFILES: Record<StageTheme, BossProfile> = {
  coast: { name: 'IRON MANTA', subtitle: 'COASTAL DREADNOUGHT', radius: 56 },
  sea: { name: 'AEGIS CARRIER', subtitle: 'ARMADA FLAGSHIP', radius: 58 },
  storm: { name: 'TEMPEST TWIN', subtitle: 'STORM INTERCEPTOR', radius: 56 },
  reef: { name: 'PRISM NAUTILUS', subtitle: 'BIOLUMINESCENT FORTRESS', radius: 58 },
  trench: { name: 'ABYSSAL MAGMA', subtitle: 'GEOTHERMAL LEVIATHAN', radius: 60 },
  nest: { name: 'OMEGA CITADEL', subtitle: 'MANTARAY OVERMIND', radius: 64 },
}

/** Creates the boss for the current stage at the top of the playfield. */
export function spawnBoss(state: GameState): void {
  const stage = STAGES[state.stageIndex]
  const theme = stage?.theme ?? 'coast'
  const profile = BOSS_PROFILES[theme]
  const maxHp = stage?.bossMaxHp ?? BOSS_MAX_HP
  state.boss = {
    x: WORLD_W / 2,
    y: BOSS_START_Y,
    hp: maxHp,
    maxHp,
    phase: 0,
    timer: 0,
    fireTimer: 0,
    age: 0,
    alive: true,
    radius: profile.radius,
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
 * Per-theme boss skill parameters. Keeps total bullet density within fair
 * arcade dodge bands while giving every stage boss distinct spread, wing
 * emitter geometry, spin cadence and strafe choreography.
 */
interface BossSkillMod {
  theme: StageTheme
  fireInterval: number
  speedMul: number
  fanCount: number
  fanSpread: number
  ringCount: number
  spinMul: number
  wingOffset: number
}

const THEME_BOSS_SKILLS: Record<StageTheme, BossSkillMod> = {
  coast: { theme: 'coast', fireInterval: 0.85, speedMul: 1, fanCount: 13, fanSpread: 104, ringCount: 24, spinMul: 1.0, wingOffset: 0 },
  sea: { theme: 'sea', fireInterval: 0.9, speedMul: 1, fanCount: 14, fanSpread: 112, ringCount: 24, spinMul: 1.08, wingOffset: 44 },
  storm: { theme: 'storm', fireInterval: 0.9, speedMul: 1, fanCount: 13, fanSpread: 122, ringCount: 24, spinMul: 1.15, wingOffset: 48 },
  reef: { theme: 'reef', fireInterval: 0.9, speedMul: 1, fanCount: 14, fanSpread: 114, ringCount: 24, spinMul: 1.12, wingOffset: 38 },
  trench: { theme: 'trench', fireInterval: 0.9, speedMul: 1, fanCount: 13, fanSpread: 118, ringCount: 24, spinMul: 1.18, wingOffset: 42 },
  nest: { theme: 'nest', fireInterval: 0.88, speedMul: 1, fanCount: 13, fanSpread: 128, ringCount: 26, spinMul: 1.2, wingOffset: 50 },
}

/** Per-theme boss strafing movement pattern (rate/amplitude/vertical weave). */
const THEME_BOSS_STRAFE: Record<StageTheme, { rateMul: number; ampMul: number; yAmp: number }> = {
  coast: { rateMul: 1.0, ampMul: 1.0, yAmp: 0 },
  sea: { rateMul: 1.08, ampMul: 1.05, yAmp: 8 },
  storm: { rateMul: 1.18, ampMul: 1.12, yAmp: 16 },
  reef: { rateMul: 1.14, ampMul: 1.08, yAmp: 14 },
  trench: { rateMul: 1.22, ampMul: 1.14, yAmp: 12 },
  nest: { rateMul: 1.28, ampMul: 1.18, yAmp: 18 },
}

function bossSkillMod(state: GameState): BossSkillMod {
  const theme = STAGES[state.stageIndex]?.theme ?? 'coast'
  return THEME_BOSS_SKILLS[theme]
}

function firePhaseOne(
  state: GameState,
  boss: BossState,
  muzzleX: number,
  muzzleY: number,
  base: number,
  mod: BossSkillMod,
): void {
  const count = mod.fanCount
  const spread = (mod.fanSpread * Math.PI) / 180
  const speed = 160 * mod.speedMul

  if (mod.theme === 'sea') {
    // AEGIS CARRIER: twin deck launch bays firing converging left/right fans
    const half = Math.floor(count / 2)
    for (const side of [-1, 1]) {
      const mx = boss.x + side * mod.wingOffset
      const my = boss.y + 18
      const aim = aimAngleAtPlayer(state, mx, my)
      for (let i = 0; i < half; i++) {
        const angle = aim - spread / 2 + (i * spread) / Math.max(1, half - 1)
        spawnEnemyBullet(state, mx, my, Math.cos(angle) * speed, Math.sin(angle) * speed, 'enemy-orb', 6, 1)
      }
    }
  } else if (mod.theme === 'storm') {
    // TEMPEST TWIN: sweeping wide orb fan + twin high-speed wing lightning lances
    for (let i = 0; i < count; i++) {
      const angle = base - spread / 2 + (i * spread) / (count - 1)
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(angle) * speed, Math.sin(angle) * speed, 'enemy-orb', 6, 1)
    }
    for (const side of [-1, 1]) {
      const mx = boss.x + side * mod.wingOffset
      const aim = aimAngleAtPlayer(state, mx, boss.y + 20)
      spawnEnemyBullet(state, mx, boss.y + 20, Math.cos(aim) * 265, Math.sin(aim) * 265, 'enemy-needle', 4, 1)
    }
  } else if (mod.theme === 'reef') {
    // PRISM NAUTILUS: staggered dual-speed petal fan (fast outer, slow inner)
    for (let i = 0; i < count; i++) {
      const angle = base - spread / 2 + (i * spread) / (count - 1)
      const s = i % 2 === 0 ? speed * 1.12 : speed * 0.86
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(angle) * s, Math.sin(angle) * s, 'enemy-orb', 6, 1)
    }
  } else if (mod.theme === 'trench') {
    // ABYSSAL MAGMA: wide molten fan + twin flank magma mortar orbs
    for (let i = 0; i < count; i++) {
      const angle = base - spread / 2 + (i * spread) / (count - 1)
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(angle) * speed, Math.sin(angle) * speed, 'enemy-orb', 6, 1)
    }
    for (const side of [-1, 1]) {
      const mx = boss.x + side * mod.wingOffset
      const aim = aimAngleAtPlayer(state, mx, boss.y + 24)
      spawnEnemyBullet(state, mx, boss.y + 24, Math.cos(aim) * 135, Math.sin(aim) * 135, 'enemy-big', 8, 1)
    }
  } else if (mod.theme === 'nest') {
    // OMEGA CITADEL: sweeping wide citadel array + twin aimed pylon needles
    const waveOffset = Math.sin(boss.timer * 2.4) * 0.14
    for (let i = 0; i < count; i++) {
      const angle = base + waveOffset - spread / 2 + (i * spread) / (count - 1)
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(angle) * speed, Math.sin(angle) * speed, 'enemy-orb', 6, 1)
    }
    for (const side of [-1, 1]) {
      const mx = boss.x + side * mod.wingOffset
      const aim = aimAngleAtPlayer(state, mx, boss.y + 26)
      spawnEnemyBullet(state, mx, boss.y + 26, Math.cos(aim) * 260, Math.sin(aim) * 260, 'enemy-needle', 4, 1)
    }
  } else {
    // IRON MANTA (Stage 1 baseline): classic wide aimed fan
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
  }
  bossVolleySfx(state, 0.65)
}

function firePhaseTwo(
  state: GameState,
  boss: BossState,
  muzzleX: number,
  muzzleY: number,
  base: number,
  mod: BossSkillMod,
): void {
  const needleSpeed = 290 * mod.speedMul
  const bigSpeed = 130 * mod.speedMul

  if (mod.theme === 'sea') {
    // AEGIS CARRIER: broadside heavy salvo from both decks + aimed center needle burst
    for (const side of [-1, 1]) {
      const mx = boss.x + side * mod.wingOffset
      for (const off of [-0.36, -0.12, 0.12]) {
        const a = Math.PI / 2 + side * 0.18 + off
        spawnEnemyBullet(state, mx, boss.y + 20, Math.cos(a) * bigSpeed, Math.sin(a) * bigSpeed, 'enemy-big', 9, 1)
      }
    }
    for (const offset of [-0.22, -0.07, 0.07, 0.22]) {
      const a = base + offset
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a) * needleSpeed, Math.sin(a) * needleSpeed, 'enemy-needle', 4, 1)
    }
  } else if (mod.theme === 'storm') {
    // TEMPEST TWIN: twin cross-firing lightning needle tridents + storm core heavy orbs
    for (const side of [-1, 1]) {
      const mx = boss.x + side * mod.wingOffset
      const aim = aimAngleAtPlayer(state, mx, boss.y + 18)
      for (const off of [-0.16, 0, 0.16]) {
        const a = aim + off
        spawnEnemyBullet(state, mx, boss.y + 18, Math.cos(a) * needleSpeed, Math.sin(a) * needleSpeed, 'enemy-needle', 4, 1)
      }
    }
    for (const offset of [-0.55, -0.33, -0.11, 0.11, 0.33, 0.55]) {
      const a = base + offset
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a) * bigSpeed, Math.sin(a) * bigSpeed, 'enemy-big', 9, 1)
    }
  } else if (mod.theme === 'reef') {
    // PRISM NAUTILUS: diamond heavy-orb prism arc + converging reef needles
    const sway = Math.sin(boss.timer * 2.2) * 0.22
    for (const offset of [-0.54, -0.36, -0.18, 0, 0.18, 0.36, 0.54]) {
      const a = Math.PI / 2 + sway + offset
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a) * bigSpeed, Math.sin(a) * bigSpeed, 'enemy-big', 9, 1)
    }
    for (const offset of [-0.28, -0.09, 0.09, 0.28]) {
      const a = base + offset
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a) * needleSpeed, Math.sin(a) * needleSpeed, 'enemy-needle', 4, 1)
    }
  } else if (mod.theme === 'trench') {
    // ABYSSAL MAGMA: seismic twin-speed magma curtain + sniper needles
    for (let i = 0; i < 6; i++) {
      const offset = -0.5 + i * 0.2
      const a = base + offset
      const s = i % 2 === 0 ? bigSpeed * 1.15 : bigSpeed * 0.88
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a) * s, Math.sin(a) * s, 'enemy-big', 9, 1)
    }
    for (const side of [-1, 1]) {
      const mx = boss.x + side * mod.wingOffset
      const aim = aimAngleAtPlayer(state, mx, boss.y + 22)
      for (const off of [-0.1, 0.1]) {
        const a = aim + off
        spawnEnemyBullet(state, mx, boss.y + 22, Math.cos(a) * needleSpeed, Math.sin(a) * needleSpeed, 'enemy-needle', 4, 1)
      }
    }
  } else if (mod.theme === 'nest') {
    // OMEGA CITADEL: interlocking heavy gates + 5-way needle fan
    for (const offset of [-0.6, -0.4, -0.2, 0, 0.2, 0.4, 0.6]) {
      const a = base + offset
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a) * bigSpeed, Math.sin(a) * bigSpeed, 'enemy-big', 9, 1)
    }
    for (const offset of [-0.32, -0.16, 0, 0.16, 0.32]) {
      const a = base + offset
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a) * needleSpeed, Math.sin(a) * needleSpeed, 'enemy-needle', 4, 1)
    }
  } else {
    // IRON MANTA (Stage 1): aimed 4-needle fan + 6 slow heavy orbs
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
  }
  bossVolleySfx(state, 0.7)
}

function firePhaseThree(
  state: GameState,
  boss: BossState,
  muzzleX: number,
  muzzleY: number,
  base: number,
  timer: number,
  mod: BossSkillMod,
): void {
  const ringCount = mod.ringCount
  const spin = timer * 0.95 * mod.spinMul
  const orbSpeed = 135 * mod.speedMul
  const needleSpeed = 290 * mod.speedMul

  if (mod.theme === 'sea' || mod.theme === 'storm') {
    // Dual counter-rotating wing turret rings + center aimed needle stream
    const halfRing = Math.floor(ringCount / 2)
    for (const side of [-1, 1]) {
      const mx = boss.x + side * (mod.wingOffset * 0.8)
      const my = boss.y + 18
      const dir = side
      for (let i = 0; i < halfRing; i++) {
        const angle = dir * spin + (i * Math.PI * 2) / halfRing
        spawnEnemyBullet(state, mx, my, Math.cos(angle) * orbSpeed, Math.sin(angle) * orbSpeed, 'enemy-orb', 6, 1)
      }
    }
  } else if (mod.theme === 'reef' || mod.theme === 'nest') {
    // Double-helix counter-spin rings with alternating radii speeds
    const half = Math.floor(ringCount / 2)
    for (let i = 0; i < half; i++) {
      const a1 = spin + (i * Math.PI * 2) / half
      const a2 = -spin * 0.85 + (i * Math.PI * 2) / half
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a1) * orbSpeed * 1.08, Math.sin(a1) * orbSpeed * 1.08, 'enemy-orb', 6, 1)
      spawnEnemyBullet(state, muzzleX, muzzleY, Math.cos(a2) * orbSpeed * 0.9, Math.sin(a2) * orbSpeed * 0.9, 'enemy-orb', 6, 1)
    }
  } else {
    // Coast / Trench: rotating radial ring (trench adds pulsed speed modulation)
    for (let i = 0; i < ringCount; i++) {
      const angle = spin + (i * Math.PI * 2) / ringCount
      const s = mod.theme === 'trench' ? orbSpeed * (i % 3 === 0 ? 1.15 : 0.95) : orbSpeed
      spawnEnemyBullet(
        state,
        muzzleX,
        muzzleY,
        Math.cos(angle) * s,
        Math.sin(angle) * s,
        'enemy-orb',
        6,
        1,
      )
    }
  }

  // Aimed needle fan keeps pressure on static corners
  const needles = mod.theme === 'nest' ? 5 : 4
  const spread = mod.theme === 'nest' ? 0.56 : 0.48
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

  const theme = STAGES[state.stageIndex]?.theme ?? 'coast'
  const strafe = THEME_BOSS_STRAFE[theme]
  const strafeRate = (boss.phase === 1 ? 0.75 : boss.phase === 2 ? 0.9 : 1.1) * strafe.rateMul
  const amplitude = BOSS_STRAFE_AMPLITUDE * strafe.ampMul
  boss.x = clamp(
    WORLD_W / 2 + Math.sin(boss.timer * strafeRate) * amplitude,
    120,
    360,
  )
  // Distinct vertical weave (smoothly weaves between BOSS_ENTRY_Y and BOSS_ENTRY_Y + yAmp
  // so the boss never climbs into the top HUD HP bar).
  const yWave =
    strafe.yAmp > 0 ? (0.5 - 0.5 * Math.cos(boss.timer * strafeRate * 2)) * strafe.yAmp : 0
  if (!Number.isFinite(boss.y)) boss.y = BOSS_ENTRY_Y
  else if (strafe.yAmp > 0) {
    const targetY = BOSS_ENTRY_Y + yWave
    boss.y += clamp(targetY - boss.y, -90 * dt, 90 * dt)
  }

  const muzzleX = boss.x
  const muzzleY = boss.y + boss.radius * 0.55
  const base = aimAngleAtPlayer(state, muzzleX, muzzleY)
  const mod = bossSkillMod(state)

  if (boss.phase === 1 && boss.fireTimer >= mod.fireInterval) {
    boss.fireTimer = 0
    firePhaseOne(state, boss, muzzleX, muzzleY, base, mod)
  } else if (boss.phase === 2 && boss.fireTimer >= mod.fireInterval) {
    boss.fireTimer = 0
    firePhaseTwo(state, boss, muzzleX, muzzleY, base, mod)
  } else if (boss.phase === 3 && boss.fireTimer >= mod.fireInterval) {
    firePhaseThree(state, boss, muzzleX, muzzleY, base, boss.timer, mod)
    boss.fireTimer = 0
  }
}

/**
 * Applies damage to state.boss.
 * - emits { type: 'hit', ... }
 * - on death: alive = false, explosion events, big sfx, add SCORE_BOSS score
 *   (phase transition / stage advance is handled by engine.ts)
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
    { dx: -32, dy: -14, scale: 1.9 },
    { dx: 34, dy: 10, scale: 2.1 },
    { dx: -16, dy: 26, scale: 1.6 },
    { dx: 20, dy: -28, scale: 1.8 },
    { dx: 0, dy: 16, scale: 2.2 },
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
