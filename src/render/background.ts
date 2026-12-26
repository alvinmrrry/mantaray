/**
 * Scrolling parallax battlefield background. OWNER: W4 (render-audio).
 *
 * Three vertically-tiled layers scroll downward (the player flies "up" the
 * coast): deep ocean (slow), islands/coast (mid), clouds (fast, semi-transparent).
 * Layout is baked deterministically into textures in BootScene — nothing here
 * uses Math.random, so there is no per-frame flicker.
 */
import Phaser from 'phaser'
import { WORLD_H, WORLD_W } from '../sim/constants'
import type { StageTheme } from '../sim/types'
import { THEME_BG_TINTS } from './textureSpec'

interface Layer {
  sprite: Phaser.GameObjects.TileSprite
  speed: number
}

/** Scroll speeds in px/s (layered: water < islands < clouds). */
export const BACKGROUND_SPEEDS = {
  water: 70,
  islands: 105,
  clouds: 150,
} as const

export class Background {
  private layers: Layer[] = []
  private destroyed = false

  constructor(scene: Phaser.Scene) {
    const addLayer = (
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
      this.layers.push({ sprite, speed: scroll })
    }

    // Keep all layers behind gameplay (depth < 0).
    addLayer('bg-water', BACKGROUND_SPEEDS.water, -100, 1)
    addLayer('bg-mid', BACKGROUND_SPEEDS.islands, -90, 1)
    addLayer('bg-clouds', BACKGROUND_SPEEDS.clouds, -80, 1)
  }

  /** Applies the stage-theme background palette (tints every layer). */
  setTheme(theme: StageTheme): void {
    if (this.destroyed) return
    const tint = THEME_BG_TINTS[theme]
    for (const layer of this.layers) {
      if (tint === undefined) layer.sprite.clearTint()
      else layer.sprite.setTint(tint)
    }
  }

  /** Advance scrolling by dt seconds. */
  update(dt: number): void {
    if (this.destroyed) return
    for (const layer of this.layers) {
      // Decreasing tilePositionY moves the texture content downward on screen.
      layer.sprite.tilePositionY -= layer.speed * dt
    }
  }

  destroy(): void {
    if (this.destroyed) return
    this.destroyed = true
    for (const layer of this.layers) {
      if (layer.sprite.scene) layer.sprite.destroy()
    }
    this.layers = []
  }
}
