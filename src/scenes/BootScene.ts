/**
 * Generates procedural textures then opens the title screen. OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'
import { buildTextures } from '../render/textures'
import { sharedAudio } from '../audio/AudioSystem'

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot')
  }

  create(): void {
    buildTextures(this)
    // DEV-only handle used by scripts/browser-smoke.mjs for local QA. The
    // `import.meta.env.DEV` guard is statically false in production builds.
    if (import.meta.env.DEV) {
      ;(globalThis as unknown as Record<string, unknown>).__mantaray = {
        game: this.game,
        audio: sharedAudio,
      }
    }
    this.scene.start('Title')
  }
}
