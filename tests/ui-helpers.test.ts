import { describe, expect, it } from 'vitest'
import {
  UI_FONT,
  isNewRecord,
  muteLabel,
  padScore,
  powerupLabel,
  rankForScore,
} from '../src/render/uiHelpers'

describe('presentation UI helpers', () => {
  it('padScore zero-pads and sanitises bad values', () => {
    expect(padScore(0)).toBe('0000000')
    expect(padScore(123)).toBe('0000123')
    expect(padScore(1234567)).toBe('1234567')
    expect(padScore(12345678)).toBe('12345678')
    expect(padScore(-50)).toBe('0000000')
    expect(padScore(Number.NaN)).toBe('0000000')
    expect(padScore(Number.POSITIVE_INFINITY)).toBe('0000000')
    expect(padScore(99.9)).toBe('0000099')
    expect(padScore(42, 4)).toBe('0042')
  })

  it('rankForScore maps the documented thresholds', () => {
    expect(rankForScore(0).rank).toBe('D')
    expect(rankForScore(4999).rank).toBe('D')
    expect(rankForScore(5000).rank).toBe('C')
    expect(rankForScore(19999).rank).toBe('C')
    expect(rankForScore(20000).rank).toBe('B')
    expect(rankForScore(49999).rank).toBe('B')
    expect(rankForScore(50000).rank).toBe('A')
    expect(rankForScore(99999).rank).toBe('A')
    expect(rankForScore(100000).rank).toBe('S')
    expect(rankForScore(Number.NaN).rank).toBe('D')
    expect(rankForScore(-1).rank).toBe('D')
    // colours are stable CSS hex strings
    for (const score of [0, 5000, 20000, 50000, 100000]) {
      expect(rankForScore(score).color).toMatch(/^#[0-9a-f]{6}$/)
    }
  })

  it('isNewRecord requires beating the previous best strictly', () => {
    expect(isNewRecord(0, 0)).toBe(false)
    expect(isNewRecord(100, 0)).toBe(true)
    expect(isNewRecord(1000, 100)).toBe(true)
    expect(isNewRecord(100, 100)).toBe(false) // tie is not a new record
    expect(isNewRecord(500, 1000)).toBe(false)
    expect(isNewRecord(-10, 0)).toBe(false)
    expect(isNewRecord(Number.NaN, 0)).toBe(false)
    expect(isNewRecord(100, Number.NaN)).toBe(true)
    expect(isNewRecord(100, -50)).toBe(true)
  })

  it('powerupLabel covers every pickup kind', () => {
    expect(powerupLabel('red')).toBe('VULCAN UP!')
    expect(powerupLabel('blue')).toBe('LASER UP!')
    expect(powerupLabel('missile')).toBe('MISSILE +1')
    expect(powerupLabel('bomb')).toBe('BOMB +1')
    expect(powerupLabel('medal')).toBe('MEDAL +500')
  })

  it('muteLabel reflects the shared mute state', () => {
    expect(muteLabel(false)).toBe('[M] SOUND: ON')
    expect(muteLabel(true)).toBe('[M] SOUND: OFF')
    expect(UI_FONT).toContain('Courier New')
  })
})
