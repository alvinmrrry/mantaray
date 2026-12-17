import { describe, expect, it } from 'vitest'
import { TouchFlightController, detectTouchEnvironment } from '../src/render/touchFlight'
import { WORLD_H, WORLD_W } from '../src/sim/constants'

describe('detectTouchEnvironment', () => {
  it('returns false in non-touch environments', () => {
    expect(detectTouchEnvironment(undefined, undefined)).toBe(false)
    expect(
      detectTouchEnvironment({ matchMedia: () => ({ matches: false }) }, { maxTouchPoints: 0 }),
    ).toBe(false)
  })

  it('detects touch via maxTouchPoints, ontouchstart, or coarse pointer', () => {
    expect(detectTouchEnvironment(undefined, { maxTouchPoints: 5 })).toBe(true)
    expect(detectTouchEnvironment({ ontouchstart: null }, { maxTouchPoints: 0 })).toBe(true)
    expect(
      detectTouchEnvironment({ matchMedia: () => ({ matches: true }) }, { maxTouchPoints: 0 }),
    ).toBe(true)
  })
})

describe('TouchFlightController', () => {
  it('stays completely inactive before any touch input on desktop', () => {
    const ctrl = new TouchFlightController(false)
    expect(ctrl.isTouchActive()).toBe(false)
    expect(ctrl.readInput(240, 680)).toEqual({
      up: false,
      down: false,
      left: false,
      right: false,
      fire: false,
      bomb: false,
    })
  })

  it('steers via relative finger delta with deadzone and clamps to playfield', () => {
    const ctrl = new TouchFlightController(false)
    expect(ctrl.startDrag(1, 100, 500, 240, 680)).toBe(true)
    expect(ctrl.isTouchActive()).toBe(true)
    expect(ctrl.isDragging()).toBe(true)

    // Tiny jitter inside deadzone does not move ship, but auto-fires while dragging
    ctrl.moveDrag(1, 102, 501, 240, 680)
    expect(ctrl.readInput(240, 680)).toEqual({
      up: false,
      down: false,
      left: false,
      right: false,
      fire: true,
      bomb: false,
    })

    // Drag up-right
    ctrl.moveDrag(1, 132, 471, 240, 680)
    expect(ctrl.readInput(240, 680)).toEqual({
      up: true,
      down: false,
      left: false,
      right: true,
      fire: true,
      bomb: false,
    })

    // Drag past screen edges stays within playfield margin and leash
    ctrl.moveDrag(1, 900, -500, WORLD_W - 16, 24)
    const edgeInput = ctrl.readInput(WORLD_W - 16, 24)
    expect(edgeInput.right).toBe(false)
    expect(edgeInput.up).toBe(false)
  })

  it('ignores secondary pointers for steering and supports edge-triggered bombs', () => {
    const ctrl = new TouchFlightController(true)
    expect(ctrl.startDrag(1, 200, 600, 240, 680)).toBe(true)
    // Second thumb taps bomb -> must not steal steering
    expect(ctrl.startDrag(2, 50, 740, 240, 680)).toBe(false)
    ctrl.moveDrag(2, 10, 740, 240, 680)
    ctrl.queueBomb()

    const step1 = ctrl.readInput(240, 680)
    expect(step1.left).toBe(false)
    expect(step1.bomb).toBe(true)

    // Second read does not repeat bomb
    const step2 = ctrl.readInput(240, 680)
    expect(step2.bomb).toBe(false)

    // Ending secondary pointer does not end primary drag
    ctrl.endDrag(2)
    expect(ctrl.isDragging()).toBe(true)
    ctrl.endDrag(1)
    expect(ctrl.isDragging()).toBe(false)
  })

  it('supports auto-fire toggle and clears interaction on reset', () => {
    const ctrl = new TouchFlightController(true)
    expect(ctrl.isAutoFire()).toBe(true)
    expect(ctrl.readInput(240, 680).fire).toBe(true)

    expect(ctrl.toggleAutoFire()).toBe(false)
    expect(ctrl.readInput(240, 680).fire).toBe(false)

    // Dragging still fires even with locked autoFire off
    ctrl.startDrag(1, 100, 500, 240, 680)
    ctrl.moveDrag(1, 140, 500, 240, 680)
    ctrl.queueBomb()
    ctrl.resetInteraction()

    expect(ctrl.readInput(240, 680)).toEqual({
      up: false,
      down: false,
      left: false,
      right: false,
      fire: false,
      bomb: false,
    })
  })
})
