import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  CULL_MARGIN,
  MAX_MISSILE_LEVEL,
  MAX_WEAPON_LEVEL,
  PICKUP_MAGNET_SPEED,
  PICKUP_RADIUS,
  PLAYER_HIT_RADIUS,
  PLAYER_MAX_BOMBS,
  PLAYER_START_BOMBS,
  SCORE_MEDAL,
  STEP,
  WORLD_H,
  WORLD_W,
} from '../src/sim/constants'
import { angleTo, clamp, dist2 } from '../src/sim/math'
import { createRng, rngInt, rngNext, rngRange } from '../src/sim/rng'
import { addScore, loadHiScore, saveHiScore } from '../src/sim/scoring'
import { collectPickup, spawnPickup, updatePickups } from '../src/sim/pickups'
import { circleHit, resolveCollisions } from '../src/sim/collision'
import { createGame, stepGame, updateBullets } from '../src/sim/engine'
import { STAGES, TOTAL_STAGES } from '../src/sim/stages'
import type { BossState, Bullet, Enemy, GameState } from '../src/sim/types'
import { emptyInput } from '../src/sim/types'

const mocks = vi.hoisted(() => ({
  damageEnemy: vi.fn(),
  damageBoss: vi.fn(),
  hitPlayer: vi.fn(),
  updateSpawning: vi.fn(),
  updateEnemies: vi.fn(),
  updateBoss: vi.fn(),
  updatePlayerWeapons: vi.fn(),
}))

vi.mock('../src/sim/enemies', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/sim/enemies')>()
  return {
    ...actual,
    damageEnemy: mocks.damageEnemy,
    updateSpawning: mocks.updateSpawning,
    updateEnemies: mocks.updateEnemies,
  }
})

vi.mock('../src/sim/boss', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/sim/boss')>()
  return {
    ...actual,
    updateBoss: mocks.updateBoss,
    damageBoss: mocks.damageBoss,
  }
})

vi.mock('../src/sim/player', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/sim/player')>()
  return { ...actual, hitPlayer: mocks.hitPlayer }
})

vi.mock('../src/sim/weapons', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../src/sim/weapons')>()
  return { ...actual, updatePlayerWeapons: mocks.updatePlayerWeapons }
})

function makeStorage() {
  const map = new Map<string, string>()
  return {
    map,
    storage: {
      get length() {
        return map.size
      },
      clear: () => map.clear(),
      getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
      key: (index: number) => Array.from(map.keys())[index] ?? null,
      removeItem: (key: string) => {
        map.delete(key)
      },
      setItem: (key: string, value: string) => {
        map.set(key, String(value))
      },
    } as Storage,
  }
}

function addEnemy(state: GameState, overrides: Partial<Enemy> = {}): Enemy {
  const enemy: Enemy = {
    id: state.nextId++,
    kind: 'fighter',
    x: 100,
    y: 100,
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
    targetX: 100,
    targetY: 100,
    ...overrides,
  }
  state.enemies.push(enemy)
  return enemy
}

function addBullet(state: GameState, overrides: Partial<Bullet> = {}): Bullet {
  const bullet: Bullet = {
    id: state.nextId++,
    owner: 'player',
    x: 0,
    y: 0,
    vx: 0,
    vy: 0,
    radius: 4,
    damage: 5,
    texture: 'bullet-vulcan',
    pierce: false,
    homing: false,
    age: 0,
    alive: true,
    ...overrides,
  }
  state.bullets.push(bullet)
  return bullet
}

function addBoss(state: GameState, overrides: Partial<BossState> = {}): BossState {
  const boss: BossState = {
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
    ...overrides,
  }
  state.boss = boss
  return boss
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.hitPlayer.mockImplementation((state: GameState) => {
    const p = state.player
    if (!p.alive || p.invuln > 0) return
    state.events.push({ type: 'playerHit', x: p.x, y: p.y })
    if (state.lives > 0) {
      state.lives--
      p.alive = false
      p.respawnTimer = 1.2
    } else {
      p.alive = false
      state.gameOver = true
    }
  })
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('rng', () => {
  it('produces the same deterministic sequence for the same seed', () => {
    const a = createRng(123456)
    const b = createRng(123456)
    const seqA = Array.from({ length: 20 }, () => rngNext(a))
    const seqB = Array.from({ length: 20 }, () => rngNext(b))
    expect(seqA).toEqual(seqB)
  })

  it('produces different sequences for different seeds', () => {
    const a = createRng(1)
    const b = createRng(2)
    const seqA = Array.from({ length: 10 }, () => rngNext(a))
    const seqB = Array.from({ length: 10 }, () => rngNext(b))
    expect(seqA).not.toEqual(seqB)
  })

  it('keeps rngNext in [0,1), rngRange within bounds and rngInt inclusive', () => {
    const rng = createRng(42)
    for (let i = 0; i < 500; i++) {
      const v = rngNext(rng)
      expect(v).toBeGreaterThanOrEqual(0)
      expect(v).toBeLessThan(1)
    }
    for (let i = 0; i < 200; i++) {
      const v = rngRange(rng, 10, 20)
      expect(v).toBeGreaterThanOrEqual(10)
      expect(v).toBeLessThanOrEqual(20)
    }
    const seen = new Set<number>()
    for (let i = 0; i < 200; i++) {
      const v = rngInt(rng, 1, 3)
      expect(Number.isInteger(v)).toBe(true)
      expect(v).toBeGreaterThanOrEqual(1)
      expect(v).toBeLessThanOrEqual(3)
      seen.add(v)
    }
    expect(seen.has(1)).toBe(true)
    expect(seen.has(3)).toBe(true)
    expect(rngInt(rng, 5, 5)).toBe(5)
  })
})

describe('math', () => {
  it('clamps values to the given range', () => {
    expect(clamp(-5, 0, 10)).toBe(0)
    expect(clamp(5, 0, 10)).toBe(5)
    expect(clamp(15, 0, 10)).toBe(10)
  })

  it('computes squared distance', () => {
    expect(dist2(0, 0, 0, 0)).toBe(0)
    expect(dist2(0, 0, 3, 4)).toBe(25)
    expect(dist2(10, 10, 7, 6)).toBe(25)
  })

  it('computes angleTo with atan2(dy, dx)', () => {
    expect(angleTo(0, 0, 10, 0)).toBeCloseTo(0)
    expect(angleTo(0, 0, 0, 10)).toBeCloseTo(Math.PI / 2)
    expect(angleTo(0, 0, -10, 0)).toBeCloseTo(Math.PI)
    expect(angleTo(0, 0, 0, -10)).toBeCloseTo(-Math.PI / 2)
  })
})

describe('scoring', () => {
  it('addScore adds points and lifts hiScore only when exceeded', () => {
    const state = createGame(1, 500)
    addScore(state, 200)
    expect(state.score).toBe(200)
    expect(state.hiScore).toBe(500)
    addScore(state, 400)
    expect(state.score).toBe(600)
    expect(state.hiScore).toBe(600)
  })

  it('saves and loads hiScore under the versioned key without ever regressing', () => {
    const { map, storage } = makeStorage()
    vi.stubGlobal('localStorage', storage)
    saveHiScore(1234)
    expect(map.get('mantaray.hiscore.v1')).toBe('1234')
    expect(loadHiScore()).toBe(1234)
    // Lower score must never overwrite a higher stored record
    saveHiScore(500)
    expect(loadHiScore()).toBe(1234)
    // Higher score updates immediately
    saveHiScore(2500)
    expect(loadHiScore()).toBe(2500)
  })

  it('clamps invalid and negative hiScores to zero', () => {
    const { map, storage } = makeStorage()
    vi.stubGlobal('localStorage', storage)
    saveHiScore(-50)
    expect(loadHiScore()).toBe(0)
    expect(map.get('mantaray.hiscore.v1')).toBe('0')

    saveHiScore(Number.NaN)
    expect(loadHiScore()).toBe(0)

    map.set('mantaray.hiscore.v1', 'not-a-number')
    expect(loadHiScore()).toBe(0)
    map.set('mantaray.hiscore.v1', '-99')
    expect(loadHiScore()).toBe(0)
    map.set('mantaray.hiscore.v1', '12abc')
    expect(loadHiScore()).toBe(0)
  })

  it('works without localStorage and never throws on throwing storage', () => {
    vi.unstubAllGlobals()
    expect(() => saveHiScore(10)).not.toThrow()
    expect(loadHiScore()).toBe(0)

    const throwing = {
      getItem: () => {
        throw new Error('boom')
      },
      setItem: () => {
        throw new Error('boom')
      },
    } as unknown as Storage
    vi.stubGlobal('localStorage', throwing)
    expect(() => saveHiScore(10)).not.toThrow()
    expect(loadHiScore()).toBe(0)
  })
})

describe('pickups', () => {
  it('spawns pickups with monotonic ids, clean initial fields and downward drift', () => {
    const state = createGame(1)
    const first = spawnPickup(state, 100, 120, 'red')
    const second = spawnPickup(state, 200, 220, 'medal')
    expect(first.id).toBe(1)
    expect(second.id).toBe(2)
    expect(state.nextId).toBe(3)
    expect(first.age).toBe(0)
    expect(first.alive).toBe(true)
    expect(first.vx).toBe(0)
    expect(first.vy).toBeGreaterThan(0)
    expect(second.vy).toBeGreaterThan(0)
    expect(state.pickups).toContain(first)
    expect(state.pickups).toContain(second)
  })

  it('drifts by velocity and increments age', () => {
    const state = createGame(1)
    const pickup = spawnPickup(state, 100, 100, 'red')
    const startVy = pickup.vy
    updatePickups(state, 0.5)
    expect(pickup.age).toBeCloseTo(0.5)
    expect(pickup.x).toBeCloseTo(100)
    expect(pickup.y).toBeCloseTo(100 + startVy * 0.5)
    expect(pickup.alive).toBe(true)
  })

  it('magnetizes toward a live player and never overshoots', () => {
    const state = createGame(1)
    state.player.x = 240
    state.player.y = 400
    const pickup = spawnPickup(state, 240 - 60, 400, 'red')
    updatePickups(state, STEP)
    const expectedStep = PICKUP_MAGNET_SPEED * STEP
    expect(pickup.x).toBeCloseTo(240 - 60 + expectedStep)
    expect(pickup.y).toBeCloseTo(400)

    const close = spawnPickup(state, state.player.x + 1, state.player.y, 'blue')
    updatePickups(state, 1)
    expect(close.x).toBeCloseTo(state.player.x)
    expect(close.y).toBeCloseTo(state.player.y)
  })

  it('does not magnetize when the player is dead', () => {
    const state = createGame(1)
    state.player.x = 240
    state.player.y = 400
    state.player.alive = false
    const pickup = spawnPickup(state, 250, 400, 'red')
    const startVy = pickup.vy
    updatePickups(state, 0.1)
    expect(pickup.x).toBeCloseTo(250)
    expect(pickup.y).toBeCloseTo(400 + startVy * 0.1)
  })

  it('culls pickups beyond the bottom or horizontal margins', () => {
    const state = createGame(1)
    state.player.x = 10
    state.player.y = 10
    const below = spawnPickup(state, 100, WORLD_H + 41, 'red')
    const left = spawnPickup(state, -61, 100, 'red')
    const right = spawnPickup(state, WORLD_W + 61, 100, 'red')
    const inside = spawnPickup(state, 100, 100, 'red')
    updatePickups(state, STEP)
    expect(below.alive).toBe(false)
    expect(left.alive).toBe(false)
    expect(right.alive).toBe(false)
    expect(inside.alive).toBe(true)
  })

  it('collects red/blue pickups as level-ups and weapon switches', () => {
    const state = createGame(1)
    const red = spawnPickup(state, 10, 20, 'red')
    collectPickup(state, red)
    expect(state.player.weapon).toBe('vulcan')
    expect(state.player.weaponLevel).toBe(2)
    expect(red.alive).toBe(false)

    collectPickup(state, spawnPickup(state, 10, 20, 'red'))
    expect(state.player.weaponLevel).toBe(MAX_WEAPON_LEVEL)
    collectPickup(state, spawnPickup(state, 10, 20, 'red'))
    expect(state.player.weaponLevel).toBe(MAX_WEAPON_LEVEL)

    state.player.weapon = 'laser'
    state.player.weaponLevel = 3
    collectPickup(state, spawnPickup(state, 10, 20, 'red'))
    expect(state.player.weapon).toBe('vulcan')
    expect(state.player.weaponLevel).toBe(3)

    collectPickup(state, spawnPickup(state, 10, 20, 'blue'))
    expect(state.player.weapon).toBe('laser')
    expect(state.player.weaponLevel).toBe(3)
    const scoreBeforeMax = state.score
    collectPickup(state, spawnPickup(state, 10, 20, 'blue'))
    expect(state.player.weaponLevel).toBe(MAX_WEAPON_LEVEL)
    expect(state.score).toBe(scoreBeforeMax + 1000)
  })

  it('collects missile and bomb pickups up to max, then awards bonus score', () => {
    const state = createGame(1)
    state.player.missileLevel = 0
    for (let i = 1; i <= MAX_MISSILE_LEVEL; i++) {
      collectPickup(state, spawnPickup(state, 0, 0, 'missile'))
      expect(state.player.missileLevel).toBe(i)
    }
    expect(state.score).toBe(0)
    collectPickup(state, spawnPickup(state, 0, 0, 'missile'))
    expect(state.player.missileLevel).toBe(MAX_MISSILE_LEVEL)
    expect(state.score).toBe(1000)

    state.player.bombs = PLAYER_MAX_BOMBS - 1
    collectPickup(state, spawnPickup(state, 0, 0, 'bomb'))
    expect(state.player.bombs).toBe(PLAYER_MAX_BOMBS)
    const scoreBefore = state.score
    collectPickup(state, spawnPickup(state, 0, 0, 'bomb'))
    expect(state.player.bombs).toBe(PLAYER_MAX_BOMBS)
    expect(state.score).toBe(scoreBefore + 1000)
  })

  it('collects medals for score and emits powerup + sfx exactly once', () => {
    const state = createGame(1)
    const pickup = spawnPickup(state, 33, 44, 'medal')
    collectPickup(state, pickup)
    expect(state.score).toBe(SCORE_MEDAL)
    expect(state.hiScore).toBe(SCORE_MEDAL)
    expect(state.events).toEqual([
      { type: 'powerup', x: 33, y: 44, kind: 'medal' },
      { type: 'sfx', name: 'powerup' },
    ])
    collectPickup(state, pickup)
    expect(state.events).toHaveLength(2)
    expect(state.score).toBe(SCORE_MEDAL)
  })
})

describe('collision', () => {
  it('circleHit detects overlap and misses', () => {
    expect(circleHit(0, 0, 5, 8, 0, 3)).toBe(true)
    expect(circleHit(0, 0, 5, 8.01, 0, 3)).toBe(false)
    expect(circleHit(0, 0, 5, 100, 100, 3)).toBe(false)
  })

  it('player bullets hit enemies, miss when apart, and non-pierce bullets die', () => {
    const state = createGame(1)
    state.player.invuln = 0
    const enemy = addEnemy(state, { x: 100, y: 100, radius: 10 })
    const bullet = addBullet(state, { x: 100, y: 100, radius: 4, damage: 7 })
    const miss = addBullet(state, { x: 400, y: 400, radius: 4, damage: 7 })
    resolveCollisions(state)
    expect(mocks.damageEnemy).toHaveBeenCalledTimes(1)
    expect(mocks.damageEnemy).toHaveBeenCalledWith(state, enemy, 7, 100, 100)
    expect(bullet.alive).toBe(false)
    expect(miss.alive).toBe(true)
  })

  it('non-pierce bullets stop after the first enemy', () => {
    const state = createGame(1)
    const first = addEnemy(state, { x: 100, y: 100, radius: 12 })
    const second = addEnemy(state, { x: 105, y: 100, radius: 12 })
    const bullet = addBullet(state, { x: 100, y: 100, radius: 4, pierce: false })
    resolveCollisions(state)
    expect(mocks.damageEnemy).toHaveBeenCalledTimes(1)
    expect(mocks.damageEnemy).toHaveBeenCalledWith(state, first, bullet.damage, 100, 100)
    expect(mocks.damageEnemy).not.toHaveBeenCalledWith(
      state,
      second,
      expect.anything(),
      expect.anything(),
      expect.anything(),
    )
    expect(bullet.alive).toBe(false)
  })

  it('piercing bullets hit every overlapping live enemy in one step', () => {
    const state = createGame(1)
    const first = addEnemy(state, { x: 100, y: 100, radius: 12 })
    const second = addEnemy(state, { x: 105, y: 100, radius: 12 })
    const dead = addEnemy(state, { x: 102, y: 100, radius: 12, alive: false })
    const bullet = addBullet(state, { x: 100, y: 100, radius: 4, pierce: true, damage: 9 })
    resolveCollisions(state)
    expect(mocks.damageEnemy).toHaveBeenCalledTimes(2)
    expect(mocks.damageEnemy).toHaveBeenCalledWith(state, first, 9, 100, 100)
    expect(mocks.damageEnemy).toHaveBeenCalledWith(state, second, 9, 100, 100)
    expect(mocks.damageEnemy).not.toHaveBeenCalledWith(
      state,
      dead,
      expect.anything(),
      expect.anything(),
      expect.anything(),
    )
    expect(bullet.alive).toBe(true)
  })

  it('player bullets damage the boss and non-pierce bullets die; null boss is safe', () => {
    const state = createGame(1)
    const boss = addBoss(state, { x: 200, y: 150, radius: 30 })
    const bullet = addBullet(state, { x: 200, y: 150, radius: 4, damage: 11 })
    resolveCollisions(state)
    expect(mocks.damageBoss).toHaveBeenCalledTimes(1)
    expect(mocks.damageBoss).toHaveBeenCalledWith(state, boss, 11, 200, 150)
    expect(bullet.alive).toBe(false)

    const nullState = createGame(1)
    nullState.boss = null
    const miss = addBullet(nullState, { x: 200, y: 150 })
    expect(() => resolveCollisions(nullState)).not.toThrow()
    expect(miss.alive).toBe(true)
  })

  it('enemy bullets hit the player and only colliding bullets are removed', () => {
    const state = createGame(1)
    state.player.invuln = 0
    const hitBullet = addBullet(state, {
      owner: 'enemy',
      x: state.player.x,
      y: state.player.y,
      radius: 3,
      texture: 'enemy-orb',
    })
    const farBullet = addBullet(state, {
      owner: 'enemy',
      x: state.player.x + 100,
      y: state.player.y,
      radius: 3,
      texture: 'enemy-orb',
    })
    resolveCollisions(state)
    expect(mocks.hitPlayer).toHaveBeenCalledTimes(1)
    expect(hitBullet.alive).toBe(false)
    expect(farBullet.alive).toBe(true)
  })

  it('an invulnerable player takes no hit events', () => {
    const state = createGame(1)
    state.player.invuln = 2
    state.lives = 2
    addBullet(state, {
      owner: 'enemy',
      x: state.player.x,
      y: state.player.y,
      radius: 3,
      texture: 'enemy-orb',
    })
    resolveCollisions(state)
    expect(state.player.alive).toBe(true)
    expect(state.lives).toBe(2)
    expect(state.events.some((e) => e.type === 'playerHit')).toBe(false)
  })

  it('enemy body hits the player, dies without score, and emits explosion events', () => {
    const state = createGame(1)
    state.player.invuln = 0
    state.player.alive = true
    const enemy = addEnemy(state, {
      x: state.player.x,
      y: state.player.y,
      radius: 14,
      score: 500,
    })
    resolveCollisions(state)
    expect(mocks.hitPlayer).toHaveBeenCalledTimes(1)
    expect(enemy.alive).toBe(false)
    expect(state.score).toBe(0)
    expect(state.events).toContainEqual({
      type: 'explosion',
      x: state.player.x,
      y: state.player.y,
      scale: 0.8,
    })
    expect(state.events).toContainEqual({ type: 'sfx', name: 'explosion_small' })
  })

  it('boss body hits the player but stays alive', () => {
    const state = createGame(1)
    state.player.invuln = 0
    const boss = addBoss(state, { x: state.player.x, y: state.player.y, radius: 40 })
    resolveCollisions(state)
    expect(mocks.hitPlayer).toHaveBeenCalledTimes(1)
    expect(boss.alive).toBe(true)
  })

  it('skips all player-hit checks when the player is dead', () => {
    const state = createGame(1)
    state.player.alive = false
    state.player.invuln = 0
    const enemy = addEnemy(state, { x: state.player.x, y: state.player.y })
    const bullet = addBullet(state, {
      owner: 'enemy',
      x: state.player.x,
      y: state.player.y,
      texture: 'enemy-orb',
    })
    const pickup = spawnPickup(state, state.player.x, state.player.y, 'red')
    addBoss(state, { x: state.player.x, y: state.player.y })
    resolveCollisions(state)
    expect(mocks.hitPlayer).not.toHaveBeenCalled()
    expect(enemy.alive).toBe(true)
    expect(bullet.alive).toBe(true)
    expect(pickup.alive).toBe(true)
    expect(state.events).toHaveLength(0)
  })

  it('collects pickups overlapping the player at the combined radius', () => {
    const state = createGame(1)
    const pickup = spawnPickup(
      state,
      state.player.x + PICKUP_RADIUS + PLAYER_HIT_RADIUS,
      state.player.y,
      'red',
    )
    const outOfReach = spawnPickup(
      state,
      state.player.x + PICKUP_RADIUS + PLAYER_HIT_RADIUS + 1,
      state.player.y,
      'blue',
    )
    resolveCollisions(state)
    expect(pickup.alive).toBe(false)
    expect(outOfReach.alive).toBe(true)
    expect(state.player.weapon).toBe('vulcan')
    expect(state.player.weaponLevel).toBe(2)
    expect(state.events).toContainEqual({
      type: 'powerup',
      x: pickup.x,
      y: pickup.y,
      kind: 'red',
    })
    expect(state.events).toContainEqual({ type: 'sfx', name: 'powerup' })
  })
})

describe('engine', () => {
  it('is deterministic for the same seed and inputs over many steps', () => {
    const input = { ...emptyInput(), right: true, up: true }
    const run = () => {
      const state = createGame(98765)
      addEnemy(state, { x: 380, y: 120, radius: 12 })
      addBullet(state, { x: 300, y: 300, vx: 0, vy: -240, radius: 4 })
      spawnPickup(state, 350, 200, 'medal')
      for (let i = 0; i < 120; i++) stepGame(state, input, STEP)
      return JSON.parse(JSON.stringify(state)) as GameState
    }
    const first = run()
    const second = run()
    expect(first).toEqual(second)
    expect(first.time).toBeCloseTo(120 * STEP)
  })

  it('steers homing bullets toward the nearest live target while preserving speed', () => {
    const state = createGame(1)
    const near = addEnemy(state, { x: 160, y: 100, radius: 12 })
    addEnemy(state, { x: 0, y: 100, radius: 12 })
    const bullet = addBullet(state, {
      owner: 'player',
      homing: true,
      x: 100,
      y: 100,
      vx: 0,
      vy: -200,
      radius: 4,
      texture: 'missile',
    })
    updateBullets(state, STEP)
    expect(bullet.age).toBeCloseTo(STEP)
    // Initially heading up; nearest target is to the right, so vx must become positive.
    expect(bullet.vx).toBeGreaterThan(0)
    expect(Math.hypot(bullet.vx, bullet.vy)).toBeCloseTo(200, 6)
    const angle = Math.atan2(bullet.vy, bullet.vx)
    expect(angle).toBeCloseTo(-Math.PI / 2 + 5 * STEP, 6)
    expect(near.alive).toBe(true)
  })

  it('steers homing bullets toward a live boss when no enemies exist', () => {
    const state = createGame(1)
    addBoss(state, { x: 300, y: 20, radius: 40 })
    const bullet = addBullet(state, {
      owner: 'player',
      homing: true,
      x: 100,
      y: 100,
      vx: 100,
      vy: 0,
      radius: 4,
      texture: 'missile',
    })
    updateBullets(state, STEP)
    expect(bullet.vy).toBeLessThan(0)
    expect(Math.hypot(bullet.vx, bullet.vy)).toBeCloseTo(100, 6)
  })

  it('culls bullets outside the world bounds plus CULL_MARGIN', () => {
    const state = createGame(1)
    const left = addBullet(state, { x: -CULL_MARGIN - 1, y: 100 })
    const right = addBullet(state, { x: WORLD_W + CULL_MARGIN + 1, y: 100 })
    const top = addBullet(state, { x: 100, y: -CULL_MARGIN - 1 })
    const bottom = addBullet(state, { x: 100, y: WORLD_H + CULL_MARGIN + 1 })
    const inside = addBullet(state, { x: 100, y: 100 })
    updateBullets(state, STEP)
    expect(left.alive).toBe(false)
    expect(right.alive).toBe(false)
    expect(top.alive).toBe(false)
    expect(bottom.alive).toBe(false)
    expect(inside.alive).toBe(true)
  })

  it('filters dead bullets, enemies and pickups after a step and keeps events', () => {
    const state = createGame(1)
    const liveBullet = addBullet(state, { x: 350, y: 100 })
    const deadBullet = addBullet(state, { x: 360, y: 100, alive: false })
    const liveEnemy = addEnemy(state, { x: 400, y: 100, radius: 12 })
    const deadEnemy = addEnemy(state, { x: 420, y: 100, radius: 12, alive: false })
    const livePickup = spawnPickup(state, 450, 100, 'medal')
    const deadPickup = spawnPickup(state, 460, 100, 'medal')
    deadPickup.alive = false
    state.events.push({ type: 'hit', x: 1, y: 2 })
    stepGame(state, emptyInput(), STEP)
    expect(state.bullets).toEqual([liveBullet])
    expect(state.enemies).toEqual([liveEnemy])
    expect(state.pickups).toEqual([livePickup])
    expect(deadBullet.alive).toBe(false)
    expect(deadEnemy.alive).toBe(false)
    expect(deadPickup.alive).toBe(false)
    expect(state.events).toContainEqual({ type: 'hit', x: 1, y: 2 })
  })

  it('stops advancing time when gameOver or clear', () => {
    const over = createGame(1)
    over.time = 10
    over.gameOver = true
    over.events.push({ type: 'hit', x: 1, y: 2 })
    stepGame(over, { ...emptyInput(), right: true }, STEP)
    expect(over.time).toBe(10)
    expect(over.player.x).toBe(createGame(1).player.x)
    expect(over.events).toHaveLength(1)

    const clear = createGame(1)
    clear.time = 20
    clear.phase = 'clear'
    stepGame(clear, { ...emptyInput(), right: true }, STEP)
    expect(clear.time).toBe(20)
  })

  it('boss death advances mid-run stages and clears only on the final stage', () => {
    const { map, storage } = makeStorage()
    vi.stubGlobal('localStorage', storage)

    // Mid-run: defeating a non-final boss advances to the next stage.
    const mid = createGame(7, 0)
    mid.phase = 'boss'
    mid.score = 500
    addScore(mid, 500)
    addBoss(mid, { alive: false })
    stepGame(mid, emptyInput(), STEP)
    expect(mid.phase).toBe('playing')
    expect(mid.stageIndex).toBe(1)
    expect(mid.stageTime).toBe(0)
    expect(mid.spawnIndex).toBe(0)
    expect(mid.boss).toBeNull()
    expect(mid.events.filter((e) => e.type === 'stageClear')).toHaveLength(1)
    expect(mid.events.filter((e) => e.type === 'stageAdvance')).toHaveLength(1)
    expect(mid.player.bombs).toBe(PLAYER_START_BOMBS + 1)
    expect(map.get('mantaray.hiscore.v1')).toBe('1000')

    // Final stage: boss death clears the run and saves hiScore once.
    const final = createGame(7, 0)
    final.phase = 'boss'
    final.stageIndex = TOTAL_STAGES - 1
    final.score = 500
    addScore(final, 500)
    addBoss(final, { alive: false })
    stepGame(final, emptyInput(), STEP)
    expect(final.phase).toBe('clear')
    expect(final.events.filter((e) => e.type === 'stageClear')).toHaveLength(1)
    expect(final.events.filter((e) => e.type === 'stageAdvance')).toHaveLength(0)
    expect(map.get('mantaray.hiscore.v1')).toBe('1000')

    stepGame(final, emptyInput(), STEP)
    expect(final.events.filter((e) => e.type === 'stageClear')).toHaveLength(1)
  })

  it('saves hiScore on gameOver without throwing and only once', () => {
    const { storage, map } = makeStorage()
    vi.stubGlobal('localStorage', storage)
    const state = createGame(9, 300)
    state.lives = 0
    state.player.invuln = 0
    state.player.alive = true
    addEnemy(state, { x: state.player.x, y: state.player.y, radius: 12 })
    stepGame(state, emptyInput(), STEP)
    expect(state.gameOver).toBe(true)
    expect(state.phase).toBe('playing')
    expect(map.get('mantaray.hiscore.v1')).toBe('300')
    const savedTime = state.time
    stepGame(state, emptyInput(), STEP)
    expect(state.time).toBe(savedTime)

    const throwing = {
      getItem: () => {
        throw new Error('no storage')
      },
      setItem: () => {
        throw new Error('no storage')
      },
    } as unknown as Storage
    vi.stubGlobal('localStorage', throwing)
    const bossState = createGame(10, 50)
    bossState.phase = 'boss'
    bossState.stageIndex = TOTAL_STAGES - 1
    addBoss(bossState, { alive: false })
    expect(() => stepGame(bossState, emptyInput(), STEP)).not.toThrow()
    expect(bossState.phase).toBe('clear')
  })
})

describe('stage theme registry', () => {
  it('every stage defines a theme and themes are distinct in order', () => {
    const themes = STAGES.map((stage) => stage.theme)
    expect(themes.every((theme) => theme !== undefined)).toBe(true)
    expect(themes).toEqual(['coast', 'sea', 'storm', 'reef', 'trench', 'nest'])
    expect(new Set(themes).size).toBe(TOTAL_STAGES)
  })
})
