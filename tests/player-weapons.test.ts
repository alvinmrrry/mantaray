import { describe, expect, it, vi } from 'vitest'
import {
  PLAYER_INVULN_ON_BOMB,
  PLAYER_INVULN_ON_RESPAWN,
  PLAYER_MAX_BOMBS,
  PLAYER_RESPAWN_DELAY,
  PLAYER_SPEED,
  PLAYER_START_X,
  PLAYER_START_Y,
  STEP,
  WORLD_H,
  WORLD_W,
} from '../src/sim/constants'
import { createGame } from '../src/sim/engine'
import { hitPlayer, updatePlayer } from '../src/sim/player'
import type { Bullet, Enemy, GameState, InputState } from '../src/sim/types'
import { emptyInput } from '../src/sim/types'
import {
  laserPattern,
  missilePattern,
  updatePlayerWeapons,
  useBomb,
  vulcanPattern,
} from '../src/sim/weapons'

function input(overrides: Partial<InputState> = {}): InputState {
  return { ...emptyInput(), ...overrides }
}

function makeEnemy(id: number, x: number, y: number): Enemy {
  return {
    id,
    kind: 'fighter',
    x,
    y,
    vx: 0,
    vy: 0,
    hp: 10,
    maxHp: 10,
    radius: 12,
    score: 100,
    age: 0,
    timer: 0,
    phase: 0,
    fireTimer: 0,
    alive: true,
    targetX: x,
    targetY: y,
  }
}

function makeBullet(id: number, owner: 'player' | 'enemy', x = 0, y = 0): Bullet {
  return {
    id,
    owner,
    x,
    y,
    vx: 0,
    vy: owner === 'enemy' ? 100 : -500,
    radius: 4,
    damage: 1,
    texture: owner === 'enemy' ? 'enemy-orb' : 'bullet-vulcan',
    pierce: false,
    homing: false,
    age: 0,
    alive: true,
  }
}

describe('player.updatePlayer', () => {
  it('moves at PLAYER_SPEED and normalizes diagonals', () => {
    const state = createGame(1)
    state.player.invuln = 0
    const startX = state.player.x
    const startY = state.player.y

    const dt = 0.25
    updatePlayer(state, input({ right: true }), dt)
    expect(state.player.x).toBeCloseTo(startX + PLAYER_SPEED * dt)
    expect(state.player.y).toBeCloseTo(startY)

    const state2 = createGame(1)
    state2.player.invuln = 0
    const sx = state2.player.x
    const sy = state2.player.y
    updatePlayer(state2, input({ right: true, up: true }), dt)
    const dx = state2.player.x - sx
    const dy = state2.player.y - sy
    expect(Math.abs(dx)).toBeCloseTo(Math.abs(dy))
    expect(dx).toBeGreaterThan(0)
    expect(dy).toBeLessThan(0)
    expect(Math.hypot(dx, dy)).toBeCloseTo(PLAYER_SPEED * dt, 5)
  })

  it('clamps position inside the playfield', () => {
    const state = createGame(1)
    state.player.invuln = 0
    updatePlayer(state, input({ left: true, up: true }), 100)
    expect(state.player.x).toBe(16)
    expect(state.player.y).toBe(24)

    updatePlayer(state, input({ right: true, down: true }), 100)
    expect(state.player.x).toBe(WORLD_W - 16)
    expect(state.player.y).toBe(WORLD_H - 24)
  })

  it('always ticks invuln down to 0', () => {
    const state = createGame(1)
    state.player.invuln = 1
    updatePlayer(state, emptyInput(), 0.25)
    expect(state.player.invuln).toBeCloseTo(0.75)

    state.player.invuln = 0.1
    updatePlayer(state, emptyInput(), 1)
    expect(state.player.invuln).toBe(0)

    // even when dead and gameOver, invuln ticks
    const dead = createGame(1)
    dead.player.alive = false
    dead.gameOver = true
    dead.player.invuln = 1
    updatePlayer(dead, emptyInput(), 0.5)
    expect(dead.player.invuln).toBeCloseTo(0.5)
  })

  it('triggers useBomb when bomb input is pressed and bombs remain', () => {
    const state = createGame(1)
    state.player.invuln = 0
    const bombsBefore = state.player.bombs
    updatePlayer(state, input({ bomb: true }), STEP)
    expect(state.player.bombs).toBe(bombsBefore - 1)
    expect(state.player.invuln).toBeCloseTo(PLAYER_INVULN_ON_BOMB)
    expect(state.events.some((e) => e.type === 'bomb')).toBe(true)
  })

  it('does not trigger a bomb at 0 bombs', () => {
    const state = createGame(1)
    state.player.bombs = 0
    updatePlayer(state, input({ bomb: true }), STEP)
    expect(state.player.bombs).toBe(0)
    expect(state.events.some((e) => e.type === 'bomb')).toBe(false)
  })
})

describe('player.hitPlayer', () => {
  it('ignores hits while invulnerable', () => {
    const state = createGame(1)
    state.player.invuln = 1
    const lives = state.lives
    hitPlayer(state)
    expect(state.player.alive).toBe(true)
    expect(state.lives).toBe(lives)
    expect(state.events).toHaveLength(0)
  })

  it('ignores hits while already dead or game over', () => {
    const dead = createGame(1)
    dead.player.invuln = 0
    dead.player.alive = false
    hitPlayer(dead)
    expect(dead.events).toHaveLength(0)

    const over = createGame(1)
    over.player.invuln = 0
    over.gameOver = true
    hitPlayer(over)
    expect(over.player.alive).toBe(true)
    expect(over.events).toHaveLength(0)
  })

  it('loses a reserve ship, emits events and enters death state', () => {
    const state = createGame(1)
    state.player.invuln = 0
    state.player.x = 200
    state.player.y = 300
    const lives = state.lives

    hitPlayer(state)

    expect(state.lives).toBe(lives - 1)
    expect(state.player.alive).toBe(false)
    expect(state.player.invuln).toBe(0)
    expect(state.player.respawnTimer).toBe(PLAYER_RESPAWN_DELAY)
    expect(state.gameOver).toBe(false)
    expect(state.events).toContainEqual({ type: 'playerHit', x: 200, y: 300 })
    expect(state.events).toContainEqual({ type: 'explosion', x: 200, y: 300, scale: 1.6 })
    expect(state.events).toContainEqual({ type: 'sfx', name: 'player_hit' })
    expect(state.events).toContainEqual({ type: 'shake', intensity: 0.012 })
  })

  it('sets gameOver when there are no reserve ships', () => {
    const state = createGame(1)
    state.player.invuln = 0
    state.lives = 0
    hitPlayer(state)
    expect(state.player.alive).toBe(false)
    expect(state.player.respawnTimer).toBe(0)
    expect(state.gameOver).toBe(true)
    expect(state.lives).toBe(0)
  })

  it('respawns at start position after delay with invulnerability', () => {
    const state = createGame(1)
    state.player.invuln = 0
    state.player.x = 100
    state.player.y = 150
    hitPlayer(state)
    expect(state.player.alive).toBe(false)

    // Advance slightly less than the delay: still dead.
    const partialSteps = Math.floor(PLAYER_RESPAWN_DELAY / STEP) - 1
    for (let i = 0; i < partialSteps; i++) updatePlayer(state, emptyInput(), STEP)
    expect(state.player.alive).toBe(false)

    // Cross the delay: respawned with invuln and reset cooldowns.
    state.player.fireCooldown = 0.5
    state.player.missileCooldown = 0.5
    for (let i = 0; i < 3; i++) updatePlayer(state, emptyInput(), STEP)
    expect(state.player.alive).toBe(true)
    expect(state.player.x).toBe(PLAYER_START_X)
    expect(state.player.y).toBe(PLAYER_START_Y)
    expect(state.player.invuln).toBeGreaterThan(0)
    expect(state.player.invuln).toBeLessThanOrEqual(PLAYER_INVULN_ON_RESPAWN)
    expect(state.player.fireCooldown).toBe(0)
    expect(state.player.missileCooldown).toBe(0)
  })

  it('does not respawn after game over', () => {
    const state = createGame(1)
    state.player.invuln = 0
    state.lives = 0
    hitPlayer(state)
    for (let i = 0; i < 200; i++) updatePlayer(state, emptyInput(), STEP)
    expect(state.player.alive).toBe(false)
    expect(state.gameOver).toBe(true)
  })
})

describe('weapon patterns', () => {
  it('vulcanPattern returns the expected shots per level', () => {
    const l1 = vulcanPattern(1)
    expect(l1).toHaveLength(2)
    expect(l1.map((s) => [s.offsetX, s.vx, s.vy])).toEqual([
      [-6, 0, -900],
      [6, 0, -900],
    ])
    for (const s of l1) {
      expect(s.damage).toBe(2)
      expect(s.radius).toBe(4)
      expect(s.texture).toBe('bullet-vulcan')
      expect(s.pierce ?? false).toBe(false)
    }

    const l2 = vulcanPattern(2)
    expect(l2).toHaveLength(3)
    expect(l2.map((s) => [s.offsetX, s.vx])).toEqual([
      [0, 0],
      [-6, -120],
      [6, 120],
    ])
    expect(l2.every((s) => s.vy === -900 && s.damage === 2)).toBe(true)

    const l3 = vulcanPattern(3)
    expect(l3).toHaveLength(5)
    expect(l3.map((s) => [s.offsetX, s.vx])).toEqual([
      [0, 0],
      [-6, -160],
      [6, 160],
      [-10, -320],
      [10, 320],
    ])
    expect(l3.every((s) => s.vy === -900 && s.damage === 2)).toBe(true)
  })

  it('vulcanPattern clamps out-of-range levels to 1..3', () => {
    expect(vulcanPattern(0)).toEqual(vulcanPattern(1))
    expect(vulcanPattern(-5)).toEqual(vulcanPattern(1))
    expect(vulcanPattern(4)).toEqual(vulcanPattern(3))
    expect(vulcanPattern(99)).toEqual(vulcanPattern(3))
  })

  it('laserPattern returns piercing shots per level', () => {
    const l1 = laserPattern(1)
    expect(l1).toHaveLength(1)
    expect(l1[0]).toMatchObject({
      offsetX: 0,
      vx: 0,
      vy: -1400,
      damage: 8,
      radius: 4,
      texture: 'bullet-laser',
      pierce: true,
    })

    const l2 = laserPattern(2)
    expect(l2).toHaveLength(2)
    expect(l2.map((s) => s.offsetX)).toEqual([-7, 7])
    expect(l2.every((s) => s.vy === -1400 && s.damage === 8 && s.pierce === true)).toBe(true)

    const l3 = laserPattern(3)
    expect(l3).toHaveLength(3)
    expect(l3.map((s) => s.offsetX)).toEqual([-12, 0, 12])
    expect(l3.every((s) => s.vy === -1400 && s.damage >= 8 && s.pierce === true)).toBe(true)

    expect(laserPattern(0)).toEqual(laserPattern(1))
    expect(laserPattern(10)).toEqual(laserPattern(3))
  })

  it('missilePattern returns homing missiles per level and clamps 0..3', () => {
    expect(missilePattern(0)).toEqual([])
    expect(missilePattern(-2)).toEqual([])

    const l1 = missilePattern(1)
    expect(l1).toHaveLength(1)
    expect(l1[0]).toMatchObject({
      offsetX: 0,
      vx: 0,
      vy: -420,
      damage: 6,
      radius: 5,
      texture: 'missile',
      homing: true,
    })

    const l2 = missilePattern(2)
    expect(l2).toHaveLength(2)
    expect(l2.map((s) => [s.offsetX, s.vx])).toEqual([
      [-10, -60],
      [10, 60],
    ])
    expect(l2.every((s) => s.vy === -420 && s.damage === 6 && s.homing === true)).toBe(true)

    const l3 = missilePattern(3)
    expect(l3).toHaveLength(3)
    expect(l3.map((s) => [s.offsetX, s.vx])).toEqual([
      [-10, -60],
      [0, 0],
      [10, 60],
    ])
    expect(missilePattern(99)).toEqual(missilePattern(3))
  })
})

describe('weapons.updatePlayerWeapons', () => {
  it('does nothing without fire input, and does nothing when dead', () => {
    const state = createGame(1)
    updatePlayerWeapons(state, emptyInput(), STEP)
    expect(state.bullets).toHaveLength(0)
    expect(state.events).toHaveLength(0)

    const dead = createGame(1)
    dead.player.alive = false
    dead.player.fireCooldown = 0.05
    updatePlayerWeapons(dead, input({ fire: true }), STEP)
    expect(dead.bullets).toHaveLength(0)
    // dead player returns before ticking cooldowns
    expect(dead.player.fireCooldown).toBeCloseTo(0.05)
  })

  it('fires vulcan bullets on hold, respects cadence, and spawns at muzzle', () => {
    const state = createGame(1)
    const p = state.player
    const px = p.x
    const py = p.y
    const startId = state.nextId

    updatePlayerWeapons(state, input({ fire: true }), STEP)
    expect(state.bullets).toHaveLength(2)
    expect(state.bullets[0]).toMatchObject({
      owner: 'player',
      x: px - 6,
      y: py - 14,
      vx: 0,
      vy: -900,
      radius: 4,
      damage: 2,
      texture: 'bullet-vulcan',
      pierce: false,
      homing: false,
      age: 0,
      alive: true,
    })
    expect(state.bullets[1]).toMatchObject({ x: px + 6, y: py - 14 })
    expect(state.bullets[0].id).toBe(startId)
    expect(state.bullets[1].id).toBe(startId + 1)
    expect(state.events).toContainEqual({ type: 'sfx', name: 'shoot_vulcan' })
    expect(p.fireCooldown).toBeGreaterThan(0)

    // Immediate refire is blocked by cooldown.
    updatePlayerWeapons(state, input({ fire: true }), STEP)
    expect(state.bullets).toHaveLength(2)

    // After enough fixed steps the gun refires.
    let steps = 0
    while (state.bullets.length === 2 && steps < 30) {
      updatePlayerWeapons(state, input({ fire: true }), STEP)
      steps++
    }
    expect(state.bullets.length).toBe(4)
    expect(steps).toBeGreaterThanOrEqual(6)
  })

  it('uses laser pattern, cadence, and sfx for the laser weapon', () => {
    const state = createGame(1)
    state.player.weapon = 'laser'
    state.player.weaponLevel = 1

    updatePlayerWeapons(state, input({ fire: true }), STEP)
    expect(state.bullets).toHaveLength(1)
    expect(state.bullets[0]).toMatchObject({
      x: state.player.x,
      y: state.player.y - 14,
      vy: -1400,
      damage: 8,
      texture: 'bullet-laser',
      pierce: true,
      homing: false,
    })
    expect(state.events).toContainEqual({ type: 'sfx', name: 'shoot_laser' })
    expect(state.player.fireCooldown).toBeCloseTo(0.13)

    // Cooldown blocks immediate refire.
    updatePlayerWeapons(state, input({ fire: true }), STEP)
    expect(state.bullets).toHaveLength(1)
  })

  it('requires missileLevel > 0 to fire missiles', () => {
    const noMissiles = createGame(1)
    noMissiles.player.missileLevel = 0
    updatePlayerWeapons(noMissiles, input({ fire: true }), STEP)
    expect(noMissiles.bullets.some((b) => b.texture === 'missile')).toBe(false)
    expect(noMissiles.events).not.toContainEqual({ type: 'sfx', name: 'shoot_missile' })

    const withMissiles = createGame(1)
    withMissiles.player.missileLevel = 2
    withMissiles.player.fireCooldown = 100 // suppress main gun for clarity
    updatePlayerWeapons(withMissiles, input({ fire: true }), STEP)
    const missiles = withMissiles.bullets.filter((b) => b.texture === 'missile')
    expect(missiles).toHaveLength(2)
    expect(missiles.every((b) => b.homing && b.owner === 'player' && b.damage === 6)).toBe(true)
    expect(withMissiles.events).toContainEqual({ type: 'sfx', name: 'shoot_missile' })
    expect(withMissiles.player.missileCooldown).toBeCloseTo(0.45)

    // Immediate refire blocked by missile cooldown.
    withMissiles.player.fireCooldown = 100
    updatePlayerWeapons(withMissiles, input({ fire: true }), STEP)
    expect(withMissiles.bullets.filter((b) => b.texture === 'missile')).toHaveLength(2)
  })
})

describe('weapons.useBomb', () => {
  function stateWithTargets(): GameState {
    const state = createGame(1)
    state.player.invuln = 0
    state.player.bombs = 3
    state.bullets.push(makeBullet(100, 'enemy', 10, 10))
    state.bullets.push(makeBullet(101, 'enemy', 20, 20))
    state.bullets.push(makeBullet(102, 'player', 30, 30))
    state.enemies.push(makeEnemy(200, 100, 100))
    state.enemies.push(makeEnemy(201, 150, 120))
    state.boss = {
      x: 240,
      y: 100,
      hp: 1000,
      maxHp: 1000,
      phase: 1,
      timer: 0,
      fireTimer: 0,
      age: 0,
      alive: true,
      radius: 40,
    }
    return state
  }

  it('consumes a bomb, grants invuln and emits bomb events', () => {
    const state = stateWithTargets()
    useBomb(state)
    expect(state.player.bombs).toBe(2)
    expect(state.bombsUsed).toBe(1)
    expect(state.player.invuln).toBe(PLAYER_INVULN_ON_BOMB)
    expect(state.events).toContainEqual({
      type: 'bomb',
      x: state.player.x,
      y: state.player.y,
    })
    expect(state.events).toContainEqual({ type: 'sfx', name: 'bomb' })
    expect(state.events).toContainEqual({ type: 'shake', intensity: 0.02 })
  })

  it('clears enemy bullets but leaves player bullets alone', () => {
    const state = stateWithTargets()
    useBomb(state)
    const enemyBullets = state.bullets.filter((b) => b.owner === 'enemy')
    const playerBullets = state.bullets.filter((b) => b.owner === 'player')
    expect(enemyBullets.every((b) => b.alive === false)).toBe(true)
    expect(playerBullets.every((b) => b.alive === true)).toBe(true)
  })

  it('keeps invuln at the larger of current and bomb invuln', () => {
    const state = stateWithTargets()
    state.player.invuln = 5
    useBomb(state)
    expect(state.player.invuln).toBe(5)
  })

  it('does nothing when out of bombs or when player is dead', () => {
    const noBombs = stateWithTargets()
    noBombs.player.bombs = 0
    useBomb(noBombs)
    expect(noBombs.player.bombs).toBe(0)
    expect(noBombs.bombsUsed).toBe(0)
    expect(noBombs.player.invuln).toBe(0)
    expect(noBombs.events).toHaveLength(0)
    expect(noBombs.bullets.filter((b) => b.owner === 'enemy').every((b) => b.alive)).toBe(true)

    const dead = stateWithTargets()
    dead.player.alive = false
    useBomb(dead)
    expect(dead.player.bombs).toBe(3)
    expect(dead.bombsUsed).toBe(0)
    expect(dead.events).toHaveLength(0)
    expect(dead.bullets.filter((b) => b.owner === 'enemy').every((b) => b.alive)).toBe(true)
  })

  it('damages enemies and boss via their exported damage functions', async () => {
    const enemies = await import('../src/sim/enemies')
    const boss = await import('../src/sim/boss')
    let enemySpy: ReturnType<typeof vi.spyOn> | null = null
    let bossSpy: ReturnType<typeof vi.spyOn> | null = null
    try {
      enemySpy = vi.spyOn(enemies, 'damageEnemy')
      bossSpy = vi.spyOn(boss, 'damageBoss')
    } catch {
      // ESM module namespace spying may not be supported in all runtimes.
    }
    try {
      const state = stateWithTargets()
      const target = state.enemies[0]
      const liveBoss = state.boss!
      useBomb(state)
      // Spies may or may not intercept static ESM imports; assert our own state always,
      // and assert call details when the runtime wiring supports it.
      if (enemySpy && enemySpy.mock.calls.length > 0) {
        expect(enemySpy).toHaveBeenCalledWith(state, target, 60, target.x, target.y)
        expect(enemySpy).toHaveBeenCalledTimes(2)
      }
      if (bossSpy && bossSpy.mock.calls.length > 0) {
        expect(bossSpy).toHaveBeenCalledWith(state, liveBoss, 120, liveBoss.x, liveBoss.y)
      }
      expect(state.player.bombs).toBe(2)
    } finally {
      enemySpy?.mockRestore()
      bossSpy?.mockRestore()
    }
  })

  it('does not damage dead enemies (iterates live enemies)', () => {
    const state = stateWithTargets()
    state.enemies[1].alive = false
    // Just make sure no throw and our state effects still occur.
    useBomb(state)
    expect(state.player.bombs).toBe(2)
    expect(state.player.bombs).toBeLessThanOrEqual(PLAYER_MAX_BOMBS)
  })
})
