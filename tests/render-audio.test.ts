import { describe, expect, it } from 'vitest'
import {
  BULLET_TEXTURES,
  ENEMY_KINDS,
  EXTRA_TEXTURES,
  PICKUP_KINDS,
  REQUIRED_TEXTURES,
  TEXTURE_SIZES,
  enemyTextureKey,
  pickupTextureKey,
} from '../src/render/textureSpec'
import {
  AudioSystem,
  BGM_BPM,
  BGM_STEP_COUNT,
  BGM_STEP_SECONDS,
  MASTER_VOLUME,
  SFX_NAMES,
  midiToFreq,
  sharedAudio,
} from '../src/audio/AudioSystem'
import { ObjectPool } from '../src/render/pool'

const EXPECTED_REQUIRED = [
  'player',
  'bullet-vulcan',
  'bullet-laser',
  'missile',
  'enemy-orb',
  'enemy-needle',
  'enemy-big',
  'enemy-fighter',
  'enemy-diver',
  'enemy-heli',
  'enemy-turret',
  'enemy-tank',
  'boss',
  'pickup-red',
  'pickup-blue',
  'pickup-missile',
  'pickup-bomb',
  'pickup-medal',
]

describe('procedural texture contract', () => {
  it('lists every required texture key with no duplicates', () => {
    expect([...REQUIRED_TEXTURES]).toEqual(EXPECTED_REQUIRED)
    const set = new Set(REQUIRED_TEXTURES)
    expect(set.size).toBe(REQUIRED_TEXTURES.length)
  })

  it('defines valid sizes for every required and extra texture', () => {
    const all = [...REQUIRED_TEXTURES, ...EXTRA_TEXTURES]
    const unique = new Set(all)
    expect(unique.size).toBe(all.length)
    for (const key of all) {
      const size = TEXTURE_SIZES[key]
      expect(size, `missing size for ${key}`).toBeDefined()
      const [w, h] = size!
      expect(Number.isInteger(w) && w > 0).toBe(true)
      expect(Number.isInteger(h) && h > 0).toBe(true)
    }
  })

  it('uses the documented sprite dimensions', () => {
    expect(TEXTURE_SIZES.player).toEqual([28, 32])
    expect(TEXTURE_SIZES.boss).toEqual([160, 110])
    expect(TEXTURE_SIZES['enemy-fighter']).toEqual([26, 26])
    expect(TEXTURE_SIZES['enemy-diver']).toEqual([22, 24])
    expect(TEXTURE_SIZES['enemy-heli']).toEqual([34, 28])
    expect(TEXTURE_SIZES['enemy-turret']).toEqual([28, 28])
    expect(TEXTURE_SIZES['enemy-tank']).toEqual([34, 26])
    for (const kind of PICKUP_KINDS) {
      expect(TEXTURE_SIZES[`pickup-${kind}`]).toEqual([20, 20])
    }
  })

  it('derives every sim kind texture from the required list', () => {
    const required = new Set<string>(REQUIRED_TEXTURES)
    expect(required.has('player')).toBe(true)
    expect(required.has('boss')).toBe(true)
    for (const key of BULLET_TEXTURES) expect(required.has(key)).toBe(true)
    for (const kind of ENEMY_KINDS) {
      expect(enemyTextureKey(kind)).toBe(`enemy-${kind}`)
      expect(required.has(enemyTextureKey(kind))).toBe(true)
    }
    for (const kind of PICKUP_KINDS) {
      expect(pickupTextureKey(kind)).toBe(`pickup-${kind}`)
      expect(required.has(pickupTextureKey(kind))).toBe(true)
    }
  })

  it('includes extra effect/background textures with sensible sizes', () => {
    for (const key of ['particle', 'glow', 'spark', 'shockwave', 'explosion']) {
      expect(EXTRA_TEXTURES).toContain(key as (typeof EXTRA_TEXTURES)[number])
      expect(TEXTURE_SIZES[key]).toBeDefined()
    }
    for (const key of ['bg-water', 'bg-mid', 'bg-clouds']) {
      expect(EXTRA_TEXTURES).toContain(key as (typeof EXTRA_TEXTURES)[number])
      expect(TEXTURE_SIZES[key]).toBeDefined()
    }
  })
})

describe('AudioSystem (Node / no WebAudio)', () => {
  it('constructs and every method is a safe no-op', () => {
    expect(() => {
      const audio = new AudioSystem()
      expect(audio.isMuted()).toBe(false)
      for (const name of SFX_NAMES) audio.play(name)
      audio.startBgm()
      audio.startBgm() // idempotent
      audio.setMuted(true)
      expect(audio.isMuted()).toBe(true)
      audio.play('select')
      audio.setMuted(false)
      expect(audio.isMuted()).toBe(false)
      audio.stopBgm()
      audio.stopBgm()
      audio.destroy()
      // calls after destroy must still be safe
      audio.play('bomb')
      audio.startBgm()
      audio.stopBgm()
      audio.setMuted(true)
      audio.destroy()
    }).not.toThrow()
  })

  it('exposes a Node-safe shared singleton', () => {
    expect(sharedAudio).toBeInstanceOf(AudioSystem)
    expect(sharedAudio.isMuted()).toBe(false)
    expect(() => {
      sharedAudio.play('select')
      sharedAudio.startBgm()
      sharedAudio.stopBgm()
    }).not.toThrow()
  })

  it('covers every SfxName exactly once', () => {
    const expected = [
      'shoot_vulcan',
      'shoot_laser',
      'shoot_missile',
      'enemy_shoot',
      'explosion_small',
      'explosion_big',
      'player_hit',
      'powerup',
      'bomb',
      'boss_warn',
      'select',
      'stage_clear',
    ]
    expect([...SFX_NAMES].sort()).toEqual([...expected].sort())
    expect(new Set(SFX_NAMES).size).toBe(SFX_NAMES.length)
  })

  it('has correct pure pitch/tempo helpers', () => {
    expect(midiToFreq(69)).toBeCloseTo(440, 5)
    expect(midiToFreq(57)).toBeCloseTo(220, 5)
    expect(midiToFreq(81)).toBeCloseTo(880, 5)
    expect(midiToFreq(60)).toBeCloseTo(261.6256, 3)
    expect(BGM_BPM).toBe(140)
    expect(BGM_STEP_SECONDS).toBeCloseTo(60 / 140 / 4, 10)
    expect(BGM_STEP_COUNT).toBe(64)
    expect(MASTER_VOLUME).toBe(0.25)
  })
})

describe('ObjectPool', () => {
  it('reuses released objects and tracks created/available counts', () => {
    const pool = new ObjectPool<{ id: number }>()
    let made = 0
    const create = (): { id: number } => ({ id: ++made })

    const a = pool.acquire(create)
    expect(a.id).toBe(1)
    expect(pool.created).toBe(1)
    expect(pool.available).toBe(0)

    pool.release(a)
    expect(pool.available).toBe(1)

    const b = pool.acquire(create)
    expect(b).toBe(a)
    expect(made).toBe(1)
    expect(pool.created).toBe(1)
    expect(pool.available).toBe(0)

    const c = pool.acquire(create)
    expect(c.id).toBe(2)
    expect(pool.created).toBe(2)

    pool.release(b)
    pool.release(c)
    expect(pool.available).toBe(2)
    pool.clear()
    expect(pool.available).toBe(0)
    // clear only drops free refs; created count is historical
    expect(pool.created).toBe(2)
  })
})
