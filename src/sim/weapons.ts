/**
 * Weapon patterns, firing, bombs. OWNER: W2 (player-weapons).
 */
import {
  MAX_MISSILE_LEVEL,
  MAX_WEAPON_LEVEL,
  PLAYER_INVULN_ON_BOMB,
  WORLD_H,
  WORLD_W,
} from './constants'
import { damageBoss } from './boss'
import { damageEnemy } from './enemies'
import type { Bullet, GameState, InputState, ShotSpec } from './types'

/** Main gun cadence in seconds. */
const VULCAN_CADENCE = 0.11
const LASER_CADENCE = 0.13
/** Secondary missile cadence in seconds. */
const MISSILE_CADENCE = 0.45

/** Bullets spawn this far above the player's center. */
const MUZZLE_OFFSET_Y = 14

function clampWeaponLevel(level: number): number {
  const n = Math.round(level)
  return Math.max(1, Math.min(MAX_WEAPON_LEVEL, n))
}

function clampMissileLevel(level: number): number {
  const n = Math.round(level)
  return Math.max(0, Math.min(MAX_MISSILE_LEVEL, n))
}

/** Upward-spreading red shot pattern for weapon level 1..3. */
export function vulcanPattern(level: number): ShotSpec[] {
  const lvl = clampWeaponLevel(level)
  const base = { vy: -900, damage: 2, radius: 4, texture: 'bullet-vulcan' as const }
  if (lvl === 1) {
    return [
      { ...base, offsetX: -6, vx: 0 },
      { ...base, offsetX: 6, vx: 0 },
    ]
  }
  if (lvl === 2) {
    return [
      { ...base, offsetX: 0, vx: 0 },
      { ...base, offsetX: -6, vx: -120, homing: true },
      { ...base, offsetX: 6, vx: 120, homing: true },
    ]
  }
  // Outer streams get light homing so Vulcan L3 does not lose boss DPS to
  // the wide ±160/±320 spread (positions/velocities stay per contract).
  return [
    { ...base, offsetX: 0, vx: 0 },
    { ...base, offsetX: -6, vx: -160, homing: true },
    { ...base, offsetX: 6, vx: 160, homing: true },
    { ...base, offsetX: -10, vx: -320, homing: true },
    { ...base, offsetX: 10, vx: 320, homing: true },
  ]
}

/** Fast, low-spread blue laser pattern with pierce for weapon level 1..3. */
export function laserPattern(level: number): ShotSpec[] {
  const lvl = clampWeaponLevel(level)
  const base = {
    vx: 0,
    vy: -1400,
    damage: 8,
    radius: 4,
    texture: 'bullet-laser' as const,
    pierce: true,
  }
  if (lvl === 1) return [{ ...base, offsetX: 0 }]
  if (lvl === 2) {
    return [
      { ...base, offsetX: -7 },
      { ...base, offsetX: 7 },
    ]
  }
  return [
    { ...base, offsetX: -12 },
    { ...base, offsetX: 0 },
    { ...base, offsetX: 12 },
  ]
}

/** Homing missiles for secondary level 0..3 (level 0 returns []). */
export function missilePattern(level: number): ShotSpec[] {
  const lvl = clampMissileLevel(level)
  if (lvl === 0) return []
  const base = {
    vy: -420,
    damage: 6,
    radius: 5,
    texture: 'missile' as const,
    homing: true,
    pierce: false,
  }
  if (lvl === 1) return [{ ...base, offsetX: 0, vx: 0 }]
  if (lvl === 2) {
    return [
      { ...base, offsetX: -10, vx: -60 },
      { ...base, offsetX: 10, vx: 60 },
    ]
  }
  return [
    { ...base, offsetX: -10, vx: -60 },
    { ...base, offsetX: 0, vx: 0 },
    { ...base, offsetX: 10, vx: 60 },
  ]
}

function spawnShots(state: GameState, specs: ShotSpec[]): void {
  const p = state.player
  for (const spec of specs) {
    const bullet: Bullet = {
      id: state.nextId++,
      owner: 'player',
      x: p.x + spec.offsetX,
      y: p.y - MUZZLE_OFFSET_Y,
      vx: spec.vx,
      vy: spec.vy,
      radius: spec.radius,
      damage: spec.damage,
      texture: spec.texture,
      pierce: spec.pierce ?? false,
      homing: spec.homing ?? false,
      age: 0,
      alive: true,
    }
    state.bullets.push(bullet)
  }
}

/**
 * Per-step weapon update:
 *  - tick fireCooldown / missileCooldown down
 *  - while input.fire and player alive and fireCooldown <= 0: spawn main weapon bullets
 *    from the current pattern (origin: player position + offsetX, slightly above the ship),
 *    reset cooldown, emit shoot sfx
 *  - while input.fire and player alive and missileLevel > 0 and missileCooldown <= 0:
 *    spawn homing missiles, reset cooldown, emit 'shoot_missile'
 *  - bullets get id = state.nextId++ and are pushed to state.bullets
 *  - firing cadence and damage values are up to W2 (document them in docs/NOTES-player.md)
 */
export function updatePlayerWeapons(state: GameState, input: InputState, dt: number): void {
  const p = state.player
  if (!p.alive) return

  p.fireCooldown = Math.max(0, p.fireCooldown - dt)
  p.missileCooldown = Math.max(0, p.missileCooldown - dt)

  if (input.fire && p.fireCooldown <= 0) {
    const isLaser = p.weapon === 'laser'
    const specs = isLaser ? laserPattern(p.weaponLevel) : vulcanPattern(p.weaponLevel)
    state.events.push({ type: 'sfx', name: isLaser ? 'shoot_laser' : 'shoot_vulcan' })
    spawnShots(state, specs)
    p.fireCooldown = isLaser ? LASER_CADENCE : VULCAN_CADENCE
  }

  if (input.fire && p.missileLevel > 0 && p.missileCooldown <= 0) {
    const specs = missilePattern(p.missileLevel)
    if (specs.length > 0) {
      state.events.push({ type: 'sfx', name: 'shoot_missile' })
      spawnShots(state, specs)
      p.missileCooldown = MISSILE_CADENCE
    }
  }
}

/**
 * Bomb: consumes one bomb, emits { type: 'bomb', x, y } + sfx, clears all enemy bullets,
 * deals heavy damage to every enemy on screen and to the boss, grants
 * PLAYER_INVULN_ON_BOMB seconds of invulnerability.
 */
export function useBomb(state: GameState): void {
  const p = state.player
  if (!p.alive || p.bombs <= 0) return

  p.bombs -= 1
  state.bombsUsed += 1
  p.invuln = Math.max(p.invuln, PLAYER_INVULN_ON_BOMB)

  state.events.push({ type: 'bomb', x: p.x, y: p.y })
  state.events.push({ type: 'sfx', name: 'bomb' })
  state.events.push({ type: 'shake', intensity: 0.02 })

  for (const b of state.bullets) {
    if (b.owner === 'enemy') b.alive = false
  }

  for (const enemy of [...state.enemies]) {
    if (!enemy.alive) continue
    // Spare off-screen spawns (e.g. enemies still entering from y = -30).
    const onScreen =
      enemy.x >= -16 &&
      enemy.x <= WORLD_W + 16 &&
      enemy.y >= -16 &&
      enemy.y <= WORLD_H + 16
    if (onScreen) damageEnemy(state, enemy, 60, enemy.x, enemy.y)
  }

  if (state.boss?.alive) {
    damageBoss(state, state.boss, 120, state.boss.x, state.boss.y)
  }
}
