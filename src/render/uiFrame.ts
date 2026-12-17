/**
 * Shared chamfered tactical UI frame primitives for Phaser scenes.
 */
import type Phaser from 'phaser'

export interface ChamferPanelOpts {
  x: number
  y: number
  w: number
  h: number
  cut?: number
  fill?: number
  fillAlpha?: number
  stroke?: number
  strokeAlpha?: number
  lineWidth?: number
  accentColor?: number
  accentAlpha?: number
}

/** Draws a chamfered glassmorphic panel with optional top accent bar and corner ticks. */
export function drawChamferPanel(
  g: Phaser.GameObjects.Graphics,
  opts: ChamferPanelOpts,
): void {
  const {
    x,
    y,
    w,
    h,
    cut = 12,
    fill = 0x050e20,
    fillAlpha = 0.78,
    stroke = 0x38bdf8,
    strokeAlpha = 0.42,
    lineWidth = 1.5,
    accentColor,
    accentAlpha = 0.7,
  } = opts

  const pts = [
    { x: x + cut, y },
    { x: x + w - cut, y },
    { x: x + w, y: y + cut },
    { x: x + w, y: y + h - cut },
    { x: x + w - cut, y: y + h },
    { x: x + cut, y: y + h },
    { x, y: y + h - cut },
    { x, y: y + cut },
  ]

  g.fillStyle(fill, fillAlpha)
  g.fillPoints(pts, true)

  g.lineStyle(lineWidth, stroke, strokeAlpha)
  g.strokePoints(pts, true)

  // Subtle top inner sheen hairline
  g.lineStyle(1, 0xe0f2fe, 0.14)
  g.beginPath()
  g.moveTo(x + cut + 4, y + 2)
  g.lineTo(x + w - cut - 4, y + 2)
  g.strokePath()

  if (accentColor !== undefined) {
    // Sleek top header highlight & bottom corner ticks
    g.fillStyle(accentColor, accentAlpha)
    g.fillRect(x + cut + 8, y, w - (cut + 8) * 2, 2)
    g.fillRect(x + cut + 14, y + h - 2, w - (cut + 14) * 2, 2)
  }
}

/** Draws a crisp chamfered button/badge pill centered at (cx, cy). */
export function drawChamferPill(
  g: Phaser.GameObjects.Graphics,
  cx: number,
  cy: number,
  w: number,
  h: number,
  cut: number,
  fill: number,
  fillAlpha: number,
  stroke: number,
  strokeAlpha: number,
  lineWidth = 1.5,
): void {
  const x = cx - w / 2
  const y = cy - h / 2
  const pts = [
    { x: x + cut, y },
    { x: x + w - cut, y },
    { x: x + w, y: y + cut },
    { x: x + w, y: y + h - cut },
    { x: x + w - cut, y: y + h },
    { x: x + cut, y: y + h },
    { x, y: y + h - cut },
    { x, y: y + cut },
  ]
  g.fillStyle(fill, fillAlpha)
  g.fillPoints(pts, true)
  g.lineStyle(lineWidth, stroke, strokeAlpha)
  g.strokePoints(pts, true)
}
