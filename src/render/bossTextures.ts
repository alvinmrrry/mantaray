/**
 * 6 completely distinct HD hard-surface sci-fi Boss designs (logical 160x110,
 * rendered at 2x supersampled resolution via ctx.scale(2, 2)).
 *
 * 1. coast  ('boss')        : IRON MANTA      - Swept crimson-titanium assault dreadnought
 * 2. sea    ('boss-sea')    : AEGIS CARRIER   - Twin-deck naval sky-supercarrier
 * 3. storm  ('boss-storm')  : TEMPEST TWIN    - Twin-hull catamaran lightning cruiser
 * 4. reef   ('boss-reef')   : PRISM NAUTILUS  - Bioluminescent crescent coral-tech fortress
 * 5. trench ('boss-trench') : ABYSSAL MAGMA   - Heavy octagonal geothermal siege dreadnought
 * 6. nest   ('boss-nest')   : OMEGA CITADEL   - Colossal Mantaray Overmind flagship
 */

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

function drawGlowOrb(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  inner: string,
  mid: string,
  outer: string,
): void {
  const g = ctx.createRadialGradient(x, y, r * 0.1, x, y, r)
  g.addColorStop(0, inner)
  g.addColorStop(0.45, mid)
  g.addColorStop(1, outer)
  ctx.fillStyle = g
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
}

function drawTurretPod(
  ctx: Ctx,
  x: number,
  y: number,
  r: number,
  ringColor: string,
  coreColor: string,
  barrelLen = 10,
): void {
  ctx.save()
  // Barrel pointing down
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(x - 2.6, y, 5.2, barrelLen + 2)
  const bg = ctx.createLinearGradient(x - 2, y, x + 2, y)
  bg.addColorStop(0, '#475569')
  bg.addColorStop(0.5, '#cbd5e1')
  bg.addColorStop(1, '#334155')
  ctx.fillStyle = bg
  ctx.fillRect(x - 1.6, y + 1, 3.2, barrelLen)
  // Muzzle tip glow
  ctx.fillStyle = coreColor
  ctx.fillRect(x - 1.2, y + barrelLen, 2.4, 1.8)

  // Turret dome
  const dg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.15, x, y, r)
  dg.addColorStop(0, '#94a3b8')
  dg.addColorStop(0.55, '#334155')
  dg.addColorStop(1, '#0f172a')
  ctx.fillStyle = dg
  ctx.beginPath()
  ctx.arc(x, y, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = ringColor
  ctx.lineWidth = 1.1
  ctx.stroke()

  ctx.fillStyle = coreColor
  ctx.beginPath()
  ctx.arc(x, y, r * 0.32, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

function drawThrusterNozzle(
  ctx: Ctx,
  x: number,
  y: number,
  w: number,
  h: number,
  flameColor: string,
): void {
  // Subtle glow above rear thruster
  drawGlowOrb(ctx, x, y - 1, w * 0.9, '#ffffff', flameColor, 'rgba(255,140,0,0)')
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(x - w / 2 - 1, y, w + 2, h + 1)
  const g = ctx.createLinearGradient(x - w / 2, y, x + w / 2, y)
  g.addColorStop(0, '#1e293b')
  g.addColorStop(0.5, '#64748b')
  g.addColorStop(1, '#1e293b')
  ctx.fillStyle = g
  ctx.fillRect(x - w / 2, y + 1, w, h - 1)
  ctx.fillStyle = flameColor
  ctx.fillRect(x - w * 0.35, y + 1, w * 0.7, 2.2)
}

function metalGrad(ctx: Ctx, x0: number, y0: number, x1: number, y1: number, stops: [number, string][]): CanvasGradient {
  const g = ctx.createLinearGradient(x0, y0, x1, y1)
  for (const [pos, col] of stops) g.addColorStop(pos, col)
  return g
}

// ===========================================================================
// Stage 1: IRON MANTA — Swept Crimson-Titanium Assault Dreadnought
// ===========================================================================
export function drawBossCoast(ctx: Ctx): void {
  const cx = 80
  // Rear thruster flames
  drawThrusterNozzle(ctx, cx, 7, 18, 9, '#fb923c')
  drawThrusterNozzle(ctx, cx - 26, 12, 12, 8, '#f97316')
  drawThrusterNozzle(ctx, cx + 26, 12, 12, 8, '#f97316')

  // Main swept manta wing silhouette (symmetric)
  mirror(ctx, cx, () => {
    ctx.beginPath()
    ctx.moveTo(cx, 12)
    ctx.lineTo(cx - 26, 16)
    ctx.lineTo(cx - 48, 24)
    ctx.lineTo(cx - 75, 36)
    ctx.lineTo(cx - 76, 46)
    ctx.lineTo(cx - 64, 58)
    ctx.lineTo(cx - 42, 62)
    ctx.lineTo(cx - 26, 72)
    ctx.lineTo(cx - 18, 94)
    ctx.lineTo(cx - 8, 102)
    ctx.lineTo(cx, 96)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 76, 20, cx, 95, [
      [0, '#450a14'],
      [0.35, '#881337'],
      [0.65, '#9f1239'],
      [1, '#4c0519'],
    ])
    ctx.fill()
    ctx.lineWidth = 1.6
    ctx.strokeStyle = '#090d16'
    ctx.stroke()

    // Inner titanium armor overlay plates
    ctx.beginPath()
    ctx.moveTo(cx - 8, 22)
    ctx.lineTo(cx - 44, 30)
    ctx.lineTo(cx - 66, 41)
    ctx.lineTo(cx - 56, 51)
    ctx.lineTo(cx - 28, 54)
    ctx.lineTo(cx - 12, 66)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 66, 28, cx - 10, 62, [
      [0, '#334155'],
      [0.45, '#64748b'],
      [1, '#1e293b'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 1
    ctx.stroke()

    // Specular crimson leading edge highlight
    ctx.strokeStyle = '#fb7185'
    ctx.lineWidth = 1.3
    ctx.beginPath()
    ctx.moveTo(cx - 74, 37)
    ctx.lineTo(cx - 46, 25)
    ctx.lineTo(cx - 24, 17)
    ctx.stroke()

    // Wingtip intake vents & cyan tactical sensor
    ctx.fillStyle = '#090d16'
    ctx.fillRect(cx - 54, 42, 12, 4)
    ctx.fillStyle = '#f97316'
    ctx.fillRect(cx - 52, 43, 8, 2)
    drawGlowOrb(ctx, cx - 64, 43, 3.5, '#e0f2fe', '#38bdf8', 'rgba(56,189,248,0)')

    // Forward manta mandible blade (gold edge)
    ctx.beginPath()
    ctx.moveTo(cx - 15, 86)
    ctx.lineTo(cx - 12, 102)
    ctx.lineTo(cx - 6, 94)
    ctx.closePath()
    ctx.fillStyle = '#f59e0b'
    ctx.fill()
    ctx.strokeStyle = '#78350f'
    ctx.lineWidth = 0.8
    ctx.stroke()
  })

  // Armored dorsal fuselage spine
  ctx.beginPath()
  ctx.moveTo(cx, 12)
  ctx.lineTo(cx + 18, 26)
  ctx.lineTo(cx + 22, 68)
  ctx.lineTo(cx + 12, 92)
  ctx.lineTo(cx, 98)
  ctx.lineTo(cx - 12, 92)
  ctx.lineTo(cx - 22, 68)
  ctx.lineTo(cx - 18, 26)
  ctx.closePath()
  ctx.fillStyle = metalGrad(ctx, cx - 22, 20, cx + 22, 90, [
    [0, '#1e293b'],
    [0.35, '#475569'],
    [0.5, '#94a3b8'],
    [0.65, '#475569'],
    [1, '#0f172a'],
  ])
  ctx.fill()
  ctx.strokeStyle = '#090d16'
  ctx.lineWidth = 1.4
  ctx.stroke()

  // Central plasma reactor core
  drawGlowOrb(ctx, cx, 50, 17, '#fffbeb', 'rgba(249,115,22,0.75)', 'rgba(249,115,22,0)')
  ctx.fillStyle = '#0f172a'
  ctx.beginPath()
  ctx.arc(cx, 50, 11.5, 0, Math.PI * 2)
  ctx.fill()
  drawGlowOrb(ctx, cx, 50, 9.5, '#ffffff', '#fde047', '#dc2626')
  ctx.strokeStyle = '#fbbf24'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(cx, 50, 11.5, 0, Math.PI * 2)
  ctx.stroke()

  // Bridge glass canopy
  ctx.beginPath()
  ctx.ellipse(cx, 77, 10, 7.5, 0, 0, Math.PI * 2)
  ctx.fillStyle = metalGrad(ctx, cx - 8, 70, cx + 8, 84, [
    [0, '#67e8f9'],
    [0.5, '#0891b2'],
    [1, '#083344'],
  ])
  ctx.fill()
  ctx.strokeStyle = '#0f172a'
  ctx.lineWidth = 1.4
  ctx.stroke()
  // Specular glint on canopy
  ctx.fillStyle = 'rgba(255,255,255,0.75)'
  ctx.beginPath()
  ctx.ellipse(cx - 3, 74, 3.5, 1.6, -0.3, 0, Math.PI * 2)
  ctx.fill()

  // Wing weapon turret pods
  drawTurretPod(ctx, cx - 50, 44, 6.2, '#fb7185', '#fde047', 11)
  drawTurretPod(ctx, cx + 50, 44, 6.2, '#fb7185', '#fde047', 11)
  drawTurretPod(ctx, cx - 28, 56, 6.8, '#fbbf24', '#fb923c', 13)
  drawTurretPod(ctx, cx + 28, 56, 6.8, '#fbbf24', '#fb923c', 13)
}

// ===========================================================================
// Stage 2: AEGIS CARRIER — Twin-Deck Naval Sky-Supercarrier
// ===========================================================================
export function drawBossSea(ctx: Ctx): void {
  const cx = 80
  // Quad heavy carrier turbofans
  for (const tx of [cx - 44, cx - 18, cx + 18, cx + 44]) {
    drawThrusterNozzle(ctx, tx, 8, 12, 9, '#38bdf8')
  }

  // Twin broad armored flight decks + central hull bridge
  mirror(ctx, cx, () => {
    // Outer flight deck wing
    ctx.beginPath()
    ctx.moveTo(cx - 14, 16)
    ctx.lineTo(cx - 64, 18)
    ctx.lineTo(cx - 74, 30)
    ctx.lineTo(cx - 72, 74)
    ctx.lineTo(cx - 56, 86)
    ctx.lineTo(cx - 24, 82)
    ctx.lineTo(cx - 16, 68)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 74, 18, cx - 16, 86, [
      [0, '#1e293b'],
      [0.35, '#334155'],
      [0.7, '#475569'],
      [1, '#0f172a'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#020617'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // Dark tarmac runway strip
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(cx - 62, 24, 24, 54)
    // White carrier deck dashed centerline & yellow warning stripes
    ctx.strokeStyle = 'rgba(226,232,240,0.85)'
    ctx.lineWidth = 1.2
    ctx.setLineDash([4, 3])
    ctx.beginPath()
    ctx.moveTo(cx - 50, 26)
    ctx.lineTo(cx - 50, 76)
    ctx.stroke()
    ctx.setLineDash([])
    ctx.fillStyle = '#f59e0b'
    ctx.fillRect(cx - 62, 74, 24, 2.5)
    ctx.fillStyle = '#38bdf8'
    ctx.fillRect(cx - 65, 34, 2.5, 28)

    // Armored forward naval prow cannon sponson
    ctx.beginPath()
    ctx.moveTo(cx - 26, 70)
    ctx.lineTo(cx - 34, 92)
    ctx.lineTo(cx - 18, 96)
    ctx.lineTo(cx - 12, 76)
    ctx.closePath()
    ctx.fillStyle = '#1d4ed8'
    ctx.fill()
    ctx.strokeStyle = '#0f172a'
    ctx.lineWidth = 1.2
    ctx.stroke()
  })

  // Central flagship command hull
  ctx.beginPath()
  ctx.moveTo(cx - 22, 14)
  ctx.lineTo(cx + 22, 14)
  ctx.lineTo(cx + 26, 66)
  ctx.lineTo(cx + 16, 98)
  ctx.lineTo(cx, 104)
  ctx.lineTo(cx - 16, 98)
  ctx.lineTo(cx - 26, 66)
  ctx.closePath()
  ctx.fillStyle = metalGrad(ctx, cx - 26, 16, cx + 26, 100, [
    [0, '#1e3a8a'],
    [0.45, '#3b82f6'],
    [0.55, '#60a5fa'],
    [1, '#0f172a'],
  ])
  ctx.fill()
  ctx.strokeStyle = '#020617'
  ctx.lineWidth = 1.6
  ctx.stroke()

  // Raised naval bridge tower & radar dome
  ctx.fillStyle = '#0f172a'
  ctx.fillRect(cx - 12, 34, 24, 34)
  ctx.fillStyle = '#475569'
  ctx.fillRect(cx - 10, 36, 20, 30)
  // Bridge windows
  ctx.fillStyle = '#38bdf8'
  ctx.fillRect(cx - 8, 56, 16, 4)
  ctx.fillStyle = '#e0f2fe'
  ctx.fillRect(cx - 6, 57, 6, 1.5)
  // Aegis glowing shield reactor core
  drawGlowOrb(ctx, cx, 44, 11, '#ffffff', '#38bdf8', 'rgba(14,165,233,0)')
  ctx.strokeStyle = '#7dd3fc'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(cx, 44, 7.5, 0, Math.PI * 2)
  ctx.stroke()

  // Heavy deck artillery turrets
  drawTurretPod(ctx, cx - 44, 56, 6.5, '#38bdf8', '#7dd3fc', 13)
  drawTurretPod(ctx, cx + 44, 56, 6.5, '#38bdf8', '#7dd3fc', 13)
  drawTurretPod(ctx, cx - 24, 82, 6, '#fbbf24', '#38bdf8', 12)
  drawTurretPod(ctx, cx + 24, 82, 6, '#fbbf24', '#38bdf8', 12)
  drawTurretPod(ctx, cx, 84, 7, '#e2e8f0', '#38bdf8', 14)
}

// ===========================================================================
// Stage 3: TEMPEST TWIN — Catamaran Twin-Hull Lightning Cruiser
// ===========================================================================
export function drawBossStorm(ctx: Ctx): void {
  const cx = 80
  // Twin lightning plasma thrusters
  drawThrusterNozzle(ctx, cx - 44, 8, 14, 9, '#60a5fa')
  drawThrusterNozzle(ctx, cx + 44, 8, 14, 9, '#60a5fa')

  // Electrified central Tesla arc bridge spanning the twin hulls
  ctx.fillStyle = '#1e293b'
  ctx.fillRect(cx - 42, 34, 84, 18)
  ctx.strokeStyle = '#020617'
  ctx.lineWidth = 1.4
  ctx.strokeRect(cx - 42, 34, 84, 18)

  // Glowing Tesla coil energy conduit across the bridge
  drawGlowOrb(ctx, cx, 43, 18, '#ffffff', 'rgba(56,189,248,0.75)', 'rgba(56,189,248,0)')
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.moveTo(cx - 34, 43)
  ctx.lineTo(cx - 22, 39)
  ctx.lineTo(cx - 10, 46)
  ctx.lineTo(cx, 40)
  ctx.lineTo(cx + 10, 46)
  ctx.lineTo(cx + 22, 39)
  ctx.lineTo(cx + 34, 43)
  ctx.stroke()

  // Twin sleek forward-swept stealth hulls
  mirror(ctx, cx, () => {
    ctx.beginPath()
    ctx.moveTo(cx - 44, 14)
    ctx.lineTo(cx - 60, 26)
    ctx.lineTo(cx - 76, 56)
    ctx.lineTo(cx - 68, 72)
    ctx.lineTo(cx - 56, 62)
    ctx.lineTo(cx - 48, 102)
    ctx.lineTo(cx - 34, 86)
    ctx.lineTo(cx - 26, 48)
    ctx.lineTo(cx - 30, 18)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 76, 16, cx - 26, 98, [
      [0, '#0f172a'],
      [0.45, '#334155'],
      [0.75, '#475569'],
      [1, '#1e293b'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#020617'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // Gold storm chevron stripe along hull
    ctx.strokeStyle = '#facc15'
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(cx - 56, 30)
    ctx.lineTo(cx - 45, 52)
    ctx.lineTo(cx - 47, 86)
    ctx.stroke()

    // Forward lightning rail emitter glow
    drawGlowOrb(ctx, cx - 47, 94, 7, '#ffffff', '#38bdf8', 'rgba(56,189,248,0)')
    // Hull cockpit
    ctx.fillStyle = '#38bdf8'
    ctx.beginPath()
    ctx.ellipse(cx - 42, 62, 4.5, 8, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#e0f2fe'
    ctx.beginPath()
    ctx.ellipse(cx - 43, 60, 1.5, 3, 0, 0, Math.PI * 2)
    ctx.fill()
  })

  // Central storm generator core pod
  ctx.beginPath()
  ctx.moveTo(cx, 22)
  ctx.lineTo(cx + 16, 36)
  ctx.lineTo(cx + 12, 64)
  ctx.lineTo(cx, 72)
  ctx.lineTo(cx - 12, 64)
  ctx.lineTo(cx - 16, 36)
  ctx.closePath()
  ctx.fillStyle = metalGrad(ctx, cx - 16, 24, cx + 16, 70, [
    [0, '#1e293b'],
    [0.5, '#64748b'],
    [1, '#0f172a'],
  ])
  ctx.fill()
  ctx.strokeStyle = '#facc15'
  ctx.lineWidth = 1.2
  ctx.stroke()
  drawGlowOrb(ctx, cx, 45, 9, '#ffffff', '#fde047', '#0284c7')

  drawTurretPod(ctx, cx - 46, 74, 5.8, '#facc15', '#38bdf8', 11)
  drawTurretPod(ctx, cx + 46, 74, 5.8, '#facc15', '#38bdf8', 11)
}

// ===========================================================================
// Stage 4: PRISM NAUTILUS — Bioluminescent Crescent Coral-Tech Fortress
// ===========================================================================
export function drawBossReef(ctx: Ctx): void {
  const cx = 80
  // Rear hydro-plasma jets
  drawThrusterNozzle(ctx, cx - 22, 10, 11, 8, '#2dd4bf')
  drawThrusterNozzle(ctx, cx + 22, 10, 11, 8, '#2dd4bf')

  // Sweeping organic-tech curved crescent shell
  mirror(ctx, cx, () => {
    // Outer sweeping crescent blade
    ctx.beginPath()
    ctx.moveTo(cx, 12)
    ctx.bezierCurveTo(cx - 38, 12, cx - 76, 30, cx - 76, 60)
    ctx.bezierCurveTo(cx - 76, 82, cx - 58, 98, cx - 36, 98)
    ctx.bezierCurveTo(cx - 48, 84, cx - 48, 66, cx - 34, 58)
    ctx.lineTo(cx - 16, 78)
    ctx.lineTo(cx, 88)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 76, 16, cx, 94, [
      [0, '#042f2e'],
      [0.4, '#0f766e'],
      [0.72, '#14b8a6'],
      [1, '#115e59'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#022c22'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // Layered pearl-jade armor ribs
    ctx.strokeStyle = '#5eead4'
    ctx.lineWidth = 1.4
    ctx.beginPath()
    ctx.moveTo(cx - 18, 22)
    ctx.quadraticCurveTo(cx - 56, 32, cx - 64, 64)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(cx - 12, 34)
    ctx.quadraticCurveTo(cx - 42, 42, cx - 50, 74)
    ctx.stroke()

    // Crystalline prism emitter nodes along the crescent
    for (const [px, py] of [
      [cx - 64, 52],
      [cx - 56, 74],
      [cx - 42, 90],
    ] as const) {
      drawGlowOrb(ctx, px, py, 6.5, '#ffffff', '#2dd4bf', 'rgba(45,212,191,0)')
      ctx.fillStyle = '#ccfbf1'
      ctx.beginPath()
      ctx.moveTo(px, py - 4)
      ctx.lineTo(px + 3, py)
      ctx.lineTo(px, py + 4)
      ctx.lineTo(px - 3, py)
      ctx.closePath()
      ctx.fill()
    }
  })

  // Central nautilus dome spire
  ctx.beginPath()
  ctx.arc(cx, 50, 26, 0, Math.PI * 2)
  ctx.fillStyle = metalGrad(ctx, cx - 22, 26, cx + 22, 74, [
    [0, '#0f766e'],
    [0.5, '#134e4a'],
    [1, '#022c22'],
  ])
  ctx.fill()
  ctx.strokeStyle = '#2dd4bf'
  ctx.lineWidth = 1.6
  ctx.stroke()

  // Luminous pearl prism reactor core
  drawGlowOrb(ctx, cx, 50, 20, '#ffffff', 'rgba(94,234,212,0.85)', 'rgba(13,148,136,0)')
  ctx.strokeStyle = '#a7f3d0'
  ctx.lineWidth = 1.3
  ctx.beginPath()
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3
    const hx = cx + Math.cos(a) * 12
    const hy = 50 + Math.sin(a) * 12
    if (i === 0) ctx.moveTo(hx, hy)
    else ctx.lineTo(hx, hy)
  }
  ctx.closePath()
  ctx.stroke()

  drawTurretPod(ctx, cx - 32, 66, 6, '#5eead4', '#a7f3d0', 11)
  drawTurretPod(ctx, cx + 32, 66, 6, '#5eead4', '#a7f3d0', 11)
  drawTurretPod(ctx, cx, 78, 6.5, '#99f6e4', '#ffffff', 12)
}

// ===========================================================================
// Stage 5: ABYSSAL MAGMA — Heavy Octagonal Geothermal Siege Leviathan
// ===========================================================================
export function drawBossTrench(ctx: Ctx): void {
  const cx = 80
  drawThrusterNozzle(ctx, cx - 32, 7, 15, 9, '#f97316')
  drawThrusterNozzle(ctx, cx + 32, 7, 15, 9, '#f97316')
  drawThrusterNozzle(ctx, cx, 6, 18, 9, '#ef4444')

  // Heavy industrial armored octagonal chassis + shoulder siege drums
  mirror(ctx, cx, () => {
    ctx.beginPath()
    ctx.moveTo(cx, 14)
    ctx.lineTo(cx - 42, 16)
    ctx.lineTo(cx - 66, 28)
    ctx.lineTo(cx - 75, 50)
    ctx.lineTo(cx - 66, 76)
    ctx.lineTo(cx - 44, 88)
    ctx.lineTo(cx - 20, 96)
    ctx.lineTo(cx, 100)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 75, 16, cx, 98, [
      [0, '#18181b'],
      [0.45, '#3f3f46'],
      [0.75, '#52525b'],
      [1, '#27272a'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#09090b'
    ctx.lineWidth = 1.8
    ctx.stroke()

    // Glowing molten magma furnace channels embedded in armor
    ctx.strokeStyle = '#f97316'
    ctx.lineWidth = 2.6
    ctx.beginPath()
    ctx.moveTo(cx - 22, 26)
    ctx.lineTo(cx - 48, 36)
    ctx.lineTo(cx - 56, 64)
    ctx.lineTo(cx - 32, 78)
    ctx.stroke()
    ctx.strokeStyle = '#fef08a'
    ctx.lineWidth = 1.1
    ctx.stroke()

    // Shoulder mortar drum pod
    ctx.fillStyle = '#18181b'
    ctx.beginPath()
    ctx.roundRect(cx - 66, 40, 20, 32, 4)
    ctx.fill()
    ctx.strokeStyle = '#a1a1aa'
    ctx.lineWidth = 1.1
    ctx.stroke()
    // Heat-vent slots
    for (let vy = 45; vy <= 65; vy += 5) {
      ctx.fillStyle = '#fb923c'
      ctx.fillRect(cx - 63, vy, 14, 2)
    }

    // Heavy prow ramming tusks
    ctx.fillStyle = '#d97706'
    ctx.beginPath()
    ctx.moveTo(cx - 26, 84)
    ctx.lineTo(cx - 20, 102)
    ctx.lineTo(cx - 12, 88)
    ctx.closePath()
    ctx.fill()
  })

  // Central geothermal reactor furnace
  ctx.fillStyle = '#09090b'
  ctx.beginPath()
  ctx.roundRect(cx - 24, 30, 48, 48, 10)
  ctx.fill()
  ctx.strokeStyle = '#f59e0b'
  ctx.lineWidth = 1.5
  ctx.stroke()

  drawGlowOrb(ctx, cx, 54, 21, '#ffffff', '#fb923c', 'rgba(220,38,38,0)')
  // Furnace grate bars across core
  ctx.strokeStyle = '#18181b'
  ctx.lineWidth = 2.2
  for (const gy of [45, 54, 63]) {
    ctx.beginPath()
    ctx.moveTo(cx - 18, gy)
    ctx.lineTo(cx + 18, gy)
    ctx.stroke()
  }

  drawTurretPod(ctx, cx - 44, 76, 6.8, '#f97316', '#fde047', 13)
  drawTurretPod(ctx, cx + 44, 76, 6.8, '#f97316', '#fde047', 13)
  drawTurretPod(ctx, cx, 86, 7.2, '#fbbf24', '#fffbeb', 14)
}

// ===========================================================================
// Stage 6: OMEGA CITADEL — Colossal Mantaray Overmind Flagship
// ===========================================================================
export function drawBossNest(ctx: Ctx): void {
  const cx = 80
  // Five high-energy crimson-cyan citadel thrusters
  for (const [tx, col] of [
    [cx - 46, '#f43f5e'],
    [cx - 22, '#38bdf8'],
    [cx, '#f43f5e'],
    [cx + 22, '#38bdf8'],
    [cx + 46, '#f43f5e'],
  ] as const) {
    drawThrusterNozzle(ctx, tx, 6, 11, 8, col)
  }

  // Multi-tiered sovereign fortress wing arrays (ivory-obsidian-crimson elite palette)
  mirror(ctx, cx, () => {
    // Upper outer wing
    ctx.beginPath()
    ctx.moveTo(cx, 12)
    ctx.lineTo(cx - 32, 14)
    ctx.lineTo(cx - 78, 28)
    ctx.lineTo(cx - 78, 44)
    ctx.lineTo(cx - 58, 52)
    ctx.lineTo(cx - 72, 68)
    ctx.lineTo(cx - 54, 80)
    ctx.lineTo(cx - 32, 68)
    ctx.lineTo(cx - 22, 98)
    ctx.lineTo(cx - 10, 105)
    ctx.lineTo(cx, 94)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 78, 16, cx, 102, [
      [0, '#0f172a'],
      [0.32, '#1e293b'],
      [0.62, '#e2e8f0'],
      [0.82, '#94a3b8'],
      [1, '#1e293b'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#020617'
    ctx.lineWidth = 1.6
    ctx.stroke()

    // Crimson imperial trim plates
    ctx.beginPath()
    ctx.moveTo(cx - 20, 22)
    ctx.lineTo(cx - 66, 34)
    ctx.lineTo(cx - 54, 46)
    ctx.lineTo(cx - 24, 42)
    ctx.closePath()
    ctx.fillStyle = metalGrad(ctx, cx - 66, 24, cx - 20, 46, [
      [0, '#9f1239'],
      [0.5, '#e11d48'],
      [1, '#881337'],
    ])
    ctx.fill()
    ctx.strokeStyle = '#fecdd3'
    ctx.lineWidth = 0.8
    ctx.stroke()

    // Glowing plasma pylon veins
    ctx.strokeStyle = '#fb7185'
    ctx.lineWidth = 1.8
    ctx.beginPath()
    ctx.moveTo(cx - 16, 54)
    ctx.lineTo(cx - 52, 68)
    ctx.stroke()
    drawGlowOrb(ctx, cx - 60, 68, 6, '#ffffff', '#f43f5e', 'rgba(244,63,94,0)')
    drawGlowOrb(ctx, cx - 70, 36, 5.5, '#ffffff', '#38bdf8', 'rgba(56,189,248,0)')

    // Forward quantum railgun prong
    ctx.fillStyle = '#0f172a'
    ctx.fillRect(cx - 20, 74, 6, 28)
    ctx.fillStyle = '#f43f5e'
    ctx.fillRect(cx - 18.5, 78, 3, 22)
    drawGlowOrb(ctx, cx - 17, 102, 5, '#ffffff', '#fb7185', 'rgba(251,113,133,0)')
  })

  // Central Overmind core sanctuary
  ctx.beginPath()
  ctx.arc(cx, 54, 24, 0, Math.PI * 2)
  ctx.fillStyle = '#090d16'
  ctx.fill()
  ctx.strokeStyle = '#fbbf24'
  ctx.lineWidth = 2
  ctx.stroke()

  // Multi-ring quantum singularity core
  drawGlowOrb(ctx, cx, 54, 22, '#ffffff', '#fb7185', 'rgba(225,29,72,0)')
  ctx.strokeStyle = '#67e8f9'
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.arc(cx, 54, 15, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = '#fde047'
  ctx.lineWidth = 1.2
  ctx.beginPath()
  ctx.arc(cx, 54, 9, 0, Math.PI * 2)
  ctx.stroke()

  // Sovereign weapon array
  drawTurretPod(ctx, cx - 44, 52, 6.2, '#fbbf24', '#fb7185', 12)
  drawTurretPod(ctx, cx + 44, 52, 6.2, '#fbbf24', '#fb7185', 12)
  drawTurretPod(ctx, cx - 28, 76, 6, '#38bdf8', '#e0f2fe', 13)
  drawTurretPod(ctx, cx + 28, 76, 6, '#38bdf8', '#e0f2fe', 13)
}
