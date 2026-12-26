/**
 * Stage 2..6 data: spawn timelines and boss entry/HP per stage.
 * Data-only module (no side effects). Stage 1 reuses STAGE1 from stage1.ts.
 *
 * Difficulty escalation across stages:
 *  - wave density and enemy hp overrides grow per stage
 *  - powerup carriers (helis/tanks with scripted drop markers) stay available
 *  - bossEnterTime grows slightly, bossMaxHp grows per stage
 *
 * The timeline is stored pre-expanded: exactly one SpawnEvent per enemy,
 * sorted by time ascending (same convention as stage1.ts).
 */
import type { SpawnEvent, StageDef } from './types'
import { STAGE1 } from './stage1'

type EnemyKind = SpawnEvent['kind']

interface FormationOptions {
  /** seconds between successive members of the formation */
  interval?: number
  /** horizontal gap between neighboring members */
  spacingX?: number
  /** 'line' keeps one targetY, 'v' lifts the wings of the formation */
  shape?: 'line' | 'v'
  /** optional per-event hp override */
  hp?: number
}

function clampNumber(value: number, min: number, max: number): number {
  return value < min ? min : value > max ? max : value
}

function round3(value: number): number {
  return Math.round(value * 1000) / 1000
}

/**
 * Expands a symmetric line/V formation into individual SpawnEvents.
 * Events are emitted left-to-right with `interval` seconds between them.
 */
function expandFormation(
  time: number,
  kind: EnemyKind,
  count: number,
  centerX: number,
  y: number,
  targetY: number,
  opts: FormationOptions = {},
): SpawnEvent[] {
  const interval = opts.interval ?? 0.14
  const spacingX = opts.spacingX ?? 50
  const shape = opts.shape ?? 'line'
  const out: SpawnEvent[] = []
  const mid = (count - 1) / 2

  for (let i = 0; i < count; i++) {
    const offset = (i - mid) * spacingX
    const x = Math.round(clampNumber(centerX + offset, 40, 440))
    const depth =
      shape === 'v' ? targetY - Math.abs(i - mid) * 18 : targetY
    const ev: SpawnEvent = {
      time: round3(time + i * interval),
      kind,
      x,
      y,
      targetX: x,
      targetY: Math.round(depth),
    }
    if (opts.hp !== undefined) ev.hp = opts.hp
    out.push(ev)
  }
  return out
}

/** Stable sort by time ascending; original order breaks ties deterministically. */
function sorted(spawns: SpawnEvent[]): SpawnEvent[] {
  return spawns
    .map((ev, index) => ({ ev, index }))
    .sort((a, b) => a.ev.time - b.ev.time || a.index - b.index)
    .map(({ ev }) => ev)
}

// --- Stage 2 - Open Sea -------------------------------------------------------
// Denser fighter/diver waves with tougher hp, first bomb carrier, ground ops.
function buildStage2(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  spawns.push(...expandFormation(2.0, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 56, interval: 0.16, hp: 6 }))
  spawns.push(...expandFormation(6.5, 'diver', 3, 240, -30, 280, { spacingX: 120, interval: 0.18, hp: 8 }))
  spawns.push(...expandFormation(10.0, 'fighter', 3, 150, -30, 130, { spacingX: 54, interval: 0.15, hp: 6 }))
  spawns.push({ time: 12.5, kind: 'heli', x: 320, y: -30, targetX: 320, targetY: 210, hp: 13 }) // missile carrier
  spawns.push(...expandFormation(15.0, 'diver', 2, 240, -30, 300, { spacingX: 240, interval: 0.2, hp: 8 }))
  spawns.push({ time: 17.5, kind: 'turret', x: 100, y: -30, targetX: 100, targetY: 420, hp: 50 })
  spawns.push({ time: 18.0, kind: 'turret', x: 380, y: -30, targetX: 380, targetY: 440, hp: 50 })
  spawns.push(...expandFormation(20.5, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 56, interval: 0.15, hp: 7 }))
  spawns.push({ time: 23.0, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 220, hp: 14 }) // bomb carrier
  spawns.push({ time: 24.5, kind: 'tank', x: 160, y: 540, targetX: 160, targetY: 540, hp: 111 }) // missile
  spawns.push(...expandFormation(27.0, 'diver', 3, 240, -30, 300, { spacingX: 140, interval: 0.18, hp: 9 }))
  spawns.push(...expandFormation(30.0, 'fighter', 3, 330, -30, 130, { spacingX: 54, interval: 0.15, hp: 7 }))
  spawns.push({ time: 32.5, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 200, hp: 11 }) // red carrier
  spawns.push({ time: 34.0, kind: 'turret', x: 390, y: 560, targetX: 390, targetY: 560, hp: 55 })
  spawns.push(...expandFormation(36.5, 'diver', 2, 240, -30, 300, { spacingX: 250, interval: 0.2, hp: 9 }))
  spawns.push({ time: 38.5, kind: 'tank', x: 320, y: 560, targetX: 320, targetY: 560, hp: 112 }) // bomb
  spawns.push(...expandFormation(41.0, 'fighter', 2, 140, -30, 130, { spacingX: 58, interval: 0.14, hp: 7 }))
  spawns.push({ time: 43.5, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 220, hp: 12 }) // laser carrier
  spawns.push(...expandFormation(46.0, 'diver', 2, 240, -30, 300, { spacingX: 250, interval: 0.2, hp: 10 }))
  spawns.push({ time: 48.0, kind: 'turret', x: 110, y: 560, targetX: 110, targetY: 560, hp: 58 })
  spawns.push({ time: 50.0, kind: 'tank', x: 240, y: 500, targetX: 240, targetY: 500, hp: 113 }) // medal
  spawns.push(...expandFormation(52.5, 'fighter', 2, 320, -30, 120, { shape: 'v', spacingX: 58, interval: 0.14, hp: 8 }))
  spawns.push(...expandFormation(56.0, 'diver', 2, 240, -30, 300, { spacingX: 240, interval: 0.2, hp: 10 }))
  spawns.push({ time: 59.0, kind: 'heli', x: 360, y: -30, targetX: 360, targetY: 220, hp: 13 }) // missile carrier

  return sorted(spawns)
}

const STAGE2: StageDef = {
  name: 'Stage 2 - Open Sea',
  theme: 'sea',
  duration: 72,
  spawns: buildStage2(),
  bossEnterTime: 72,
  bossMaxHp: 4200,
}

// --- Stage 3 - Estuary Storm --------------------------------------------------
// Mixed waves with heavier ground defenses and laser/missile carriers.
function buildStage3(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  spawns.push(...expandFormation(2.0, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 56, interval: 0.16, hp: 7 }))
  spawns.push(...expandFormation(6.0, 'diver', 3, 240, -30, 280, { spacingX: 120, interval: 0.18, hp: 9 }))
  spawns.push(...expandFormation(9.5, 'fighter', 3, 150, -30, 130, { spacingX: 54, interval: 0.15, hp: 7 }))
  spawns.push({ time: 12.0, kind: 'heli', x: 320, y: -30, targetX: 320, targetY: 210, hp: 12 }) // laser carrier
  spawns.push(...expandFormation(14.5, 'diver', 2, 240, -30, 300, { spacingX: 240, interval: 0.2, hp: 9 }))
  spawns.push({ time: 17.0, kind: 'turret', x: 100, y: -30, targetX: 100, targetY: 420, hp: 60 })
  spawns.push({ time: 17.5, kind: 'turret', x: 380, y: -30, targetX: 380, targetY: 440, hp: 60 })
  spawns.push(...expandFormation(20.0, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 56, interval: 0.15, hp: 8 }))
  spawns.push({ time: 22.5, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 220, hp: 13 }) // missile carrier
  spawns.push({ time: 24.0, kind: 'tank', x: 160, y: 540, targetX: 160, targetY: 540, hp: 111 }) // missile
  spawns.push(...expandFormation(26.5, 'diver', 3, 240, -30, 300, { spacingX: 140, interval: 0.18, hp: 10 }))
  spawns.push(...expandFormation(29.5, 'fighter', 3, 330, -30, 130, { spacingX: 54, interval: 0.15, hp: 8 }))
  spawns.push({ time: 32.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 200, hp: 14 }) // bomb carrier
  spawns.push({ time: 33.5, kind: 'turret', x: 390, y: 560, targetX: 390, targetY: 560, hp: 62 })
  spawns.push(...expandFormation(36.0, 'diver', 2, 240, -30, 300, { spacingX: 250, interval: 0.2, hp: 10 }))
  spawns.push({ time: 38.0, kind: 'tank', x: 320, y: 560, targetX: 320, targetY: 560, hp: 112 }) // bomb
  spawns.push(...expandFormation(40.5, 'fighter', 2, 140, -30, 130, { spacingX: 58, interval: 0.14, hp: 8 }))
  spawns.push({ time: 43.0, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 220, hp: 11 }) // red carrier
  spawns.push(...expandFormation(45.5, 'diver', 2, 240, -30, 300, { spacingX: 250, interval: 0.2, hp: 11 }))
  spawns.push({ time: 47.5, kind: 'turret', x: 110, y: 560, targetX: 110, targetY: 560, hp: 64 })
  spawns.push({ time: 49.5, kind: 'tank', x: 240, y: 500, targetX: 240, targetY: 500, hp: 113 }) // medal
  spawns.push(...expandFormation(52.0, 'fighter', 2, 320, -30, 120, { shape: 'v', spacingX: 58, interval: 0.14, hp: 9 }))
  spawns.push(...expandFormation(55.5, 'diver', 2, 240, -30, 300, { spacingX: 240, interval: 0.2, hp: 11 }))
  spawns.push({ time: 58.5, kind: 'heli', x: 360, y: -30, targetX: 360, targetY: 220, hp: 12 }) // laser carrier

  return sorted(spawns)
}

const STAGE3: StageDef = {
  name: 'Stage 3 - Estuary Storm',
  theme: 'storm',
  duration: 75,
  spawns: buildStage3(),
  bossEnterTime: 75,
  bossMaxHp: 4800,
}

// --- Stage 4 - Reef Maze ------------------------------------------------------
// Tight formations, dense ground ops, blue/missile carriers.
function buildStage4(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  spawns.push(...expandFormation(2.0, 'fighter', 5, 240, -30, 120, { shape: 'v', spacingX: 48, interval: 0.14, hp: 8 }))
  spawns.push(...expandFormation(6.5, 'diver', 3, 240, -30, 280, { spacingX: 110, interval: 0.16, hp: 10 }))
  spawns.push(...expandFormation(10.0, 'fighter', 3, 150, -30, 130, { spacingX: 50, interval: 0.14, hp: 8 }))
  spawns.push({ time: 12.5, kind: 'heli', x: 320, y: -30, targetX: 320, targetY: 210, hp: 12 }) // laser carrier
  spawns.push(...expandFormation(15.0, 'diver', 3, 240, -30, 300, { spacingX: 130, interval: 0.16, hp: 10 }))
  spawns.push({ time: 17.5, kind: 'turret', x: 100, y: -30, targetX: 100, targetY: 420, hp: 65 })
  spawns.push({ time: 18.0, kind: 'turret', x: 380, y: -30, targetX: 380, targetY: 440, hp: 65 })
  spawns.push(...expandFormation(20.5, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 52, interval: 0.14, hp: 9 }))
  spawns.push({ time: 23.0, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 220, hp: 13 }) // missile carrier
  spawns.push({ time: 24.5, kind: 'tank', x: 160, y: 540, targetX: 160, targetY: 540, hp: 111 }) // missile
  spawns.push(...expandFormation(27.0, 'diver', 3, 240, -30, 300, { spacingX: 130, interval: 0.16, hp: 11 }))
  spawns.push(...expandFormation(30.0, 'fighter', 3, 330, -30, 130, { spacingX: 50, interval: 0.14, hp: 9 }))
  spawns.push({ time: 32.5, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 200, hp: 14 }) // bomb carrier
  spawns.push({ time: 34.0, kind: 'turret', x: 390, y: 560, targetX: 390, targetY: 560, hp: 68 })
  spawns.push(...expandFormation(36.5, 'diver', 2, 240, -30, 300, { spacingX: 240, interval: 0.18, hp: 11 }))
  spawns.push({ time: 38.5, kind: 'tank', x: 320, y: 560, targetX: 320, targetY: 560, hp: 112 }) // bomb
  spawns.push(...expandFormation(41.0, 'fighter', 2, 140, -30, 130, { spacingX: 54, interval: 0.13, hp: 9 }))
  spawns.push({ time: 43.5, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 220, hp: 11 }) // red carrier
  spawns.push(...expandFormation(46.0, 'diver', 3, 240, -30, 300, { spacingX: 130, interval: 0.16, hp: 12 }))
  spawns.push({ time: 48.5, kind: 'turret', x: 110, y: 560, targetX: 110, targetY: 560, hp: 70 })
  spawns.push({ time: 50.5, kind: 'tank', x: 240, y: 500, targetX: 240, targetY: 500, hp: 113 }) // medal
  spawns.push(...expandFormation(53.0, 'fighter', 2, 320, -30, 120, { shape: 'v', spacingX: 54, interval: 0.13, hp: 10 }))
  spawns.push(...expandFormation(56.5, 'diver', 2, 240, -30, 300, { spacingX: 230, interval: 0.18, hp: 12 }))
  spawns.push({ time: 59.5, kind: 'heli', x: 360, y: -30, targetX: 360, targetY: 220, hp: 12 }) // laser carrier

  return sorted(spawns)
}

const STAGE4: StageDef = {
  name: 'Stage 4 - Reef Maze',
  theme: 'reef',
  duration: 78,
  spawns: buildStage4(),
  bossEnterTime: 78,
  bossMaxHp: 5400,
}

// --- Stage 5 - Deep Trench ----------------------------------------------------
// Dense diver/fighter pressure, bomb carriers, heavy ground units.
function buildStage5(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  spawns.push(...expandFormation(2.0, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 46, interval: 0.13, hp: 7 }))
  spawns.push(...expandFormation(6.0, 'diver', 3, 240, -30, 280, { spacingX: 100, interval: 0.15, hp: 9 }))
  spawns.push(...expandFormation(10.0, 'fighter', 3, 150, -30, 130, { spacingX: 48, interval: 0.13, hp: 7 }))
  spawns.push({ time: 12.5, kind: 'heli', x: 320, y: -30, targetX: 320, targetY: 210, hp: 14 }) // bomb carrier
  spawns.push(...expandFormation(15.0, 'diver', 3, 240, -30, 300, { spacingX: 120, interval: 0.15, hp: 11 }))
  spawns.push({ time: 17.5, kind: 'turret', x: 100, y: -30, targetX: 100, targetY: 420, hp: 60 })
  spawns.push({ time: 18.0, kind: 'turret', x: 380, y: -30, targetX: 380, targetY: 440, hp: 60 })
  spawns.push(...expandFormation(20.5, 'fighter', 3, 240, -30, 120, { shape: 'v', spacingX: 50, interval: 0.13, hp: 8 }))
  spawns.push({ time: 23.0, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 220, hp: 12 }) // laser carrier
  spawns.push({ time: 24.5, kind: 'tank', x: 160, y: 540, targetX: 160, targetY: 540, hp: 111 }) // missile
  spawns.push(...expandFormation(27.0, 'diver', 3, 240, -30, 300, { spacingX: 120, interval: 0.15, hp: 10 }))
  spawns.push(...expandFormation(30.0, 'fighter', 3, 330, -30, 130, { spacingX: 48, interval: 0.13, hp: 8 }))
  spawns.push({ time: 32.5, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 200, hp: 11 }) // red carrier
  spawns.push({ time: 34.0, kind: 'turret', x: 390, y: 560, targetX: 390, targetY: 560, hp: 62 })
  spawns.push(...expandFormation(36.5, 'diver', 2, 240, -30, 300, { spacingX: 230, interval: 0.16, hp: 10 }))
  spawns.push({ time: 38.5, kind: 'tank', x: 320, y: 560, targetX: 320, targetY: 560, hp: 112 }) // bomb
  spawns.push(...expandFormation(41.0, 'fighter', 2, 140, -30, 130, { spacingX: 52, interval: 0.12, hp: 8 }))
  spawns.push({ time: 43.5, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 220, hp: 13 }) // missile carrier
  spawns.push(...expandFormation(46.0, 'diver', 2, 240, -30, 300, { spacingX: 120, interval: 0.15, hp: 11 }))
  spawns.push({ time: 48.5, kind: 'turret', x: 110, y: 560, targetX: 110, targetY: 560, hp: 64 })
  spawns.push({ time: 50.5, kind: 'tank', x: 240, y: 500, targetX: 240, targetY: 500, hp: 113 }) // medal
  spawns.push(...expandFormation(53.0, 'fighter', 2, 320, -30, 120, { shape: 'v', spacingX: 52, interval: 0.12, hp: 9 }))
  spawns.push(...expandFormation(56.5, 'diver', 2, 240, -30, 300, { spacingX: 220, interval: 0.16, hp: 11 }))
  spawns.push({ time: 59.5, kind: 'heli', x: 360, y: -30, targetX: 360, targetY: 220, hp: 14 }) // bomb carrier

  return sorted(spawns)
}

const STAGE5: StageDef = {
  name: 'Stage 5 - Deep Trench',
  theme: 'trench',
  duration: 80,
  spawns: buildStage5(),
  bossEnterTime: 80,
  bossMaxHp: 6000,
}

// --- Stage 6 - Mantaray Nest (final) -----------------------------------------
// Hardest waves: dense mixed pressure + heavy ground ops + medal tanks.
function buildStage6(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  spawns.push(...expandFormation(2.0, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 44, interval: 0.12, hp: 8 }))
  spawns.push(...expandFormation(5.5, 'diver', 3, 240, -30, 280, { spacingX: 95, interval: 0.14, hp: 10 }))
  spawns.push(...expandFormation(9.5, 'fighter', 3, 150, -30, 130, { spacingX: 46, interval: 0.12, hp: 8 }))
  spawns.push({ time: 12.0, kind: 'heli', x: 320, y: -30, targetX: 320, targetY: 210, hp: 11 }) // red carrier
  spawns.push(...expandFormation(14.5, 'diver', 3, 240, -30, 300, { spacingX: 115, interval: 0.14, hp: 12 }))
  spawns.push({ time: 17.0, kind: 'turret', x: 100, y: -30, targetX: 100, targetY: 420, hp: 65 })
  spawns.push({ time: 17.5, kind: 'turret', x: 380, y: -30, targetX: 380, targetY: 440, hp: 65 })
  spawns.push(...expandFormation(20.0, 'fighter', 3, 240, -30, 120, { shape: 'v', spacingX: 48, interval: 0.12, hp: 9 }))
  spawns.push({ time: 22.5, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 220, hp: 12 }) // laser carrier
  spawns.push({ time: 24.0, kind: 'tank', x: 160, y: 540, targetX: 160, targetY: 540, hp: 111 }) // missile
  spawns.push(...expandFormation(26.5, 'diver', 3, 240, -30, 300, { spacingX: 115, interval: 0.14, hp: 11 }))
  spawns.push(...expandFormation(29.5, 'fighter', 3, 330, -30, 130, { spacingX: 46, interval: 0.12, hp: 9 }))
  spawns.push({ time: 32.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 200, hp: 13 }) // missile carrier
  spawns.push({ time: 33.5, kind: 'turret', x: 390, y: 560, targetX: 390, targetY: 560, hp: 66 })
  spawns.push(...expandFormation(36.0, 'diver', 2, 240, -30, 300, { spacingX: 220, interval: 0.15, hp: 11 }))
  spawns.push({ time: 38.0, kind: 'tank', x: 320, y: 560, targetX: 320, targetY: 560, hp: 112 }) // bomb
  spawns.push(...expandFormation(40.5, 'fighter', 2, 140, -30, 130, { spacingX: 50, interval: 0.11, hp: 9 }))
  spawns.push({ time: 43.0, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 220, hp: 14 }) // bomb carrier
  spawns.push(...expandFormation(45.5, 'diver', 2, 240, -30, 300, { spacingX: 115, interval: 0.14, hp: 12 }))
  spawns.push({ time: 47.5, kind: 'turret', x: 110, y: 560, targetX: 110, targetY: 560, hp: 68 })
  spawns.push({ time: 49.5, kind: 'tank', x: 240, y: 500, targetX: 240, targetY: 500, hp: 113 }) // medal
  spawns.push(...expandFormation(52.0, 'fighter', 2, 320, -30, 120, { shape: 'v', spacingX: 50, interval: 0.11, hp: 10 }))
  spawns.push(...expandFormation(55.5, 'diver', 2, 240, -30, 300, { spacingX: 210, interval: 0.15, hp: 12 }))
  spawns.push({ time: 58.5, kind: 'heli', x: 360, y: -30, targetX: 360, targetY: 220, hp: 11 }) // red carrier

  return sorted(spawns)
}

const STAGE6: StageDef = {
  name: 'Stage 6 - Mantaray Nest',
  theme: 'nest',
  duration: 82,
  spawns: buildStage6(),
  bossEnterTime: 82,
  bossMaxHp: 7200,
}

/** All six stages in order; index matches GameState.stageIndex. */
export const STAGES: StageDef[] = [
  { ...STAGE1, bossMaxHp: 3600, theme: 'coast' },
  STAGE2,
  STAGE3,
  STAGE4,
  STAGE5,
  STAGE6,
]

/** Total number of stages (final stage boss death = victory). */
export const TOTAL_STAGES = STAGES.length