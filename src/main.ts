/**
 * Phaser bootstrap. OWNER: coordinator (frozen).
 */
import Phaser from 'phaser'
import { WORLD_H, WORLD_W } from './sim/constants'
import { BootScene } from './scenes/BootScene'
import { TitleScene } from './scenes/TitleScene'
import { GameScene } from './scenes/GameScene'
import { HudScene } from './scenes/HudScene'
import { GameOverScene } from './scenes/GameOverScene'

new Phaser.Game({
  type: Phaser.AUTO,
  width: WORLD_W,
  height: WORLD_H,
  parent: 'game',
  backgroundColor: '#030816',
  pixelArt: true,
  roundPixels: true,
  input: {
    activePointers: 3,
  },
  scale: {
    mode: Phaser.Scale.FIT,
    autoCenter: Phaser.Scale.CENTER_BOTH,
  },
  scene: [BootScene, TitleScene, GameScene, HudScene, GameOverScene],
})
