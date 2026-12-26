import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  SCORE_BOSS,
  SCORE_MEDAL,
  STEP,
  WORLD_H,
  WORLD_W,
} from '../src/sim/constants'
import { damageBoss, spawnBoss, updateBoss } from '../src/sim/boss'
import { resolveCollisions } from '../src/sim/collision'
import { createGame, stepGame, updateBullets } from '../src/sim/engine'
import { damageEnemy, spawnEnemy, spawnEnemyBullet } from '../src/sim/enemies'
import { loadHiScore } from '../src/sim/scoring'
import { STAGE1 } from '../src/sim/stage1'
import { TOTAL_STAGES } from '../src/sim/stages'
import type { Bullet, GameState, InputState, SpawnEvent } from '../src/sim/types'
import { emptyInput } from '../src/sim/types'
import { updatePlayerWeapons, useBomb } from '../src/sim/weapons'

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

function makeBullet(overrides: Partial<Bullet> = {}): Bullet {
  return {
    id: 10_000,
    owner: 'player',
    x: 240,
    y: 300,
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
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('full-engine integration (real sim modules, no mocks)', () => {
  it('fires while holding fire, kills an enemy, scores, drops and collects a pickup', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.events.length = 0
    const heli = spawnEnemy(state, {
      time: 0,
      kind: 'heli',
      x: 240,
      y: 300,
      targetX: 240,
      targetY: 300,
      hp: 11, // scripted red (vulcan) carrier marker
    })

    let sawPlayerBullet = false
    let sawHit = false
    let sawExplosion = false
    let killed = false
    for (let i = 0; i < 240 && !killed; i++) {
      const input: InputState = { ...emptyInput(), fire: true }
      if (heli.x - state.player.x > 3) input.right = true
      else if (heli.x - state.player.x < -3) input.left = true
      stepGame(state, input, STEP)
      if (state.bullets.some((b) => b.owner === 'player')) sawPlayerBullet = true
      for (const ev of state.events) {
        if (ev.type === 'hit') sawHit = true
        if (ev.type === 'explosion') sawExplosion = true
      }
      state.events.length = 0
      if (!heli.alive) killed = true
    }

    expect(sawPlayerBullet).toBe(true)
    expect(sawHit).toBe(true)
    expect(sawExplosion).toBe(true)
    expect(killed).toBe(true)
    expect(heli.alive).toBe(false)
    expect(state.score).toBeGreaterThanOrEqual(500)

    const pickup = state.pickups.find((p) => p.kind === 'red')
    expect(pickup, 'heli dropped its scripted red pickup').toBeDefined()

    // Keep enemy shots from interfering with the pickup-collection check.
    state.bullets = state.bullets.filter((b) => b.owner !== 'enemy')
    let collected = false
    for (let i = 0; i < 600 && !collected; i++) {
      const input: InputState = { ...emptyInput() }
      if (pickup && pickup.alive) {
        if (pickup.x - state.player.x > 3) input.right = true
        else if (pickup.x - state.player.x < -3) input.left = true
      }
      stepGame(state, input, STEP)
      for (const ev of state.events) {
        if (ev.type === 'powerup' && ev.kind === 'red') collected = true
      }
      state.events.length = 0
    }

    expect(collected).toBe(true)
    expect(state.player.weapon).toBe('vulcan')
    expect(state.player.weaponLevel).toBe(2)
    expect(state.pickups).toHaveLength(0)
  })

  it('bomb clears enemy bullets and damages the boss through the engine', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    boss.phase = 1
    boss.hp = boss.maxHp
    boss.x = 240
    boss.y = 130
    boss.fireTimer = -1000
    state.player.bombs = 2
    state.player.invuln = 0
    state.events.length = 0

    spawnEnemyBullet(state, 100, 100, 0, 0, 'enemy-orb', 5, 1)
    spawnEnemyBullet(state, 200, 200, 0, 0, 'enemy-orb', 5, 1)
    const hpBefore = boss.hp
    const bombsBefore = state.player.bombs

    stepGame(state, { ...emptyInput(), bomb: true }, STEP)

    expect(state.player.bombs).toBe(bombsBefore - 1)
    expect(state.bombsUsed).toBe(1)
    expect(state.bullets.filter((b) => b.owner === 'enemy')).toHaveLength(0)
    expect(boss.hp).toBe(hpBefore - 120)
    expect(state.events.some((e) => e.type === 'bomb')).toBe(true)
    expect(state.events.some((e) => e.type === 'sfx' && e.name === 'bomb')).toBe(true)

    // Bomb input is edge-triggered: the next step must not consume another bomb.
    stepGame(state, emptyInput(), STEP)
    expect(state.player.bombs).toBe(bombsBefore - 1)
  })

  it('player death consumes reserve ships, respawns, then sets gameOver', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.events.length = 0

    const hitPlayerWithBullet = () => {
      state.player.invuln = 0
      spawnEnemyBullet(state, state.player.x, state.player.y, 0, 0, 'enemy-orb', 5, 1)
      stepGame(state, emptyInput(), STEP)
      state.events.length = 0
      // Clear lingering bullets (invulnerable players no longer vacuum them).
      state.bullets = state.bullets.filter((b) => b.owner !== 'enemy')
    }
    const waitForRespawn = () => {
      for (let i = 0; i < Math.ceil(1.5 / STEP); i++) stepGame(state, emptyInput(), STEP)
      state.events.length = 0
    }

    expect(state.lives).toBe(2)
    hitPlayerWithBullet()
    expect(state.lives).toBe(1)
    expect(state.player.alive).toBe(false)
    expect(state.gameOver).toBe(false)
    expect(state.player.respawnTimer).toBeGreaterThan(0)

    waitForRespawn()
    expect(state.player.alive).toBe(true)
    expect(state.player.invuln).toBeGreaterThan(0)
    expect(state.lives).toBe(1)

    hitPlayerWithBullet()
    expect(state.lives).toBe(0)
    expect(state.player.alive).toBe(false)
    expect(state.gameOver).toBe(false)

    waitForRespawn()
    expect(state.player.alive).toBe(true)
    expect(state.lives).toBe(0)

    hitPlayerWithBullet()
    expect(state.lives).toBe(0)
    expect(state.player.alive).toBe(false)
    expect(state.player.respawnTimer).toBe(0)
    expect(state.gameOver).toBe(true)

    const timeAtGameOver = state.time
    stepGame(state, emptyInput(), STEP)
    expect(state.time).toBe(timeAtGameOver)
  })

  it('boss death sets phase clear, emits stageClear once and persists hiScore', () => {
    const { map, storage } = makeStorage()
    vi.stubGlobal('localStorage', storage)

    const state = createGame(1, 0)
    state.spawnIndex = STAGE1.spawns.length
    state.stageIndex = TOTAL_STAGES - 1
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    boss.phase = 1
    boss.hp = 4
    boss.x = 240
    boss.y = 130
    boss.fireTimer = -1000
    state.player.x = 240
    state.player.y = 400
    state.events.length = 0

    let stageClearEvents = 0
    for (let i = 0; i < 600; i++) {
      if ((state.phase as string) === 'clear') break
      stepGame(state, { ...emptyInput(), fire: true }, STEP)
      for (const ev of state.events) {
        if (ev.type === 'stageClear') stageClearEvents++
      }
      state.events.length = 0
    }

    expect(state.phase).toBe('clear')
    expect(state.gameOver).toBe(false)
    expect(boss.alive).toBe(false)
    expect(stageClearEvents).toBe(1)
    expect(state.score).toBeGreaterThanOrEqual(SCORE_BOSS)
    expect(map.get('mantaray.hiscore.v1')).toBe(String(state.hiScore))
    expect(loadHiScore()).toBe(state.hiScore)

    // Guard prevents duplicate stageClear events after the stage is clear.
    stepGame(state, emptyInput(), STEP)
    expect(state.events.filter((e) => e.type === 'stageClear')).toHaveLength(0)
  })

  it('is deterministic: same seed + inputs produce identical JSON state', () => {
    const run = (): string => {
      const state = createGame(24680)
      for (let i = 0; i < 1200; i++) {
        const leg = Math.floor(i / 90) % 4
        const input: InputState = {
          ...emptyInput(),
          fire: true,
          right: leg === 0,
          up: leg === 1,
          left: leg === 2,
          down: leg === 3,
          bomb: i === 600,
        }
        stepGame(state, input, STEP)
      }
      return JSON.stringify(state)
    }
    const first = run()
    const second = run()
    expect(second).toBe(first)
    expect(JSON.parse(second)).toEqual(JSON.parse(first))
  })

  it('runs a 400 s simulation without exceptions or non-finite state', () => {
    const state = createGame(31337)
    state.lives = 999
    state.events.length = 0
    expect(() => {
      for (let i = 0; i < 400 * 60; i++) {
        const input: InputState = {
          ...emptyInput(),
          // No fire: the boss stays alive so the whole 400 s exercises the sim.
          right: Math.floor(state.time / 2) % 2 === 0,
          left: Math.floor(state.time / 2) % 2 === 1,
          up: Math.floor(state.time / 4) % 2 === 0,
        }
        stepGame(state, input, STEP)
        if (state.events.length > 400) state.events.length = 0
      }
    }).not.toThrow()
    expect(state.time).toBeGreaterThan(399)
    expect(state.time).toBeLessThanOrEqual(400)
    assertFinite(state)
  })
})

describe('review regressions (integration)', () => {
  it('piercing laser damages each enemy and the boss only once per bullet', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.player.weapon = 'laser'
    state.player.weaponLevel = 1
    state.player.missileLevel = 0
    state.player.fireCooldown = 0
    state.player.x = 240
    state.player.y = 720
    const first = spawnEnemy(state, {
      time: 0,
      kind: 'fighter',
      x: 240,
      y: 450,
      targetX: 240,
      targetY: 450,
      hp: 100,
    })
    const second = spawnEnemy(state, {
      time: 0,
      kind: 'fighter',
      x: 240,
      y: 400,
      targetX: 240,
      targetY: 400,
      hp: 100,
    })
    state.events.length = 0

    updatePlayerWeapons(state, { ...emptyInput(), fire: true }, STEP)
    for (let i = 0; i < 120; i++) {
      updateBullets(state, STEP)
      resolveCollisions(state)
      state.bullets = state.bullets.filter((b) => b.alive)
      state.events.length = 0
    }
    expect(first.hp).toBe(92)
    expect(second.hp).toBe(92)

    const bossState = createGame(1)
    bossState.spawnIndex = STAGE1.spawns.length
    bossState.phase = 'boss'
    bossState.player.weapon = 'laser'
    bossState.player.weaponLevel = 1
    bossState.player.missileLevel = 0
    bossState.player.fireCooldown = 0
    bossState.player.x = 240
    bossState.player.y = 720
    bossState.boss = {
      x: 240,
      y: 130,
      hp: 1000,
      maxHp: 1000,
      phase: 1,
      timer: 0,
      fireTimer: 0,
      age: 0,
      alive: true,
      radius: 56,
    }
    bossState.events.length = 0

    updatePlayerWeapons(bossState, { ...emptyInput(), fire: true }, STEP)
    for (let i = 0; i < 120; i++) {
      updateBullets(bossState, STEP)
      resolveCollisions(bossState)
      bossState.bullets = bossState.bullets.filter((b) => b.alive)
      bossState.events.length = 0
    }
    expect(bossState.boss.hp).toBe(992)
  })

  it('boss death wins the step even if enemy bullets/body overlap the player', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.stageIndex = TOTAL_STAGES - 1
    state.phase = 'boss'
    state.player.x = 240
    state.player.y = 500
    state.player.invuln = 0
    state.boss = {
      x: 240,
      y: 300,
      hp: 1,
      maxHp: 3600,
      phase: 1,
      timer: 0,
      fireTimer: -1000,
      age: 0,
      alive: true,
      radius: 56,
    }
    state.bullets.push(makeBullet({ owner: 'player', x: 240, y: 300, damage: 5 }))
    spawnEnemyBullet(state, state.player.x, state.player.y, 0, 0, 'enemy-orb', 5, 1)
    const enemy = spawnEnemy(state, {
      time: 0,
      kind: 'turret',
      x: state.player.x,
      y: state.player.y,
      targetX: state.player.x,
      targetY: state.player.y,
      hp: 50,
    })
    state.events.length = 0

    stepGame(state, emptyInput(), STEP)

    expect(state.boss!.alive).toBe(false)
    expect(state.phase).toBe('clear')
    expect(state.gameOver).toBe(false)
    expect(state.player.alive).toBe(true)
    expect(state.lives).toBe(2)
    expect(state.events.some((e) => e.type === 'playerHit')).toBe(false)
    expect(state.events.some((e) => e.type === 'stageClear')).toBe(true)
    expect(state.bullets.some((b) => b.owner === 'enemy')).toBe(false)
    expect(enemy.alive).toBe(true)
  })

  it('invulnerable player passes through bullets and does not ram-kill enemies', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.player.x = 240
    state.player.y = 500
    state.player.invuln = 1
    const bullet = spawnEnemyBullet(state, 240, 500, 0, 0, 'enemy-orb', 5, 1)
    const enemy = spawnEnemy(state, {
      time: 0,
      kind: 'turret',
      x: 240,
      y: 500,
      targetX: 240,
      targetY: 500,
      hp: 30,
    })
    state.events.length = 0

    resolveCollisions(state)

    expect(bullet.alive).toBe(true)
    expect(enemy.alive).toBe(true)
    expect(state.player.alive).toBe(true)
    expect(state.lives).toBe(2)
    expect(state.score).toBe(0)
    expect(state.events).toHaveLength(0)

    // Sanity: the same contact is lethal once invulnerability ends.
    state.player.invuln = 0
    resolveCollisions(state)
    expect(bullet.alive).toBe(false)
    expect(state.player.alive).toBe(false)
    expect(state.lives).toBe(1)
  })

  it('bomb spares off-screen enemies and damages on-screen ones', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.player.bombs = 2
    state.player.invuln = 0
    const make = (x: number, y: number) =>
      spawnEnemy(state, {
        time: 0,
        kind: 'fighter',
        x,
        y,
        targetX: x,
        targetY: y,
        hp: 100,
      } as SpawnEvent)
    const top = make(100, -30)
    const left = make(-30, 100)
    const bottom = make(100, WORLD_H + 30)
    const right = make(WORLD_W + 30, 100)
    const onScreen = make(240, 300)

    useBomb(state)

    expect(top.hp).toBe(100)
    expect(left.hp).toBe(100)
    expect(bottom.hp).toBe(100)
    expect(right.hp).toBe(100)
    expect(onScreen.hp).toBe(40)
    expect(state.player.bombs).toBe(1)
  })

  it('helis use a deterministic per-state drop counter, independent of ids', () => {
    const kill = (state: GameState, nextId: number): string => {
      state.nextId = nextId
      const heli = spawnEnemy(state, {
        time: 0,
        kind: 'heli',
        x: 200,
        y: 150,
        targetX: 200,
        targetY: 150,
      })
      damageEnemy(state, heli, 9999, 200, 150)
      return state.pickups[state.pickups.length - 1].kind
    }

    const a = createGame(42)
    expect([1000, 501, 77, 2].map((id) => kill(a, id))).toEqual([
      'red',
      'blue',
      'missile',
      'bomb',
    ])

    const b = createGame(42)
    expect([9, 8, 7, 6].map((id) => kill(b, id))).toEqual(['red', 'blue', 'missile', 'bomb'])
  })

  it('boss is invulnerable during entry and emits a single phase-1 transition', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    state.events.length = 0

    damageBoss(state, boss, 99999, 240, 0)
    expect(boss.hp).toBe(boss.maxHp)
    expect(boss.alive).toBe(true)
    expect(boss.phase).toBe(0)
    expect(state.events).toHaveLength(0)

    for (let i = 0; i < 130; i++) updateBoss(state, STEP)
    expect(boss.phase).toBe(1)
    expect(boss.y).toBeCloseTo(130, 1)
    expect(state.events.filter((e) => e.type === 'bossPhase' && e.phase === 1)).toHaveLength(1)
    expect(
      state.events.filter((e) => e.type === 'sfx' && e.name === 'boss_warn'),
    ).toHaveLength(1)

    state.events.length = 0
    boss.hp = boss.maxHp * 0.3
    updateBoss(state, STEP)
    expect(boss.phase).toBe(3)
    expect(state.events.filter((e) => e.type === 'bossPhase' && e.phase === 3)).toHaveLength(1)
    expect(
      state.events.filter((e) => e.type === 'sfx' && e.name === 'boss_warn'),
    ).toHaveLength(1)
  })

  it('stepGame ignores invalid dt and clamps absurdly large dt', () => {
    const state = createGame(7)
    const snapshot = JSON.stringify(state)
    for (const dt of [Number.NaN, Number.POSITIVE_INFINITY, 0, -0.1]) {
      stepGame(state, emptyInput(), dt)
      expect(JSON.stringify(state)).toBe(snapshot)
    }
    stepGame(state, emptyInput(), 10)
    expect(state.time).toBeCloseTo(0.25)
    expect(Number.isFinite(state.time)).toBe(true)
  })

  it('collecting a medal pickup awards SCORE_MEDAL and updates hiScore', () => {
    const state = createGame(1)
    state.spawnIndex = STAGE1.spawns.length
    state.player.x = 240
    state.player.y = 600
    // Drop a medal directly over the player through the real pickup path.
    state.pickups.push({
      id: state.nextId++,
      kind: 'medal',
      x: state.player.x,
      y: state.player.y,
      vx: 0,
      vy: 0,
      age: 0,
      alive: true,
    })
    stepGame(state, emptyInput(), STEP)
    expect(state.score).toBe(SCORE_MEDAL)
    expect(state.hiScore).toBe(SCORE_MEDAL)
  })
})
