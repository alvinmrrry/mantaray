import { describe, expect, it } from 'vitest'
import { SCORE_BOSS, STEP, WORLD_H, WORLD_W } from '../src/sim/constants'
import { createGame } from '../src/sim/engine'
import { STAGE1 } from '../src/sim/stage1'
import { STAGES } from '../src/sim/stages'
import {
  damageEnemy,
  spawnEnemy,
  updateEnemies,
  updateSpawning,
} from '../src/sim/enemies'
import { BOSS_PROFILES, damageBoss, spawnBoss, updateBoss } from '../src/sim/boss'
import type { Enemy, GameState, SpawnEvent } from '../src/sim/types'

function expectFiniteEnemy(enemy: Enemy): void {
  expect(Number.isFinite(enemy.x)).toBe(true)
  expect(Number.isFinite(enemy.y)).toBe(true)
  expect(Number.isFinite(enemy.vx)).toBe(true)
  expect(Number.isFinite(enemy.vy)).toBe(true)
  expect(Number.isFinite(enemy.hp)).toBe(true)
}

function expectFiniteBullets(state: GameState): void {
  for (const b of state.bullets) {
    expect(Number.isFinite(b.x)).toBe(true)
    expect(Number.isFinite(b.y)).toBe(true)
    expect(Number.isFinite(b.vx)).toBe(true)
    expect(Number.isFinite(b.vy)).toBe(true)
  }
}

describe('STAGE1 timeline', () => {
  it('is pre-expanded, sorted, bounded and uses all five enemy kinds', () => {
    expect(STAGE1.duration).toBe(STAGE1.bossEnterTime)
    expect(STAGE1.bossEnterTime).toBeGreaterThanOrEqual(60)
    expect(STAGE1.bossEnterTime).toBeLessThanOrEqual(75)
    expect(STAGE1.spawns.length).toBeGreaterThanOrEqual(30)
    expect(STAGE1.spawns.length).toBeLessThanOrEqual(50)

    const kinds = new Set(STAGE1.spawns.map((ev) => ev.kind))
    for (const kind of ['fighter', 'diver', 'heli', 'turret', 'tank'] as const) {
      expect(kinds.has(kind)).toBe(true)
    }

    let lastTime = -Infinity
    for (const ev of STAGE1.spawns) {
      expect(ev.time).toBeGreaterThanOrEqual(lastTime)
      lastTime = ev.time
      expect(ev.time).toBeGreaterThanOrEqual(0)
      expect(ev.time).toBeLessThan(STAGE1.bossEnterTime)
      expect(ev.count).toBeUndefined()
      expect(ev.interval).toBeUndefined()
      expect(Number.isFinite(ev.x)).toBe(true)
      expect(Number.isFinite(ev.y)).toBe(true)
      expect(ev.x).toBeGreaterThanOrEqual(40)
      expect(ev.x).toBeLessThanOrEqual(440)
      if (ev.kind === 'turret' || ev.kind === 'tank') {
        expect(ev.targetX).toBeDefined()
        expect(ev.targetY).toBeDefined()
        expect(Number.isFinite(ev.targetX)).toBe(true)
        expect(Number.isFinite(ev.targetY)).toBe(true)
      } else {
        expect(ev.y).toBeGreaterThanOrEqual(-30)
        expect(ev.y).toBeLessThanOrEqual(60)
      }
    }
  })
})

describe('spawning', () => {
  it('fires each spawn event once as time advances and increments spawnIndex', () => {
    const state = createGame(42)
    const first = STAGE1.spawns[0]
    state.stageTime = first.time - 0.01
    updateSpawning(state, STEP)
    expect(state.spawnIndex).toBe(0)
    expect(state.enemies.length).toBe(0)

    const targetTime = STAGE1.spawns[8].time
    state.stageTime = targetTime
    updateSpawning(state, STEP)
    const expected = STAGE1.spawns.filter((ev) => ev.time <= targetTime).length
    expect(state.spawnIndex).toBe(expected)
    expect(state.enemies.length).toBe(expected)

    const enemyCount = state.enemies.length
    updateSpawning(state, STEP)
    state.stageTime += STEP
    updateSpawning(state, STEP)
    expect(state.spawnIndex).toBe(expected)
    expect(state.enemies.length).toBe(enemyCount)
  })

  it('triggers boss warning, phase change and spawn exactly once at bossEnterTime', () => {
    const state = createGame(7)
    state.spawnIndex = STAGE1.spawns.length
    state.stageTime = STAGE1.bossEnterTime - 0.01
    updateSpawning(state, STEP)
    expect(state.phase).toBe('playing')
    expect(state.boss).toBeNull()

    state.stageTime = STAGE1.bossEnterTime
    state.events.length = 0
    updateSpawning(state, STEP)
    expect(state.phase).toBe('boss')
    expect(state.boss).not.toBeNull()
    expect(state.boss?.alive).toBe(true)
    expect(state.events.filter((ev) => ev.type === 'bossWarn').length).toBe(1)

    updateSpawning(state, STEP)
    state.stageTime += 2
    updateSpawning(state, STEP)
    expect(state.events.filter((ev) => ev.type === 'bossWarn').length).toBe(1)
    expect(state.phase).toBe('boss')
  })

  it('spawnEnemy applies per-kind stats and hp/target overrides', () => {
    const state = createGame(1)
    const expectations = {
      fighter: { hp: 4, radius: 13, score: 100 },
      diver: { hp: 6, radius: 11, score: 150 },
      heli: { hp: 40, radius: 20, score: 500 },
      turret: { hp: 25, radius: 16, score: 300 },
      tank: { hp: 60, radius: 20, score: 800 },
    } as const

    for (const kind of Object.keys(expectations) as Array<keyof typeof expectations>) {
      const ev: SpawnEvent = { time: 0, kind, x: 100, y: 50, targetX: 120, targetY: 180 }
      const enemy = spawnEnemy(state, ev)
      expect(enemy.kind).toBe(kind)
      expect(enemy.hp).toBe(expectations[kind].hp)
      expect(enemy.maxHp).toBe(expectations[kind].hp)
      expect(enemy.radius).toBe(expectations[kind].radius)
      expect(enemy.score).toBe(expectations[kind].score)
      expect(enemy.targetX).toBe(120)
      expect(enemy.targetY).toBe(180)
      expect(enemy.alive).toBe(true)
    }

    const overrideEv: SpawnEvent = { time: 0, kind: 'fighter', x: 200, y: 10, hp: 9 }
    const override = spawnEnemy(state, overrideEv, 210, 20)
    expect(override.hp).toBe(9)
    expect(override.maxHp).toBe(9)
    expect(override.x).toBe(210)
    expect(override.y).toBe(20)
    expect(override.targetX).toBe(200)
    expect(override.targetY).toBe(10)
  })
})

describe('enemy AI', () => {
  it('moves and fires for every enemy kind without producing NaN', () => {
    const cases: Array<{ ev: SpawnEvent; texture: string }> = [
      {
        ev: { time: 0, kind: 'fighter', x: 240, y: -30, targetX: 240, targetY: 120 },
        texture: 'enemy-orb',
      },
      {
        ev: { time: 0, kind: 'diver', x: 120, y: -30 },
        texture: 'enemy-needle',
      },
      {
        ev: { time: 0, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 150 },
        texture: 'enemy-orb',
      },
      {
        ev: { time: 0, kind: 'turret', x: 200, y: 450, targetX: 200, targetY: 450 },
        texture: 'enemy-needle',
      },
      {
        ev: { time: 0, kind: 'tank', x: 200, y: 500, targetX: 200, targetY: 500 },
        texture: 'enemy-big',
      },
    ]

    for (const { ev, texture } of cases) {
      const state = createGame(123)
      const enemy = spawnEnemy(state, ev)
      for (let i = 0; i < 240; i++) {
        updateEnemies(state, STEP)
      }
      expectFiniteEnemy(enemy)
      expect(state.bullets.length).toBeGreaterThan(0)
      expect(state.bullets.some((b) => b.owner === 'enemy')).toBe(true)
      expect(state.bullets.some((b) => b.texture === texture)).toBe(true)
      expectFiniteBullets(state)
      for (const b of state.bullets) {
        expect(b.owner).toBe('enemy')
        expect(Math.hypot(b.vx, b.vy)).toBeGreaterThan(0)
      }
    }
  })

  it('heli fires a 3-way spread and turret fires a 3-shot burst', () => {
    const heliState = createGame(3)
    const heli = spawnEnemy(heliState, {
      time: 0,
      kind: 'heli',
      x: 150,
      y: 150,
      targetX: 150,
      targetY: 150,
    })
    heli.fireTimer = 0
    updateEnemies(heliState, STEP)
    expect(heli.phase).toBe(1)
    expect(heliState.bullets.filter((b) => b.texture === 'enemy-orb').length).toBe(3)

    const turretState = createGame(4)
    const turret = spawnEnemy(turretState, {
      time: 0,
      kind: 'turret',
      x: 200,
      y: 400,
      targetX: 200,
      targetY: 400,
    })
    turret.phase = 1
    turret.fireTimer = 0
    for (let i = 0; i < 30; i++) updateEnemies(turretState, STEP)
    expect(turretState.bullets.filter((b) => b.texture === 'enemy-needle').length).toBe(3)
  })

  it('culls enemies after their lifetime or once they leave the playfield', () => {
    const fighterState = createGame(5)
    const fighter = spawnEnemy(fighterState, {
      time: 0,
      kind: 'fighter',
      x: 240,
      y: 100,
      targetX: 240,
      targetY: 100,
    })
    for (let i = 0; i < 60 * 15; i++) updateEnemies(fighterState, STEP)
    expect(fighter.alive).toBe(false)

    const diverState = createGame(5)
    const diver = spawnEnemy(diverState, {
      time: 0,
      kind: 'diver',
      x: 60,
      y: WORLD_H - 10,
    })
    for (let i = 0; i < 60 * 3; i++) updateEnemies(diverState, STEP)
    expect(diver.alive).toBe(false)

    const heliState = createGame(5)
    const heli = spawnEnemy(heliState, {
      time: 0,
      kind: 'heli',
      x: 150,
      y: 150,
      targetX: 150,
      targetY: 150,
    })
    heli.phase = 1
    heli.age = 13.8
    for (let i = 0; i < 60 * 4; i++) updateEnemies(heliState, STEP)
    expect(heli.alive).toBe(false)
  })
})

describe('enemy damage and drops', () => {
  it('applies damage, emits hits, and kills with score, explosion and sfx', () => {
    const state = createGame(99)
    const enemy = spawnEnemy(state, {
      time: 0,
      kind: 'fighter',
      x: 240,
      y: 120,
      targetX: 240,
      targetY: 120,
    })
    state.events.length = 0

    damageEnemy(state, enemy, 1, 240, 120)
    expect(enemy.alive).toBe(true)
    expect(enemy.hp).toBe(enemy.maxHp - 1)
    expect(
      state.events.some((ev) => ev.type === 'hit' && ev.x === 240 && ev.y === 120),
    ).toBe(true)

    const scoreBefore = state.score
    damageEnemy(state, enemy, enemy.hp + 5, 241, 121)
    expect(enemy.alive).toBe(false)
    expect(state.score).toBe(scoreBefore + enemy.score)
    expect(state.events.filter((ev) => ev.type === 'explosion').length).toBe(1)
    expect(
      state.events.some((ev) => ev.type === 'sfx' && ev.name === 'explosion_small'),
    ).toBe(true)

    const eventCount = state.events.length
    const scoreAfter = state.score
    damageEnemy(state, enemy, 10, 0, 0)
    expect(state.score).toBe(scoreAfter)
    expect(state.events.length).toBe(eventCount)
  })

  it('helis always drop cycling powerups and use big explosions', () => {
    const expected = ['red', 'blue', 'missile', 'bomb'] as const
    const state = createGame(11)
    for (let i = 0; i < 4; i++) {
      state.nextId = i + 4 // ids 4, 5, 6, 7 => cycling index 0..3
      const heli = spawnEnemy(state, {
        time: 0,
        kind: 'heli',
        x: 200,
        y: 150,
        targetX: 200,
        targetY: 150,
      })
      expect(heli.id).toBe(i + 4)
      state.events.length = 0
      state.pickups.length = 0
      damageEnemy(state, heli, 999, 200, 150)
      expect(heli.alive).toBe(false)
      expect(state.pickups.length).toBe(1)
      expect(state.pickups[0].kind).toBe(expected[(i + 4) % 4])
      expect(
        state.events.some((ev) => ev.type === 'sfx' && ev.name === 'explosion_big'),
      ).toBe(true)
    }
  })

  it('tank drops one of missile, bomb or medal', () => {
    const state = createGame(17)
    const tank = spawnEnemy(state, {
      time: 0,
      kind: 'tank',
      x: 240,
      y: 500,
      targetX: 240,
      targetY: 500,
    })
    damageEnemy(state, tank, 999, 240, 500)
    expect(state.pickups.length).toBe(1)
    expect(['missile', 'bomb', 'medal']).toContain(state.pickups[0].kind)
  })
})

describe('stage 1 boss', () => {
  it('spawns with expected initial state', () => {
    const state = createGame(21)
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    expect(boss).not.toBeNull()
    expect(boss.alive).toBe(true)
    expect(boss.phase).toBe(0)
    expect(boss.x).toBe(WORLD_W / 2)
    expect(boss.y).toBeLessThan(0)
    expect(boss.maxHp).toBeGreaterThanOrEqual(1200)
    expect(boss.radius).toBeGreaterThan(40)
    expect(boss.hp).toBe(boss.maxHp)
  })

  it('enters to y≈130, transitions to phase 1 once, then fires spread fans', () => {
    const state = createGame(22)
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    state.events.length = 0

    for (let i = 0; i < 30; i++) updateBoss(state, STEP)
    expect(boss.phase).toBe(0)
    expect(state.bullets.length).toBe(0)

    for (let i = 0; i < 120; i++) updateBoss(state, STEP)
    expect(boss.phase).toBe(1)
    expect(boss.y).toBeCloseTo(130, 1)
    expect(state.events.filter((ev) => ev.type === 'bossPhase' && ev.phase === 1).length).toBe(1)
    expect(state.events.filter((ev) => ev.type === 'sfx' && ev.name === 'boss_warn').length).toBe(1)

    state.bullets.length = 0
    for (let i = 0; i < 90; i++) updateBoss(state, STEP)
    const orbs = state.bullets.filter((b) => b.texture === 'enemy-orb')
    expect(orbs.length).toBeGreaterThanOrEqual(7)
    expectFiniteBullets(state)
    expect(Number.isFinite(boss.x)).toBe(true)
    expect(Number.isFinite(boss.y)).toBe(true)
    expect(boss.x).toBeGreaterThanOrEqual(120)
    expect(boss.x).toBeLessThanOrEqual(360)
  })

  it('transitions phases at hp thresholds once each and fires phase patterns', () => {
    const state = createGame(23)
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    for (let i = 0; i < 130; i++) updateBoss(state, STEP)
    expect(boss.phase).toBe(1)

    state.events.length = 0
    boss.hp = boss.maxHp * 0.6
    updateBoss(state, STEP)
    expect(boss.phase).toBe(2)
    expect(state.events.filter((ev) => ev.type === 'bossPhase' && ev.phase === 2).length).toBe(1)
    expect(state.events.filter((ev) => ev.type === 'sfx' && ev.name === 'boss_warn').length).toBe(1)
    updateBoss(state, STEP)
    expect(state.events.filter((ev) => ev.type === 'bossPhase' && ev.phase === 2).length).toBe(1)

    state.bullets.length = 0
    state.events.length = 0
    for (let i = 0; i < 60; i++) updateBoss(state, STEP)
    expect(state.bullets.some((b) => b.texture === 'enemy-needle')).toBe(true)
    expect(state.bullets.some((b) => b.texture === 'enemy-big')).toBe(true)

    boss.hp = boss.maxHp * 0.3
    updateBoss(state, STEP)
    expect(boss.phase).toBe(3)
    expect(state.events.filter((ev) => ev.type === 'bossPhase' && ev.phase === 3).length).toBe(1)
    updateBoss(state, STEP)
    expect(state.events.filter((ev) => ev.type === 'bossPhase' && ev.phase === 3).length).toBe(1)

    state.bullets.length = 0
    for (let i = 0; i < 60; i++) updateBoss(state, STEP)
    expect(state.bullets.filter((b) => b.texture === 'enemy-orb').length).toBeGreaterThanOrEqual(12)
    expect(state.bullets.some((b) => b.texture === 'enemy-needle')).toBe(true)
    expectFiniteBullets(state)
  })

  it('damageBoss reduces hp, transitions phases, then kills with effects and score', () => {
    const state = createGame(24)
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    for (let i = 0; i < 130; i++) updateBoss(state, STEP)
    state.events.length = 0

    const hpBefore = boss.hp
    damageBoss(state, boss, 100, 230, 150)
    expect(boss.hp).toBe(hpBefore - 100)
    expect(boss.alive).toBe(true)
    expect(state.events.some((ev) => ev.type === 'hit' && ev.x === 230 && ev.y === 150)).toBe(true)

    state.events.length = 0
    damageBoss(state, boss, boss.hp - boss.maxHp * 0.5, 230, 150)
    expect(boss.phase).toBe(2)
    expect(state.events.some((ev) => ev.type === 'bossPhase' && ev.phase === 2)).toBe(true)

    state.events.length = 0
    const scoreBefore = state.score
    damageBoss(state, boss, 99999, 240, 160)
    expect(boss.alive).toBe(false)
    expect(boss.hp).toBe(0)

    const explosions = state.events.filter((ev) => ev.type === 'explosion')
    expect(explosions.length).toBeGreaterThanOrEqual(4)
    for (const blast of explosions) {
      expect(blast.scale).toBeGreaterThanOrEqual(1.5)
      expect(blast.scale).toBeLessThanOrEqual(2.5)
      expect(Number.isFinite(blast.x)).toBe(true)
      expect(Number.isFinite(blast.y)).toBe(true)
    }
    expect(state.events.some((ev) => ev.type === 'sfx' && ev.name === 'explosion_big')).toBe(true)
    expect(state.events.some((ev) => ev.type === 'shake' && ev.intensity === 0.02)).toBe(true)
    expect(state.score).toBe(scoreBefore + SCORE_BOSS)
    expect(state.phase).toBe('boss')

    const eventCount = state.events.length
    const bulletCount = state.bullets.length
    updateBoss(state, STEP)
    expect(state.events.length).toBe(eventCount)
    expect(state.bullets.length).toBe(bulletCount)
    damageBoss(state, boss, 50, 0, 0)
    expect(state.score).toBe(scoreBefore + SCORE_BOSS)
  })

  it('keeps boss and bullets finite during a long fight', () => {
    const state = createGame(25)
    state.phase = 'boss'
    spawnBoss(state)
    for (let i = 0; i < 60 * 8; i++) {
      updateBoss(state, STEP)
      const boss = state.boss!
      expect(Number.isFinite(boss.x)).toBe(true)
      expect(Number.isFinite(boss.y)).toBe(true)
      expect(boss.x).toBeGreaterThanOrEqual(120)
      expect(boss.x).toBeLessThanOrEqual(360)
    }
    expect(state.bullets.length).toBeGreaterThan(0)
    expectFiniteBullets(state)
  })
})

describe('stage theme boss skills', () => {
  /** Runs one phase-1 volley and returns the angular spread (degrees) of the orb fan. */
  function measureFanSpread(stageIndex: number): number {
    const state = createGame(11)
    state.stageIndex = stageIndex
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    // Entry lasts 2 seconds (150 steps clears the float accumulation).
    for (let i = 0; i < 150; i++) updateBoss(state, STEP)
    expect(boss.phase).toBe(1)
    state.bullets.length = 0
    state.events.length = 0
    // Exactly one volley: the fire threshold is 0.85s = 51 steps.
    for (let i = 0; i < 52; i++) updateBoss(state, STEP)
    const orbs = state.bullets.filter((b) => b.texture === 'enemy-orb')
    expect(orbs.length).toBeGreaterThanOrEqual(10)
    const angles = orbs.map((b) => Math.atan2(b.vy, b.vx))
    return ((Math.max(...angles) - Math.min(...angles)) * 180) / Math.PI
  }

  /** Samples the boss strafe and returns the max deviation from the playfield center. */
  function maxStrafeDeviation(stageIndex: number): number {
    const state = createGame(17)
    state.stageIndex = stageIndex
    state.phase = 'boss'
    spawnBoss(state)
    const boss = state.boss!
    let maxDev = 0
    for (let i = 0; i < 60 * 8; i++) {
      updateBoss(state, STEP)
      const dev = Math.abs(boss.x - WORLD_W / 2)
      if (dev > maxDev) maxDev = dev
    }
    return maxDev
  }

  it('storm fan spread is wider than the coast baseline', () => {
    const coastSpread = measureFanSpread(0)
    const stormSpread = measureFanSpread(2)
    expect(stormSpread).toBeGreaterThan(coastSpread)
  })

  it('nest boss strafes with a wider amplitude than coast', () => {
    expect(maxStrafeDeviation(5)).toBeGreaterThan(maxStrafeDeviation(0))
  })

  it('every stage boss stays inside the strafe window and has a distinct profile', () => {
    const names = new Set<string>()
    for (let stageIndex = 0; stageIndex < STAGES.length; stageIndex++) {
      const theme = STAGES[stageIndex].theme ?? 'coast'
      names.add(BOSS_PROFILES[theme].name)
      // Verify no ground unit pops into the lower screen out of thin air
      for (const ev of STAGES[stageIndex].spawns) {
        expect(ev.y, `stage ${stageIndex + 1} spawn ${ev.kind} enters from top`).toBeLessThanOrEqual(60)
      }
      const state = createGame(19)
      state.stageIndex = stageIndex
      state.phase = 'boss'
      spawnBoss(state)
      const boss = state.boss!
      for (let i = 0; i < 60 * 6; i++) {
        updateBoss(state, STEP)
        expect(boss.x).toBeGreaterThanOrEqual(120)
        expect(boss.x).toBeLessThanOrEqual(360)
      }
    }
    expect(names.size).toBe(STAGES.length)
  })

  it('stage 2+ enemies evolve firing behavior beyond stage 1 baseline', () => {
    const seaState = createGame(33)
    seaState.stageIndex = 1 // sea
    const seaHeli = spawnEnemy(seaState, {
      time: 0,
      kind: 'heli',
      x: 240,
      y: 180,
      targetX: 240,
      targetY: 180,
    })
    seaHeli.fireTimer = 0
    updateEnemies(seaState, STEP)
    expect(seaState.bullets.filter((b) => b.texture === 'enemy-orb').length).toBe(4)

    const nestState = createGame(33)
    nestState.stageIndex = 5 // nest
    const nestHeli = spawnEnemy(nestState, {
      time: 0,
      kind: 'heli',
      x: 240,
      y: 180,
      targetX: 240,
      targetY: 180,
    })
    nestHeli.fireTimer = 0
    updateEnemies(nestState, STEP)
    expect(nestState.bullets.filter((b) => b.texture === 'enemy-orb').length).toBe(6)
  })
})
