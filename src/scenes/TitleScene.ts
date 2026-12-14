/**
 * Title screen. OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'

export class TitleScene extends Phaser.Scene {
  constructor() {
    super('Title')
  }

  create(): void {
    const { width, height } = this.scale
    this.add
      .text(width / 2, height / 2 - 120, 'MANTARAY', {
        fontFamily: 'monospace',
        fontSize: '56px',
        color: '#67e8f9',
        fontStyle: 'bold',
      })
      .setOrigin(0.5)
    this.add
      .text(width / 2, height / 2 - 50, '蝠鲼战机', {
        fontFamily: 'monospace',
        fontSize: '22px',
        color: '#e2e8f0',
      })
      .setOrigin(0.5)
    this.add
      .text(
        width / 2,
        height / 2 + 80,
        '方向键 / WASD 移动\nZ / J / 空格  射击\nX / K  炸弹\nP / Esc 暂停\n\n按 Enter 开始',
        {
          fontFamily: 'monospace',
          fontSize: '18px',
          color: '#94a3b8',
          align: 'center',
          lineSpacing: 8,
        },
      )
      .setOrigin(0.5)

    this.input.keyboard?.once('keydown-ENTER', () => {
      this.scene.start('Game')
    })
  }
}
