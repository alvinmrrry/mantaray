/**
 * Game over / stage clear screen. OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'

interface GameOverData {
  score?: number
  hiScore?: number
  victory?: boolean
}

export class GameOverScene extends Phaser.Scene {
  constructor() {
    super('GameOver')
  }

  create(data: GameOverData): void {
    const { width, height } = this.scale
    const victory = data.victory === true
    this.add
      .text(width / 2, height / 2 - 140, victory ? 'STAGE CLEAR!' : 'GAME OVER', {
        fontFamily: 'monospace',
        fontSize: '44px',
        color: victory ? '#4ade80' : '#f87171',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
    this.add
      .text(width / 2, height / 2 - 40, `SCORE  ${data.score ?? 0}\nHI-SCORE  ${data.hiScore ?? 0}`, {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#f8fafc',
        align: 'center',
        lineSpacing: 10,
      })
      .setOrigin(0.5)
    this.add
      .text(width / 2, height / 2 + 120, '按 Enter 回到标题', {
        fontFamily: 'monospace',
        fontSize: '18px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)

    this.input.keyboard?.once('keydown-ENTER', () => {
      this.scene.start('Title')
    })
  }
}
