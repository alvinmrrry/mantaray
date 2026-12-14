/**
 * HUD overlay: score, hi-score, lives, bombs, weapon, boss HP bar, pause overlay.
 * OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'
import type { GameScene } from './GameScene'

export class HudScene extends Phaser.Scene {
  private scoreText!: Phaser.GameObjects.Text
  private infoText!: Phaser.GameObjects.Text
  private pauseText!: Phaser.GameObjects.Text

  constructor() {
    super('Hud')
  }

  create(): void {
    this.scoreText = this.add.text(12, 10, 'SCORE 0', {
      fontFamily: 'monospace',
      fontSize: '16px',
      color: '#f8fafc',
    })
    this.infoText = this.add.text(12, 34, '', {
      fontFamily: 'monospace',
      fontSize: '14px',
      color: '#94a3b8',
    })
    this.pauseText = this.add
      .text(this.scale.width / 2, this.scale.height / 2, 'PAUSED', {
        fontFamily: 'monospace',
        fontSize: '32px',
        color: '#facc15',
      })
      .setOrigin(0.5)
      .setVisible(false)
  }

  update(): void {
    const game = this.scene.get('Game') as GameScene | undefined
    const state = game?.getState?.()
    if (!state) return
    const p = state.player
    this.scoreText.setText(`SCORE ${state.score}   HI ${state.hiScore}`)
    this.infoText.setText(
      `SHIPS ${state.lives}   BOMBS ${p.bombs}   ${p.weapon.toUpperCase()} Lv${p.weaponLevel}   MSL Lv${p.missileLevel}`,
    )
    this.pauseText.setVisible(game?.isPaused?.() ?? false)
    // TODO(W4): boss HP bar (state.boss), boss warning banner, stage clear banner, powerup feedback
  }
}
