/**
 * Stage 1..6 data: distinct per-stage spawn timelines, boss entry times, HP and themes.
 * Data-only module (no side effects). Stage 1 reuses STAGE1 from stage1.ts.
 *
 * Each stage features unique wave choreography matching its visual theme, smooth
 * top-down enemy entry (no mid-screen ground pop-ins), and continuous pacing up
 * to a brief 5-6s calm before boss entry.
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
  /** 'line' keeps one targetY, 'v' lifts the wings, 'chevron' drops the wings, 'diag' steps diagonally */
  shape?: 'line' | 'v' | 'chevron' | 'diag'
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
 * Expands a symmetric or stepped formation into individual SpawnEvents.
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
    let depth = targetY
    if (shape === 'v') depth = targetY - Math.abs(i - mid) * 18
    else if (shape === 'chevron') depth = targetY + Math.abs(i - mid) * 18
    else if (shape === 'diag') depth = targetY + (i - mid) * 20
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

// --- Stage 2 - Open Sea Armada ------------------------------------------------
// Naval carrier escorts: flanking fighter squadrons, twin deck turrets, amphibious tanks.
function buildStage2(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  // Opening carrier patrol sweep
  spawns.push(...expandFormation(2.0, 'fighter', 4, 150, -30, 125, { shape: 'diag', spacingX: 48, interval: 0.14, hp: 6 }))
  spawns.push(...expandFormation(5.5, 'fighter', 4, 330, -30, 125, { shape: 'diag', spacingX: 48, interval: 0.14, hp: 6 }))
  spawns.push({ time: 9.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 185, hp: 13 }) // missile carrier
  spawns.push(...expandFormation(11.5, 'diver', 3, 240, -30, 260, { spacingX: 150, interval: 0.22, hp: 8 }))

  // Naval deck gun batteries rolling down from the top
  spawns.push({ time: 15.0, kind: 'turret', x: 88, y: -30, targetX: 88, targetY: 250, hp: 46 })
  spawns.push({ time: 15.4, kind: 'turret', x: 392, y: -30, targetX: 392, targetY: 250, hp: 46 })
  spawns.push(...expandFormation(17.5, 'fighter', 3, 240, -30, 115, { shape: 'chevron', spacingX: 68, interval: 0.15, hp: 7 }))
  spawns.push({ time: 21.0, kind: 'tank', x: 130, y: -30, targetX: 150, targetY: 300, hp: 111 }) // missile tank
  spawns.push({ time: 23.0, kind: 'heli', x: 350, y: -30, targetX: 350, targetY: 205, hp: 11 }) // red carrier

  // Mid-sea pincer strike
  spawns.push(...expandFormation(26.5, 'diver', 2, 110, -30, 280, { spacingX: 70, interval: 0.2, hp: 9 }))
  spawns.push(...expandFormation(28.5, 'diver', 2, 370, -30, 280, { spacingX: 70, interval: 0.2, hp: 9 }))
  spawns.push(...expandFormation(31.5, 'fighter', 5, 240, -30, 120, { shape: 'v', spacingX: 54, interval: 0.14, hp: 7 }))
  spawns.push({ time: 35.0, kind: 'tank', x: 350, y: -30, targetX: 320, targetY: 295, hp: 112 }) // bomb tank
  spawns.push({ time: 37.5, kind: 'heli', x: 130, y: -30, targetX: 130, targetY: 200, hp: 12 }) // blue carrier

  // Escort cruiser deck assault
  spawns.push({ time: 41.0, kind: 'turret', x: 165, y: -30, targetX: 165, targetY: 280, hp: 52 })
  spawns.push({ time: 41.4, kind: 'turret', x: 315, y: -30, targetX: 315, targetY: 280, hp: 52 })
  spawns.push(...expandFormation(44.0, 'fighter', 4, 240, -30, 130, { shape: 'line', spacingX: 66, interval: 0.15, hp: 8 }))
  spawns.push({ time: 48.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 195, hp: 14 }) // bomb carrier
  spawns.push(...expandFormation(51.5, 'diver', 3, 240, -30, 290, { spacingX: 140, interval: 0.18, hp: 10 }))

  // Final fleet vanguard before Aegis Carrier arrives
  spawns.push({ time: 55.5, kind: 'tank', x: 240, y: -30, targetX: 240, targetY: 310, hp: 113 }) // medal tank
  spawns.push(...expandFormation(58.5, 'fighter', 4, 160, -30, 125, { shape: 'v', spacingX: 52, interval: 0.14, hp: 8 }))
  spawns.push({ time: 62.0, kind: 'heli', x: 340, y: -30, targetX: 340, targetY: 205, hp: 13 }) // missile carrier
  spawns.push(...expandFormation(64.5, 'diver', 2, 240, -30, 290, { spacingX: 220, interval: 0.2, hp: 10 }))

  return sorted(spawns)
}

const STAGE2: StageDef = {
  name: 'Stage 2 - Open Sea Armada',
  theme: 'sea',
  duration: 72,
  spawns: buildStage2(),
  bossEnterTime: 72,
  bossMaxHp: 4200,
}

// --- Stage 3 - Tempest Front --------------------------------------------------
// Storm blitz: fast sweeping divers, high-altitude interceptors, lightning turret pairs.
function buildStage3(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  // Opening storm dive wave
  spawns.push(...expandFormation(2.0, 'diver', 3, 140, -30, 260, { spacingX: 55, interval: 0.18, hp: 8 }))
  spawns.push(...expandFormation(5.5, 'diver', 3, 340, -30, 260, { spacingX: 55, interval: 0.18, hp: 8 }))
  spawns.push(...expandFormation(9.0, 'fighter', 4, 240, -30, 115, { shape: 'chevron', spacingX: 60, interval: 0.14, hp: 7 }))
  spawns.push({ time: 12.5, kind: 'heli', x: 330, y: -30, targetX: 330, targetY: 195, hp: 12 }) // laser carrier

  // Twin lightning barricades
  spawns.push({ time: 16.0, kind: 'turret', x: 80, y: -30, targetX: 80, targetY: 260, hp: 55 })
  spawns.push({ time: 16.3, kind: 'turret', x: 400, y: -30, targetX: 400, targetY: 260, hp: 55 })
  spawns.push(...expandFormation(19.0, 'fighter', 3, 130, -30, 135, { shape: 'diag', spacingX: 52, interval: 0.14, hp: 8 }))
  spawns.push(...expandFormation(21.5, 'fighter', 3, 350, -30, 135, { shape: 'diag', spacingX: 52, interval: 0.14, hp: 8 }))
  spawns.push({ time: 24.5, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 205, hp: 13 }) // missile carrier

  // Crosswind armored advance
  spawns.push({ time: 27.5, kind: 'tank', x: 140, y: -30, targetX: 140, targetY: 295, hp: 111 }) // missile tank
  spawns.push(...expandFormation(30.0, 'diver', 4, 240, -30, 280, { spacingX: 110, interval: 0.18, hp: 10 }))
  spawns.push({ time: 34.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 190, hp: 14 }) // bomb carrier
  spawns.push({ time: 36.5, kind: 'turret', x: 240, y: -30, targetX: 240, targetY: 270, hp: 58 })
  spawns.push(...expandFormation(39.0, 'fighter', 5, 240, -30, 120, { shape: 'v', spacingX: 52, interval: 0.13, hp: 8 }))

  // Squall surge
  spawns.push({ time: 43.5, kind: 'tank', x: 340, y: -30, targetX: 340, targetY: 300, hp: 112 }) // bomb tank
  spawns.push({ time: 45.5, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 210, hp: 11 }) // red carrier
  spawns.push(...expandFormation(48.5, 'diver', 3, 240, -30, 290, { spacingX: 150, interval: 0.16, hp: 11 }))
  spawns.push({ time: 52.0, kind: 'turret', x: 120, y: -30, targetX: 120, targetY: 300, hp: 60 })
  spawns.push({ time: 52.4, kind: 'turret', x: 360, y: -30, targetX: 360, targetY: 300, hp: 60 })

  // Eye of the storm
  spawns.push({ time: 56.0, kind: 'tank', x: 240, y: -30, targetX: 240, targetY: 315, hp: 113 }) // medal tank
  spawns.push(...expandFormation(59.5, 'fighter', 4, 240, -30, 125, { shape: 'chevron', spacingX: 60, interval: 0.14, hp: 9 }))
  spawns.push({ time: 63.0, kind: 'heli', x: 350, y: -30, targetX: 350, targetY: 205, hp: 12 }) // laser carrier
  spawns.push(...expandFormation(66.0, 'diver', 3, 240, -30, 285, { spacingX: 130, interval: 0.18, hp: 11 }))

  return sorted(spawns)
}

const STAGE3: StageDef = {
  name: 'Stage 3 - Tempest Front',
  theme: 'storm',
  duration: 74,
  spawns: buildStage3(),
  bossEnterTime: 74,
  bossMaxHp: 4800,
}

// --- Stage 4 - Bioluminescent Reef --------------------------------------------
// Asymmetric reef lanes: crescent arcs, flanking gunships, dense coral-battery defense.
function buildStage4(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  spawns.push(...expandFormation(2.0, 'fighter', 5, 240, -30, 120, { shape: 'v', spacingX: 50, interval: 0.13, hp: 8 }))
  spawns.push({ time: 6.5, kind: 'turret', x: 110, y: -30, targetX: 110, targetY: 255, hp: 58 })
  spawns.push({ time: 7.0, kind: 'turret', x: 370, y: -30, targetX: 370, targetY: 255, hp: 58 })
  spawns.push(...expandFormation(9.5, 'diver', 3, 240, -30, 275, { spacingX: 135, interval: 0.16, hp: 10 }))
  spawns.push({ time: 13.0, kind: 'heli', x: 320, y: -30, targetX: 320, targetY: 195, hp: 12 }) // blue carrier

  // Sunken ruin perimeter
  spawns.push(...expandFormation(16.5, 'fighter', 3, 120, -30, 130, { shape: 'line', spacingX: 50, interval: 0.14, hp: 9 }))
  spawns.push(...expandFormation(19.0, 'fighter', 3, 360, -30, 130, { shape: 'line', spacingX: 50, interval: 0.14, hp: 9 }))
  spawns.push({ time: 22.0, kind: 'tank', x: 140, y: -30, targetX: 155, targetY: 300, hp: 111 }) // missile tank
  spawns.push({ time: 24.5, kind: 'heli', x: 145, y: -30, targetX: 145, targetY: 205, hp: 13 }) // missile carrier

  // Bioluminescent swarm wave
  spawns.push(...expandFormation(28.0, 'diver', 4, 240, -30, 285, { spacingX: 105, interval: 0.16, hp: 11 }))
  spawns.push({ time: 32.0, kind: 'turret', x: 240, y: -30, targetX: 240, targetY: 240, hp: 62 })
  spawns.push({ time: 33.5, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 185, hp: 14 }) // bomb carrier
  spawns.push(...expandFormation(37.0, 'fighter', 4, 240, -30, 125, { shape: 'chevron', spacingX: 62, interval: 0.13, hp: 9 }))

  // Dual reef tank escort
  spawns.push({ time: 41.0, kind: 'tank', x: 340, y: -30, targetX: 325, targetY: 295, hp: 112 }) // bomb tank
  spawns.push(...expandFormation(44.5, 'diver', 3, 160, -30, 290, { spacingX: 70, interval: 0.16, hp: 11 }))
  spawns.push({ time: 47.5, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 210, hp: 11 }) // red carrier
  spawns.push({ time: 50.5, kind: 'turret', x: 95, y: -30, targetX: 95, targetY: 295, hp: 64 })
  spawns.push({ time: 51.0, kind: 'turret', x: 385, y: -30, targetX: 385, targetY: 295, hp: 64 })

  // Approach to the Prism Nautilus
  spawns.push({ time: 55.0, kind: 'tank', x: 240, y: -30, targetX: 240, targetY: 310, hp: 113 }) // medal tank
  spawns.push(...expandFormation(58.5, 'fighter', 4, 300, -30, 120, { shape: 'v', spacingX: 54, interval: 0.13, hp: 10 }))
  spawns.push({ time: 62.5, kind: 'heli', x: 355, y: -30, targetX: 355, targetY: 205, hp: 12 }) // blue carrier
  spawns.push(...expandFormation(66.0, 'diver', 3, 240, -30, 285, { spacingX: 145, interval: 0.16, hp: 12 }))
  spawns.push(...expandFormation(69.0, 'fighter', 3, 175, -30, 125, { shape: 'diag', spacingX: 52, interval: 0.13, hp: 10 }))

  return sorted(spawns)
}

const STAGE4: StageDef = {
  name: 'Stage 4 - Bioluminescent Reef',
  theme: 'reef',
  duration: 76,
  spawns: buildStage4(),
  bossEnterTime: 76,
  bossMaxHp: 5400,
}

// --- Stage 5 - Abyssal Trench -------------------------------------------------
// Geothermal siege: heavy armored tanks, twin flank turrets, rapid trench interceptors.
function buildStage5(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  spawns.push(...expandFormation(2.0, 'fighter', 4, 240, -30, 118, { shape: 'v', spacingX: 52, interval: 0.13, hp: 8 }))
  spawns.push({ time: 5.5, kind: 'tank', x: 130, y: -30, targetX: 140, targetY: 280, hp: 111 }) // early missile tank
  spawns.push(...expandFormation(8.5, 'diver', 3, 300, -30, 275, { spacingX: 90, interval: 0.15, hp: 10 }))
  spawns.push({ time: 12.0, kind: 'heli', x: 335, y: -30, targetX: 335, targetY: 200, hp: 14 }) // bomb carrier

  // Geothermal chasm batteries
  spawns.push({ time: 15.5, kind: 'turret', x: 86, y: -30, targetX: 86, targetY: 265, hp: 62 })
  spawns.push({ time: 16.0, kind: 'turret', x: 394, y: -30, targetX: 394, targetY: 265, hp: 62 })
  spawns.push(...expandFormation(19.0, 'fighter', 4, 155, -30, 130, { shape: 'diag', spacingX: 46, interval: 0.13, hp: 9 }))
  spawns.push({ time: 23.0, kind: 'heli', x: 150, y: -30, targetX: 150, targetY: 205, hp: 12 }) // laser carrier
  spawns.push(...expandFormation(26.5, 'diver', 4, 240, -30, 290, { spacingX: 110, interval: 0.15, hp: 11 }))

  // Magma column assault
  spawns.push({ time: 30.5, kind: 'tank', x: 345, y: -30, targetX: 330, targetY: 295, hp: 112 }) // bomb tank
  spawns.push(...expandFormation(33.5, 'fighter', 4, 325, -30, 125, { shape: 'chevron', spacingX: 52, interval: 0.13, hp: 9 }))
  spawns.push({ time: 37.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 190, hp: 11 }) // red carrier
  spawns.push({ time: 39.5, kind: 'turret', x: 240, y: -30, targetX: 240, targetY: 270, hp: 66 })
  spawns.push(...expandFormation(42.5, 'diver', 3, 240, -30, 295, { spacingX: 150, interval: 0.15, hp: 11 }))

  // Deep ridge gauntlet
  spawns.push({ time: 46.5, kind: 'heli', x: 125, y: -30, targetX: 125, targetY: 210, hp: 13 }) // missile carrier
  spawns.push(...expandFormation(49.5, 'fighter', 4, 240, -30, 120, { shape: 'v', spacingX: 54, interval: 0.12, hp: 9 }))
  spawns.push({ time: 53.0, kind: 'turret', x: 115, y: -30, targetX: 115, targetY: 300, hp: 66 })
  spawns.push({ time: 53.5, kind: 'turret', x: 365, y: -30, targetX: 365, targetY: 300, hp: 66 })
  spawns.push({ time: 56.5, kind: 'tank', x: 240, y: -30, targetX: 240, targetY: 305, hp: 113 }) // medal tank

  // Final fissure push
  spawns.push(...expandFormation(60.5, 'diver', 3, 240, -30, 285, { spacingX: 135, interval: 0.15, hp: 12 }))
  spawns.push({ time: 64.0, kind: 'heli', x: 350, y: -30, targetX: 350, targetY: 205, hp: 14 }) // bomb carrier
  spawns.push(...expandFormation(67.5, 'fighter', 4, 240, -30, 125, { shape: 'line', spacingX: 60, interval: 0.12, hp: 10 }))
  spawns.push(...expandFormation(71.0, 'diver', 2, 240, -30, 290, { spacingX: 200, interval: 0.16, hp: 12 }))

  return sorted(spawns)
}

const STAGE5: StageDef = {
  name: 'Stage 5 - Abyssal Trench',
  theme: 'trench',
  duration: 78,
  spawns: buildStage5(),
  bossEnterTime: 78,
  bossMaxHp: 6000,
}

// --- Stage 6 - Mantaray Citadel (final) ---------------------------------------
// High-tech fortress breach: coordinated elite squadrons, gunship escorts, citadel turrets.
function buildStage6(): SpawnEvent[] {
  const spawns: SpawnEvent[] = []

  // Citadel outer shield perimeter
  spawns.push(...expandFormation(2.0, 'fighter', 5, 240, -30, 118, { shape: 'v', spacingX: 48, interval: 0.12, hp: 9 }))
  spawns.push(...expandFormation(5.5, 'diver', 3, 240, -30, 275, { spacingX: 115, interval: 0.14, hp: 11 }))
  spawns.push({ time: 9.0, kind: 'turret', x: 92, y: -30, targetX: 92, targetY: 255, hp: 66 })
  spawns.push({ time: 9.4, kind: 'turret', x: 388, y: -30, targetX: 388, targetY: 255, hp: 66 })
  spawns.push({ time: 12.0, kind: 'heli', x: 330, y: -30, targetX: 330, targetY: 195, hp: 11 }) // red carrier

  // Reactor corridor
  spawns.push(...expandFormation(15.5, 'fighter', 3, 130, -30, 130, { shape: 'diag', spacingX: 48, interval: 0.12, hp: 9 }))
  spawns.push(...expandFormation(18.0, 'fighter', 3, 350, -30, 130, { shape: 'diag', spacingX: 48, interval: 0.12, hp: 9 }))
  spawns.push({ time: 21.0, kind: 'tank', x: 150, y: -30, targetX: 155, targetY: 295, hp: 111 }) // missile tank
  spawns.push({ time: 23.5, kind: 'heli', x: 145, y: -30, targetX: 145, targetY: 205, hp: 12 }) // laser carrier
  spawns.push(...expandFormation(27.0, 'diver', 4, 240, -30, 285, { spacingX: 105, interval: 0.14, hp: 12 }))

  // Inner citadel hangar breach
  spawns.push({ time: 31.0, kind: 'heli', x: 240, y: -30, targetX: 240, targetY: 190, hp: 13 }) // missile carrier
  spawns.push({ time: 33.5, kind: 'turret', x: 165, y: -30, targetX: 165, targetY: 270, hp: 68 })
  spawns.push({ time: 34.0, kind: 'turret', x: 315, y: -30, targetX: 315, targetY: 270, hp: 68 })
  spawns.push(...expandFormation(37.0, 'fighter', 4, 240, -30, 120, { shape: 'chevron', spacingX: 58, interval: 0.12, hp: 10 }))
  spawns.push({ time: 41.0, kind: 'tank', x: 330, y: -30, targetX: 325, targetY: 295, hp: 112 }) // bomb tank

  // Overmind guard wave
  spawns.push({ time: 44.0, kind: 'heli', x: 120, y: -30, targetX: 120, targetY: 205, hp: 14 }) // bomb carrier
  spawns.push(...expandFormation(47.5, 'diver', 3, 240, -30, 290, { spacingX: 130, interval: 0.14, hp: 12 }))
  spawns.push({ time: 51.0, kind: 'turret', x: 96, y: -30, targetX: 96, targetY: 300, hp: 70 })
  spawns.push({ time: 51.4, kind: 'turret', x: 384, y: -30, targetX: 384, targetY: 300, hp: 70 })
  spawns.push({ time: 54.5, kind: 'tank', x: 240, y: -30, targetX: 240, targetY: 305, hp: 113 }) // medal tank

  // Final core approach
  spawns.push(...expandFormation(58.5, 'fighter', 4, 240, -30, 122, { shape: 'v', spacingX: 54, interval: 0.11, hp: 10 }))
  spawns.push({ time: 62.5, kind: 'heli', x: 350, y: -30, targetX: 350, targetY: 205, hp: 11 }) // red carrier
  spawns.push(...expandFormation(66.0, 'diver', 3, 240, -30, 290, { spacingX: 140, interval: 0.14, hp: 12 }))
  spawns.push({ time: 69.5, kind: 'heli', x: 140, y: -30, targetX: 140, targetY: 205, hp: 14 }) // final bomb carrier
  spawns.push(...expandFormation(72.5, 'fighter', 4, 240, -30, 120, { shape: 'chevron', spacingX: 56, interval: 0.12, hp: 10 }))

  return sorted(spawns)
}

const STAGE6: StageDef = {
  name: 'Stage 6 - Mantaray Citadel',
  theme: 'nest',
  duration: 80,
  spawns: buildStage6(),
  bossEnterTime: 80,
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
