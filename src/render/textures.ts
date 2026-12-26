/**
 * Procedural pixel-art textures. OWNER: W4 (render-audio).
 *
 * buildTextures(scene) is called once in BootScene before any scene needs them.
 * Every texture is drawn procedurally on a 2D canvas (no external assets) and
 * registered as a Phaser CanvasTexture. Keys/sizes live in ./textureSpec.ts.
 */
import type Phaser from 'phaser'
import type { StageTheme } from '../sim/types'
import {
  BOSS_THEME_TEXTURES,
  BULLET_TEXTURES,
  ENEMY_KINDS,
  EXTRA_TEXTURES,
  PICKUP_KINDS,
  REQUIRED_TEXTURES,
  TEXTURE_SIZES,
  enemyTextureKey,
  pickupTextureKey,
} from './textureSpec'

export { REQUIRED_TEXTURES } from './textureSpec'

type Ctx = CanvasRenderingContext2D

/** Small pixel-painting helper (all coordinates in texture pixels). */
class Painter {
  constructor(
    private readonly ctx: Ctx,
    readonly w: number,
    readonly h: number,
  ) {}

  rect(x: number, y: number, w: number, h: number, color: string): void {
    this.ctx.fillStyle = color
    this.ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
  }

  /** Draws a rect and its horizontal mirror around the texture center. */
  sym(x: number, y: number, w: number, h: number, color: string): void {
    this.rect(x, y, w, h, color)
    this.rect(this.w - x - w, y, w, h, color)
  }

  px(x: number, y: number, color: string): void {
    this.rect(x, y, 1, 1, color)
  }

  symPx(x: number, y: number, color: string): void {
    this.px(x, y, color)
    this.px(this.w - 1 - x, y, color)
  }

  /** Horizontal centered span (even-width textures): half-width hw at row y. */
  span(y: number, hw: number, color: string): void {
    if (hw <= 0) return
    this.rect(this.w / 2 - hw, y, hw * 2, 1, color)
  }

  circle(cx: number, cy: number, r: number, color: string): void {
    this.ctx.fillStyle = color
    const x0 = Math.floor(cx - r)
    const x1 = Math.ceil(cx + r)
    const y0 = Math.floor(cy - r)
    const y1 = Math.ceil(cy + r)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - cy
        if (dx * dx + dy * dy <= r * r) this.ctx.fillRect(x, y, 1, 1)
      }
    }
  }

  ring(cx: number, cy: number, rInner: number, rOuter: number, color: string): void {
    this.ctx.fillStyle = color
    const x0 = Math.floor(cx - rOuter)
    const x1 = Math.ceil(cx + rOuter)
    const y0 = Math.floor(cy - rOuter)
    const y1 = Math.ceil(cy + rOuter)
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x + 0.5 - cx
        const dy = y + 0.5 - cy
        const d2 = dx * dx + dy * dy
        if (d2 <= rOuter * rOuter && d2 >= rInner * rInner) this.ctx.fillRect(x, y, 1, 1)
      }
    }
  }

  rows(rows: readonly string[], palette: Record<string, string>, ox = 0, oy = 0): void {
    for (let y = 0; y < rows.length; y++) {
      const row = rows[y]
      for (let x = 0; x < row.length; x++) {
        const color = palette[row[x]]
        if (color) this.rect(ox + x, oy + y, 1, 1, color)
      }
    }
  }
}

/** Deterministic LCG for procedural texture noise (no Math.random). */
function makeRng(seed: number): () => number {
  let s = seed >>> 0
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0
    return s / 4294967296
  }
}

function paintHull(
  p: Painter,
  spans: ReadonlyArray<readonly [number, number]>,
  outline: string,
  fill: string,
  inset = 1,
): void {
  for (const [y, hw] of spans) p.span(y, hw, outline)
  for (const [y, hw] of spans) {
    if (hw - inset > 0) p.span(y, hw - inset, fill)
  }
}

// ---------------------------------------------------------------------------
// Player & enemies
// ---------------------------------------------------------------------------

function drawPlayer(p: Painter): void {
  const spans: ReadonlyArray<readonly [number, number]> = [
    [2, 1],
    [3, 1],
    [4, 2],
    [5, 2],
    [6, 3],
    [7, 3],
    [8, 4],
    [9, 4],
    [10, 5],
    [11, 6],
    [12, 8],
    [13, 10],
    [14, 12],
    [15, 13],
    [16, 13],
    [17, 12],
    [18, 11],
    [19, 9],
    [20, 7],
    [21, 6],
    [22, 5],
    [23, 4],
    [24, 4],
    [25, 3],
    [26, 2],
  ]
  // deep obsidian-navy silhouette outline
  for (const [y, hw] of spans) p.span(y, hw, '#030917')
  // sculpted titanium-cobalt hull shading
  for (const [y, hw] of spans) {
    const inner = hw - 1
    if (inner <= 0) continue
    let color = '#0c4a6e'
    if (y >= 4 && y <= 10) color = '#0369a1'
    if (y >= 11 && y <= 16) color = '#0284c7'
    if (y >= 17 && y <= 20) color = '#0c4a6e'
    if (y >= 21) color = '#1e293b'
    p.span(y, inner, color)
  }
  // swept manta wing leading-edge bevels
  p.sym(2, 16, 5, 2, '#38bdf8')
  p.sym(5, 14, 4, 2, '#7dd3fc')
  p.sym(9, 12, 3, 2, '#38bdf8')
  p.sym(5, 20, 5, 2, '#0f172a')
  p.sym(9, 19, 4, 2, '#1e293b')
  // bioluminescent energy wing veins
  p.sym(4, 15, 4, 1, '#a5f3fc')
  p.symPx(3, 16, '#e0f2fe')
  // wingtip nav beacons (warm amber)
  p.sym(1, 15, 2, 2, '#f59e0b')
  p.sym(4, 13, 2, 1, '#fde047')
  // central fuselage spine
  p.rect(12, 5, 4, 19, '#0284c7')
  p.rect(13, 3, 2, 17, '#38bdf8')
  p.rect(13, 4, 2, 7, '#bae6fd')
  p.rect(13, 3, 2, 2, '#f8fafc')
  // sleek cockpit canopy
  p.rect(11, 6, 1, 5, '#030917')
  p.rect(16, 6, 1, 5, '#030917')
  p.rect(12, 6, 4, 5, '#bae6fd')
  p.rect(12, 10, 4, 1, '#38bdf8')
  p.rect(13, 7, 1, 2, '#ffffff')
  // recessed air intakes
  p.sym(7, 16, 3, 2, '#0f172a')
  p.sym(7, 18, 3, 1, '#38bdf8')
  // twin vectored thruster pods
  p.sym(8, 21, 4, 6, '#030917')
  p.sym(9, 22, 2, 4, '#334155')
  p.sym(9, 26, 2, 1, '#fb923c')
  p.sym(9, 27, 2, 1, '#fef08a')
  // dorsal stabilizer
  p.rect(13, 24, 2, 4, '#1e293b')
  p.rect(13, 27, 2, 1, '#030917')
  p.symPx(6, 15, '#e0f2fe')
}

function drawEnemyFighter(p: Painter): void {
  const spans: ReadonlyArray<readonly [number, number]> = [
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 6],
    [5, 7],
    [6, 8],
    [7, 9],
    [8, 10],
    [9, 11],
    [10, 12],
    [11, 12],
    [12, 11],
    [13, 10],
    [14, 9],
    [15, 8],
    [16, 7],
    [17, 6],
    [18, 5],
    [19, 4],
    [20, 3],
    [21, 2],
    [22, 1],
    [23, 1],
    [24, 1],
  ]
  for (const [y, hw] of spans) p.span(y, hw, '#111827')
  for (const [y, hw] of spans) {
    if (hw - 1 <= 0) continue
    let color = '#64748b'
    if (y <= 6) color = '#475569'
    if (y >= 12 && y <= 16) color = '#94a3b8'
    if (y >= 17) color = '#64748b'
    p.span(y, hw - 1, color)
  }
  // red swept wing tips / accents
  p.sym(1, 9, 4, 3, '#ef4444')
  p.sym(4, 7, 3, 2, '#b91c1c')
  p.sym(5, 12, 3, 1, '#cbd5e1')
  p.sym(3, 10, 2, 1, '#f87171')
  // twin tail fins
  p.sym(4, 2, 2, 3, '#b91c1c')
  // top engines
  p.sym(6, 1, 3, 3, '#1f2937')
  p.sym(7, 1, 1, 2, '#fb923c')
  // central spine + cockpit (facing down)
  p.rect(12, 3, 2, 10, '#334155')
  p.rect(12, 4, 2, 5, '#475569')
  p.rect(11, 16, 1, 5, '#111827')
  p.rect(14, 16, 1, 5, '#111827')
  p.rect(12, 16, 2, 5, '#fca5a5')
  p.rect(12, 16, 2, 2, '#fee2e2')
  p.rect(12, 21, 2, 2, '#e2e8f0')
  p.symPx(7, 11, '#e2e8f0')
}

function drawEnemyDiver(p: Painter): void {
  const spans: ReadonlyArray<readonly [number, number]> = [
    [1, 1],
    [2, 1],
    [3, 2],
    [4, 2],
    [5, 3],
    [6, 3],
    [7, 4],
    [8, 4],
    [9, 5],
    [10, 6],
    [11, 7],
    [12, 8],
    [13, 9],
    [14, 10],
    [15, 9],
    [16, 8],
    [17, 7],
    [18, 6],
    [19, 5],
    [20, 4],
    [21, 3],
    [22, 2],
    [23, 1],
  ]
  for (const [y, hw] of spans) p.span(y, hw, '#14532d')
  for (const [y, hw] of spans) {
    if (hw - 1 <= 0) continue
    let color = '#65a30d'
    if (y <= 6) color = '#3f6212'
    if (y >= 14) color = '#84cc16'
    p.span(y, hw - 1, color)
  }
  // wing edge highlights
  p.sym(1, 12, 3, 2, '#bef264')
  p.sym(4, 9, 2, 2, '#a3e635')
  p.sym(3, 15, 3, 1, '#365314')
  p.sym(5, 14, 2, 1, '#365314')
  // spine
  p.rect(10, 4, 2, 16, '#a3e635')
  p.rect(10, 6, 2, 8, '#d9f99d')
  // yellow cockpit near nose
  p.rect(9, 17, 1, 4, '#14532d')
  p.rect(12, 17, 1, 4, '#14532d')
  p.rect(10, 17, 2, 4, '#fef08a')
  p.rect(10, 17, 2, 1, '#fffbeb')
  // engines
  p.sym(6, 0, 3, 2, '#14532d')
  p.sym(7, 0, 1, 2, '#fb923c')
}

function drawEnemyHeli(p: Painter): void {
  const cx = p.w / 2
  // main rotor blur band
  p.rect(0, 11, 34, 6, 'rgba(203,213,225,0.22)')
  p.rect(0, 13, 34, 2, '#475569')
  p.rect(0, 13, 34, 1, '#94a3b8')
  p.rect(1, 14, 6, 1, '#cbd5e1')
  p.rect(27, 14, 6, 1, '#cbd5e1')
  // tail rotor
  p.rect(13, 5, 8, 1, '#94a3b8')
  // stub wings + missile pods
  p.sym(2, 14, 7, 4, '#14532d')
  p.sym(3, 15, 5, 2, '#4d7c0f')
  p.sym(2, 15, 2, 2, '#1f2937')
  p.sym(2, 16, 1, 1, '#fb923c')
  // body hull
  const spans: ReadonlyArray<readonly [number, number]> = [
    [2, 1],
    [3, 2],
    [4, 3],
    [5, 4],
    [6, 4],
    [7, 5],
    [8, 5],
    [9, 6],
    [10, 7],
    [11, 8],
    [12, 9],
    [13, 9],
    [14, 9],
    [15, 9],
    [16, 9],
    [17, 9],
    [18, 9],
    [19, 8],
    [20, 8],
    [21, 7],
    [22, 6],
    [23, 5],
    [24, 4],
    [25, 3],
    [26, 2],
    [27, 1],
  ]
  for (const [y, hw] of spans) p.span(y, hw, '#111827')
  for (const [y, hw] of spans) {
    if (hw - 1 <= 0) continue
    let color = '#3f6212'
    if (y <= 6) color = '#365314'
    if (y >= 11 && y <= 17) color = '#4d7c0f'
    if (y >= 18) color = '#3f6212'
    p.span(y, hw - 1, color)
  }
  // tail fin red
  p.rect(15, 1, 4, 4, '#b91c1c')
  p.rect(16, 1, 2, 3, '#ef4444')
  // body panels / highlights
  p.sym(12, 11, 2, 8, '#65a30d')
  p.sym(10, 8, 2, 3, '#4b5563')
  p.sym(11, 19, 2, 3, '#4b5563')
  p.sym(15, 17, 2, 2, '#1f2937')
  // cockpit glass at nose
  p.rect(13, 20, 8, 6, '#14532d')
  p.rect(14, 20, 6, 5, '#0891b2')
  p.rect(15, 21, 2, 2, '#67e8f9')
  p.rect(14, 24, 6, 1, '#0e7490')
  p.rect(16, 26, 2, 1, '#e2e8f0')
  // rotor hub on top
  p.circle(cx, 14, 3, '#1f2937')
  p.circle(cx, 14, 1.6, '#f97316')
  p.px(16, 13, '#fde047')
}

function drawEnemyTurret(p: Painter): void {
  const cx = p.w / 2
  // outer base shadow/ring
  p.circle(cx, 15, 12, '#1c0f06')
  p.circle(cx, 14, 11, '#3b2412')
  p.circle(cx, 13, 10, '#92400e')
  p.circle(cx, 13, 8, '#b45309')
  p.circle(cx, 12, 6, '#d97706')
  p.circle(cx, 12, 5, '#78350f')
  p.circle(cx, 12, 2.4, '#fbbf24')
  p.circle(cx, 12, 1.2, '#fef3c7')
  // hazard stripes on the rim
  p.sym(3, 12, 2, 4, '#fbbf24')
  p.sym(6, 5, 2, 2, '#fde047')
  // rivets
  p.symPx(6, 17, '#fde68a')
  p.symPx(10, 4, '#fde68a')
  // barrel pointing down
  p.rect(11, 14, 6, 13, '#1c0f06')
  p.rect(12, 15, 4, 11, '#57534e')
  p.rect(13, 15, 2, 10, '#a8a29e')
  p.rect(11, 24, 6, 4, '#1c0f06')
  p.rect(12, 25, 4, 2, '#f97316')
  p.rect(13, 26, 2, 1, '#fde047')
}

function drawEnemyTank(p: Painter): void {
  const cx = p.w / 2
  // treads
  p.sym(1, 2, 6, 21, '#111827')
  p.sym(2, 3, 4, 19, '#374151')
  for (let y = 4; y < 22; y += 3) {
    p.sym(2, y, 4, 1, '#64748b')
  }
  p.sym(2, 21, 4, 1, '#1f2937')
  // hull
  const spans: ReadonlyArray<readonly [number, number]> = [
    [3, 7],
    [4, 9],
    [5, 10],
    [6, 10],
    [7, 10],
    [8, 10],
    [9, 10],
    [10, 10],
    [11, 10],
    [12, 10],
    [13, 10],
    [14, 10],
    [15, 10],
    [16, 10],
    [17, 10],
    [18, 10],
    [19, 10],
    [20, 10],
    [21, 9],
    [22, 8],
  ]
  for (const [y, hw] of spans) p.span(y, hw, '#1f2937')
  for (const [y, hw] of spans) p.span(y, hw - 1, y <= 5 ? '#3f6212' : y >= 20 ? '#365314' : '#4d7c0f')
  // armor highlights / panels
  p.rect(9, 4, 16, 1, '#84cc16')
  p.rect(8, 6, 4, 3, '#65a30d')
  p.rect(22, 6, 4, 3, '#65a30d')
  p.rect(8, 19, 18, 2, '#365314')
  // grille lines
  for (let x = 10; x <= 24; x += 3) p.px(x, 19, '#1f2937')
  // headlights
  p.sym(8, 17, 2, 2, '#fde047')
  // turret
  p.circle(cx, 11, 7, '#1f2937')
  p.circle(cx, 11, 6, '#57534e')
  p.circle(cx, 10, 5, '#78716c')
  p.circle(cx, 10, 3, '#a8a29e')
  p.circle(cx, 11, 1.6, '#d6d3d1')
  // barrel down
  p.rect(15, 10, 4, 14, '#1f2937')
  p.rect(16, 11, 2, 12, '#a8a29e')
  p.rect(15, 22, 4, 3, '#1f2937')
  p.rect(16, 23, 2, 1, '#f97316')
}

function drawBoss(p: Painter): void {
  const cx = p.w / 2
  // main manta hull silhouette (facing down, nose at the bottom)
  const spans: ReadonlyArray<readonly [number, number]> = [
    [6, 20],
    [8, 24],
    [10, 24],
    [12, 28],
    [14, 32],
    [16, 32],
    [18, 38],
    [20, 46],
    [22, 54],
    [24, 54],
    [26, 62],
    [28, 70],
    [30, 70],
    [32, 76],
    [34, 76],
    [36, 76],
    [38, 74],
    [40, 68],
    [42, 62],
    [44, 58],
    [46, 54],
    [48, 50],
    [50, 46],
    [52, 42],
    [54, 38],
    [56, 34],
    [58, 30],
    [60, 28],
    [62, 26],
    [64, 24],
    [66, 24],
    [68, 24],
    [70, 24],
    [72, 24],
    [74, 24],
    [76, 24],
    [78, 24],
    [80, 22],
    [82, 20],
    [84, 18],
    [86, 16],
    [88, 14],
    [90, 12],
    [92, 10],
    [94, 8],
    [96, 6],
    [98, 4],
    [100, 3],
    [102, 2],
    [104, 1],
  ]
  for (const [y, hw] of spans) p.span(y, hw, '#120309')
  for (const [y, hw] of spans) {
    if (hw - 3 > 0) {
      const shade = y < 28 ? '#4c0d19' : y < 56 ? '#7f1d1d' : '#5b1019'
      p.span(y, hw - 3, shade)
    }
  }
  // wing lighting: sculpted crimson-rose leading edges + deep shadow trailing panels
  for (const [y, hw] of spans) {
    if (hw < 20) continue
    if (y >= 24 && y <= 44) {
      p.sym(cx - hw + 1, y, 3, 1, '#e11d48')
      p.sym(cx - hw + 4, y, 2, 1, '#be123c')
    }
    if (y >= 46 && y <= 66) {
      p.sym(cx - hw + 1, y, 2, 1, '#3b0712')
    }
  }
  // wing armor panels & slate mechanical bays
  p.sym(22, 28, 16, 10, '#450a14')
  p.sym(14, 38, 18, 6, '#3b0712')
  p.sym(30, 44, 12, 5, '#1e293b')
  p.sym(24, 30, 12, 2, '#be123c')
  p.sym(18, 40, 10, 1, '#fb7185')
  p.sym(10, 32, 8, 1, '#334155')
  // wing vents
  p.sym(60, 34, 8, 4, '#120309')
  p.sym(61, 35, 6, 2, '#f97316')
  p.sym(47, 30, 7, 3, '#120309')
  p.sym(48, 31, 5, 1, '#fb923c')
  // tactical cyan sensor nodes on wings
  p.circle(40, 30, 2, '#2dd4bf')
  p.circle(120, 30, 2, '#2dd4bf')
  p.circle(56, 56, 1.6, '#67e8f9')
  p.circle(104, 56, 1.6, '#67e8f9')
  // rear engine pods
  p.sym(48, 3, 14, 7, '#160409')
  p.sym(50, 4, 10, 5, '#475569')
  p.sym(52, 5, 6, 3, '#fb923c')
  p.sym(53, 5, 4, 2, '#fde047')
  p.rect(70, 1, 20, 8, '#160409')
  p.rect(72, 2, 16, 5, '#334155')
  p.rect(75, 2, 10, 4, '#f97316')
  p.rect(77, 2, 6, 3, '#fde047')
  p.rect(78, 3, 4, 1, '#fffbeb')
  // central armored spine
  p.rect(74, 10, 12, 44, '#450a0a')
  p.rect(77, 10, 6, 40, '#7f1d1d')
  p.rect(79, 12, 2, 26, '#fbbf24')
  for (let y = 16; y <= 36; y += 8) {
    p.rect(76, y, 8, 2, '#160409')
  }
  // glowing core
  p.circle(cx, 50, 13, '#160409')
  p.circle(cx, 50, 11, '#5b1010')
  p.circle(cx, 50, 9, '#c2410c')
  p.circle(cx, 50, 7, '#f97316')
  p.circle(cx, 50, 4, '#fde047')
  p.circle(cx, 50, 2, '#fffbeb')
  p.rect(70, 49, 20, 1, 'rgba(253,224,71,0.5)')
  // outer wing turret domes
  p.circle(30, 36, 8, '#160409')
  p.circle(30, 35, 6, '#57534e')
  p.circle(30, 34, 4, '#78716c')
  p.circle(30, 34, 2, '#fbbf24')
  p.circle(130, 36, 8, '#160409')
  p.circle(130, 35, 6, '#57534e')
  p.circle(130, 34, 4, '#78716c')
  p.circle(130, 34, 2, '#fbbf24')
  // mid wing cannons
  for (const tx of [52, 108]) {
    p.circle(tx, 44, 8, '#160409')
    p.circle(tx, 43, 6, '#57534e')
    p.circle(tx, 42, 4, '#78716c')
    p.circle(tx, 42, 2, '#fbbf24')
    p.rect(tx - 2, 46, 4, 12, '#160409')
    p.rect(tx - 1, 46, 2, 10, '#a8a29e')
    p.rect(tx - 2, 55, 4, 4, '#160409')
    p.rect(tx - 1, 56, 2, 2, '#f97316')
  }
  // head / cockpit armor
  p.rect(62, 68, 36, 28, '#160409')
  p.rect(64, 70, 32, 24, '#450a0a')
  p.rect(66, 72, 28, 3, '#7f1d1d')
  // glass canopy (manta face)
  p.circle(cx, 80, 13, '#160409')
  p.circle(cx, 80, 11, '#083344')
  p.circle(cx, 80, 9, '#0891b2')
  p.circle(cx, 78, 5, '#22d3ee')
  p.circle(cx, 77, 2.5, '#a5f3fc')
  // glowing eyes
  p.rect(71, 80, 6, 2, '#fde047')
  p.rect(83, 80, 6, 2, '#fde047')
  p.rect(72, 80, 4, 1, '#fffbeb')
  p.rect(84, 80, 4, 1, '#fffbeb')
  // forehead crest
  p.rect(78, 66, 4, 10, '#fbbf24')
  p.rect(79, 66, 2, 8, '#fef3c7')
  // maw / exhaust vents on nose
  p.rect(76, 92, 8, 6, '#160409')
  p.rect(77, 93, 6, 3, '#f97316')
  p.rect(78, 93, 4, 2, '#fde047')
  // gold anti-ship spikes
  p.sym(67, 88, 3, 8, '#fbbf24')
  p.sym(72, 90, 3, 6, '#fbbf24')
  // hull rivets
  for (const [x, y] of [
    [46, 34],
    [58, 40],
    [66, 28],
    [50, 52],
    [64, 58],
  ] as const) {
    p.px(x, y, '#fca5a5')
    p.px(160 - 1 - x, y, '#fca5a5')
  }
}

// ---------------------------------------------------------------------------
// Bullets / projectiles
// ---------------------------------------------------------------------------

function drawBulletVulcan(p: Painter): void {
  p.rect(2, 0, 2, 1, '#f97316')
  p.rect(0, 3, 6, 6, '#b91c1c')
  p.rect(1, 1, 4, 10, '#ef4444')
  p.rect(1, 2, 4, 8, '#ef4444')
  p.rect(2, 1, 2, 10, '#fb923c')
  p.rect(2, 2, 2, 8, '#fde047')
  p.rect(2, 4, 2, 4, '#fffbeb')
}

function drawBulletLaser(p: Painter): void {
  p.rect(0, 5, 6, 12, '#1e40af')
  p.rect(1, 1, 4, 20, '#1d4ed8')
  p.rect(1, 0, 4, 22, '#3b82f6')
  p.rect(2, 0, 2, 22, '#93c5fd')
  p.rect(2, 3, 2, 16, '#e0f2fe')
  p.rect(2, 0, 2, 3, '#ffffff')
  p.rect(2, 19, 2, 3, '#ffffff')
}

function drawMissile(p: Painter): void {
  // fins
  p.rect(0, 9, 2, 5, '#78350f')
  p.rect(0, 10, 2, 3, '#d97706')
  p.rect(6, 9, 2, 5, '#78350f')
  p.rect(6, 10, 2, 3, '#d97706')
  // body
  p.rect(1, 4, 6, 8, '#78350f')
  p.rect(2, 4, 4, 8, '#eab308')
  p.rect(3, 4, 2, 7, '#fde047')
  // nose
  p.rect(2, 1, 4, 1, '#fde047')
  p.rect(2, 2, 4, 2, '#f97316')
  p.rect(3, 0, 2, 1, '#fffbeb')
  // exhaust flame
  p.rect(2, 11, 4, 1, '#f97316')
  p.rect(3, 12, 2, 3, '#fb923c')
  p.rect(3, 12, 2, 2, '#fef08a')
  p.rect(3, 15, 2, 1, '#f97316')
}

function drawEnemyOrb(p: Painter): void {
  const cx = p.w / 2
  p.circle(cx, 5, 4.8, '#7c2d12')
  p.circle(cx, 5, 4.2, '#ea580c')
  p.circle(cx, 5, 3.2, '#fb923c')
  p.circle(cx, 5, 2, '#fde047')
  p.circle(cx, 5, 1, '#fffbeb')
}

function drawEnemyNeedle(p: Painter): void {
  p.rect(1, 1, 4, 12, '#be185d')
  p.rect(2, 0, 2, 14, '#f472b6')
  p.rect(2, 0, 2, 2, '#fce7f3')
  p.rect(1, 5, 4, 4, '#be185d')
  p.rect(2, 3, 2, 9, '#fce7f3')
  p.rect(2, 4, 2, 6, '#fff1f2')
  p.rect(2, 12, 2, 2, '#be185d')
}

function drawEnemyBig(p: Painter): void {
  const cx = p.w / 2
  p.circle(cx, 9, 8.6, '#450a0a')
  p.circle(cx, 9, 7.6, '#dc2626')
  p.circle(cx, 9, 6, '#ef4444')
  p.circle(cx, 9, 4.2, '#f97316')
  p.circle(cx, 9, 2.6, '#fde047')
  p.circle(cx, 9, 1.2, '#fffbeb')
  p.rect(5, 4, 3, 2, '#fca5a5')
  p.rect(3, 8, 2, 2, '#7f1d1d')
  p.rect(13, 8, 2, 2, '#7f1d1d')
  p.rect(8, 1, 2, 2, '#7f1d1d')
  p.rect(8, 15, 2, 2, '#7f1d1d')
}

// ---------------------------------------------------------------------------
// Pickups
// ---------------------------------------------------------------------------

const PIXEL_FONT: Record<string, readonly string[]> = {
  R: ['11110', '10001', '10001', '11110', '10100', '10010', '10001'],
  B: ['11110', '10001', '10001', '11110', '10001', '10001', '11110'],
  M: ['10001', '11011', '10101', '10101', '10001', '10001', '10001'],
  S: ['01111', '10000', '10000', '01110', '00001', '00001', '11110'],
}

const PIXEL_STAR: readonly string[] = [
  '0001000',
  '0011100',
  '1111111',
  '0111110',
  '0011100',
  '0110110',
  '1100011',
]

function drawPickup(
  p: Painter,
  fill: string,
  dark: string,
  light: string,
  shadow: string,
  glyph: string | null,
  glyphColor: string,
  glyphShadow: string,
  star = false,
): void {
  // sleek chamfered octagonal capsule outline
  p.rect(5, 1, 10, 18, '#030917')
  p.rect(1, 5, 18, 10, '#030917')
  p.rect(3, 2, 14, 16, '#030917')
  p.rect(2, 3, 16, 14, '#030917')
  // outer metallic bevel rim
  p.rect(5, 2, 10, 16, dark)
  p.rect(2, 5, 16, 10, dark)
  p.rect(3, 3, 14, 14, dark)
  // core color body
  p.rect(5, 3, 10, 14, fill)
  p.rect(3, 5, 14, 10, fill)
  p.rect(4, 4, 12, 12, fill)
  // crisp top-left highlight & bottom-right shadow
  p.rect(5, 3, 10, 1, light)
  p.rect(4, 4, 12, 1, light)
  p.rect(3, 5, 1, 10, light)
  p.rect(5, 16, 10, 1, shadow)
  p.rect(4, 15, 12, 1, shadow)
  p.rect(16, 5, 1, 10, shadow)
  p.symPx(3, 4, light)
  if (star) {
    const ox = 6
    const oy = 6
    for (let y = 0; y < PIXEL_STAR.length; y++) {
      for (let x = 0; x < PIXEL_STAR[y].length; x++) {
        if (PIXEL_STAR[y][x] === '1') p.px(ox + x + 1, oy + y + 1, glyphShadow)
      }
    }
    for (let y = 0; y < PIXEL_STAR.length; y++) {
      for (let x = 0; x < PIXEL_STAR[y].length; x++) {
        if (PIXEL_STAR[y][x] === '1') p.px(ox + x, oy + y, glyphColor)
      }
    }
  } else if (glyph) {
    const rows = PIXEL_FONT[glyph]
    if (rows) {
      const ox = 7
      const oy = 6
      for (let y = 0; y < rows.length; y++) {
        for (let x = 0; x < rows[y].length; x++) {
          if (rows[y][x] === '1') p.px(ox + x + 1, oy + y + 1, glyphShadow)
        }
      }
      for (let y = 0; y < rows.length; y++) {
        for (let x = 0; x < rows[y].length; x++) {
          if (rows[y][x] === '1') p.px(ox + x, oy + y, glyphColor)
        }
      }
    }
  }
}

function drawPickupRed(p: Painter): void {
  drawPickup(p, '#ef4444', '#7f1d1d', '#fca5a5', '#b91c1c', 'R', '#ffffff', '#7f1d1d')
}

function drawPickupBlue(p: Painter): void {
  drawPickup(p, '#3b82f6', '#1e3a8a', '#93c5fd', '#1d4ed8', 'B', '#ffffff', '#1e3a8a')
}

function drawPickupMissile(p: Painter): void {
  drawPickup(p, '#eab308', '#713f12', '#fef08a', '#a16207', 'M', '#422006', '#fef08a')
}

function drawPickupBomb(p: Painter): void {
  drawPickup(p, '#f97316', '#7c2d12', '#fdba74', '#c2410c', 'B', '#ffffff', '#7c2d12')
}

function drawPickupMedal(p: Painter): void {
  drawPickup(p, '#facc15', '#713f12', '#fef9c3', '#ca8a04', null, '#fffbeb', '#92400e', true)
}

// ---------------------------------------------------------------------------
// Effects textures
// ---------------------------------------------------------------------------

function drawParticle(p: Painter): void {
  p.rect(0, 0, 4, 4, '#ffffff')
}

function drawGlow(_p: Painter, ctx: Ctx): void {
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,0.95)')
  g.addColorStop(0.25, 'rgba(255,255,255,0.58)')
  g.addColorStop(0.55, 'rgba(255,255,255,0.18)')
  g.addColorStop(0.85, 'rgba(255,255,255,0.03)')
  g.addColorStop(1, 'rgba(255,255,255,0)')
  ctx.fillStyle = g
  ctx.fillRect(0, 0, 32, 32)
}

function drawSpark(p: Painter): void {
  p.rect(5, 0, 2, 12, '#ffffff')
  p.rect(0, 5, 12, 2, '#ffffff')
  p.rect(4, 4, 4, 4, '#ffffff')
  p.rect(5, 1, 2, 2, '#fef9c3')
  p.rect(1, 5, 2, 2, '#fef9c3')
  p.rect(9, 5, 2, 2, '#fef9c3')
  p.rect(5, 9, 2, 2, '#fef9c3')
}

function drawShockwave(p: Painter, ctx: Ctx): void {
  const cx = 32
  const cy = 32
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d = Math.hypot(dx, dy)
      if (d >= 22 && d <= 31) {
        // soft outer fade
        let a = 1
        if (d > 28) a = Math.max(0, 1 - (d - 28) / 3)
        else if (d < 25) a = Math.max(0, (d - 22) / 3)
        if (a <= 0) continue
        ctx.fillStyle = `rgba(255,255,255,${a.toFixed(3)})`
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
  // small inner echo ring
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const dx = x + 0.5 - cx
      const dy = y + 0.5 - cy
      const d = Math.hypot(dx, dy)
      if (d >= 14 && d <= 16.5) {
        ctx.fillStyle = 'rgba(255,255,255,0.35)'
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
}

function drawExplosion(p: Painter): void {
  const cx = 16
  const cy = 16
  // irregular flame tongues
  p.circle(9, 10, 5, '#9a3412')
  p.circle(23, 12, 4, '#9a3412')
  p.circle(12, 23, 4, '#9a3412')
  p.circle(22, 22, 4, '#9a3412')
  // fireball core
  p.circle(cx, cy, 14, '#b45309')
  p.circle(cx, cy, 12, '#ea580c')
  p.circle(cx, cy, 9.5, '#f59e0b')
  p.circle(cx, cy, 7, '#fde047')
  p.circle(cx, cy, 4, '#fffbeb')
  // hot sparks inside
  p.rect(4, 12, 2, 2, '#f97316')
  p.rect(26, 18, 2, 1, '#fb923c')
  p.rect(18, 4, 2, 2, '#fbbf24')
  // dark smoke edge hints
  p.rect(6, 22, 3, 1, '#7c2d12')
  p.rect(22, 27, 2, 1, '#7c2d12')
}

// ---------------------------------------------------------------------------
// Deterministic 2D noise helpers (fast integer hash, zero allocations per px)
// ---------------------------------------------------------------------------

function hash2(ix: number, iy: number, seed: number): number {
  let h = Math.imul(ix, 374761393) ^ Math.imul(iy, 668265263) ^ Math.imul(seed, 1442695041)
  h = Math.imul(h ^ (h >>> 13), 1274126177)
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296
}

function smoothstep(t: number): number {
  return t * t * (3 - 2 * t)
}

function valueNoise2D(x: number, y: number, seed: number): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = smoothstep(x - ix)
  const fy = smoothstep(y - iy)
  const v00 = hash2(ix, iy, seed)
  const v10 = hash2(ix + 1, iy, seed)
  const v01 = hash2(ix, iy + 1, seed)
  const v11 = hash2(ix + 1, iy + 1, seed)
  const a = v00 + (v10 - v00) * fx
  const b = v01 + (v11 - v01) * fx
  return a + (b - a) * fy
}

function periodicNoise2D(
  x: number,
  y: number,
  periodX: number,
  periodY: number,
  seed: number,
): number {
  const ix = Math.floor(x)
  const iy = Math.floor(y)
  const fx = smoothstep(x - ix)
  const fy = smoothstep(y - iy)
  const x0 = ((ix % periodX) + periodX) % periodX
  const x1 = (x0 + 1) % periodX
  const y0 = ((iy % periodY) + periodY) % periodY
  const y1 = (y0 + 1) % periodY
  const v00 = hash2(x0, y0, seed)
  const v10 = hash2(x1, y0, seed)
  const v01 = hash2(x0, y1, seed)
  const v11 = hash2(x1, y1, seed)
  const a = v00 + (v10 - v00) * fx
  const b = v01 + (v11 - v01) * fx
  return a + (b - a) * fy
}

function fbm2D(x: number, y: number, seed: number): number {
  return (
    valueNoise2D(x, y, seed) * 0.58 +
    valueNoise2D(x * 2.07, y * 2.07, seed + 17) * 0.29 +
    valueNoise2D(x * 4.13, y * 4.13, seed + 53) * 0.13
  )
}

// ---------------------------------------------------------------------------
// Background textures (deterministic, tileable vertically)
// ---------------------------------------------------------------------------

function drawBgWater(_p: Painter, ctx: Ctx): void {
  const W = 480
  const H = 256
  const img = ctx.createImageData(W, H)
  const data = img.data

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Deep oceanic bathymetry + stretched wind ripples (mathematically periodic in Y & X)
      const trench = periodicNoise2D(x / 80, y / 64, 6, 4, 101)
      const swell = periodicNoise2D(x / 30, y / 16, 16, 16, 202)
      const ripple = periodicNoise2D(x / 12, y / 8, 40, 32, 303)
      const shimmer = periodicNoise2D(x / 15, y / 8, 32, 32, 404)

      // Ridge-like caustic wave lines (abs(noise - 0.5) sharpens crests)
      const crest = Math.max(0, 1 - Math.abs(swell * 0.65 + ripple * 0.35 - 0.5) * 9.5)
      const glint = Math.max(0, (shimmer - 0.72) / 0.28) * crest

      // Abyssal indigo-teal base palette (#04101f -> #0a253d -> #103954) with subtle caustics
      const depthMix = trench * 0.62 + swell * 0.38
      let r = 4 + depthMix * 6 + crest * 8 + glint * 22
      let g = 15 + depthMix * 19 + crest * 22 + glint * 46
      let b = 32 + depthMix * 30 + crest * 30 + glint * 44

      // Subtle quantized sheen so it keeps a crisp modern pixel-craft texture
      r = Math.min(255, Math.round(r))
      g = Math.min(255, Math.round(g))
      b = Math.min(255, Math.round(b))

      const idx = (y * W + x) * 4
      data[idx] = r
      data[idx + 1] = g
      data[idx + 2] = b
      data[idx + 3] = 255
    }
  }
  ctx.putImageData(img, 0, 0)
}

function drawBgMid(p: Painter, ctx: Ctx): void {
  const rand = makeRng(0x1234abcd)
  const W = 480
  const H = 1600
  const img = ctx.createImageData(W, H)
  const data = img.data

  const setPx = (x: number, y: number, r: number, g: number, b: number, a: number): void => {
    if (x < 0 || x >= W || y < 8 || y >= H - 8) return
    const idx = (y * W + x) * 4
    const srcA = a / 255
    const dstA = data[idx + 3] / 255
    const outA = srcA + dstA * (1 - srcA)
    if (outA <= 0) return
    data[idx] = Math.round((r * srcA + data[idx] * dstA * (1 - srcA)) / outA)
    data[idx + 1] = Math.round((g * srcA + data[idx + 1] * dstA * (1 - srcA)) / outA)
    data[idx + 2] = Math.round((b * srcA + data[idx + 2] * dstA * (1 - srcA)) / outA)
    data[idx + 3] = Math.round(outA * 255)
  }

  interface IslandSpec {
    cx: number
    cy: number
    rx: number
    ry: number
    rot: number
    seed: number
    hasOutpost?: boolean
  }

  const paintIsland = (spec: IslandSpec): void => {
    const { cx, cy, rx, ry, rot, seed } = spec
    const cosR = Math.cos(rot)
    const sinR = Math.sin(rot)
    const padX = Math.ceil(Math.max(rx, ry) * 1.55)
    const padY = Math.ceil(Math.max(rx, ry) * 1.55)
    const x0 = Math.max(0, Math.floor(cx - padX))
    const x1 = Math.min(W - 1, Math.ceil(cx + padX))
    const y0 = Math.max(10, Math.floor(cy - padY))
    const y1 = Math.min(H - 10, Math.ceil(cy + padY))

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const dx = x - cx
        const dy = y - cy
        const lx = (dx * cosR + dy * sinR) / rx
        const ly = (-dx * sinR + dy * cosR) / ry
        const radial = Math.hypot(lx, ly)
        if (radial > 1.48) continue

        // Organic coastline heightfield (FBM noise warps radial distance)
        const n1 = fbm2D(x * 0.032 + seed * 3.1, y * 0.032 + seed * 1.7, seed)
        const n2 = fbm2D(x * 0.075 + seed * 5.3, y * 0.075 + seed * 2.9, seed + 91)
        const height = 1.0 - radial + (n1 - 0.5) * 0.52 + (n2 - 0.5) * 0.16

        // Directional elevation sample (NW sun at -3, -3)
        const nSun = fbm2D((x - 3) * 0.045 + seed * 3.1, (y - 3) * 0.045 + seed * 1.7, seed + 13)
        const canopyNoise = fbm2D(x * 0.12, y * 0.12, seed + 211)
        const surfBreak = valueNoise2D(x * 0.14, y * 0.14, seed + 307)

        // Subtle SE drop shadow in the water near the shore
        const dxS = x - 4 - cx
        const dyS = y - 5 - cy
        const lxS = (dxS * cosR + dyS * sinR) / rx
        const lyS = (-dxS * sinR + dyS * cosR) / ry
        const nShadow = fbm2D((x - 4) * 0.032 + seed * 3.1, (y - 5) * 0.032 + seed * 1.7, seed)
        const shadowHeight = 1.0 - Math.hypot(lxS, lyS) + (nShadow - 0.5) * 0.52

        if (height <= 0.0) {
          if (shadowHeight > 0.03) {
            setPx(x, y, 2, 10, 22, 105)
          } else if (height > -0.055 && surfBreak > 0.42) {
            // Crisp seafoam surf ribbon along windward coves
            const foamAlpha = Math.round(70 + 75 * (1 - Math.abs(height + 0.025) / 0.03))
            setPx(x, y, 130, 238, 235, Math.min(150, foamAlpha))
          } else if (height > -0.18) {
            // Inner luminous turquoise lagoon shelf
            const t = (height + 0.18) / 0.18
            setPx(x, y, 18, Math.round(115 + t * 55), Math.round(145 + t * 40), Math.round(65 + t * 65))
          } else if (height > -0.34) {
            // Outer deep coral reef shelf
            const t = (height + 0.34) / 0.16
            setPx(x, y, 10, Math.round(72 + t * 40), Math.round(108 + t * 35), Math.round(t * 68))
          }
          continue
        }

        // Land elevations: shoreline cliff -> coral sand -> basalt ledge -> lush terraced canopy
        const nwBias = (-lx - ly) * 0.12 + (nSun - 0.5) * 0.25
        if (height < 0.032) {
          // Crisp dark coastal edge
          setPx(x, y, 8, 28, 36, 255)
        } else if (height < 0.115) {
          // Warm coral sand (sunlit NW vs cool shaded SE)
          if (nwBias > 0.02) setPx(x, y, 218, 200, 165, 255)
          else setPx(x, y, 168, 146, 114, 255)
        } else if (height < 0.19 && n2 > 0.54) {
          // Coastal basalt rock outcrop
          if (nwBias > 0.0) setPx(x, y, 90, 108, 122, 255)
          else setPx(x, y, 56, 70, 84, 255)
        } else if (height < 0.26) {
          // Outer coastal shrub / palm fringe
          if (canopyNoise > 0.52) setPx(x, y, 30, 96, 76, 255)
          else setPx(x, y, 20, 68, 56, 255)
        } else if (height < 0.44) {
          // Mid tropical canopy with sunlit tops
          const crown = canopyNoise + nwBias * 0.55
          if (crown > 0.64) setPx(x, y, 52, 134, 94, 255)
          else if (crown > 0.45) setPx(x, y, 32, 102, 78, 255)
          else setPx(x, y, 18, 64, 52, 255)
        } else {
          // High volcanic ridge / central highland
          const ridge = canopyNoise + nwBias * 0.6
          if (height > 0.62 && n2 > 0.58) {
            setPx(x, y, ridge > 0.55 ? 104 : 74, ridge > 0.55 ? 122 : 88, ridge > 0.55 ? 132 : 98, 255)
          } else if (ridge > 0.6) {
            setPx(x, y, 66, 152, 102, 255)
          } else if (ridge > 0.4) {
            setPx(x, y, 38, 114, 82, 255)
          } else {
            setPx(x, y, 22, 74, 58, 255)
          }
        }
      }
    }
  }

  const islands: IslandSpec[] = [
    { cx: 118, cy: 195, rx: 94, ry: 68, rot: -0.35, seed: 11, hasOutpost: true },
    { cx: 368, cy: 420, rx: 72, ry: 52, rot: 0.45, seed: 23 },
    { cx: 168, cy: 715, rx: 108, ry: 78, rot: 0.22, seed: 37, hasOutpost: true },
    { cx: 394, cy: 1010, rx: 64, ry: 90, rot: -0.25, seed: 53 },
    { cx: 96, cy: 1255, rx: 82, ry: 60, rot: 0.38, seed: 71 },
    { cx: 326, cy: 1445, rx: 88, ry: 56, rot: -0.18, seed: 89, hasOutpost: true },
    // Small volcanic islets / coral atolls
    { cx: 256, cy: 305, rx: 24, ry: 16, rot: 0.5, seed: 131 },
    { cx: 58, cy: 505, rx: 20, ry: 14, rot: -0.4, seed: 149 },
    { cx: 308, cy: 615, rx: 22, ry: 15, rot: 0.2, seed: 163 },
    { cx: 428, cy: 765, rx: 18, ry: 13, rot: -0.6, seed: 179 },
    { cx: 68, cy: 935, rx: 23, ry: 16, rot: 0.35, seed: 193 },
    { cx: 248, cy: 1135, rx: 26, ry: 17, rot: -0.25, seed: 211 },
    { cx: 432, cy: 1320, rx: 19, ry: 13, rot: 0.4, seed: 227 },
    { cx: 184, cy: 1530, rx: 22, ry: 14, rot: -0.3, seed: 241 },
  ]

  for (const spec of islands) paintIsland(spec)

  ctx.putImageData(img, 0, 0)

  // Add subtle tactical coastal outposts (helipad + solar array) on select islands
  for (const spec of islands) {
    if (!spec.hasOutpost) continue
    const ox = Math.round(spec.cx + 8)
    const oy = Math.round(spec.cy - 4)
    p.rect(ox - 8, oy - 8, 16, 16, '#0f172a')
    p.rect(ox - 7, oy - 7, 14, 14, '#334155')
    p.rect(ox - 6, oy - 6, 12, 12, '#1e293b')
    // crisp landing H / helipad ring
    p.rect(ox - 4, oy - 4, 8, 8, '#38bdf8')
    p.rect(ox - 3, oy - 3, 6, 6, '#1e293b')
    p.rect(ox - 2, oy - 2, 1, 4, '#cbd5e1')
    p.rect(ox + 1, oy - 2, 1, 4, '#cbd5e1')
    p.rect(ox - 1, oy, 2, 1, '#cbd5e1')
    p.px(ox + 6, oy - 6, '#fbbf24')
  }

  // Delicate wind-driven surface current streaks
  for (let i = 0; i < 42; i++) {
    const x = Math.floor(rand() * 430)
    const y = 24 + Math.floor(rand() * 1550)
    const len = 10 + Math.floor(rand() * 24)
    p.rect(x, y, len, 1, 'rgba(125,211,252,0.10)')
  }
}

function drawBgClouds(_p: Painter, ctx: Ctx): void {
  const rand = makeRng(0xc10d5eed)
  const H = 1200

  const paintWisp = (cx: number, cy: number, rx: number, ry: number, alpha: number, tint: string): void => {
    ctx.save()
    ctx.translate(cx, cy)
    ctx.scale(1, ry / rx)
    const g = ctx.createRadialGradient(0, 0, rx * 0.08, 0, 0, rx)
    g.addColorStop(0, `rgba(${tint},${alpha.toFixed(3)})`)
    g.addColorStop(0.5, `rgba(${tint},${(alpha * 0.45).toFixed(3)})`)
    g.addColorStop(1, `rgba(${tint},0)`)
    ctx.fillStyle = g
    ctx.beginPath()
    ctx.arc(0, 0, rx, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()
  }

  const cloudBank = (cx: number, cy: number, scale: number): void => {
    // Cool indigo-slate atmospheric shadow base
    const lobes = 4 + Math.floor(rand() * 3)
    for (let i = 0; i < lobes; i++) {
      const ox = (rand() - 0.5) * 110 * scale
      const oy = 6 * scale + (rand() - 0.5) * 16 * scale
      const rx = (34 + rand() * 32) * scale
      const ry = (11 + rand() * 8) * scale
      paintWisp(cx + ox, cy + oy, rx, ry, 0.075, '148,185,225')
    }
    // Soft luminous mist core
    for (let i = 0; i < lobes + 2; i++) {
      const ox = (rand() - 0.5) * 95 * scale
      const oy = (rand() - 0.5) * 14 * scale
      const rx = (26 + rand() * 28) * scale
      const ry = (9 + rand() * 7) * scale
      paintWisp(cx + ox, cy + oy, rx, ry, 0.085, '224,244,255')
    }
    // Sunlit wispy top edge
    for (let i = 0; i < 3; i++) {
      const ox = (rand() - 0.5) * 68 * scale
      const oy = -6 * scale - rand() * 5 * scale
      const rx = (20 + rand() * 22) * scale
      const ry = (6 + rand() * 4) * scale
      paintWisp(cx + ox, cy + oy, rx, ry, 0.095, '248,252,255')
    }
  }

  const banks: ReadonlyArray<readonly [number, number, number]> = [
    [115, 130, 1.05],
    [345, 290, 0.9],
    [195, 480, 1.2],
    [415, 635, 0.8],
    [95, 780, 0.95],
    [310, 935, 1.1],
    [150, 1085, 0.85],
    [410, 150, 0.72],
  ]
  for (const [cx, cy, s] of banks) {
    if (cy > 50 && cy < H - 50) cloudBank(cx, cy, s)
  }
}

function drawTitleEmblem(_p: Painter, ctx: Ctx): void {
  const cx = 180
  const cy = 74

  ctx.save()
  // Outer subtle telemetry arcs
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.22)'
  ctx.lineWidth = 1.5
  ctx.beginPath()
  ctx.arc(cx, cy, 56, Math.PI * 1.12, Math.PI * 1.88)
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(cx, cy, 56, Math.PI * 0.12, Math.PI * 0.88)
  ctx.stroke()

  ctx.strokeStyle = 'rgba(45, 212, 191, 0.16)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.arc(cx, cy, 44, 0, Math.PI * 2)
  ctx.stroke()

  // Sleek geometric Manta-Wing silhouette behind title
  const wingGrad = ctx.createLinearGradient(cx, cy - 42, cx, cy + 36)
  wingGrad.addColorStop(0, 'rgba(56, 189, 248, 0.36)')
  wingGrad.addColorStop(0.55, 'rgba(14, 116, 144, 0.24)')
  wingGrad.addColorStop(1, 'rgba(15, 23, 42, 0.06)')

  ctx.fillStyle = wingGrad
  ctx.strokeStyle = 'rgba(125, 211, 252, 0.64)'
  ctx.lineWidth = 1.6
  ctx.beginPath()
  ctx.moveTo(cx, cy - 40) // nose crest
  ctx.lineTo(cx + 22, cy - 16)
  ctx.lineTo(cx + 122, cy - 2) // right wingtip
  ctx.lineTo(cx + 68, cy + 16)
  ctx.lineTo(cx + 26, cy + 14)
  ctx.lineTo(cx + 12, cy + 30)
  ctx.lineTo(cx, cy + 44) // tail sting
  ctx.lineTo(cx - 12, cy + 30)
  ctx.lineTo(cx - 26, cy + 14)
  ctx.lineTo(cx - 68, cy + 16)
  ctx.lineTo(cx - 122, cy - 2) // left wingtip
  ctx.lineTo(cx - 22, cy - 16)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()

  // Inner luminous wing veins
  ctx.strokeStyle = 'rgba(165, 243, 252, 0.45)'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(cx - 96, cy - 1)
  ctx.lineTo(cx - 16, cy - 6)
  ctx.lineTo(cx, cy - 24)
  ctx.lineTo(cx + 16, cy - 6)
  ctx.lineTo(cx + 96, cy - 1)
  ctx.stroke()

  // Horizontal precision horizon hairlines
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.30)'
  ctx.beginPath()
  ctx.moveTo(12, cy)
  ctx.lineTo(44, cy)
  ctx.moveTo(316, cy)
  ctx.lineTo(348, cy)
  ctx.stroke()
  ctx.restore()
}

// ---------------------------------------------------------------------------
// Registry + buildTextures
// ---------------------------------------------------------------------------

interface PainterDef {
  draw: (p: Painter, ctx: Ctx) => void
}

const PAINTERS: Record<string, PainterDef> = {
  player: { draw: drawPlayer },
  'bullet-vulcan': { draw: drawBulletVulcan },
  'bullet-laser': { draw: drawBulletLaser },
  missile: { draw: drawMissile },
  'enemy-orb': { draw: drawEnemyOrb },
  'enemy-needle': { draw: drawEnemyNeedle },
  'enemy-big': { draw: drawEnemyBig },
  'enemy-fighter': { draw: drawEnemyFighter },
  'enemy-diver': { draw: drawEnemyDiver },
  'enemy-heli': { draw: drawEnemyHeli },
  'enemy-turret': { draw: drawEnemyTurret },
  'enemy-tank': { draw: drawEnemyTank },
  boss: { draw: drawBoss },
  'pickup-red': { draw: drawPickupRed },
  'pickup-blue': { draw: drawPickupBlue },
  'pickup-missile': { draw: drawPickupMissile },
  'pickup-bomb': { draw: drawPickupBomb },
  'pickup-medal': { draw: drawPickupMedal },
  particle: { draw: drawParticle },
  glow: { draw: drawGlow },
  spark: { draw: drawSpark },
  shockwave: { draw: drawShockwave },
  explosion: { draw: drawExplosion },
  'bg-water': { draw: drawBgWater },
  'bg-mid': { draw: drawBgMid },
  'bg-clouds': { draw: drawBgClouds },
  'title-emblem': { draw: drawTitleEmblem },
}

/** Palette blend target for each boss theme variant (RGB, 0-255). */
const BOSS_THEME_BLEND: Record<StageTheme, readonly [number, number, number]> = {
  coast: [255, 255, 255], // base texture kept as-is (no variant)
  sea: [88, 199, 240],
  storm: [143, 163, 184],
  reef: [77, 224, 176],
  trench: [122, 95, 208],
  nest: [240, 104, 168],
}

/**
 * Creates a boss style variant by blending the base boss pixels toward the
 * theme color. Deterministic (no Math.random), same size as the base boss.
 */
function buildBossVariant(scene: Phaser.Scene, key: string, blend: readonly [number, number, number]): void {
  if (scene.textures.exists(key)) return
  const size = TEXTURE_SIZES[key]
  if (!size) return
  const [w, h] = size
  const canvasTex = scene.textures.createCanvas(key, w, h)
  if (!canvasTex) return
  const ctx = canvasTex.getContext()
  ctx.imageSmoothingEnabled = false
  const base = scene.textures.get('boss').getSourceImage() as HTMLCanvasElement
  ctx.drawImage(base, 0, 0)
  const img = ctx.getImageData(0, 0, w, h)
  const data = img.data
  const factor = 0.42
  for (let i = 0; i < data.length; i += 4) {
    data[i] = Math.round(data[i] + (blend[0] - data[i]) * factor)
    data[i + 1] = Math.round(data[i + 1] + (blend[1] - data[i + 1]) * factor)
    data[i + 2] = Math.round(data[i + 2] + (blend[2] - data[i + 2]) * factor)
  }
  ctx.putImageData(img, 0, 0)
  canvasTex.refresh()
}

/** Builds every procedural texture (required + extras) into the scene's texture manager. */
export function buildTextures(scene: Phaser.Scene): void {
  const keys: string[] = [...REQUIRED_TEXTURES, ...EXTRA_TEXTURES]
  for (const key of keys) {
    if (scene.textures.exists(key)) continue
    const size = TEXTURE_SIZES[key]
    if (!size) continue
    const [w, h] = size
    const canvasTex = scene.textures.createCanvas(key, w, h)
    if (!canvasTex) continue
    const ctx = canvasTex.getContext()
    ctx.imageSmoothingEnabled = false
    const painter = new Painter(ctx, w, h)
    const def = PAINTERS[key]
    if (def) def.draw(painter, ctx)
    else painter.rect(0, 0, w, h, '#ffffff')
    canvasTex.refresh()
  }
  // Sanity: every contract key must exist after generation.
  for (const key of REQUIRED_TEXTURES) {
    if (!scene.textures.exists(key)) {
      console.warn(`[textures] failed to create required texture: ${key}`)
    }
  }
  // Boss style variants per stage theme (palette-blended copies of the base boss).
  for (const theme of Object.keys(BOSS_THEME_BLEND) as StageTheme[]) {
    if (theme === 'coast') continue
    buildBossVariant(scene, BOSS_THEME_TEXTURES[theme], BOSS_THEME_BLEND[theme])
  }
  // Keep derived key helpers referenced for documentation/type-safety.
  void BULLET_TEXTURES
  void ENEMY_KINDS.map(enemyTextureKey)
  void PICKUP_KINDS.map(pickupTextureKey)
}
