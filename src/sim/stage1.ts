/**
 * Stage 1 data: spawn timeline and boss entry time. OWNER: W3 (enemies-stage).
 * Data-only module (no side effects).
 *
 * The timeline is stored pre-expanded: exactly one SpawnEvent per enemy, sorted by
 * time ascending. Formations are expanded by the small helper below so adding a new
 * wave stays readable without leaking count/interval into the runtime data.
 */
import type { SpawnEvent, StageDef } from './types'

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

function buildSpawns(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  // --- Opening 0-20s: forgiving fighter/diver waves (12 spawn events) -----------
  spawns.push(...expandFormation(2.0, 'fighter', 3, 240, -30, 120, { shape: 'v', spacingX: 60, interval: 0.18 }))
  spawns.push(...expandFormation(6.0, 'fighter', 3, 130, -30, 150, { spacingX: 54, interval: 0.16 }))
  spawns.push(...expandFormation(9.5, 'diver', 2, 240, -30, 300, { spacingX: 280, interval: 0.25 }))
  spawns.push(...expandFormation(13.5, 'fighter', 4, 240, -30, 110, { shape: 'v', spacingX: 56, interval: 0.15 }))

  // --- 20-45s: first mixed waves, ground defences, carriers, tanks ---------------
  spawns.push(...expandFormation(20.5, 'fighter', 2, 240, -30, 140, { spacingX: 64, interval: 0.15, hp: 5 }))
  // Carrier helis carry their drop kind as an hp marker (see enemies.ts HELI_DROP_BY_HP).
  // 11 = red (vulcan), 12 = blue (laser), 13 = missile, 14 = bomb.
  spawns.push({ time: 22.0, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 220, hp: 11 })
  spawns.push({ time: 23.0, kind: 'turret', x: 100, y: -30, targetX: 100, targetY: 420, hp: 40 })
  spawns.push({ time: 23.5, kind: 'turret', x: 380, y: -30, targetX: 380, targetY: 440, hp: 40 })
  spawns.push(...expandFormation(25.0, 'diver', 3, 240, -30, 300, { spacingX: 140, interval: 0.18, hp: 8 }))
  // Tank markers: 111 = missile, 112 = bomb, 113 = medal (see enemies.ts TANK_DROP_BY_HP).
  spawns.push({ time: 26.5, kind: 'tank', x: 160, y: 540, targetX: 160, targetY: 540, hp: 111 })
  spawns.push({ time: 28.0, kind: 'heli', x: 330, y: -30, targetX: 330, targetY: 230, hp: 11 })
  spawns.push(...expandFormation(29.5, 'fighter', 4, 150, -30, 130, { shape: 'v', spacingX: 52, interval: 0.15, hp: 6 }))
  spawns.push(...expandFormation(31.0, 'diver', 2, 240, -30, 300, { spacingX: 250, interval: 0.2, hp: 9 }))
  spawns.push({ time: 32.0, kind: 'turret', x: 390, y: 560, targetX: 390, targetY: 560, hp: 55 })
  spawns.push({ time: 33.5, kind: 'tank', x: 320, y: 560, targetX: 320, targetY: 560, hp: 111 })
  spawns.push(...expandFormation(35.0, 'fighter', 3, 330, -30, 130, { spacingX: 54, interval: 0.15, hp: 6 }))
  spawns.push({ time: 36.5, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 200, hp: 12 })
  spawns.push(...expandFormation(38.0, 'diver', 2, 240, -30, 300, { spacingX: 250, interval: 0.2, hp: 10 }))
  spawns.push({ time: 39.5, kind: 'turret', x: 110, y: 560, targetX: 110, targetY: 560, hp: 58 })
  spawns.push({ time: 40.5, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 220, hp: 12 })
  spawns.push({ time: 42.0, kind: 'tank', x: 240, y: 500, targetX: 240, targetY: 500, hp: 112 })
  spawns.push(...expandFormation(43.5, 'fighter', 2, 240, -30, 120, { shape: 'v', spacingX: 56, interval: 0.14, hp: 8 }))

  // --- 45-66s: dense mixed late waves --------------------------------------------
  spawns.push(...expandFormation(45.5, 'diver', 2, 240, -30, 300, { spacingX: 240, interval: 0.2, hp: 11 }))
  spawns.push({ time: 48.0, kind: 'turret', x: 370, y: 560, targetX: 370, targetY: 560, hp: 64 })
  spawns.push({ time: 51.0, kind: 'tank', x: 120, y: 540, targetX: 120, targetY: 540, hp: 111 })
  spawns.push(...expandFormation(52.5, 'fighter', 2, 140, -30, 130, { spacingX: 58, interval: 0.14, hp: 8 }))
  spawns.push({ time: 55.0, kind: 'heli', x: 360, y: -30, targetX: 360, targetY: 220, hp: 14 })
  spawns.push(...expandFormation(60.0, 'fighter', 2, 320, -30, 120, { shape: 'v', spacingX: 58, interval: 0.14, hp: 10 }))

  // Stable sort by time ascending; original order breaks ties deterministically.
  return spawns
    .map((ev, index) => ({ ev, index }))
    .sort((a, b) => a.ev.time - b.ev.time || a.index - b.index)
    .map(({ ev }) => ev)
}

const BOSS_ENTER_TIME = 68

export const STAGE1: StageDef = {
  name: 'Stage 1 - Coastal Approach',
  duration: BOSS_ENTER_TIME,
  spawns: buildSpawns(),
  bossEnterTime: BOSS_ENTER_TIME,
}
