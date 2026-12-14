/**
 * Procedural pixel-art textures. OWNER: W4 (render-audio).
 *
 * buildTextures(scene) is called once in BootScene before any scene needs them.
 * Every texture is drawn procedurally on a 2D canvas (no external assets) and
 * registered as a Phaser CanvasTexture. Keys/sizes live in ./textureSpec.ts.
 */
import type Phaser from 'phaser'
import {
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
  // outline
  for (const [y, hw] of spans) p.span(y, hw, '#04141f')
  // fill with vertical shading
  for (const [y, hw] of spans) {
    const inner = hw - 1
    if (inner <= 0) continue
    let color = '#0e7490'
    if (y >= 4 && y <= 10) color = '#0891b2'
    if (y >= 11 && y <= 16) color = '#0891b2'
    if (y >= 17 && y <= 20) color = '#0e7490'
    if (y >= 21) color = '#155e75'
    p.span(y, inner, color)
  }
  // swept wing leading-edge highlights
  p.sym(2, 16, 5, 2, '#22d3ee')
  p.sym(5, 14, 4, 2, '#67e8f9')
  p.sym(9, 12, 3, 2, '#22d3ee')
  p.sym(5, 20, 5, 2, '#155e75')
  p.sym(9, 19, 4, 2, '#155e75')
  // wingtip navigation lights (orange)
  p.sym(1, 15, 2, 2, '#fb923c')
  p.sym(4, 13, 2, 1, '#fbbf24')
  // fuselage
  p.rect(12, 5, 4, 19, '#0ea5e9')
  p.rect(13, 3, 2, 17, '#38bdf8')
  p.rect(13, 4, 2, 7, '#7dd3fc')
  // cockpit glass + frame
  p.rect(11, 6, 1, 5, '#04141f')
  p.rect(16, 6, 1, 5, '#04141f')
  p.rect(12, 6, 4, 5, '#e0f2fe')
  p.rect(12, 10, 4, 1, '#7dd3fc')
  p.rect(13, 7, 1, 2, '#ffffff')
  // wing panel accents
  p.sym(7, 16, 3, 2, '#155e75')
  p.sym(7, 18, 3, 1, '#22d3ee')
  // twin engine pods
  p.sym(8, 21, 4, 6, '#04141f')
  p.sym(9, 22, 2, 4, '#334155')
  p.sym(9, 26, 2, 1, '#fb923c')
  p.sym(9, 27, 2, 1, '#fde047')
  // tail fin
  p.rect(13, 24, 2, 4, '#155e75')
  p.rect(13, 27, 2, 1, '#04141f')
  // tiny wing lights
  p.symPx(6, 15, '#a5f3fc')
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
  for (const [y, hw] of spans) p.span(y, hw, '#160409')
  for (const [y, hw] of spans) {
    if (hw - 3 > 0) p.span(y, hw - 3, '#7f1d1d')
  }
  // wing lighting: bright leading edges + darker trailing panels
  for (const [y, hw] of spans) {
    if (hw < 20) continue
    if (y >= 26 && y <= 46) {
      p.sym(cx - hw + 1, y, 3, 1, '#b91c1c')
      p.sym(cx - hw + 4, y, 2, 1, '#991b1b')
    }
    if (y >= 48 && y <= 64) {
      p.sym(cx - hw + 1, y, 2, 1, '#5b1010')
    }
  }
  // wing armor panels
  p.sym(22, 28, 14, 9, '#5b1010')
  p.sym(14, 38, 16, 6, '#5b1010')
  p.sym(30, 44, 12, 4, '#450a0a')
  p.sym(24, 30, 10, 2, '#991b1b')
  p.sym(18, 40, 8, 1, '#991b1b')
  p.sym(10, 32, 8, 1, '#450a0a')
  // wing vents
  p.sym(60, 34, 8, 4, '#160409')
  p.sym(61, 35, 6, 2, '#f97316')
  p.sym(47, 30, 7, 3, '#160409')
  p.sym(48, 31, 5, 1, '#fb923c')
  // small cyan lights on wings
  p.circle(40, 30, 2, '#22d3ee')
  p.circle(120, 30, 2, '#22d3ee')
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
  // octagonal badge outline
  p.rect(4, 1, 12, 18, '#0b1120')
  p.rect(1, 4, 18, 12, '#0b1120')
  p.rect(2, 2, 16, 16, '#0b1120')
  // fill
  p.rect(5, 2, 10, 16, fill)
  p.rect(2, 5, 16, 10, fill)
  p.rect(3, 3, 14, 14, fill)
  // bevel top/left
  p.rect(5, 2, 10, 1, light)
  p.rect(4, 3, 12, 1, light)
  p.rect(3, 4, 1, 12, light)
  // dark shade bottom/right
  p.rect(5, 17, 10, 1, shadow)
  p.rect(4, 16, 12, 1, shadow)
  p.rect(16, 4, 1, 12, shadow)
  // dark corner accents
  p.symPx(2, 4, dark)
  p.symPx(4, 2, dark)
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

function drawGlow(p: Painter, ctx: Ctx): void {
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16)
  g.addColorStop(0, 'rgba(255,255,255,1)')
  g.addColorStop(0.35, 'rgba(255,255,255,0.65)')
  g.addColorStop(0.7, 'rgba(255,255,255,0.22)')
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
// Background textures (deterministic, tileable vertically)
// ---------------------------------------------------------------------------

function drawBgWater(p: Painter): void {
  const rand = makeRng(0x51a7c0de)
  p.rect(0, 0, 480, 256, '#071b2e')
  // broad tone bands (wrapped-safe: uniform edges)
  for (let i = 0; i < 26; i++) {
    const y = 8 + Math.floor(rand() * 240)
    const h = 1 + Math.floor(rand() * 3)
    const c = rand() < 0.5 ? 'rgba(10,36,61,0.85)' : 'rgba(13,45,74,0.7)'
    p.rect(0, y, 480, h, c)
  }
  // wave dashes
  for (let i = 0; i < 150; i++) {
    const x = Math.floor(rand() * 460)
    const y = 8 + Math.floor(rand() * 240)
    const w = 6 + Math.floor(rand() * 26)
    const c = rand() < 0.6 ? 'rgba(18,75,99,0.6)' : 'rgba(30,106,122,0.42)'
    p.rect(x, y, w, 1, c)
    if (w > 14 && rand() < 0.5) p.rect(x + 4, y + 1, Math.floor(w * 0.5), 1, 'rgba(9,36,61,0.7)')
  }
  // rare bright crests
  for (let i = 0; i < 28; i++) {
    const x = Math.floor(rand() * 450)
    const y = 10 + Math.floor(rand() * 234)
    const w = 4 + Math.floor(rand() * 10)
    p.rect(x, y, w, 1, 'rgba(94,234,212,0.28)')
  }
}

function drawBgMid(p: Painter): void {
  const rand = makeRng(0x1234abcd)
  const W = 480
  const H = 1600

  const island = (
    cx: number,
    cy: number,
    rx: number,
    ry: number,
    seed: number,
  ): void => {
    const r2 = makeRng(seed)
    // shallow water halo / reef
    for (let y = -ry - 6; y <= ry + 6; y++) {
      const t = y / (ry + 6)
      if (Math.abs(t) > 1) continue
      const half = Math.floor(rx * 1.08 * Math.sqrt(Math.max(0, 1 - t * t)))
      if (half <= 0) continue
      p.rect(cx - half, cy + y, half * 2, 1, 'rgba(34,211,238,0.10)')
    }
    // dark outline + sand + grass layers
    const jitter: number[] = []
    for (let y = -ry; y <= ry; y++) {
      const t = y / ry
      const wobble = 1 + 0.10 * Math.sin(y * 0.35 + seed) + 0.06 * Math.sin(y * 0.8 + seed * 0.5)
      jitter.push(Math.floor(rx * Math.sqrt(Math.max(0, 1 - t * t)) * wobble))
    }
    for (let i = 0; i < jitter.length; i++) {
      const y = -ry + i
      const half = jitter[i]
      if (half <= 0) continue
      p.rect(cx - half - 1, cy + y, half * 2 + 2, 1, '#04121f')
    }
    for (let i = 0; i < jitter.length; i++) {
      const y = -ry + i
      const half = jitter[i]
      if (half <= 1) continue
      p.rect(cx - half, cy + y, half * 2, 1, '#b99b62')
    }
    for (let i = 0; i < jitter.length; i++) {
      const y = -ry + i
      const half = jitter[i] - 3
      if (half <= 1) continue
      p.rect(cx - half, cy + y, half * 2, 1, '#2f7a3a')
    }
    for (let i = 0; i < jitter.length; i++) {
      const y = -ry + i
      const half = jitter[i] - 6
      if (half <= 1) continue
      // lighter interior toward the top-left
      p.rect(cx - half, cy + y, half * 2, 1, y < 0 ? '#3f9142' : '#256b34')
    }
    // trees / rocks scattered deterministically
    const count = Math.floor((rx * ry) / 190)
    for (let i = 0; i < count; i++) {
      const a = r2() * Math.PI * 2
      const rr = Math.sqrt(r2()) * 0.78
      const px = Math.floor(cx + Math.cos(a) * rx * rr)
      const py = Math.floor(cy + Math.sin(a) * ry * rr)
      const kind = r2()
      if (kind < 0.68) {
        p.rect(px - 2, py - 1, 4, 3, '#14532d')
        p.rect(px - 1, py - 2, 2, 5, '#14532d')
        p.rect(px - 1, py - 2, 2, 1, '#22c55e')
        p.rect(px - 2, py - 1, 1, 1, '#166534')
      } else if (kind < 0.84) {
        p.rect(px - 1, py - 1, 3, 3, '#6b7280')
        p.rect(px - 1, py - 1, 2, 1, '#9ca3af')
        p.rect(px + 1, py + 1, 1, 1, '#374151')
      } else {
        // little beach hut / bunker
        p.rect(px - 2, py - 2, 5, 4, '#3f3f46')
        p.rect(px - 1, py - 1, 3, 2, '#a16207')
        p.rect(px - 2, py - 2, 5, 1, '#71717a')
      }
    }
    // lagoon highlight in the center-bottom
    if (rx > 60) {
      p.rect(cx - 6, cy + Math.floor(ry * 0.15), 12, 5, '#0e7490')
      p.rect(cx - 3, cy + Math.floor(ry * 0.15) + 1, 6, 2, '#22d3ee')
    }
  }

  // major islands (all fully inside the 1600px tile so it loops cleanly)
  island(120, 190, 98, 72, 11)
  island(356, 420, 76, 54, 23)
  island(170, 720, 112, 82, 37)
  island(392, 1000, 66, 96, 53)
  island(92, 1250, 86, 64, 71)
  island(318, 1450, 92, 60, 89)

  // small sandbars / reefs
  const reefs: ReadonlyArray<readonly [number, number, number, number]> = [
    [250, 300, 24, 10],
    [60, 510, 18, 8],
    [300, 620, 20, 9],
    [420, 760, 16, 7],
    [70, 930, 22, 9],
    [250, 1140, 26, 11],
    [430, 1320, 18, 8],
    [180, 1540, 20, 8],
  ]
  for (const [rx, ry, rw, rh] of reefs) {
    p.rect(rx - rw, ry, rw * 2, rh, 'rgba(34,211,238,0.12)')
    p.rect(rx - rw + 3, ry + 2, rw * 2 - 6, rh - 4, '#b99b62')
    p.rect(rx - rw + 6, ry + 3, rw * 2 - 12, rh - 6, '#2f7a3a')
  }

  // faint foam/wake trail lines
  for (let i = 0; i < 40; i++) {
    const x = Math.floor(rand() * 430)
    const y = 20 + Math.floor(rand() * 1560)
    const len = 8 + Math.floor(rand() * 20)
    p.rect(x, y, len, 1, 'rgba(148,233,255,0.16)')
  }

  // keep a transparent 8px buffer at the tile seam
  void W
  void H
}

function drawBgClouds(p: Painter): void {
  const rand = makeRng(0xc10d5eed)
  const H = 1200
  const cloud = (cx: number, cy: number, scale: number): void => {
    const puffs = 5 + Math.floor(rand() * 4)
    for (let i = 0; i < puffs; i++) {
      const ox = Math.floor((rand() - 0.5) * 90 * scale)
      const oy = Math.floor((rand() - 0.5) * 26 * scale)
      const r = (10 + rand() * 16) * scale
      const c = rand() < 0.4 ? 'rgba(224,242,254,0.10)' : 'rgba(255,255,255,0.13)'
      p.circle(cx + ox, cy + oy, r, c)
    }
    // brighter top edge puffs
    for (let i = 0; i < 3; i++) {
      const ox = Math.floor((rand() - 0.5) * 70 * scale)
      const oy = Math.floor(-8 * scale - rand() * 8 * scale)
      p.circle(cx + ox, cy + oy, (7 + rand() * 7) * scale, 'rgba(255,255,255,0.16)')
    }
  }
  const clouds: ReadonlyArray<readonly [number, number, number]> = [
    [110, 120, 1.1],
    [350, 280, 0.9],
    [190, 470, 1.25],
    [430, 620, 0.8],
    [90, 760, 1.0],
    [300, 920, 1.15],
    [140, 1100, 0.85],
    [420, 140, 0.7],
  ]
  for (const [cx, cy, s] of clouds) {
    if (cy > 40 && cy < H - 40) cloud(cx, cy, s)
  }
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
  // Keep derived key helpers referenced for documentation/type-safety.
  void BULLET_TEXTURES
  void ENEMY_KINDS.map(enemyTextureKey)
  void PICKUP_KINDS.map(pickupTextureKey)
}
