/**
 * Visual effects driven by SimEvents: explosions, hit sparks, screen shake,
 * bomb flash, shockwave rings, trails. OWNER: W4 (render-audio).
 *
 * All sprites are pooled and reused (see ../render/pool.ts) so no Phaser
 * objects are created/destroyed during normal play. Effects render with ADD
 * blend above gameplay (depth 60) and below the HUD scene.
 */
import Phaser from 'phaser'
import type { SimEvent } from '../sim/types'
import { ObjectPool } from './pool'

/** Depth of every effect sprite: above gameplay, below the HUD scene. */
export const EFFECT_DEPTH = 60

interface Fx {
  img: Phaser.GameObjects.Image
  pool: ObjectPool<Fx>
  active: boolean
  life: number
  maxLife: number
  vx: number
  vy: number
  drag: number
  gravity: number
  scale0: number
  scale1: number
  alpha0: number
  alpha1: number
  rotSpeed: number
}

interface EmitOpts {
  x: number
  y: number
  life: number
  scale0: number
  scale1: number
  alpha0: number
  alpha1: number
  vx?: number
  vy?: number
  drag?: number
  gravity?: number
  rot?: number
  rotSpeed?: number
  tint?: number
}

const PARTICLE_COLORS = [0xfff3c4, 0xfde047, 0xfb923c, 0xf97316, 0xef4444, 0xfca5a5]
const BOMB_COLORS = [0xffffff, 0x67e8f9, 0x22d3ee, 0x93c5fd, 0xfef08a]
const CELEBRATE_COLORS = [0xfde047, 0x67e8f9, 0xf472b6, 0x86efac, 0xffffff]

export class Effects {
  private readonly scene: Phaser.Scene
  private readonly pools = new Map<string, ObjectPool<Fx>>()
  private readonly images: Phaser.GameObjects.Image[] = []
  private readonly active: Fx[] = []
  private destroyed = false
  private rngState = 0x9e3779b9

  constructor(scene: Phaser.Scene) {
    this.scene = scene
  }

  /** Number of effects currently animating (QA / debug stats). */
  get activeCount(): number {
    return this.active.length
  }

  /** Total pooled effect sprites ever created (should stay bounded). */
  get pooledCount(): number {
    let total = 0
    for (const pool of this.pools.values()) total += pool.created
    return total
  }

  /** Consume the events emitted by the simulation this frame. */
  handle(events: SimEvent[]): void {
    if (this.destroyed) return
    for (const ev of events) {
      switch (ev.type) {
        case 'explosion':
          this.explosion(ev.x, ev.y, ev.scale)
          break
        case 'hit':
          this.hit(ev.x, ev.y)
          break
        case 'playerHit':
          this.playerHit(ev.x, ev.y)
          break
        case 'bomb':
          this.bomb(ev.x, ev.y)
          break
        case 'shake':
          this.shake(ev.intensity)
          break
        case 'bossPhase':
          this.scene.cameras.main.flash(180, 255, 40, 40)
          break
        case 'stageClear':
          this.celebrate()
          break
        case 'bossWarn':
        case 'powerup':
        case 'sfx':
          // bossWarn -> HUD banner, powerup -> HUD toast, sfx -> AudioSystem
          break
      }
    }
  }

  /** Small additive trail puff (used for missiles). */
  spawnTrail(x: number, y: number, tint = 0xffd24d): void {
    if (this.destroyed) return
    this.emit('glow', {
      x,
      y,
      life: 0.22,
      scale0: 0.38,
      scale1: 0.02,
      alpha0: 0.7,
      alpha1: 0,
      vx: 0,
      vy: 35,
      tint,
    })
  }

  update(dt: number): void {
    if (this.destroyed) return
    const step = Math.min(dt, 0.05)
    for (let i = this.active.length - 1; i >= 0; i--) {
      const fx = this.active[i]
      fx.life -= step
      if (fx.life <= 0) {
        fx.active = false
        fx.img.setVisible(false).setActive(false)
        fx.img.clearTint()
        this.active.splice(i, 1)
        fx.pool.release(fx)
        continue
      }
      if (fx.drag > 0) {
        const d = Math.max(0, 1 - fx.drag * step)
        fx.vx *= d
        fx.vy *= d
      }
      fx.vy += fx.gravity * step
      fx.img.x += fx.vx * step
      fx.img.y += fx.vy * step
      fx.img.rotation += fx.rotSpeed * step
      const t = 1 - fx.life / fx.maxLife
      fx.img.setScale(fx.scale0 + (fx.scale1 - fx.scale0) * t)
      fx.img.setAlpha(Math.max(0, fx.alpha0 + (fx.alpha1 - fx.alpha0) * t))
    }
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    for (const img of this.images) {
      if (img.scene) img.destroy()
    }
    this.images.length = 0
    this.active.length = 0
    this.pools.clear()
  }

  // -------------------------------------------------------------------------
  // Event recipes
  // -------------------------------------------------------------------------

  private explosion(x: number, y: number, scale: number): void {
    const s = Math.max(0.35, Math.min(3, scale))
    // fireball flash
    this.emit('explosion', {
      x,
      y,
      life: 0.24 + 0.06 * s,
      scale0: 0.65 * s,
      scale1: 2.0 * s,
      alpha0: 1,
      alpha1: 0,
      rot: (this.rand() - 0.5) * 1.2,
      rotSpeed: (this.rand() - 0.5) * 3,
    })
    // shockwave ring
    this.emit('shockwave', {
      x,
      y,
      life: 0.36 + 0.12 * s,
      scale0: 0.25 * s + 0.15,
      scale1: 1.5 * s + 0.6,
      alpha0: 0.9,
      alpha1: 0,
      tint: 0xffe4b5,
    })
    // particle burst (bigger scale => more particles)
    const count = Math.min(48, Math.round(8 + 11 * s))
    for (let i = 0; i < count; i++) {
      const a = this.rand() * Math.PI * 2
      const speed = (50 + this.rand() * 190) * s
      const size = (0.22 + this.rand() * 0.32) * (0.8 + 0.35 * s)
      this.emit('glow', {
        x: x + Math.cos(a) * 3,
        y: y + Math.sin(a) * 3,
        life: 0.28 + this.rand() * 0.34,
        scale0: size,
        scale1: 0.01,
        alpha0: 1,
        alpha1: 0,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        drag: 2.2,
        tint: this.pick(PARTICLE_COLORS),
      })
    }
    // a few hot square sparks
    const sparks = Math.min(8, Math.round(2 + 2.5 * s))
    for (let i = 0; i < sparks; i++) {
      const a = this.rand() * Math.PI * 2
      const speed = (120 + this.rand() * 220) * s
      this.emit('spark', {
        x,
        y,
        life: 0.16 + this.rand() * 0.12,
        scale0: 0.4,
        scale1: 0.15,
        alpha0: 1,
        alpha1: 0,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        drag: 3,
        tint: 0xfff7cc,
      })
    }
    if (s >= 1.5) {
      this.shake(Math.min(0.02, 0.004 + 0.004 * s))
    }
  }

  private hit(x: number, y: number): void {
    this.emit('spark', {
      x,
      y,
      life: 0.12,
      scale0: 0.55,
      scale1: 1.05,
      alpha0: 0.95,
      alpha1: 0,
      rot: this.rand() * Math.PI,
      tint: 0xffffcc,
    })
    for (let i = 0; i < 3; i++) {
      const a = this.rand() * Math.PI * 2
      const speed = 35 + this.rand() * 80
      this.emit('glow', {
        x,
        y,
        life: 0.12 + this.rand() * 0.1,
        scale0: 0.18 + this.rand() * 0.1,
        scale1: 0.01,
        alpha0: 0.9,
        alpha1: 0,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        drag: 3,
        tint: 0xfff7cc,
      })
    }
  }

  private playerHit(x: number, y: number): void {
    this.explosion(x, y, 2.2)
    // extra cyan/white debris for the player ship
    for (let i = 0; i < 18; i++) {
      const a = this.rand() * Math.PI * 2
      const speed = 90 + this.rand() * 260
      this.emit('glow', {
        x,
        y,
        life: 0.4 + this.rand() * 0.4,
        scale0: 0.3 + this.rand() * 0.3,
        scale1: 0.01,
        alpha0: 1,
        alpha1: 0,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        drag: 1.9,
        tint: this.pick([0xffffff, 0x67e8f9, 0x93c5fd, 0xfde047]),
      })
    }
    this.scene.cameras.main.flash(150, 255, 160, 80)
    this.shake(0.022)
  }

  private bomb(x: number, y: number): void {
    const cam = this.scene.cameras.main
    cam.flash(280, 210, 250, 255)
    // big shockwave rings centered on the player
    this.emit('shockwave', {
      x,
      y,
      life: 0.65,
      scale0: 0.5,
      scale1: 17,
      alpha0: 1,
      alpha1: 0,
      tint: 0x67e8f9,
    })
    this.emit('shockwave', {
      x,
      y,
      life: 0.85,
      scale0: 0.2,
      scale1: 11,
      alpha0: 0.7,
      alpha1: 0,
      tint: 0xffffff,
    })
    for (let i = 0; i < 40; i++) {
      const a = this.rand() * Math.PI * 2
      const speed = 220 + this.rand() * 420
      this.emit('glow', {
        x,
        y,
        life: 0.45 + this.rand() * 0.45,
        scale0: 0.35 + this.rand() * 0.35,
        scale1: 0.01,
        alpha0: 1,
        alpha1: 0,
        vx: Math.cos(a) * speed,
        vy: Math.sin(a) * speed,
        drag: 1.6,
        tint: this.pick(BOMB_COLORS),
      })
    }
    this.shake(0.028)
  }

  private shake(intensity: number): void {
    const raw = Number.isFinite(intensity) ? intensity : 0.01
    const clamped = Math.max(0.002, Math.min(0.05, raw))
    this.scene.cameras.main.shake(120, clamped)
  }

  private celebrate(): void {
    // celebratory bursts across the upper playfield
    for (let k = 0; k < 5; k++) {
      const x = 60 + k * 90 + (this.rand() - 0.5) * 30
      const y = 150 + this.rand() * 260
      for (let i = 0; i < 10; i++) {
        const a = this.rand() * Math.PI * 2
        const speed = 60 + this.rand() * 200
        this.emit('glow', {
          x,
          y,
          life: 0.7 + this.rand() * 0.7,
          scale0: 0.3 + this.rand() * 0.3,
          scale1: 0.01,
          alpha0: 1,
          alpha1: 0,
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed - 60,
          drag: 1.2,
          gravity: 90,
          tint: this.pick(CELEBRATE_COLORS),
        })
      }
      this.emit('spark', {
        x,
        y,
        life: 0.45,
        scale0: 0.5,
        scale1: 1.8,
        alpha0: 0.9,
        alpha1: 0,
        tint: 0xfef08a,
      })
    }
  }

  // -------------------------------------------------------------------------
  // Pooling helpers
  // -------------------------------------------------------------------------

  private emit(texture: string, opts: EmitOpts): Fx {
    let pool = this.pools.get(texture)
    if (!pool) {
      pool = new ObjectPool<Fx>()
      this.pools.set(texture, pool)
    }
    const poolRef = pool
    const fx = poolRef.acquire(() => {
      const img = this.scene.add
        .image(0, 0, texture)
        .setVisible(false)
        .setActive(false)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setDepth(EFFECT_DEPTH)
      this.images.push(img)
      return {
        img,
        pool: poolRef,
        active: false,
        life: 0,
        maxLife: 1,
        vx: 0,
        vy: 0,
        drag: 0,
        gravity: 0,
        scale0: 1,
        scale1: 1,
        alpha0: 1,
        alpha1: 0,
        rotSpeed: 0,
      }
    })
    fx.active = true
    fx.life = opts.life
    fx.maxLife = opts.life
    fx.vx = opts.vx ?? 0
    fx.vy = opts.vy ?? 0
    fx.drag = opts.drag ?? 0
    fx.gravity = opts.gravity ?? 0
    fx.scale0 = opts.scale0
    fx.scale1 = opts.scale1
    fx.alpha0 = opts.alpha0
    fx.alpha1 = opts.alpha1
    fx.rotSpeed = opts.rotSpeed ?? 0
    fx.img
      .setPosition(opts.x, opts.y)
      .setRotation(opts.rot ?? 0)
      .setScale(opts.scale0)
      .setAlpha(opts.alpha0)
      .setVisible(true)
      .setActive(true)
    if (opts.tint === undefined) fx.img.clearTint()
    else fx.img.setTint(opts.tint)
    this.active.push(fx)
    return fx
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0
    return this.rngState / 4294967296
  }

  private pick<T>(items: readonly T[]): T {
    return items[Math.floor(this.rand() * items.length) % items.length]
  }
}
