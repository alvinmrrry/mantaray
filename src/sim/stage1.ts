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

  // --- Opening: fighter formations -------------------------------------------------
  spawns.push(...expandFormation(2.0, 'fighter', 5, 240, -30, 120, { shape: 'v', spacingX: 54, interval: 0.16 }))
  spawns.push(...expandFormation(6.5, 'fighter', 3, 130, -30, 150, { spacingX: 50, interval: 0.15 }))
  spawns.push(...expandFormation(9.0, 'fighter', 3, 350, -30, 150, { spacingX: 50, interval: 0.15 }))

  // --- First divers + second fighter wing ------------------------------------------
  spawns.push(...expandFormation(11.5, 'diver', 2, 240, -30, 300, { spacingX: 280, interval: 0.25 }))
  spawns.push(...expandFormation(14.5, 'fighter', 4, 240, -30, 110, { shape: 'v', spacingX: 56, interval: 0.15 }))
  spawns.push(...expandFormation(18.0, 'diver', 2, 240, -30, 300, { spacingX: 260, interval: 0.2 }))
  spawns.push(...expandFormation(20.5, 'fighter', 3, 240, -30, 150, { spacingX: 52, interval: 0.15 }))

  // --- First ground defences + first heli ------------------------------------------
  spawns.push({ time: 23.0, kind: 'turret', x: 100, y: -30, targetX: 100, targetY: 420 })
  spawns.push({ time: 23.5, kind: 'turret', x: 380, y: -30, targetX: 380, targetY: 440 })
  spawns.push({ time: 25.0, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 150 })
  spawns.push(...expandFormation(27.0, 'diver', 3, 240, -30, 300, { spacingX: 140, interval: 0.18 }))

  // --- Escalation: on-screen turret, first tank, second heli ----------------------
  spawns.push({ time: 29.5, kind: 'turret', x: 390, y: 560, targetX: 390, targetY: 560 })
  spawns.push({ time: 31.0, kind: 'tank', x: 160, y: 540, targetX: 160, targetY: 540 })
  spawns.push({ time: 33.0, kind: 'heli', x: 330, y: -30, targetX: 330, targetY: 170 })
  spawns.push(...expandFormation(35.0, 'diver', 2, 240, -30, 300, { spacingX: 250, interval: 0.2 }))
  spawns.push(...expandFormation(37.0, 'fighter', 4, 150, -30, 130, { shape: 'v', spacingX: 52, interval: 0.15 }))

  // --- Heavy middle: second tank + third heli -------------------------------------
  spawns.push({ time: 41.0, kind: 'tank', x: 320, y: 560, targetX: 320, targetY: 560 })
  spawns.push({ time: 44.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 140 })

  // --- Late mixed waves ------------------------------------------------------------
  spawns.push(...expandFormation(46.0, 'fighter', 3, 140, -30, 120, { shape: 'v', spacingX: 52, interval: 0.14 }))
  spawns.push(...expandFormation(48.0, 'diver', 2, 240, -30, 300, { spacingX: 240, interval: 0.2 }))
  spawns.push({ time: 50.0, kind: 'turret', x: 120, y: 560, targetX: 120, targetY: 560 })
  spawns.push({ time: 51.0, kind: 'tank', x: 240, y: 500, targetX: 240, targetY: 500 })
  spawns.push(...expandFormation(56.0, 'fighter', 3, 320, -30, 120, { shape: 'v', spacingX: 52, interval: 0.14 }))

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
