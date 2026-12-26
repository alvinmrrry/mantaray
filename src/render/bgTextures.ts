/**
 * 6 bespoke multi-layer HD procedural parallax environments (one per StageTheme).
 * Uses GPU-friendly Canvas2D gradients & vector geometry so all 18 layers build
 * quickly at startup with crisp modern Sky Force / Raiden V visual fidelity.
 */
import type { StageTheme } from '../sim/types'

type Ctx = CanvasRenderingContext2D

function makeRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

/** Soft volumetric cloud/mist wisp helper. */
function paintWisp(
  ctx: Ctx,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  alpha: number,
  rgb: string,
): void {
  ctx.save()
  ctx.translate(cx, cy)
  ctx.scale(1, ry / rx)
  const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx)
  g.addColorStop(0, `rgba(${rgb},${alpha.toFixed(3)})`)
  g.addColorStop(0.5, `rgba(${rgb},${(alpha * 0.45).toFixed(3)})`)
  g.addColorStop(1, `rgba(${rgb},0)`)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(0, 0, rx, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

/** Draws a vertically seamless ocean base texture with subtle directional wave glints. */
function paintOceanBase(
  ctx: Ctx,
  w: number,
  h: number,
  deepTop: string,
  deepMid: string,
  waveRgb: string,
  glintRgb: string,
  seed: number,
  turbulence = 1,
): void {
  const rand = makeRng(seed)
  // Vertical seamless gradient (top === bottom)
  const bg = ctx.createLinearGradient(0, 0, 0, h)
  bg.addColorStop(0, deepTop)
  bg.addColorStop(0.5, deepMid)
  bg.addColorStop(1, deepTop)
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, w, h)

  // Deep bathymetry soft patches (wrapped vertically)
  for (let i = 0; i < 18; i++) {
    const x = rand() * w
    const y = rand() * h
    const rx = 55 + rand() * 85
    const ry = 28 + rand() * 44
    for (const dy of [-h, 0, h]) {
      paintWisp(ctx, x, y + dy, rx, ry, 0.12, waveRgb)
    }
  }

  // Horizontal wave crests & sunlit specular caustics (seamless across Y)
  const bands = Math.round(52 * turbulence)
  for (let i = 0; i < bands; i++) {
    const x = rand() * w
    const y = rand() * h
    const len = 34 + rand() * 90
    const thickness = 1 + rand() * 1.8
    const alpha = (0.06 + rand() * 0.14) * turbulence
    ctx.strokeStyle = `rgba(${glintRgb},${Math.min(0.4, alpha).toFixed(3)})`
    ctx.lineWidth = thickness
    for (const dy of [-h, 0, h]) {
      ctx.beginPath()
      ctx.moveTo(x - len / 2, y + dy)
      ctx.quadraticCurveTo(x, y + dy - 3.5 * turbulence, x + len / 2, y + dy)
      ctx.stroke()
    }
  }
}

/** Soft layered cloud bank helper (keeps vertical margins clear for clean tiling). */
function paintCloudLayer(
  ctx: Ctx,
  w: number,
  h: number,
  seed: number,
  shadowRgb: string,
  coreRgb: string,
  rimRgb: string,
  density = 1,
): void {
  const rand = makeRng(seed)
  const count = Math.round(9 * density)
  for (let b = 0; b < count; b++) {
    const cx = 45 + rand() * (w - 90)
    const cy = 70 + ((b + 0.35 + (rand() - 0.5) * 0.4) / count) * (h - 140)
    const scale = (0.8 + rand() * 0.55) * (0.9 + 0.15 * density)
    for (let i = 0; i < 5; i++) {
      paintWisp(
        ctx,
        cx + (rand() - 0.5) * 110 * scale,
        cy + 10 * scale + (rand() - 0.5) * 18 * scale,
        (38 + rand() * 34) * scale,
        (14 + rand() * 10) * scale,
        0.09 * density,
        shadowRgb,
      )
    }
    for (let i = 0; i < 6; i++) {
      paintWisp(
        ctx,
        cx + (rand() - 0.5) * 95 * scale,
        cy + (rand() - 0.5) * 14 * scale,
        (30 + rand() * 28) * scale,
        (11 + rand() * 8) * scale,
        0.1 * density,
        coreRgb,
      )
    }
    for (let i = 0; i < 3; i++) {
      paintWisp(
        ctx,
        cx + (rand() - 0.5) * 65 * scale,
        cy - 7 * scale - rand() * 6 * scale,
        (22 + rand() * 22) * scale,
        (7 + rand() * 5) * scale,
        0.11 * density,
        rimRgb,
      )
    }
  }
}

// ===========================================================================
// Stage 1: COAST — Sunlit Sapphire Ocean, Coastal Islands, Airfields & Cumulus
// ===========================================================================
export function drawBgCoastBase(ctx: Ctx): void {
  paintOceanBase(ctx, 480, 256, '#07223e', '#0c355c', '28,120,175', '125,211,252', 0x101)
}

export function drawBgCoastMid(ctx: Ctx): void {
  const rand = makeRng(0x1234abcd)

  const paintIsland = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    rot: number,
    hasBase: boolean,
  ): void => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(rot)

    // Organic irregular island path helper
    const traceBlob = (scaleX: number, scaleY: number, wobble: number): void => {
      const pts = 18
      ctx.beginPath()
      for (let i = 0; i <= pts; i++) {
        const a = (i / pts) * Math.PI * 2
        const rMod =
          1 +
          Math.sin(a * 3 + cx * 0.1) * wobble +
          Math.cos(a * 5 + cy * 0.05) * (wobble * 0.55)
        const px = Math.cos(a) * rx * scaleX * rMod
        const py = Math.sin(a) * ry * scaleY * rMod
        if (i === 0) ctx.moveTo(px, py)
        else ctx.lineTo(px, py)
      }
      ctx.closePath()
    }

    // Deep turquoise reef shelf
    traceBlob(1.36, 1.36, 0.1)
    ctx.fillStyle = 'rgba(20, 184, 166, 0.18)'
    ctx.fill()

    // Shallow luminous lagoon & seafoam edge
    traceBlob(1.16, 1.16, 0.11)
    ctx.fillStyle = 'rgba(45, 212, 191, 0.28)'
    ctx.fill()
    ctx.strokeStyle = 'rgba(204, 251, 241, 0.36)'
    ctx.lineWidth = 2
    ctx.stroke()

    // Drop shadow SE
    ctx.save()
    ctx.translate(6, 8)
    traceBlob(1.01, 1.01, 0.12)
    ctx.fillStyle = 'rgba(2, 12, 27, 0.45)'
    ctx.fill()
    ctx.restore()

    // Warm sandy beach
    traceBlob(1.0, 1.0, 0.12)
    const sandG = ctx.createLinearGradient(-rx, -ry, rx, ry)
    sandG.addColorStop(0, '#e2cfa8')
    sandG.addColorStop(0.55, '#c2aa7c')
    sandG.addColorStop(1, '#8c7651')
    ctx.fillStyle = sandG
    ctx.fill()
    ctx.strokeStyle = 'rgba(15, 23, 42, 0.5)'
    ctx.lineWidth = 1.5
    ctx.stroke()

    // Coastal lush emerald forest terrace
    traceBlob(0.84, 0.82, 0.13)
    const vegG = ctx.createLinearGradient(-rx * 0.8, -ry * 0.8, rx * 0.8, ry * 0.8)
    vegG.addColorStop(0, '#3a8c67')
    vegG.addColorStop(0.5, '#20634b')
    vegG.addColorStop(1, '#0f392c')
    ctx.fillStyle = vegG
    ctx.fill()

    // Highland volcanic ridge
    traceBlob(0.46, 0.44, 0.15)
    const ridgeG = ctx.createLinearGradient(-rx * 0.4, -ry * 0.4, rx * 0.4, ry * 0.4)
    ridgeG.addColorStop(0, '#629c76')
    ridgeG.addColorStop(0.6, '#3b6656')
    ridgeG.addColorStop(1, '#1e293b')
    ctx.fillStyle = ridgeG
    ctx.fill()

    // Modern coastal naval outpost: concrete helipad + radar dish + pier
    if (hasBase) {
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(-16, -12, 32, 24)
      ctx.fillStyle = '#334155'
      ctx.fillRect(-14, -10, 28, 20)
      // Helipad H ring
      ctx.strokeStyle = '#38bdf8'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.arc(-4, 0, 7, 0, Math.PI * 2)
      ctx.stroke()
      ctx.fillStyle = '#e2e8f0'
      ctx.fillRect(-7, -4, 1.5, 8)
      ctx.fillRect(-2.5, -4, 1.5, 8)
      ctx.fillRect(-7, -0.7, 5.5, 1.5)
      // Radar dome & amber beacon
      ctx.fillStyle = '#94a3b8'
      ctx.beginPath()
      ctx.arc(8, -3, 4.5, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#fbbf24'
      ctx.beginPath()
      ctx.arc(10, 6, 1.8, 0, Math.PI * 2)
      ctx.fill()
    }

    ctx.restore()
  }

  const islands: Array<[number, number, number, number, number, boolean]> = [
    [110, 190, 90, 64, -0.32, true],
    [378, 420, 74, 52, 0.42, false],
    [155, 730, 102, 74, 0.2, true],
    [392, 1030, 66, 88, -0.24, false],
    [94, 1280, 82, 58, 0.35, false],
    [336, 1460, 88, 56, -0.18, true],
    [256, 315, 24, 16, 0.5, false],
    [62, 520, 20, 14, -0.4, false],
    [310, 625, 22, 15, 0.2, false],
    [248, 1140, 26, 17, -0.25, false],
  ]
  for (const [cx, cy, rx, ry, rot, hasBase] of islands) {
    paintIsland(cx, cy, rx, ry, rot, hasBase)
  }

  // Subtle surface current wakes
  ctx.strokeStyle = 'rgba(186,230,253,0.12)'
  ctx.lineWidth = 1
  for (let i = 0; i < 36; i++) {
    const x = rand() * 440
    const y = 30 + rand() * 1540
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + 14 + rand() * 24, y)
    ctx.stroke()
  }
}

export function drawBgCoastTop(ctx: Ctx): void {
  paintCloudLayer(ctx, 480, 1200, 0xc10d, '135,175,215', '224,244,255', '250,253,255', 0.95)
}

// ===========================================================================
// Stage 2: SEA — Open Sea Armada (Battleships, Carriers, Wakes & Offshore Rigs)
// ===========================================================================
export function drawBgSeaBase(ctx: Ctx): void {
  paintOceanBase(ctx, 480, 256, '#04162c', '#092847', '30,90,155', '147,197,253', 0x202, 1.15)
}

export function drawBgSeaMid(ctx: Ctx): void {
  const drawCarrier = (cx: number, cy: number, scale: number, heading = 0): void => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.rotate(heading)
    ctx.scale(scale, scale)

    // White foam V-wake trailing behind the ship
    const wakeG = ctx.createLinearGradient(0, -140, 0, 180)
    wakeG.addColorStop(0, 'rgba(186,230,253,0.02)')
    wakeG.addColorStop(0.45, 'rgba(186,230,253,0.22)')
    wakeG.addColorStop(1, 'rgba(186,230,253,0)')
    ctx.fillStyle = wakeG
    ctx.beginPath()
    ctx.moveTo(-18, -90)
    ctx.lineTo(-46, 170)
    ctx.lineTo(46, 170)
    ctx.lineTo(18, -90)
    ctx.closePath()
    ctx.fill()

    // Water shadow
    ctx.fillStyle = 'rgba(2,8,20,0.48)'
    ctx.beginPath()
    ctx.roundRect(-34, -108, 72, 224, 12)
    ctx.fill()

    // Armored carrier flight deck hull
    ctx.beginPath()
    ctx.moveTo(-18, -110)
    ctx.lineTo(18, -110)
    ctx.lineTo(32, -62)
    ctx.lineTo(30, 96)
    ctx.lineTo(18, 112)
    ctx.lineTo(-22, 112)
    ctx.lineTo(-32, 76)
    ctx.lineTo(-30, -56)
    ctx.closePath()
    const deckG = ctx.createLinearGradient(-32, 0, 32, 0)
    deckG.addColorStop(0, '#1e293b')
    deckG.addColorStop(0.5, '#334155')
    deckG.addColorStop(1, '#0f172a')
    ctx.fillStyle = deckG
    ctx.fill()
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 1.4
    ctx.stroke()

    // Angled runway markings
    ctx.strokeStyle = 'rgba(226,232,240,0.55)'
    ctx.lineWidth = 1.6
    ctx.setLineDash([8, 6])
    ctx.beginPath()
    ctx.moveTo(-6, -98)
    ctx.lineTo(-10, 102)
    ctx.stroke()
    ctx.setLineDash([])

    ctx.fillStyle = 'rgba(245,158,11,0.7)'
    ctx.fillRect(-20, -96, 26, 3)
    ctx.fillRect(-24, 96, 32, 3)

    // Starboard command island tower + radar sweep glow
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(10, -28, 16, 48)
    ctx.fillStyle = '#475569'
    ctx.fillRect(12, -25, 12, 42)
    // Radar scan cone
    const scanG = ctx.createRadialGradient(18, -8, 2, 18, -8, 48)
    scanG.addColorStop(0, 'rgba(56,189,248,0.45)')
    scanG.addColorStop(1, 'rgba(56,189,248,0)')
    ctx.fillStyle = scanG
    ctx.beginPath()
    ctx.moveTo(18, -8)
    ctx.arc(18, -8, 48, -1.1, -0.3)
    ctx.closePath()
    ctx.fill()

    ctx.restore()
  }

  const drawEscort = (cx: number, cy: number, scale: number): void => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(scale, scale)
    ctx.fillStyle = 'rgba(186,230,253,0.16)'
    ctx.beginPath()
    ctx.moveTo(-8, -36)
    ctx.lineTo(-22, 92)
    ctx.lineTo(22, 92)
    ctx.lineTo(8, -36)
    ctx.closePath()
    ctx.fill()

    ctx.beginPath()
    ctx.moveTo(0, -54)
    ctx.lineTo(13, -18)
    ctx.lineTo(11, 44)
    ctx.lineTo(0, 54)
    ctx.lineTo(-11, 44)
    ctx.lineTo(-13, -18)
    ctx.closePath()
    ctx.fillStyle = '#263448'
    ctx.fill()
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 1.2
    ctx.stroke()

    ctx.fillStyle = '#475569'
    ctx.fillRect(-6, -12, 12, 26)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(-3, -6, 6, 3)
    ctx.restore()
  }

  const drawRig = (cx: number, cy: number): void => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.fillStyle = 'rgba(2,8,20,0.42)'
    ctx.fillRect(-32, -26, 70, 60)
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(-34, -30, 68, 60)
    ctx.strokeStyle = '#475569'
    ctx.lineWidth = 1.6
    ctx.strokeRect(-34, -30, 68, 60)
    // Cross girders
    ctx.strokeStyle = '#334155'
    ctx.beginPath()
    ctx.moveTo(-34, -30)
    ctx.lineTo(34, 30)
    ctx.moveTo(34, -30)
    ctx.lineTo(-34, 30)
    ctx.stroke()
    // Helipad + glowing amber derrick
    ctx.strokeStyle = '#fbbf24'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.arc(-14, 12, 11, 0, Math.PI * 2)
    ctx.stroke()
    const g = ctx.createRadialGradient(14, -10, 1, 14, -10, 14)
    g.addColorStop(0, '#fef08a')
    g.addColorStop(0.4, 'rgba(251,146,60,0.5)')
    g.addColorStop(1, 'rgba(251,146,60,0)')
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(14, -10, 14, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  drawCarrier(124, 270, 1.05, 0.04)
  drawEscort(295, 190, 0.9)
  drawEscort(390, 355, 0.85)
  drawRig(370, 670)
  drawCarrier(346, 1020, 1.0, -0.05)
  drawEscort(160, 960, 0.9)
  drawEscort(96, 1180, 0.82)
  drawRig(132, 1420)
}

export function drawBgSeaTop(ctx: Ctx): void {
  paintCloudLayer(ctx, 480, 1200, 0x202b, '90,135,185', '190,225,250', '235,248,255', 0.78)
}

// ===========================================================================
// Stage 3: STORM — Churning Tempest Sea, Floating Buoys & Brooding Thunderheads
// ===========================================================================
export function drawBgStormBase(ctx: Ctx): void {
  paintOceanBase(ctx, 480, 256, '#09101f', '#132038', '65,85,125', '148,176,214', 0x303, 1.45)
}

export function drawBgStormMid(ctx: Ctx): void {
  const rand = makeRng(0x303a)
  // Diagonal whitecap storm swells
  ctx.strokeStyle = 'rgba(186,210,240,0.16)'
  ctx.lineWidth = 2
  for (let i = 0; i < 65; i++) {
    const x = rand() * 440
    const y = 20 + rand() * 1560
    const len = 35 + rand() * 65
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + len * 0.5, y - 6, x + len, y + 6)
    ctx.stroke()
  }

  // Submerged storm shoals & battered naval radar platforms with amber warning beacons
  const platforms: Array<[number, number, number]> = [
    [104, 260, 0.9],
    [374, 620, 1.05],
    [136, 1020, 1.0],
    [352, 1380, 0.92],
  ]
  for (const [px, py, sc] of platforms) {
    ctx.save()
    ctx.translate(px, py)
    ctx.scale(sc, sc)
    // Churning surf ring around rock/platform
    ctx.strokeStyle = 'rgba(203,213,225,0.28)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.arc(0, 0, 42, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#0f172a'
    ctx.beginPath()
    ctx.arc(0, 0, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#1e293b'
    ctx.fillRect(-16, -16, 32, 32)
    ctx.strokeStyle = '#64748b'
    ctx.lineWidth = 1.2
    ctx.strokeRect(-16, -16, 32, 32)
    // Storm beacon glow
    paintWisp(ctx, 0, 0, 24, 24, 0.45, '250,204,21')
    ctx.fillStyle = '#fef08a'
    ctx.beginPath()
    ctx.arc(0, 0, 3.5, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }
}

export function drawBgStormTop(ctx: Ctx): void {
  // Dense dark brooding thunderhead cloud banks
  paintCloudLayer(ctx, 480, 1200, 0x303c, '15,23,42', '51,65,85', '148,163,184', 1.3)
}

// ===========================================================================
// Stage 4: REEF — Bioluminescent Coral Atolls & Sunken Hex-Tech Ruins
// ===========================================================================
export function drawBgReefBase(ctx: Ctx): void {
  paintOceanBase(ctx, 480, 256, '#032026', '#06383f', '20,184,166', '94,234,212', 0x404, 0.95)
}

export function drawBgReefMid(ctx: Ctx): void {
  const drawAtoll = (cx: number, cy: number, r: number, hasRuin: boolean): void => {
    ctx.save()
    ctx.translate(cx, cy)

    // Outer bioluminescent turquoise glow halo
    paintWisp(ctx, 0, 0, r * 1.45, r * 1.45, 0.24, '45,212,191')

    // Ring coral reef formation
    const lobes = 14
    for (let i = 0; i < lobes; i++) {
      const a = (i / lobes) * Math.PI * 2
      const lx = Math.cos(a) * r * 0.72
      const ly = Math.sin(a) * r * 0.72
      const lr = r * (0.26 + (i % 3) * 0.06)
      ctx.fillStyle = i % 2 === 0 ? 'rgba(15,118,110,0.68)' : 'rgba(13,148,136,0.58)'
      ctx.beginPath()
      ctx.arc(lx, ly, lr, 0, Math.PI * 2)
      ctx.fill()
      // Luminous coral polyps
      ctx.fillStyle = i % 3 === 0 ? 'rgba(94,234,212,0.5)' : 'rgba(52,211,153,0.45)'
      ctx.beginPath()
      ctx.arc(lx - lr * 0.2, ly - lr * 0.2, lr * 0.38, 0, Math.PI * 2)
      ctx.fill()
    }

    // Sunken hexagonal tech relic inside lagoon
    if (hasRuin) {
      ctx.strokeStyle = 'rgba(103,232,249,0.55)'
      ctx.lineWidth = 1.6
      for (const hr of [r * 0.42, r * 0.24]) {
        ctx.beginPath()
        for (let i = 0; i < 6; i++) {
          const a = (i * Math.PI) / 3
          const hx = Math.cos(a) * hr
          const hy = Math.sin(a) * hr
          if (i === 0) ctx.moveTo(hx, hy)
          else ctx.lineTo(hx, hy)
        }
        ctx.closePath()
        ctx.stroke()
      }
      paintWisp(ctx, 0, 0, r * 0.35, r * 0.35, 0.5, '103,232,249')
    }

    ctx.restore()
  }

  const atolls: Array<[number, number, number, boolean]> = [
    [120, 210, 74, true],
    [364, 460, 62, false],
    [164, 770, 82, true],
    [376, 1080, 68, true],
    [118, 1370, 76, false],
    [320, 1490, 52, true],
  ]
  for (const [cx, cy, r, hasRuin] of atolls) drawAtoll(cx, cy, r, hasRuin)

  // Glowing submerged energy conduits linking relics
  ctx.strokeStyle = 'rgba(45,212,191,0.22)'
  ctx.lineWidth = 2
  ctx.setLineDash([10, 8])
  ctx.beginPath()
  ctx.moveTo(120, 210)
  ctx.lineTo(164, 770)
  ctx.lineTo(376, 1080)
  ctx.lineTo(320, 1490)
  ctx.stroke()
  ctx.setLineDash([])
}

export function drawBgReefTop(ctx: Ctx): void {
  paintCloudLayer(ctx, 480, 1200, 0x404c, '13,148,136', '94,234,212', '204,251,241', 0.72)
}

// ===========================================================================
// Stage 5: TRENCH — Obsidian Abyssal Chasm & Molten Geothermal Magma Fissures
// ===========================================================================
export function drawBgTrenchBase(ctx: Ctx): void {
  const rand = makeRng(0x505)
  const bg = ctx.createLinearGradient(0, 0, 480, 0)
  bg.addColorStop(0, '#130b1e')
  bg.addColorStop(0.28, '#0b0816')
  bg.addColorStop(0.5, '#07050f')
  bg.addColorStop(0.72, '#0b0816')
  bg.addColorStop(1, '#130b1e')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, 480, 256)

  // Subtle deep abyssal thermal glow along center chasm
  paintWisp(ctx, 240, 128, 120, 128, 0.16, '234,88,12')
  // Jagged basalt rock texture lines
  ctx.strokeStyle = 'rgba(139,92,246,0.12)'
  ctx.lineWidth = 1.2
  for (let i = 0; i < 24; i++) {
    const x = rand() * 480
    const y = rand() * 256
    ctx.beginPath()
    ctx.moveTo(x, y)
    ctx.lineTo(x + (rand() - 0.5) * 70, y + 18 + rand() * 28)
    ctx.stroke()
  }
}

export function drawBgTrenchMid(ctx: Ctx): void {
  const rand = makeRng(0x505a)

  // Glowing molten magma rivers snaking through the abyssal canyon floor
  const drawFissure = (points: Array<[number, number]>): void => {
    ctx.save()
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    // Outer crimson thermal bloom
    ctx.strokeStyle = 'rgba(220,38,38,0.22)'
    ctx.lineWidth = 26
    ctx.beginPath()
    points.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)))
    ctx.stroke()
    // Mid molten orange
    ctx.strokeStyle = 'rgba(249,115,22,0.68)'
    ctx.lineWidth = 9
    ctx.stroke()
    // White-gold lava core
    ctx.strokeStyle = 'rgba(254,240,138,0.92)'
    ctx.lineWidth = 2.6
    ctx.stroke()
    ctx.restore()
  }

  drawFissure([
    [220, 40],
    [185, 220],
    [265, 420],
    [210, 660],
    [290, 880],
    [195, 1140],
    [255, 1380],
    [220, 1560],
  ])
  drawFissure([
    [185, 220],
    [95, 310],
    [72, 430],
  ])
  drawFissure([
    [290, 880],
    [388, 980],
    [418, 1120],
  ])

  // Flanking dark volcanic basalt canyon cliffs on left/right edges (seamless vertically)
  for (let side = 0; side < 2; side++) {
    const edgeX = side === 0 ? 0 : 480
    const dir = side === 0 ? 1 : -1
    const edgePts: Array<[number, number]> = []
    const firstDepth = 56
    for (let y = 0; y <= 1600; y += 80) {
      const depth = y === 0 || y === 1600 ? firstDepth : 42 + rand() * 58
      edgePts.push([edgeX + dir * depth, y])
    }
    ctx.beginPath()
    ctx.moveTo(edgeX, 0)
    for (const [px, py] of edgePts) ctx.lineTo(px, py)
    ctx.lineTo(edgeX, 1600)
    ctx.closePath()
    ctx.fillStyle = '#141022'
    ctx.fill()

    // Stroke only the vertical canyon ridge (no horizontal seam line at y=0 / y=1600)
    ctx.beginPath()
    edgePts.forEach(([px, py], i) => (i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py)))
    ctx.strokeStyle = 'rgba(148,163,184,0.28)'
    ctx.lineWidth = 2
    ctx.stroke()
  }

  // Geothermal volcanic vents
  for (const [vx, vy] of [
    [140, 560],
    [340, 740],
    [155, 1280],
    [350, 1460],
  ] as const) {
    paintWisp(ctx, vx, vy, 34, 34, 0.35, '249,115,22')
    ctx.fillStyle = '#09090b'
    ctx.beginPath()
    ctx.arc(vx, vy, 12, 0, Math.PI * 2)
    ctx.fill()
    paintWisp(ctx, vx, vy, 9, 9, 0.9, '254,240,138')
  }
}

export function drawBgTrenchTop(ctx: Ctx): void {
  paintCloudLayer(ctx, 480, 1200, 0x505c, '30,18,52', '120,53,15', '251,146,60', 0.65)
}

// ===========================================================================
// Stage 6: NEST — Mantaray Citadel (Armored Sci-Fi Megastructure Deck)
// ===========================================================================
export function drawBgNestBase(ctx: Ctx): void {
  // Deep reactor abyssal structural grid
  ctx.fillStyle = '#080b14'
  ctx.fillRect(0, 0, 480, 256)

  // Glowing crimson/cyan sub-deck circuit grid
  ctx.strokeStyle = 'rgba(30,41,59,0.9)'
  ctx.lineWidth = 1.5
  for (let x = 0; x <= 480; x += 32) {
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, 256)
    ctx.stroke()
  }
  for (let y = 0; y <= 256; y += 32) {
    ctx.beginPath()
    ctx.moveTo(0, y)
    ctx.lineTo(480, y)
    ctx.stroke()
  }

  // Central power core conduit trench
  const coreG = ctx.createLinearGradient(190, 0, 290, 0)
  coreG.addColorStop(0, 'rgba(225,29,72,0)')
  coreG.addColorStop(0.5, 'rgba(225,29,72,0.22)')
  coreG.addColorStop(1, 'rgba(225,29,72,0)')
  ctx.fillStyle = coreG
  ctx.fillRect(190, 0, 100, 256)

  ctx.strokeStyle = 'rgba(251,113,133,0.45)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.moveTo(234, 0)
  ctx.lineTo(234, 256)
  ctx.moveTo(246, 0)
  ctx.lineTo(246, 256)
  ctx.stroke()
}

export function drawBgNestMid(ctx: Ctx): void {
  // Multi-level armored fortress superstructure decks & hangar bays
  for (let y = 40; y < 1540; y += 260) {
    // Left & right elevated armor wing bridges framing central reactor chasm
    for (const [bx, bw] of [
      [0, 144],
      [336, 144],
    ] as const) {
      // Drop shadow into chasm
      ctx.fillStyle = 'rgba(2,6,18,0.65)'
      ctx.fillRect(bx === 0 ? bw : bx - 10, y + 8, 10, 185)

      const deckG = ctx.createLinearGradient(bx, y, bx + bw, y + 180)
      deckG.addColorStop(0, '#1e293b')
      deckG.addColorStop(0.5, '#334155')
      deckG.addColorStop(1, '#0f172a')
      ctx.fillStyle = deckG
      ctx.fillRect(bx, y, bw, 180)
      ctx.strokeStyle = '#475569'
      ctx.lineWidth = 1.6
      ctx.strokeRect(bx, y, bw, 180)

      // Recessed panel lines & hangar bay door
      ctx.fillStyle = '#0f172a'
      ctx.fillRect(bx + 18, y + 26, bw - 36, 62)
      ctx.strokeStyle = '#64748b'
      ctx.lineWidth = 1
      ctx.strokeRect(bx + 18, y + 26, bw - 36, 62)

      // Hazard warning chevron strip
      ctx.fillStyle = '#e11d48'
      ctx.fillRect(bx + 18, y + 104, bw - 36, 5)
      ctx.fillStyle = '#fbbf24'
      for (let sx = bx + 20; sx < bx + bw - 26; sx += 16) {
        ctx.fillRect(sx, y + 104, 8, 5)
      }

      // Glowing cyan/crimson status beacons
      paintWisp(ctx, bx + bw / 2, y + 142, 18, 18, 0.38, '244,63,94')
      ctx.fillStyle = '#fda4af'
      ctx.beginPath()
      ctx.arc(bx + bw / 2, y + 142, 3.5, 0, Math.PI * 2)
      ctx.fill()
    }

    // Cross-chasm armored bridge gantry every other bay
    if (Math.floor(y / 260) % 2 === 0) {
      ctx.fillStyle = '#1e293b'
      ctx.fillRect(140, y + 60, 200, 34)
      ctx.strokeStyle = '#64748b'
      ctx.lineWidth = 1.4
      ctx.strokeRect(140, y + 60, 200, 34)
      // Central glowing reactor ring on gantry
      paintWisp(ctx, 240, y + 77, 26, 26, 0.55, '56,189,248')
      ctx.strokeStyle = '#67e8f9'
      ctx.lineWidth = 1.8
      ctx.beginPath()
      ctx.arc(240, y + 77, 12, 0, Math.PI * 2)
      ctx.stroke()
    }
  }
}

export function drawBgNestTop(ctx: Ctx): void {
  // Subtle industrial atmospheric vapor & faint tactical laser-grid sheen
  paintCloudLayer(ctx, 480, 1200, 0x606c, '15,23,42', '159,18,57', '251,113,133', 0.5)
}

export const BG_LAYER_PAINTERS: Record<
  StageTheme,
  {
    base: (ctx: Ctx) => void
    mid: (ctx: Ctx) => void
    top: (ctx: Ctx) => void
  }
> = {
  coast: { base: drawBgCoastBase, mid: drawBgCoastMid, top: drawBgCoastTop },
  sea: { base: drawBgSeaBase, mid: drawBgSeaMid, top: drawBgSeaTop },
  storm: { base: drawBgStormBase, mid: drawBgStormMid, top: drawBgStormTop },
  reef: { base: drawBgReefBase, mid: drawBgReefMid, top: drawBgReefTop },
  trench: { base: drawBgTrenchBase, mid: drawBgTrenchMid, top: drawBgTrenchTop },
  nest: { base: drawBgNestBase, mid: drawBgNestMid, top: drawBgNestTop },
}
