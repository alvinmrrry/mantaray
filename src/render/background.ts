/**
 * Multi-theme HD parallax battlefield background with live atmospheric weather FX.
 *
 * Each of the 6 stages renders its own bespoke 3-layer environment (base ocean/deck,
 * mid-ground islands/fleet/reefs/fissures/citadel, top clouds/mist) plus live
 * theme-specific atmospheric effects (storm rain & lightning, reef bioluminescent
 * spores, trench volcanic embers, citadel speed streaks).
 */
import Phaser from 'phaser'
import { WORLD_H, WORLD_W } from '../sim/constants'
import type { StageTheme } from '../sim/types'
import { BG_THEME_TEXTURES } from './textureSpec'

interface Layer {
  role: 'base' | 'mid' | 'top'
  sprite: Phaser.GameObjects.TileSprite
  speed: number
}

interface AmbientMote {
  x: number
  y: number
  vx: number
  vy: number
  len: number
  size: number
  alpha: number
  phase: number
}

/** Scroll speeds in px/s (layered: water < mid < top). */
export const BACKGROUND_SPEEDS = {
  water: 70,
  islands: 108,
  clouds: 158,
} as const

const THEME_SPEED_MUL: Record<StageTheme, { base: number; mid: number; top: number }> = {
  coast: { base: 1.0, mid: 1.0, top: 1.0 },
  sea: { base: 1.08, mid: 1.05, top: 1.1 },
  storm: { base: 1.25, mid: 1.15, top: 1.55 },
  reef: { base: 0.92, mid: 0.96, top: 0.9 },
  trench: { base: 0.85, mid: 1.0, top: 1.1 },
  nest: { base: 1.15, mid: 1.25, top: 1.45 },
}

export class Background {
  private readonly scene: Phaser.Scene
  private layers: Layer[] = []
  private weatherGfx: Phaser.GameObjects.Graphics
  private flashOverlay: Phaser.GameObjects.Rectangle
  private theme: StageTheme = 'coast'
  private time = 0
  private lightningTimer = 3.5
  private lightningAlpha = 0
  private motes: AmbientMote[] = []
  private rngState = 0x51a7beef
  private destroyed = false

  constructor(scene: Phaser.Scene, initialTheme: StageTheme = 'coast') {
    this.scene = scene
    const keys = BG_THEME_TEXTURES[initialTheme]

    const addLayer = (
      role: 'base' | 'mid' | 'top',
      key: string,
      scroll: number,
      depth: number,
      alpha: number,
    ): void => {
      if (!scene.textures.exists(key)) return
      const sprite = scene.add
        .tileSprite(0, 0, WORLD_W, WORLD_H, key)
        .setOrigin(0, 0)
        .setScrollFactor(0)
        .setDepth(depth)
        .setAlpha(alpha)
      this.layers.push({ role, sprite, speed: scroll })
    }

    // Keep all layers behind gameplay (depth < 0).
    addLayer('base', keys.base, BACKGROUND_SPEEDS.water, -100, 1)
    addLayer('mid', keys.mid, BACKGROUND_SPEEDS.islands, -90, 1)
    addLayer('top', keys.top, BACKGROUND_SPEEDS.clouds, -80, 0.92)

    // Atmospheric weather overlay (rain/spores/embers/streaks), rendered softly above clouds
    this.weatherGfx = scene.add.graphics().setDepth(-70)
    this.flashOverlay = scene.add
      .rectangle(WORLD_W / 2, WORLD_H / 2, WORLD_W, WORLD_H, 0xe0f2fe, 0)
      .setDepth(-75)

    this.setTheme(initialTheme, false)
  }

  /** Switches all 3 parallax layers and live weather FX to the given stage theme. */
  setTheme(theme: StageTheme, transitionFlash = true): void {
    if (this.destroyed) return
    const changed = this.theme !== theme
    this.theme = theme
    const keys = BG_THEME_TEXTURES[theme]
    const mul = THEME_SPEED_MUL[theme]

    for (const layer of this.layers) {
      const targetKey = keys[layer.role]
      if (this.scene.textures.exists(targetKey) && layer.sprite.texture.key !== targetKey) {
        layer.sprite.setTexture(targetKey)
      }
      layer.sprite.clearTint()
      if (layer.role === 'base') layer.speed = BACKGROUND_SPEEDS.water * mul.base
      else if (layer.role === 'mid') layer.speed = BACKGROUND_SPEEDS.islands * mul.mid
      else layer.speed = BACKGROUND_SPEEDS.clouds * mul.top
    }

    if (changed && transitionFlash) {
      // Smooth brief atmospheric cloud-bank flash when crossing into a new biome
      this.lightningAlpha = Math.max(this.lightningAlpha, 0.35)
    }

    this.seedWeatherMotes(theme)
  }

  /** Advance scrolling and live atmospheric weather particles by dt seconds. */
  update(dt: number): void {
    if (this.destroyed) return
    const step = Math.min(dt, 0.05)
    this.time += step

    for (const layer of this.layers) {
      layer.sprite.tilePositionY -= layer.speed * step
    }

    // Subtle transition / lightning flash decay
    if (this.theme === 'storm') {
      this.lightningTimer -= step
      if (this.lightningTimer <= 0) {
        this.lightningTimer = 2.6 + this.rand() * 3.8
        this.lightningAlpha = 0.42
      }
    }
    if (this.lightningAlpha > 0) {
      this.lightningAlpha = Math.max(0, this.lightningAlpha - step * 1.4)
      this.flashOverlay.setAlpha(this.lightningAlpha)
    } else if (this.flashOverlay.alpha > 0) {
      this.flashOverlay.setAlpha(0)
    }

    this.updateWeather(step)
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    for (const layer of this.layers) {
      if (layer.sprite.scene) layer.sprite.destroy()
    }
    if (this.weatherGfx.scene) this.weatherGfx.destroy()
    if (this.flashOverlay.scene) this.flashOverlay.destroy()
    this.layers = []
    this.motes = []
  }

  private seedWeatherMotes(theme: StageTheme): void {
    this.motes = []
    this.weatherGfx.clear()
    let count = 0
    if (theme === 'storm') count = 48
    else if (theme === 'reef') count = 28
    else if (theme === 'trench') count = 34
    else if (theme === 'nest') count = 26
    else if (theme === 'sea') count = 18
    else count = 14

    for (let i = 0; i < count; i++) {
      this.motes.push(this.makeMote(theme, true))
    }
  }

  private makeMote(theme: StageTheme, randomY: boolean): AmbientMote {
    const x = this.rand() * WORLD_W
    const y = randomY ? this.rand() * WORLD_H : -20
    if (theme === 'storm') {
      return {
        x,
        y,
        vx: -115 - this.rand() * 55,
        vy: 560 + this.rand() * 220,
        len: 14 + this.rand() * 14,
        size: 1.1,
        alpha: 0.18 + this.rand() * 0.24,
        phase: this.rand() * Math.PI * 2,
      }
    }
    if (theme === 'reef') {
      return {
        x,
        y,
        vx: (this.rand() - 0.5) * 18,
        vy: 42 + this.rand() * 55,
        len: 0,
        size: 1.6 + this.rand() * 2.4,
        alpha: 0.24 + this.rand() * 0.34,
        phase: this.rand() * Math.PI * 2,
      }
    }
    if (theme === 'trench') {
      return {
        x,
        y: randomY ? this.rand() * WORLD_H : WORLD_H + 10,
        vx: (this.rand() - 0.5) * 28,
        vy: -55 - this.rand() * 75,
        len: 0,
        size: 1.4 + this.rand() * 2.1,
        alpha: 0.32 + this.rand() * 0.45,
        phase: this.rand() * Math.PI * 2,
      }
    }
    if (theme === 'nest') {
      return {
        x,
        y,
        vx: 0,
        vy: 380 + this.rand() * 260,
        len: 18 + this.rand() * 26,
        size: 1.2,
        alpha: 0.14 + this.rand() * 0.2,
        phase: this.rand() * Math.PI * 2,
      }
    }
    // Coast / Sea subtle atmospheric air-speed motes
    return {
      x,
      y,
      vx: 0,
      vy: 220 + this.rand() * 140,
      len: 10 + this.rand() * 14,
      size: 1.0,
      alpha: 0.08 + this.rand() * 0.12,
      phase: this.rand() * Math.PI * 2,
    }
  }

  private updateWeather(dt: number): void {
    const g = this.weatherGfx
    g.clear()
    if (this.motes.length === 0) return

    for (const m of this.motes) {
      m.x += m.vx * dt
      m.y += m.vy * dt
      if (this.theme === 'reef') {
        m.x += Math.sin(this.time * 2.2 + m.phase) * 14 * dt
      }

      if (m.y > WORLD_H + 30) {
        m.y = -24
        m.x = this.rand() * WORLD_W
      } else if (m.y < -30) {
        m.y = WORLD_H + 24
        m.x = this.rand() * WORLD_W
      }
      if (m.x < -30) m.x = WORLD_W + 24
      else if (m.x > WORLD_W + 30) m.x = -24

      if (this.theme === 'storm') {
        g.lineStyle(m.size, 0xcbd5e1, m.alpha)
        g.beginPath()
        g.moveTo(m.x, m.y)
        g.lineTo(m.x - m.len * 0.22, m.y + m.len)
        g.strokePath()
      } else if (this.theme === 'reef') {
        const pulse = 0.65 + 0.35 * Math.sin(this.time * 3.5 + m.phase)
        g.fillStyle(0x5eead4, m.alpha * pulse)
        g.fillCircle(m.x, m.y, m.size)
      } else if (this.theme === 'trench') {
        const pulse = 0.6 + 0.4 * Math.sin(this.time * 6 + m.phase)
        g.fillStyle(m.phase > Math.PI ? 0xfb923c : 0xfef08a, m.alpha * pulse)
        g.fillCircle(m.x, m.y, m.size)
      } else if (this.theme === 'nest') {
        g.lineStyle(m.size, m.phase > Math.PI ? 0xfb7185 : 0x38bdf8, m.alpha)
        g.beginPath()
        g.moveTo(m.x, m.y)
        g.lineTo(m.x, m.y + m.len)
        g.strokePath()
      } else {
        g.lineStyle(m.size, 0xe0f2fe, m.alpha)
        g.beginPath()
        g.moveTo(m.x, m.y)
        g.lineTo(m.x, m.y + m.len)
        g.strokePath()
      }
    }
  }

  private rand(): number {
    this.rngState = (Math.imul(this.rngState, 1664525) + 1013904223) >>> 0
    return this.rngState / 4294967296
  }
}
