import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  BG_THEME_TEXTURES,
  BOSS_THEME_TEXTURES,
  BULLET_TEXTURES,
  ENEMY_KINDS,
  EXTRA_TEXTURES,
  PICKUP_KINDS,
  REQUIRED_TEXTURES,
  SPRITE_DISPLAY_SCALE,
  SPRITE_HD_SCALE,
  STAGE_THEMES,
  TEXTURE_SIZES,
  THEME_BG_TINTS,
  THEME_BOSS_SCALES,
  THEME_ENEMY_TINTS,
  enemyTextureKey,
  enemyThemeTextureKey,
  pickupTextureKey,
} from '../src/render/textureSpec'
import type { StageTheme } from '../src/sim/types'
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

  it('maps every stage theme to a boss style texture with a defined size', () => {
    const themes = Object.keys(BOSS_THEME_TEXTURES) as StageTheme[]
    expect(themes.length).toBe(6)
    expect(BOSS_THEME_TEXTURES.coast).toBe('boss')
    for (const theme of themes) {
      const key = BOSS_THEME_TEXTURES[theme]
      if (theme !== 'coast') {
        expect(EXTRA_TEXTURES).toContain(key as (typeof EXTRA_TEXTURES)[number])
      }
      expect(TEXTURE_SIZES[key]).toBeDefined()
    }
  })

  it('defines valid bg/enemy tints and boss scales for every theme', () => {
    const themes = Object.keys(THEME_BG_TINTS) as StageTheme[]
    expect(themes.length).toBe(6)
    for (const theme of themes) {
      const bgTint = THEME_BG_TINTS[theme]
      expect(bgTint === undefined || Number.isInteger(bgTint)).toBe(true)
      const enemyTint = THEME_ENEMY_TINTS[theme]
      expect(enemyTint === undefined || Number.isInteger(enemyTint)).toBe(true)
      expect(THEME_BOSS_SCALES[theme]).toBeGreaterThan(0)
    }
  })

  it('defines distinct 3-layer background keys and themed enemy keys for all 6 stages', () => {
    expect(SPRITE_HD_SCALE).toBe(2)
    expect(SPRITE_DISPLAY_SCALE).toBe(0.5)
    const bgKeys = new Set<string>()
    for (const theme of STAGE_THEMES) {
      const layers = BG_THEME_TEXTURES[theme]
      expect(layers.base).toBeTruthy()
      expect(layers.mid).toBeTruthy()
      expect(layers.top).toBeTruthy()
      bgKeys.add(layers.base)
      bgKeys.add(layers.mid)
      bgKeys.add(layers.top)
      for (const kind of ENEMY_KINDS) {
        const k = enemyThemeTextureKey(kind, theme)
        expect(k).toBe(theme === 'coast' ? `enemy-${kind}` : `enemy-${kind}-${theme}`)
      }
    }
    expect(bgKeys.size).toBe(STAGE_THEMES.length * 3)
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

// ---------------------------------------------------------------------------
// AudioSystem with an injected fake WebAudio implementation (still Node-only,
// no extra dependencies). Verifies the lifecycle/resume/mute/BGM behaviour
// that is hard to observe from the outside in a real browser.
// ---------------------------------------------------------------------------

class FakeParam {
  value = 0
  calls: Array<[string, number?]> = []
  setValueAtTime(v: number): void {
    this.value = v
    this.calls.push(['set', v])
  }
  linearRampToValueAtTime(v: number): void {
    this.value = v
    this.calls.push(['linear', v])
  }
  exponentialRampToValueAtTime(v: number): void {
    this.value = v
    this.calls.push(['exp', v])
  }
  cancelScheduledValues(): void {
    this.calls.push(['cancel'])
  }
}

class FakeNode {
  connect(): this {
    return this
  }
  disconnect(): void {}
}

class FakeGain extends FakeNode {
  gain = new FakeParam()
}

class FakeOscillator extends FakeNode {
  type: OscillatorType = 'sine'
  frequency = new FakeParam()
  onended: (() => void) | null = null
  start(): void {}
  stop(): void {}
}

class FakeBufferSource extends FakeNode {
  buffer: AudioBuffer | null = null
  loop = false
  onended: (() => void) | null = null
  start(): void {}
  stop(): void {}
}

class FakeFilter extends FakeNode {
  type: BiquadFilterType = 'lowpass'
  frequency = new FakeParam()
  Q = new FakeParam()
}

class FakeBuffer {
  private data: Float32Array
  constructor(channels: number, len: number) {
    this.data = new Float32Array(len)
  }
  getChannelData(): Float32Array {
    return this.data
  }
}

interface FakeCtxOptions {
  resumeRejects?: boolean
  closeRejects?: boolean
}

class FakeAudioContext {
  currentTime = 0
  sampleRate = 48000
  state: AudioContextState = 'suspended'
  destination = new FakeNode()
  gains: FakeGain[] = []
  oscillators: FakeOscillator[] = []
  sources: FakeBufferSource[] = []
  resumeCalls = 0
  closeCalls = 0
  private opts: FakeCtxOptions

  constructor(opts: FakeCtxOptions = {}) {
    this.opts = opts
  }

  createGain(): FakeGain {
    const g = new FakeGain()
    this.gains.push(g)
    return g
  }
  createOscillator(): FakeOscillator {
    const o = new FakeOscillator()
    this.oscillators.push(o)
    return o
  }
  createBufferSource(): FakeBufferSource {
    const s = new FakeBufferSource()
    this.sources.push(s)
    return s
  }
  createBiquadFilter(): FakeFilter {
    return new FakeFilter()
  }
  createBuffer(_channels: number, len: number): FakeBuffer {
    return new FakeBuffer(1, len)
  }
  resume(): Promise<void> {
    this.resumeCalls++
    if (this.opts.resumeRejects) return Promise.reject(new Error('blocked'))
    this.state = 'running'
    return Promise.resolve()
  }
  close(): Promise<void> {
    this.closeCalls++
    if (this.opts.closeRejects) return Promise.reject(new Error('close failed'))
    this.state = 'closed'
    return Promise.resolve()
  }
}

const originalAudioContext = (globalThis as { AudioContext?: unknown }).AudioContext

function installFakeAudio(opts: FakeCtxOptions = {}): FakeAudioContext {
  let created: FakeAudioContext | null = null
  const Ctor = function (this: unknown) {
    created = new FakeAudioContext(opts)
    return created
  }
  Object.defineProperty(globalThis, 'AudioContext', {
    value: Ctor as unknown as typeof AudioContext,
    configurable: true,
    writable: true,
  })
  return new Proxy({} as FakeAudioContext, {
    get(_target, prop) {
      if (!created) throw new Error('AudioContext has not been constructed yet')
      const value = (created as unknown as Record<PropertyKey, unknown>)[prop]
      return typeof value === 'function' ? value.bind(created) : value
    },
  })
}

function restoreAudioContext(): void {
  if (originalAudioContext === undefined) {
    delete (globalThis as { AudioContext?: unknown }).AudioContext
  } else {
    Object.defineProperty(globalThis, 'AudioContext', {
      value: originalAudioContext,
      configurable: true,
      writable: true,
    })
  }
}

afterEach(() => {
  vi.restoreAllMocks()
  restoreAudioContext()
})

describe('AudioSystem with fake WebAudio', () => {
  it('creates and resumes the context lazily on first gesture', () => {
    const ctx = installFakeAudio()
    const audio = new AudioSystem()
    expect(audio.play('select')).toBeUndefined() // no throw
    expect(ctx.resumeCalls).toBeGreaterThanOrEqual(1)
    expect(ctx.oscillators.length).toBeGreaterThan(0)
    // 1s deterministic noise buffer was built
    expect(ctx.sources.length).toBe(0) // noise only used by some SFX
    audio.play('explosion_big')
    expect(ctx.sources.length).toBeGreaterThan(0)
  })

  it('startBgm is idempotent and stopBgm clears the single scheduler interval', () => {
    const ctx = installFakeAudio()
    const intervalSpy = vi.spyOn(globalThis, 'setInterval')
    const audio = new AudioSystem()
    expect(audio.isBgmPlaying()).toBe(false)
    audio.startBgm()
    expect(audio.isBgmPlaying()).toBe(true)
    expect(ctx.oscillators.length).toBeGreaterThan(0)
    const countAfterFirst = ctx.oscillators.length
    audio.startBgm()
    audio.startBgm()
    expect(intervalSpy).toHaveBeenCalledTimes(1)
    expect(ctx.oscillators.length).toBe(countAfterFirst)
    audio.stopBgm()
    expect(audio.isBgmPlaying()).toBe(false)
    audio.startBgm()
    expect(audio.isBgmPlaying()).toBe(true)
    expect(intervalSpy).toHaveBeenCalledTimes(2)
    audio.stopBgm()
  })

  it('mute toggles the master gain between 0 and MASTER_VOLUME', () => {
    const ctx = installFakeAudio()
    const audio = new AudioSystem()
    audio.play('select')
    const master = ctx.gains[0]
    expect(master.gain.value).toBe(MASTER_VOLUME)
    audio.setMuted(true)
    expect(audio.isMuted()).toBe(true)
    expect(master.gain.value).toBe(0)
    audio.setMuted(false)
    expect(audio.isMuted()).toBe(false)
    expect(master.gain.value).toBe(MASTER_VOLUME)
  })

  it('keeps mute before context creation and applies it to the new master gain', () => {
    const ctx = installFakeAudio()
    const audio = new AudioSystem()
    audio.setMuted(true)
    audio.startBgm()
    expect(ctx.gains[0].gain.value).toBe(0)
    audio.stopBgm()
  })

  it('swallows resume/close promise rejections and is safe after destroy', async () => {
    const ctx = installFakeAudio({ resumeRejects: true, closeRejects: true })
    const audio = new AudioSystem()
    expect(() => audio.play('select')).not.toThrow()
    expect(() => audio.startBgm()).not.toThrow()
    expect(() => audio.stopBgm()).not.toThrow()
    expect(() => audio.destroy()).not.toThrow()
    await Promise.resolve()
    await Promise.resolve()
    expect(ctx.closeCalls).toBe(1)
    expect(audio.isBgmPlaying()).toBe(false)
    // calls after destroy are no-ops and must not recreate a context
    const before = ctx.resumeCalls
    audio.play('bomb')
    audio.startBgm()
    expect(ctx.resumeCalls).toBe(before)
    expect(audio.isBgmPlaying()).toBe(false)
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
