/**
 * WebAudio synthesized sound effects + stage BGM. OWNER: W4 (render-audio).
 *
 * No external audio assets: every SFX and the looping stage theme are
 * synthesized with oscillators / noise buffers. AudioContext is created lazily
 * on the first play/startBgm (which happens after the Enter key gesture on the
 * title screen) and every method is a safe no-op when WebAudio is unavailable
 * (e.g. Node tests).
 *
 * Shared singleton: Title / Game / GameOver use `sharedAudio` so BGM continues
 * seamlessly across scene transitions without overlapping loops. GameScene and
 * GameOverScene stop the BGM on shutdown/entry; Title starts it on Enter.
 */
import type { SfxName } from '../sim/types'

/** All SFX names defined by the simulation contract. */
export const SFX_NAMES: readonly SfxName[] = [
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
] as const

/** Master output gain (0..1). */
export const MASTER_VOLUME = 0.25

/** Stage BGM tempo (BPM) and 16th-note step duration (seconds). */
export const BGM_BPM = 140
export const BGM_STEP_SECONDS = 60 / BGM_BPM / 4

/** Number of 16th-note steps in the looping stage theme (4 bars). */
export const BGM_STEP_COUNT = 64

/** Converts a MIDI note number to frequency in Hz (A4 = 69 = 440 Hz). */
export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12)
}

/** Bass root notes per bar (A minor: Am - F - G - Am). */
const BASS_ROOTS = [45, 41, 43, 45] as const
/** Arpeggio chord tones per bar. */
const ARP_CHORDS: ReadonlyArray<readonly number[]> = [
  [69, 72, 76, 72], // Am
  [65, 69, 72, 69], // F
  [67, 71, 74, 71], // G
  [69, 72, 76, 81], // Am (top)
]

type AudioContextCtor = new () => AudioContext

interface MidiGlobal {
  AudioContext?: AudioContextCtor
  webkitAudioContext?: AudioContextCtor
}

export class AudioSystem {
  private ctx: AudioContext | null = null
  private master: GainNode | null = null
  private noiseBuffer: AudioBuffer | null = null
  private muted = false
  private destroyed = false
  private lastPlay = new Map<SfxName, number>()

  private bgmTimer: ReturnType<typeof setInterval> | null = null
  private bgmNextTime = 0
  private bgmStep = 0
  private bgmPlaying = false

  /** Play a one-shot synthesized sound effect. Safe no-op without WebAudio. */
  play(name: SfxName): void {
    if (this.destroyed || this.muted) return
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    this.resume(ctx)
    const now = ctx.currentTime
    const last = this.lastPlay.get(name)
    const minGap = name === 'shoot_vulcan' || name === 'shoot_laser' ? 0.03 : 0.015
    if (last !== undefined && now - last < minGap) return
    this.lastPlay.set(name, now)
    try {
      this.synth(name, this.master, now + 0.002)
    } catch {
      /* audio failures must never break gameplay */
    }
  }

  /** Starts the looping stage BGM (idempotent: no duplicate loops). */
  startBgm(): void {
    if (this.destroyed) return
    const ctx = this.ensure()
    if (!ctx || !this.master) return
    this.resume(ctx)
    if (this.bgmPlaying) return
    this.bgmPlaying = true
    this.bgmStep = 0
    this.bgmNextTime = ctx.currentTime + 0.06
    this.scheduleBgm()
    this.bgmTimer = setInterval(() => this.scheduleBgm(), 25)
  }

  /** Stops the BGM scheduler (scheduled notes decay naturally). */
  stopBgm(): void {
    if (this.bgmTimer !== null) {
      clearInterval(this.bgmTimer)
      this.bgmTimer = null
    }
    this.bgmPlaying = false
    this.bgmStep = 0
    this.bgmNextTime = 0
  }

  /** Mutes / unmutes all output via the master gain node. */
  setMuted(muted: boolean): void {
    this.muted = muted
    if (!this.ctx || !this.master) return
    try {
      const now = this.ctx.currentTime
      this.master.gain.cancelScheduledValues(now)
      this.master.gain.setValueAtTime(muted ? 0 : MASTER_VOLUME, now)
    } catch {
      /* ignore */
    }
  }

  isMuted(): boolean {
    return this.muted
  }

  /** True while the BGM scheduler is running (used by QA / unit tests). */
  isBgmPlaying(): boolean {
    return this.bgmPlaying
  }

  /** Stops the BGM, closes the context and releases resources. */
  destroy(): void {
    this.stopBgm()
    if (this.ctx) {
      try {
        const p = this.ctx.close()
        if (p && typeof p.catch === 'function') p.catch(() => undefined)
      } catch {
        /* ignore */
      }
    }
    this.ctx = null
    this.master = null
    this.noiseBuffer = null
    this.lastPlay.clear()
    this.destroyed = true
  }

  // -------------------------------------------------------------------------
  // Context / plumbing
  // -------------------------------------------------------------------------

  private ensure(): AudioContext | null {
    if (this.destroyed) return null
    if (this.ctx) return this.ctx
    try {
      const g = globalThis as unknown as MidiGlobal
      const Ctor = g.AudioContext ?? g.webkitAudioContext
      if (!Ctor) return null
      const ctx = new Ctor()
      const master = ctx.createGain()
      master.gain.value = this.muted ? 0 : MASTER_VOLUME
      master.connect(ctx.destination)
      this.ctx = ctx
      this.master = master
      this.noiseBuffer = this.makeNoiseBuffer(ctx)
      return ctx
    } catch {
      this.ctx = null
      this.master = null
      this.noiseBuffer = null
      return null
    }
  }

  private resume(ctx: AudioContext): void {
    try {
      if (ctx.state === 'suspended') {
        const p = ctx.resume()
        if (p && typeof p.catch === 'function') p.catch(() => undefined)
      }
    } catch {
      /* ignore */
    }
  }

  private makeNoiseBuffer(ctx: AudioContext): AudioBuffer | null {
    try {
      const len = Math.max(1, Math.floor(ctx.sampleRate * 1))
      const buf = ctx.createBuffer(1, len, ctx.sampleRate)
      const data = buf.getChannelData(0)
      let s = 0x1a2b3c4d
      for (let i = 0; i < len; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0
        data[i] = (s / 4294967296) * 2 - 1
      }
      return buf
    } catch {
      return null
    }
  }

  private tone(
    dest: AudioNode,
    type: OscillatorType,
    f0: number,
    f1: number,
    t0: number,
    dur: number,
    gain: number,
    attack = 0.004,
  ): void {
    const ctx = this.ctx
    if (!ctx) return
    const osc = ctx.createOscillator()
    const g = ctx.createGain()
    osc.type = type
    osc.frequency.setValueAtTime(Math.max(1, f0), t0)
    if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(1, f1), t0 + dur)
    const a = Math.min(attack, dur * 0.5)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(Math.max(0.0001, gain), t0 + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    osc.connect(g)
    g.connect(dest)
    osc.start(t0)
    osc.stop(t0 + dur + 0.03)
    osc.onended = () => {
      try {
        osc.disconnect()
        g.disconnect()
      } catch {
        /* ignore */
      }
    }
  }

  private noise(
    dest: AudioNode,
    t0: number,
    dur: number,
    gain: number,
    filterType: BiquadFilterType,
    f0: number,
    f1: number,
    q = 1,
    attack = 0.004,
  ): void {
    const ctx = this.ctx
    if (!ctx || !this.noiseBuffer) return
    const src = ctx.createBufferSource()
    src.buffer = this.noiseBuffer
    src.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = filterType
    filter.frequency.setValueAtTime(Math.max(20, f0), t0)
    if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t0 + dur)
    filter.Q.value = q
    const g = ctx.createGain()
    const a = Math.min(attack, dur * 0.5)
    g.gain.setValueAtTime(0.0001, t0)
    g.gain.linearRampToValueAtTime(Math.max(0.0001, gain), t0 + a)
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
    src.connect(filter)
    filter.connect(g)
    g.connect(dest)
    src.start(t0)
    src.stop(t0 + dur + 0.03)
    src.onended = () => {
      try {
        src.disconnect()
        filter.disconnect()
        g.disconnect()
      } catch {
        /* ignore */
      }
    }
  }

  // -------------------------------------------------------------------------
  // Synth recipes
  // -------------------------------------------------------------------------

  private synth(name: SfxName, dest: AudioNode, t: number): void {
    switch (name) {
      case 'shoot_vulcan':
        this.noise(dest, t, 0.055, 0.14, 'bandpass', 2200, 900, 1.2)
        this.tone(dest, 'square', 180, 85, t, 0.055, 0.1)
        break
      case 'shoot_laser':
        this.tone(dest, 'sawtooth', 2400, 700, t, 0.12, 0.09)
        this.tone(dest, 'square', 1400, 500, t, 0.07, 0.04)
        this.noise(dest, t, 0.05, 0.045, 'highpass', 3000, 5000, 1)
        break
      case 'shoot_missile':
        this.noise(dest, t, 0.28, 0.16, 'bandpass', 260, 1700, 1.6, 0.02)
        this.tone(dest, 'sawtooth', 140, 340, t, 0.2, 0.05)
        break
      case 'enemy_shoot':
        this.tone(dest, 'square', 240, 110, t, 0.09, 0.1)
        this.noise(dest, t, 0.04, 0.05, 'lowpass', 700, 300, 1)
        break
      case 'explosion_small':
        this.noise(dest, t, 0.26, 0.28, 'lowpass', 1800, 180, 0.8)
        this.tone(dest, 'sine', 150, 45, t, 0.16, 0.14)
        break
      case 'explosion_big':
        this.noise(dest, t, 0.65, 0.4, 'lowpass', 1200, 70, 0.8)
        this.tone(dest, 'sine', 110, 30, t, 0.6, 0.3)
        this.noise(dest, t, 0.16, 0.18, 'bandpass', 420, 160, 1)
        break
      case 'player_hit':
        this.tone(dest, 'sawtooth', 720, 70, t, 0.48, 0.16)
        this.tone(dest, 'sawtooth', 640, 55, t, 0.48, 0.11)
        this.noise(dest, t, 0.32, 0.16, 'lowpass', 900, 150, 1)
        break
      case 'powerup': {
        const notes = [523.25, 659.25, 783.99, 1046.5]
        notes.forEach((f, i) => {
          const nt = t + i * 0.065
          this.tone(dest, 'triangle', f, f, nt, 0.1, 0.12)
          this.tone(dest, 'square', f * 2, f * 2, nt, 0.06, 0.035)
        })
        break
      }
      case 'bomb':
        this.noise(dest, t, 0.8, 0.38, 'lowpass', 5000, 100, 0.9)
        this.tone(dest, 'sine', 95, 24, t, 0.9, 0.34)
        this.noise(dest, t, 0.12, 0.16, 'highpass', 1800, 3000, 1)
        break
      case 'boss_warn': {
        for (let i = 0; i < 6; i++) {
          const f = i % 2 === 0 ? 440 : 587.33
          const nt = t + i * 0.16
          this.tone(dest, 'sawtooth', f, f, nt, 0.14, 0.11)
          this.tone(dest, 'square', f / 2, f / 2, nt, 0.14, 0.05)
        }
        break
      }
      case 'select':
        this.tone(dest, 'square', 880, 1318.5, t, 0.09, 0.1)
        this.tone(dest, 'triangle', 1318.5, 1760, t + 0.05, 0.07, 0.06)
        break
      case 'stage_clear': {
        const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5]
        notes.forEach((f, i) => {
          const nt = t + i * 0.11
          const dur = i === notes.length - 1 ? 0.38 : 0.11
          this.tone(dest, 'square', f, f, nt, dur, 0.085)
          this.tone(dest, 'triangle', f / 2, f / 2, nt, dur, 0.07)
        })
        const top = 1318.5
        this.tone(dest, 'triangle', top * 1.5, top * 1.5, t + 0.56, 0.14, 0.06)
        this.tone(dest, 'triangle', top * 2, top * 2, t + 0.67, 0.4, 0.06)
        break
      }
    }
  }

  // -------------------------------------------------------------------------
  // BGM sequencer (lookahead scheduling of 16th notes)
  // -------------------------------------------------------------------------

  private scheduleBgm(): void {
    if (this.destroyed || !this.bgmPlaying) return
    const ctx = this.ctx
    const master = this.master
    if (!ctx || !master) return
    const now = ctx.currentTime
    if (this.bgmNextTime < now - 0.4) this.bgmNextTime = now + 0.05
    let guard = 0
    while (this.bgmNextTime < now + 0.12 && guard++ < 12) {
      try {
        this.scheduleStep(master, this.bgmStep, this.bgmNextTime)
      } catch {
        /* ignore */
      }
      this.bgmStep = (this.bgmStep + 1) % BGM_STEP_COUNT
      this.bgmNextTime += BGM_STEP_SECONDS
    }
  }

  private scheduleStep(dest: AudioNode, step: number, t: number): void {
    const bar = Math.floor(step / 16) % 4
    const s = step % 16
    const root = BASS_ROOTS[bar]

    // Driving 16th-note bassline with octave jumps.
    const octave = s % 4 === 2 || s % 8 === 7 ? 12 : 0
    const bassFreq = midiToFreq(root + octave)
    this.tone(dest, 'triangle', bassFreq, bassFreq, t, 0.095, 0.11, 0.005)
    if (s % 2 === 0) {
      this.tone(dest, 'square', bassFreq, bassFreq, t, 0.06, 0.03, 0.003)
    }

    // Arpeggio lead.
    const chord = ARP_CHORDS[bar]
    const arpNote = chord[s % chord.length] + (s === 15 ? 12 : 0)
    const arpFreq = midiToFreq(arpNote)
    this.tone(dest, 'square', arpFreq, arpFreq, t, 0.08, 0.035, 0.004)
    if (s % 2 === 0) {
      this.tone(dest, 'triangle', arpFreq * 2, arpFreq * 2, t, 0.1, 0.022, 0.004)
    }

    // Percussion: kick, snare, hi-hats.
    if (s % 4 === 0) {
      this.tone(dest, 'sine', 130, 42, t, 0.14, 0.13, 0.002)
    }
    if (s === 4 || s === 12) {
      this.noise(dest, t, 0.12, 0.085, 'bandpass', 1900, 1200, 1)
      this.noise(dest, t, 0.05, 0.05, 'highpass', 1200, 1200, 1)
    }
    if (s % 2 === 0) {
      const open = s % 4 === 2
      this.noise(dest, t, open ? 0.045 : 0.025, open ? 0.045 : 0.028, 'highpass', 7000, 9000, 1)
    } else if (s % 4 === 1) {
      this.noise(dest, t, 0.02, 0.02, 'highpass', 8000, 9000, 1)
    }
  }
}

/** Shared AudioSystem singleton used by Title / Game / GameOver scenes. */
export const sharedAudio = new AudioSystem()
