/**
 * Pure, Node-safe relative touch-drag flight controller for smartphones/tablets.
 *
 * Translates 1:1 relative finger deltas into 8-way InputState compatible with
 * the deterministic simulation without altering ship speed or hitbox fairness.
 */
import { WORLD_H, WORLD_W } from '../sim/constants'
import { emptyInput, type InputState } from '../sim/types'

const MARGIN_X = 16
const MARGIN_Y = 24
const DEADZONE_PX = 3
const MAX_LEASH_PX = 72

export interface TouchControllerState {
  touchActive: boolean
  dragging: boolean
  autoFire: boolean
}

/** Pure helper: detects touch-capable browser environments safely (Node-safe). */
export function detectTouchEnvironment(
  win: { ontouchstart?: unknown; matchMedia?: (q: string) => { matches: boolean } } | undefined =
    typeof window !== 'undefined' ? window : undefined,
  nav: { maxTouchPoints?: number } | undefined =
    typeof navigator !== 'undefined' ? navigator : undefined,
): boolean {
  if (nav && typeof nav.maxTouchPoints === 'number' && nav.maxTouchPoints > 0) {
    return true
  }
  if (win) {
    if ('ontouchstart' in win) return true
    if (typeof win.matchMedia === 'function' && win.matchMedia('(pointer: coarse)').matches) {
      return true
    }
  }
  return false
}

export class TouchFlightController {
  private dragPointerId: number | null = null
  private lastPointerX = 0
  private lastPointerY = 0
  private targetX = 0
  private targetY = 0
  private hasTarget = false
  private touchActive = false
  private autoFire = true
  private bombQueued = false

  constructor(initiallyTouch = false) {
    this.touchActive = initiallyTouch
  }

  /** True once a touch device is detected or touch input has been received. */
  isTouchActive(): boolean {
    return this.touchActive
  }

  isDragging(): boolean {
    return this.dragPointerId !== null
  }

  isAutoFire(): boolean {
    return this.autoFire
  }

  getState(): TouchControllerState {
    return {
      touchActive: this.touchActive,
      dragging: this.dragPointerId !== null,
      autoFire: this.autoFire,
    }
  }

  markTouchActive(): void {
    this.touchActive = true
  }

  setAutoFire(enabled: boolean): void {
    this.touchActive = true
    this.autoFire = enabled
  }

  toggleAutoFire(): boolean {
    this.touchActive = true
    this.autoFire = !this.autoFire
    return this.autoFire
  }

  /** Begin relative drag anchored at the ship's current position. */
  startDrag(
    pointerId: number,
    pointerX: number,
    pointerY: number,
    playerX: number,
    playerY: number,
  ): boolean {
    this.touchActive = true
    if (this.dragPointerId !== null) return false
    this.dragPointerId = pointerId
    this.lastPointerX = pointerX
    this.lastPointerY = pointerY
    this.targetX = clamp(playerX, MARGIN_X, WORLD_W - MARGIN_X)
    this.targetY = clamp(playerY, MARGIN_Y, WORLD_H - MARGIN_Y)
    this.hasTarget = true
    return true
  }

  /** Advance target position by the finger's delta since the previous event. */
  moveDrag(
    pointerId: number,
    pointerX: number,
    pointerY: number,
    playerX: number,
    playerY: number,
  ): void {
    if (this.dragPointerId !== pointerId) return
    const dx = pointerX - this.lastPointerX
    const dy = pointerY - this.lastPointerY
    this.lastPointerX = pointerX
    this.lastPointerY = pointerY

    let nextX = clamp(this.targetX + dx, MARGIN_X, WORLD_W - MARGIN_X)
    let nextY = clamp(this.targetY + dy, MARGIN_Y, WORLD_H - MARGIN_Y)

    // Keep target leashed to the ship so sudden reversals feel instantaneous.
    const offX = nextX - playerX
    const offY = nextY - playerY
    const dist = Math.hypot(offX, offY)
    if (dist > MAX_LEASH_PX && dist > 0) {
      const scale = MAX_LEASH_PX / dist
      nextX = clamp(playerX + offX * scale, MARGIN_X, WORLD_W - MARGIN_X)
      nextY = clamp(playerY + offY * scale, MARGIN_Y, WORLD_H - MARGIN_Y)
    }

    this.targetX = nextX
    this.targetY = nextY
    this.hasTarget = true
  }

  /** Release active drag pointer; ignores non-steering secondary pointers. */
  endDrag(pointerId: number): void {
    if (this.dragPointerId !== pointerId) return
    this.dragPointerId = null
    this.hasTarget = false
  }

  /** Queue an edge-triggered bomb from the on-screen bomb button. */
  queueBomb(): void {
    this.touchActive = true
    this.bombQueued = true
  }

  clearBomb(): void {
    this.bombQueued = false
  }

  /** Clear active steering and queued bomb (e.g. on pause or window blur). */
  resetInteraction(): void {
    this.dragPointerId = null
    this.hasTarget = false
    this.bombQueued = false
  }

  /** Sample current touch controls as a simulation InputState. */
  readInput(playerX: number, playerY: number): InputState {
    if (!this.touchActive) return emptyInput()

    let left = false
    let right = false
    let up = false
    let down = false

    if (this.hasTarget && this.dragPointerId !== null) {
      const dx = this.targetX - playerX
      const dy = this.targetY - playerY
      if (dx < -DEADZONE_PX) left = true
      else if (dx > DEADZONE_PX) right = true
      if (dy < -DEADZONE_PX) up = true
      else if (dy > DEADZONE_PX) down = true
    }

    const fire = this.dragPointerId !== null || this.autoFire
    const bomb = this.bombQueued
    this.bombQueued = false

    return { up, down, left, right, fire, bomb }
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}
