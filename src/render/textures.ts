/**
 * Procedural HD hard-surface sci-fi textures (Sky Force Reloaded / Raiden V style).
 *
 * buildTextures(scene) is called once in BootScene. Gameplay sprites are rendered
 * at 2x supersampled resolution (SPRITE_HD_SCALE = 2) with metallic gradients,
 * recessed panel seams, glowing cores, and crisp anti-aliased silhouettes, then
 * displayed at SPRITE_DISPLAY_SCALE (0.5) for ultra-sharp modern visuals.
 *
 * Every stage theme gets:
 *  - bespoke 3-layer parallax background (bgTextures.ts)
 *  - bespoke faction-painted enemy variants for all 5 enemy classes
 *  - bespoke hand-crafted unique HD Boss design (bossTextures.ts)
 */
import type Phaser from 'phaser'
import type { StageTheme } from '../sim/types'
import {
  BG_THEME_TEXTURES,
  BOSS_THEME_TEXTURES,
  BULLET_TEXTURES,
  ENEMY_KINDS,
  EXTRA_TEXTURES,
  PICKUP_KINDS,
  REQUIRED_TEXTURES,
  SPRITE_HD_SCALE,
  STAGE_THEMES,
  TEXTURE_SIZES,
  enemyTextureKey,
  enemyThemeTextureKey,
  pickupTextureKey,
} from './textureSpec'
import { BG_LAYER_PAINTERS } from './bgTextures'
import {
  drawBossCoast,
  drawBossNest,
  drawBossReef,
  drawBossSea,
  drawBossStorm,
  drawBossTrench,
} from './bossTextures'

export { REQUIRED_TEXTURES } from './textureSpec'

type Ctx = CanvasRenderingContext2D

function mirror(ctx: Ctx, cx: number, drawHalf: () => void): void {
  ctx.save()
  drawHalf()
  ctx.restore()
  ctx.save()
  ctx.translate(cx * 2, 0)
  ctx.scale(-1, 1)
  drawHalf()
  ctx.restore()
}

function glow(ctx: Ctx, x: number, y: number, r: number, c0: string, c1: string, c2: string): void {
  const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r)
  g.addColorStop(0, c0)
  g.addColorStop(0.45, c1)
  g.addColorStop(1, c2)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function grad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  for (const [p, c] of stops) g.addColorStop(p, c)
  return g
}

// ===========================================================================
// Player Ship — Modern Hard-Surface Mantaray Interceptor (28x32 logical)
// ===========================================================================
function drawPlayer(ctx: Ctx): void {
  const cx = 14

  // Twin rear afterburner exhaust cones
  glow(ctx, cx - 4.2, 28, 3.8, '#ffffff', '#fb923c', 'rgba(251,146,60,0)')
  glow(ctx, cx + 4.2, 28, 3.8, '#ffffff', '#fb923c', 'rgba(251,146,60,0)')

  // Swept forward-delta manta wings + sleek fuselage
  mirror(ctx, cx, () => {
    ctx.beginPath()
    ctx.moveTo(cx, 1.5)
    ctx.lineTo(cx - 2.6, 8)
    ctx.lineTo(cx - 5.2, 11.5)
    ctx.lineTo(cx - 13.2, 16)
    ctx.lineTo(cx - 12.6, 20.5)
    ctx.lineTo(cx - 8.2, 22)
    ctx.lineTo(cx - 5.8, 26.5)
    ctx.lineTo(cx - 2.4, 26.5)
    ctx.lineTo(cx, 29)
    ctx.closePath()
    ctx.fillStyle = grad(ctx, cx - 13, 6, cx, 28, [
      [0, '#075985'],
      [0.35, '#0284c7'],
      [0.7, '#38bdf8'],
      [1, '#0f172a'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#030917'
    ctx.lineWidth = 1.1
    ctx.stroke()

    // Upper titanium wing plate bevel
    ctx.beginPath()
    ctx.moveTo(cx - 2.8, 12.5)
    ctx.lineTo(cx - 11.6, 16.5)
    ctx.lineTo(cx - 10.6, 19.2)
    ctx.lineTo(cx - 4.2, 19.8)
    ctx.closePath()
    ctx.fillStyle = grad(ctx, cx - 12, 15, cx - 3, 20, [
      [0, '#bae6fd'],
      [0.45, '#38bdf8'],
      [1, '#0369a1'],
    ])
    ctx.fill()

    // Bioluminescent energy wing vein
    ctx.strokeStyle = '#a5f3fc'
    ctx.lineWidth = 0.85
    ctx.beginPath()
    ctx.moveTo(cx - 4.5, 16.5)
    ctx.lineTo(cx - 10.5, 17.5)
    ctx.stroke()

    // Wingtip amber navigation strobe
    ctx.fillStyle = '#fbbf24'
    ctx.beginPath()
    ctx.arc(cx - 12.2, 17.2, 1.1, 0, Math.PI * 2)
    ctx.fill()

    // Recessed jet intake & thruster housing
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(cx - 5.6, 21.5, 2.8, 5.2)
    ctx.fillStyle = '#475569'
    ctx.fillRect(cx - 5.2, 22, 2.0, 4.2)
    ctx.fillStyle = '#fb923c'
    ctx.fillRect(cx - 5.0, 26.2, 1.6, 1.2)
  })

  // Central brushed-silver nose spine
  ctx.beginPath()
  ctx.moveTo(cx, 1.2)
  ctx.lineTo(cx + 2.8, 10)
  ctx.lineTo(cx + 3.2, 25)
  ctx.lineTo(cx, 28.5)
  ctx.lineTo(cx - 3.2, 25)
  ctx.lineTo(cx - 2.8, 10)
  ctx.closePath()
  ctx.fillStyle = grad(ctx, cx - 3, 4, cx + 3, 24, [
    [0, '#0284c7'],
    [0.45, '#e0f2fe'],
    [0.65, '#7dd3fc'],
    [1, '#0c4a6e'],
  ])
  ctx.fill()

  // Sleek curved tinted glass cockpit canopy
  ctx.beginPath()
  ctx.ellipse(cx, 10.2, 2.2, 4.1, 0, 0, Math.PI * 2)
  ctx.fillStyle = grad(ctx, cx - 2, 6, cx + 2, 14, [
    [0, '#e0f2fe'],
    [0.45, '#38bdf8'],
    [1, '#082f49'],
  ])
  ctx.fill()
  ctx.strokeStyle = '#030917'
  ctx.lineWidth = 0.8
  ctx.stroke()
  // Canopy specular highlight
  ctx.fillStyle = 'rgba(255,255,255,0.9)'
  ctx.beginPath()
  ctx.ellipse(cx - 0.6, 8.6, 0.7, 1.5, -0.2, 0, Math.PI * 2)
  ctx.fill()
}

// ===========================================================================
// Per-Stage Faction Palettes for All 5 Enemy Classes
// ===========================================================================
interface EnemyFactionPalette {
  hullDark: string
  hullMid: string
  hullLight: string
  accent: string
  accentBright: string
  cockpit: string
  engine: string
}

const ENEMY_FACTIONS: Record<StageTheme, EnemyFactionPalette> = {
  coast: {
    hullDark: '#1e293b',
    hullMid: '#64748b',
    hullLight: '#cbd5e1',
    accent: '#dc2626',
    accentBright: '#f87171',
    cockpit: '#fca5a5',
    engine: '#fb923c',
  },
  sea: {
    hullDark: '#0f172a',
    hullMid: '#334155',
    hullLight: '#94a3b8',
    accent: '#2563eb',
    accentBright: '#60a5fa',
    cockpit: '#7dd3fc',
    engine: '#38bdf8',
  },
  storm: {
    hullDark: '#111827',
    hullMid: '#374151',
    hullLight: '#9ca3af',
    accent: '#d97706',
    accentBright: '#facc15',
    cockpit: '#fef08a',
    engine: '#60a5fa',
  },
  reef: {
    hullDark: '#042f2e',
    hullMid: '#0f766e',
    hullLight: '#5eead4',
    accent: '#059669',
    accentBright: '#34d399',
    cockpit: '#a7f3d0',
    engine: '#2dd4bf',
  },
  trench: {
    hullDark: '#18181b',
    hullMid: '#3f3f46',
    hullLight: '#a1a1aa',
    accent: '#ea580c',
    accentBright: '#fb923c',
    cockpit: '#fde047',
    engine: '#f97316',
  },
  nest: {
    hullDark: '#0f172a',
    hullMid: '#475569',
    hullLight: '#f1f5f9',
    accent: '#e11d48',
    accentBright: '#fb7185',
    cockpit: '#67e8f9',
    engine: '#f43f5e',
  },
}

function drawEnemyFighter(ctx: Ctx, pal: EnemyFactionPalette, theme: StageTheme): void {
  const cx = 13
  // Twin rear engine glow
  glow(ctx, cx - 3.5, 2.5, 2.8, '#ffffff', pal.engine, 'rgba(255,140,0,0)')
  glow(ctx, cx + 3.5, 2.5, 2.8, '#ffffff', pal.engine, 'rgba(255,140,0,0)')

  mirror(ctx, cx, () => {
    ctx.beginPath()
    if (theme === 'storm' || theme === 'nest') {
      // Forward-swept elite interceptor wings for storm/citadel stages
      ctx.moveTo(cx, 2)
      ctx.lineTo(cx - 5, 4)
      ctx.lineTo(cx - 12, 16)
      ctx.lineTo(cx - 9, 18)
      ctx.lineTo(cx - 4.5, 13)
      ctx.lineTo(cx - 2.5, 23.5)
      ctx.lineTo(cx, 25)
    } else {
      ctx.moveTo(cx, 2.5)
      ctx.lineTo(cx - 4.5, 4.5)
      ctx.lineTo(cx - 12, 10.5)
      ctx.lineTo(cx - 11, 14)
      ctx.lineTo(cx - 4.8, 16)
      ctx.lineTo(cx - 2.4, 23.5)
      ctx.lineTo(cx, 25)
    }
    ctx.closePath()
    ctx.fillStyle = grad(ctx, cx - 12, 4, cx, 24, [
      [0, pal.hullDark],
      [0.5, pal.hullMid],
      [0.85, pal.hullLight],
      [1, pal.hullDark],
    ])
    ctx.fill()
    ctx.strokeStyle = '#030712'
    ctx.lineWidth = 1
    ctx.stroke()

    // Wing faction stripe
    ctx.strokeStyle = pal.accentBright
    ctx.lineWidth = 1.6
    ctx.beginPath()
    ctx.moveTo(cx - 5, 8.5)
    ctx.lineTo(cx - 10.2, 12.2)
    ctx.stroke()
  })

  // Cockpit canopy facing down
  ctx.beginPath()
  ctx.ellipse(cx, 17.8, 1.8, 3.2, 0, 0, Math.PI * 2)
  ctx.fillStyle = pal.cockpit
  ctx.fill()
  ctx.strokeStyle = '#090d16'
  ctx.lineWidth = 0.7
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(cx - 0.5, 16.4, 0.9, 1.2)
}

function drawEnemyDiver(ctx: Ctx, pal: EnemyFactionPalette): void {
  const cx = 11
  glow(ctx, cx, 2, 3, '#ffffff', pal.engine, 'rgba(255,140,0,0)')

  // Sleek arrowhead dart silhouette
  mirror(ctx, cx, () => {
    ctx.beginPath()
    ctx.moveTo(cx, 2)
    ctx.lineTo(cx - 3.5, 8)
    ctx.lineTo(cx - 10.2, 13.5)
    ctx.lineTo(cx - 7.5, 17)
    ctx.lineTo(cx - 3.2, 16.5)
    ctx.lineTo(cx, 23)
    ctx.closePath()
    ctx.fillStyle = grad(ctx, cx - 10, 4, cx, 22, [
      [0, pal.hullDark],
      [0.4, pal.accent],
      [0.85, pal.accentBright],
      [1, pal.hullDark],
    ])
    ctx.fill()
    ctx.strokeStyle = '#030712'
    ctx.lineWidth = 0.95
    ctx.stroke()
  })

  // Center ridge & nose sensor
  ctx.fillStyle = pal.hullLight
  ctx.fillRect(cx - 1, 5, 2, 12)
  ctx.fillStyle = pal.cockpit
  ctx.beginPath()
  ctx.ellipse(cx, 17.5, 1.6, 2.8, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawEnemyHeli(ctx: Ctx, pal: EnemyFactionPalette): void {
  const cx = 17
  const cy = 14

  // Twin side weapon pods & stub wings
  mirror(ctx, cx, () => {
    ctx.fillStyle = pal.hullDark
    ctx.fillRect(cx - 14.5, 11.5, 8, 5)
    ctx.fillStyle = pal.accent
    ctx.fillRect(cx - 13.5, 12.2, 6, 3.2)
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(cx - 14, 15.5, 2.4, 3)
  })

  // Armored gunship fuselage
  ctx.beginPath()
  ctx.moveTo(cx, 2)
  ctx.lineTo(cx + 3.5, 7)
  ctx.lineTo(cx + 7.5, 12)
  ctx.lineTo(cx + 6.5, 21)
  ctx.lineTo(cx + 2.5, 26)
  ctx.lineTo(cx - 2.5, 26)
  ctx.lineTo(cx - 6.5, 21)
  ctx.lineTo(cx - 7.5, 12)
  ctx.lineTo(cx - 3.5, 7)
  ctx.closePath()
  ctx.fillStyle = grad(ctx, cx - 8, 4, cx + 8, 25, [
    [0, pal.hullDark],
    [0.45, pal.hullMid],
    [0.65, pal.hullLight],
    [1, pal.hullDark],
  ])
  ctx.fill()
  ctx.strokeStyle = '#030712'
  ctx.lineWidth = 1.1
  ctx.stroke()

  // Faction dorsal trim & armored cockpit glass
  ctx.fillStyle = pal.accent
  ctx.fillRect(cx - 2, 3, 4, 5)
  ctx.beginPath()
  ctx.ellipse(cx, 21.5, 4.2, 3.2, 0, 0, Math.PI * 2)
  ctx.fillStyle = pal.cockpit
  ctx.fill()
  ctx.strokeStyle = '#090d16'
  ctx.lineWidth = 0.8
  ctx.stroke()

  // Semi-transparent motion-blurred coaxial rotor disc
  const rotG = ctx.createRadialGradient(cx, cy, 2, cx, cy, 15.5)
  rotG.addColorStop(0, 'rgba(226,232,240,0.28)')
  rotG.addColorStop(0.75, 'rgba(148,163,184,0.16)')
  rotG.addColorStop(1, 'rgba(148,163,184,0)')
  ctx.fillStyle = rotG
  ctx.beginPath()
  ctx.arc(cx, cy, 15.5, 0, Math.PI * 2)
  ctx.fill()
  // Crisp rotor blades + hub
  ctx.strokeStyle = 'rgba(226,232,240,0.75)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.moveTo(cx - 15, cy)
  ctx.lineTo(cx + 15, cy)
  ctx.moveTo(cx - 10, cy - 10)
  ctx.lineTo(cx + 10, cy + 10)
  ctx.stroke()
  ctx.fillStyle = '#0f172a'
  ctx.beginPath()
  ctx.arc(cx, cy, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = pal.engine
  ctx.beginPath()
  ctx.arc(cx, cy, 1.4, 0, Math.PI * 2)
  ctx.fill()
}

function drawEnemyTurret(ctx: Ctx, pal: EnemyFactionPalette): void {
  const cx = 14
  const cy = 13

  // Heavy octagonal armored base pedestal
  ctx.beginPath()
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8
    const px = cx + Math.cos(a) * 12
    const py = cy + Math.sin(a) * 12
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = grad(ctx, 2, 2, 26, 26, [
    [0, pal.hullLight],
    [0.5, pal.hullMid],
    [1, pal.hullDark],
  ])
  ctx.fill()
  ctx.strokeStyle = '#030712'
  ctx.lineWidth = 1.2
  ctx.stroke()

  // Twin armored gun barrels facing down
  ctx.fillStyle = '#090d16'
  ctx.fillRect(cx - 4.2, cy + 2, 3.2, 12.5)
  ctx.fillRect(cx + 1.0, cy + 2, 3.2, 12.5)
  ctx.fillStyle = pal.hullLight
  ctx.fillRect(cx - 3.4, cy + 3, 1.6, 10.5)
  ctx.fillRect(cx + 1.8, cy + 3, 1.6, 10.5)
  ctx.fillStyle = pal.engine
  ctx.fillRect(cx - 3.4, cy + 13, 1.6, 1.6)
  ctx.fillRect(cx + 1.8, cy + 13, 1.6, 1.6)

  // Rotating turret cap + faction energy sensor
  ctx.beginPath()
  ctx.arc(cx, cy, 7.2, 0, Math.PI * 2)
  ctx.fillStyle = grad(ctx, cx - 6, cy - 6, cx + 6, cy + 6, [
    [0, pal.accentBright],
    [0.6, pal.accent],
    [1, pal.hullDark],
  ])
  ctx.fill()
  ctx.strokeStyle = '#030712'
  ctx.lineWidth = 1
  ctx.stroke()

  glow(ctx, cx, cy, 3.5, '#ffffff', pal.cockpit, 'rgba(255,255,255,0)')
}

function drawEnemyTank(ctx: Ctx, pal: EnemyFactionPalette): void {
  const cx = 17

  // Armored twin crawler treads
  mirror(ctx, cx, () => {
    ctx.fillStyle = '#090d16'
    ctx.beginPath()
    ctx.roundRect(1.5, 2, 6.2, 22, 1.8)
    ctx.fill()
    ctx.fillStyle = '#334155'
    ctx.fillRect(2.6, 3.2, 4, 19.6)
    ctx.fillStyle = '#64748b'
    for (let ty = 4; ty < 22; ty += 3.2) {
      ctx.fillRect(2.6, ty, 4, 1.2)
    }
  })

  // Main armored chassis hull
  ctx.beginPath()
  ctx.roundRect(7, 3, 20, 20, 3)
  ctx.fillStyle = grad(ctx, 7, 3, 27, 23, [
    [0, pal.hullLight],
    [0.5, pal.hullMid],
    [1, pal.hullDark],
  ])
  ctx.fill()
  ctx.strokeStyle = '#030712'
  ctx.lineWidth = 1.1
  ctx.stroke()

  // Faction armor stripe & headlights
  ctx.fillStyle = pal.accent
  ctx.fillRect(9, 4.5, 16, 2.6)
  ctx.fillStyle = '#fef08a'
  ctx.fillRect(9, 19.5, 2.2, 1.8)
  ctx.fillRect(22.8, 19.5, 2.2, 1.8)

  // Heavy siege cannon barrel
  ctx.fillStyle = '#090d16'
  ctx.fillRect(cx - 2.4, 11, 4.8, 14)
  ctx.fillStyle = '#cbd5e1'
  ctx.fillRect(cx - 1.3, 12, 2.6, 12)
  ctx.fillStyle = pal.engine
  ctx.fillRect(cx - 1.5, 23.2, 3, 1.6)

  // Turret dome
  ctx.beginPath()
  ctx.arc(cx, 11.5, 6.4, 0, Math.PI * 2)
  ctx.fillStyle = grad(ctx, cx - 5, 6, cx + 5, 17, [
    [0, pal.hullLight],
    [0.6, pal.hullMid],
    [1, pal.hullDark],
  ])
  ctx.fill()
  ctx.strokeStyle = '#030712'
  ctx.lineWidth = 1
  ctx.stroke()
  ctx.fillStyle = pal.accentBright
  ctx.beginPath()
  ctx.arc(cx, 11.5, 2.2, 0, Math.PI * 2)
  ctx.fill()
}

// ===========================================================================
// High-Contrast Modern Projectiles (100% readable against every background)
// ===========================================================================
function drawBulletVulcan(ctx: Ctx): void {
  const g = ctx.createLinearGradient(3, 0, 3, 12)
  g.addColorStop(0, '#ffffff')
  g.addColorStop(0.3, '#fde047')
  g.addColorStop(0.75, '#f97316')
  g.addColorStop(1, 'rgba(220,38,38,0.1)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.ellipse(3, 5.5, 2.4, 5.5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.ellipse(3, 4, 1.1, 3.2, 0, 0, Math.PI * 2)
  ctx.fill()
}

function drawBulletLaser(ctx: Ctx): void {
  const g = ctx.createLinearGradient(0, 0, 6, 0)
  g.addColorStop(0, 'rgba(37,99,235,0)')
  g.addColorStop(0.25, '#3b82f6')
  g.addColorStop(0.5, '#ffffff')
  g.addColorStop(0.75, '#3b82f6')
  g.addColorStop(1, 'rgba(37,99,235,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.roundRect(0.4, 0, 5.2, 22, 2.6)
  ctx.fill()
  ctx.fillStyle = '#e0f2fe'
  ctx.fillRect(2.2, 1, 1.6, 20)
}

function drawMissile(ctx: Ctx): void {
  // Exhaust flare
  glow(ctx, 4, 13.5, 3, '#ffffff', '#fb923c', 'rgba(251,146,60,0)')
  // Stabilizer fins
  ctx.fillStyle = '#b45309'
  ctx.beginPath()
  ctx.moveTo(1, 13)
  ctx.lineTo(7, 13)
  ctx.lineTo(5.5, 8.5)
  ctx.lineTo(2.5, 8.5)
  ctx.closePath()
  ctx.fill()
  // Metallic missile body
  ctx.beginPath()
  ctx.moveTo(4, 0.8)
  ctx.lineTo(5.8, 4.5)
  ctx.lineTo(5.8, 12.2)
  ctx.lineTo(2.2, 12.2)
  ctx.lineTo(2.2, 4.5)
  ctx.closePath()
  ctx.fillStyle = grad(ctx, 2, 2, 6, 12, [
    [0, '#f8fafc'],
    [0.5, '#fde047'],
    [1, '#b45309'],
  ])
  ctx.fill()
  ctx.strokeStyle = '#0f172a'
  ctx.lineWidth = 0.7
  ctx.stroke()
  // Red warhead tip
  ctx.fillStyle = '#ef4444'
  ctx.beginPath()
  ctx.moveTo(4, 0.8)
  ctx.lineTo(5.4, 3.8)
  ctx.lineTo(2.6, 3.8)
  ctx.closePath()
  ctx.fill()
}

function drawEnemyOrb(ctx: Ctx): void {
  // Dark contrast outer rim + bright glowing orange-rose ring + pure white core
  ctx.fillStyle = 'rgba(15, 4, 10, 0.85)'
  ctx.beginPath()
  ctx.arc(5, 5, 4.9, 0, Math.PI * 2)
  ctx.fill()
  glow(ctx, 5, 5, 4.4, '#ffffff', '#fb923c', '#e11d48')
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(5, 5, 2.0, 0, Math.PI * 2)
  ctx.fill()
}

function drawEnemyNeedle(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(20, 4, 18, 0.85)'
  ctx.beginPath()
  ctx.moveTo(3, 0.2)
  ctx.lineTo(5.8, 5.5)
  ctx.lineTo(3, 13.8)
  ctx.lineTo(0.2, 5.5)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#f43f5e'
  ctx.beginPath()
  ctx.moveTo(3, 1.0)
  ctx.lineTo(4.9, 5.6)
  ctx.lineTo(3, 12.6)
  ctx.lineTo(1.1, 5.6)
  ctx.closePath()
  ctx.fill()

  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(3, 2.2)
  ctx.lineTo(3.9, 5.6)
  ctx.lineTo(3, 10.2)
  ctx.lineTo(2.1, 5.6)
  ctx.closePath()
  ctx.fill()
}

function drawEnemyBig(ctx: Ctx): void {
  ctx.fillStyle = 'rgba(20, 4, 8, 0.85)'
  ctx.beginPath()
  ctx.arc(9, 9, 8.8, 0, Math.PI * 2)
  ctx.fill()
  glow(ctx, 9, 9, 8.0, '#ffffff', '#f97316', '#dc2626')
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 1.0
  ctx.beginPath()
  ctx.arc(9, 9, 6.2, 0, Math.PI * 2)
  ctx.stroke()
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.arc(9, 9, 3.2, 0, Math.PI * 2)
  ctx.fill()
}

// ===========================================================================
// Sleek Modern Sci-Fi Pickups (20x20 logical)
// ===========================================================================
function drawPickupCapsule(
  ctx: Ctx,
  cLight: string,
  cMid: string,
  cDark: string,
  label: string,
  isStar = false,
): void {
  const cx = 10
  const cy = 10

  // Outer octagonal tactical capsule
  ctx.beginPath()
  const r = 8.8
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4 + Math.PI / 8
    const px = cx + Math.cos(a) * r
    const py = cy + Math.sin(a) * r
    if (i === 0) ctx.moveTo(px, py)
    else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = grad(ctx, 2, 2, 18, 18, [
    [0, cLight],
    [0.45, cMid],
    [1, cDark],
  ])
  ctx.fill()
  ctx.strokeStyle = '#030917'
  ctx.lineWidth = 1.4
  ctx.stroke()

  // Glossy upper specular bevel
  ctx.strokeStyle = 'rgba(255,255,255,0.65)'
  ctx.lineWidth = 0.9
  ctx.beginPath()
  ctx.arc(cx, cy, 6.6, Math.PI * 1.1, Math.PI * 1.85)
  ctx.stroke()

  if (isStar) {
    ctx.fillStyle = '#fffbeb'
    ctx.beginPath()
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2
      const sr = i % 2 === 0 ? 5.2 : 2.3
      const sx = cx + Math.cos(a) * sr
      const sy = cy + Math.sin(a) * sr
      if (i === 0) ctx.moveTo(sx, sy)
      else ctx.lineTo(sx, sy)
    }
    ctx.closePath()
    ctx.fill()
  } else {
    ctx.fillStyle = '#030917'
    ctx.font = 'bold 10.5px "Inter", "Segoe UI", sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(label, cx + 0.6, cy + 1.1)
    ctx.fillStyle = '#ffffff'
    ctx.fillText(label, cx, cy + 0.4)
  }
}

// ===========================================================================
// Effects & Emblem Textures
// ===========================================================================
function drawParticle(ctx: Ctx): void {
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, 4, 4)
}

function drawGlow(ctx: Ctx): void {
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.58)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.18)')
  g.addColorStop(0.85, 'rgba(255,255,255,0.03)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
}

function drawSpark(ctx: Ctx): void {
  glow(ctx, 6, 6, 5.5, '#ffffff', 'rgba(254,240,138,0.75)', 'rgba(254,240,138,0)')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(5.2, 0.5, 1.6, 11)
  ctx.fillRect(0.5, 5.2, 11, 1.6)
}

function drawShockwave(ctx: Ctx): void {
  const g = ctx.createRadialGradient(32, 32, 18, 32, 32, 31)
  g.addColorStop(0, 'rgba(255,255,255,0)')
  g.addColorStop(0.45, 'rgba(255,255,255,0.15)')
  g.addColorStop(0.75, 'rgba(255,255,255,0.95)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(32, 32, 31, 0, Math.PI * 2)
  ctx.fill()
}

function drawExplosion(ctx: Ctx): void {
  glow(ctx, 16, 16, 15.5, '#fffbeb', '#f97316', 'rgba(154,52,18,0)')
  glow(ctx, 13, 13, 8, '#ffffff', '#fde047', 'rgba(251,146,60,0)')
  glow(ctx, 20, 18, 7, '#fef08a', '#ea580c', 'rgba(154,52,18,0)')
}

function drawTitleEmblem(ctx: Ctx): void {
  const cx = 180
  const cy = 74
  ctx.save()
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.24)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, 56, Math.PI * 1.12, Math.PI * 1.88)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, 56, Math.PI * 0.12, Math.PI * 0.88)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(45, 212, 191, 0.18)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, 44, 0, Math.PI * 2)
  ctx.stroke()

  const wingGrad = ctx.createLinearGradient(cx, cy - 42, cx, cy + 36)
  wingGrad.addColorStop(0, 'rgba(56, 189, 248, 0.4)')
  wingGrad.addColorStop(0.55, 'rgba(14, 116, 144, 0.26)')
  wingGrad.addColorStop(1, 'rgba(15, 23, 42, 0.06)')

  ctx.fillStyle = wingGrad
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.72)'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(cx, cy - 40)
  ctx.lineTo(cx + 22, cy - 16)
  ctx.lineTo(cx + 126, cy - 2)
  ctx.lineTo(cx + 70, cy + 16)
  ctx.lineTo(cx + 26, cy + 14)
  ctx.lineTo(cx + 12, cy + 30)
  ctx.lineTo(cx, cy + 44)
  ctx.lineTo(cx - 12, cy + 30)
  ctx.lineTo(cx - 26, cy + 14)
  ctx.lineTo(cx - 70, cy + 16)
  ctx.lineTo(cx - 126, cy - 2)
  ctx.lineTo(cx - 22, cy - 16)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  ctx.strokeStyle = 'rgba(165, 243, 252, 0.48)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(cx - 98, cy - 1)
  ctx.lineTo(cx - 16, cy - 6)
  ctx.lineTo(cx, cy - 24)
  ctx.lineTo(cx + 16, cy - 6)
  ctx.lineTo(cx + 98, cy - 1)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(56, 189, 248, 0.34)'
  ctx.beginPath()
  ctx.moveTo(12, cy)
  ctx.lineTo(44, cy)
  ctx.moveTo(316, cy)
  ctx.lineTo(348, cy)
  ctx.stroke()
  ctx.restore()
}

// ===========================================================================
// Registry & Builder
// ===========================================================================
function createHdCanvasTexture(
  scene: Phaser.Scene,
  key: string,
  w: number,
  h: number,
  hdScale: number,
  draw: (ctx: Ctx) => void,
): void {
  if (scene.textures.exists(key)) return
  const canvasTex = scene.textures.createCanvas(key, w * hdScale, h * hdScale)
  if (!canvasTex) return
  const ctx = canvasTex.getContext()
  ctx.save()
  ctx.imageSmoothingEnabled = true
  if (hdScale !== 1) ctx.scale(hdScale, hdScale)
  draw(ctx)
  ctx.restore()
  canvasTex.refresh()
}

/** Builds all HD procedural textures (ships, themed enemies, 6 unique bosses, 6 unique environments). */
export function buildTextures(scene: Phaser.Scene): void {
  // 1. Core supersampled (2x) gameplay sprites
  const hdPainters: Record<string, (ctx: Ctx) => void> = {
    player: drawPlayer,
    'bullet-vulcan': drawBulletVulcan,
    'bullet-laser': drawBulletLaser,
    missile: drawMissile,
    'enemy-orb': drawEnemyOrb,
    'enemy-needle': drawEnemyNeedle,
    'enemy-big': drawEnemyBig,
    'pickup-red': (ctx) => drawPickupCapsule(ctx, '#fca5a5', '#ef4444', '#7f1d1d', 'V'),
    'pickup-blue': (ctx) => drawPickupCapsule(ctx, '#93c5fd', '#3b82f6', '#1e3a8a', 'L'),
    'pickup-missile': (ctx) => drawPickupCapsule(ctx, '#fef08a', '#eab308', '#713f12', 'M'),
    'pickup-bomb': (ctx) => drawPickupCapsule(ctx, '#fdba74', '#f97316', '#7c2d12', 'B'),
    'pickup-medal': (ctx) => drawPickupCapsule(ctx, '#fef9c3', '#facc15', '#854d0e', '', true),
    boss: drawBossCoast,
    'boss-sea': drawBossSea,
    'boss-storm': drawBossStorm,
    'boss-reef': drawBossReef,
    'boss-trench': drawBossTrench,
    'boss-nest': drawBossNest,
  }

  for (const [key, painter] of Object.entries(hdPainters)) {
    const size = TEXTURE_SIZES[key]
    if (!size) continue
    createHdCanvasTexture(scene, key, size[0], size[1], SPRITE_HD_SCALE, painter)
  }

  // 2. Per-stage themed HD enemy sprites (5 kinds x 6 faction themes)
  for (const theme of STAGE_THEMES) {
    const pal = ENEMY_FACTIONS[theme]
    for (const kind of ENEMY_KINDS) {
      const baseKey = enemyTextureKey(kind)
      const key = enemyThemeTextureKey(kind, theme)
      const size = TEXTURE_SIZES[baseKey]
      if (!size) continue
      createHdCanvasTexture(scene, key, size[0], size[1], SPRITE_HD_SCALE, (ctx) => {
        switch (kind) {
          case 'fighter':
            drawEnemyFighter(ctx, pal, theme)
            break
          case 'diver':
            drawEnemyDiver(ctx, pal)
            break
          case 'heli':
            drawEnemyHeli(ctx, pal)
            break
          case 'turret':
            drawEnemyTurret(ctx, pal)
            break
          case 'tank':
            drawEnemyTank(ctx, pal)
            break
        }
      })
    }
  }

  // 3. Effects & emblem (1x smooth anti-aliased)
  const fxPainters: Record<string, (ctx: Ctx) => void> = {
    particle: drawParticle,
    glow: drawGlow,
    spark: drawSpark,
    shockwave: drawShockwave,
    explosion: drawExplosion,
    'title-emblem': drawTitleEmblem,
  }
  for (const [key, painter] of Object.entries(fxPainters)) {
    const size = TEXTURE_SIZES[key]
    if (!size) continue
    createHdCanvasTexture(scene, key, size[0], size[1], 1, painter)
  }

  // 4. All 6 bespoke 3-layer stage environments
  for (const theme of STAGE_THEMES) {
    const keys = BG_THEME_TEXTURES[theme]
    const painters = BG_LAYER_PAINTERS[theme]
    createHdCanvasTexture(scene, keys.base, 480, 256, 1, painters.base)
    createHdCanvasTexture(scene, keys.mid, 480, 1600, 1, painters.mid)
    createHdCanvasTexture(scene, keys.top, 480, 1200, 1, painters.top)
  }

  // Sanity check: every contract texture must exist
  for (const key of [...REQUIRED_TEXTURES, ...EXTRA_TEXTURES]) {
    if (!scene.textures.exists(key)) {
      console.warn(`[textures] failed to create texture: ${key}`)
    }
  }

  void BOSS_THEME_TEXTURES
  void BULLET_TEXTURES
  void PICKUP_KINDS.map(pickupTextureKey)
}
