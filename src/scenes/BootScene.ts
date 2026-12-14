/**
 * Generates procedural textures then opens the title screen. OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'
import { buildTextures } from '../render/textures'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot')
  }

  create(): void {
    buildTextures(this)
    this.scene.start('Title')
  }
}
