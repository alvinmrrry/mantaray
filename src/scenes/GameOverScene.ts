/**
 * Game over / stage clear screen. OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'
import { Background } from '../render/background'
import { sharedAudio } from '../audio/AudioSystem'
import {
  muteLabel,
  padScore,
  rankForScore,
  UI_FONT as MONO,
} from '../render/uiHelpers'

interface GameOverData {
  score?: number
  hiScore?: number
  victory?: boolean
  /** Set by GameScene: score strictly beat the hi-score loaded before the run. */
  newRecord?: boolean
}

export class GameOverScene extends Phaser.Scene {
  private bg!: Background
  private glow!: Phaser.GameObjects.Image
  private titleText!: Phaser.GameObjects.Text
  private promptText!: Phaser.GameObjects.Text
  private promptSub!: Phaser.GameObjects.Text
  private newRecordText: Phaser.GameObjects.Text | null = null
  private muteText!: Phaser.GameObjects.Text
  private victory = false
  private leaving = false

  private readonly onMuteKey = (): void => {
    this.toggleMute()
  }

  constructor() {
    super('GameOver')
  }

  create(data: GameOverData): void {
    this.leaving = false
    this.victory = data.victory === true
    // Critical: reset before any early return so a later lower-score run never
    // animates a destroyed Text object from a previous new-record run.
    this.newRecordText = null
    const victory = this.victory
    const W = this.scale.width
    const H = this.scale.height
    const score = Math.max(0, Math.floor(data.score ?? 0))
    const hiScore = Math.max(score, Math.floor(data.hiScore ?? 0))

    // BGM stops on result screens; Title restarts it after the next Enter.
    sharedAudio.stopBgm()

    this.bg = new Background(this)
    this.add.rectangle(W / 2, H / 2, W, H, 0x020617, victory ? 0.42 : 0.6)

    this.glow = this.add
      .image(W / 2, 168, 'glow')
      .setScale(10, 3.6)
      .setTint(victory ? 0xfde047 : 0xef4444)
      .setAlpha(0.28)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(1)

    // --- Title ------------------------------------------------------------
    this.titleText = this.add
      .text(W / 2, 172, victory ? 'STAGE CLEAR!' : 'GAME OVER', {
        fontFamily: MONO,
        fontSize: victory ? '52px' : '54px',
        fontStyle: 'bold',
        color: victory ? '#fde047' : '#f87171',
      })
      .setOrigin(0.5)
      .setStroke(victory ? '#713f12' : '#450a0a', 6)
      .setShadow(0, 0, victory ? '#fbbf24' : '#ef4444', 16, true, true)
      .setDepth(3)

    this.add
      .text(W / 2, 232, victory ? '任务完成 · MISSION COMPLETE' : '任务失败 · MISSION FAILED', {
        fontFamily: MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: victory ? '#86efac' : '#fca5a5',
      })
      .setOrigin(0.5)
      .setStroke('#05060f', 4)
      .setDepth(3)

    // --- Results panel ----------------------------------------------------
    const panel = this.add.graphics().setDepth(2)
    panel.fillStyle(0x05060f, 0.68)
    panel.fillRoundedRect(W / 2 - 180, 305, 360, 250, 12)
    panel.lineStyle(2, victory ? 0x22c55e : 0xef4444, 0.55)
    panel.strokeRoundedRect(W / 2 - 180, 305, 360, 250, 12)

    const labelStyle = {
      fontFamily: MONO,
      fontSize: '13px',
      fontStyle: 'bold',
      color: '#94a3b8',
    }
    this.add.text(W / 2, 336, 'SCORE', labelStyle).setOrigin(0.5).setDepth(3)
    this.add
      .text(W / 2, 368, padScore(score), {
        fontFamily: MONO,
        fontSize: '36px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5)
      .setStroke('#05060f', 4)
      .setDepth(3)

    this.add.rectangle(W / 2, 400, 280, 1, 0x1e293b, 0.9).setDepth(3)

    this.add.text(W / 2, 418, 'HI-SCORE', labelStyle).setOrigin(0.5).setDepth(3)
    this.add
      .text(W / 2, 446, padScore(hiScore), {
        fontFamily: MONO,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#fde68a',
      })
      .setOrigin(0.5)
      .setStroke('#05060f', 4)
      .setDepth(3)

    const { rank, color } = rankForScore(score)
    this.add
      .text(W / 2, 486, `RANK  ${rank}`, {
        fontFamily: MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color,
      })
      .setOrigin(0.5)
      .setStroke('#05060f', 4)
      .setDepth(3)

    // Prefer GameScene's explicit flag (compares against the pre-run best).
    // Fallback treats data.hiScore as the previous best; a tie is not a record.
    const rawPrevHi = Math.max(0, Math.floor(Number.isFinite(data.hiScore) ? data.hiScore! : 0))
    const newRecord =
      typeof data.newRecord === 'boolean' ? data.newRecord : score > 0 && score > rawPrevHi
    if (newRecord) {
      this.newRecordText = this.add
        .text(W / 2, 520, '★ NEW RECORD ★', {
          fontFamily: MONO,
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#fde047',
        })
        .setOrigin(0.5)
        .setStroke('#713f12', 5)
        .setDepth(3)
    }

    // --- Prompt -----------------------------------------------------------
    this.promptText = this.add
      .text(W / 2, 630, 'PRESS ENTER', {
        fontFamily: MONO,
        fontSize: '24px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5)
      .setStroke('#0e7490', 5)
      .setShadow(0, 0, '#22d3ee', 12, true, true)
      .setDepth(3)

    this.promptSub = this.add
      .text(W / 2, 668, '按 Enter 返回标题', {
        fontFamily: MONO,
        fontSize: '14px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(3)

    this.muteText = this.add
      .text(W / 2, 764, '', {
        fontFamily: MONO,
        fontSize: '13px',
        color: '#64748b',
      })
      .setOrigin(0.5)
      .setDepth(3)
    this.refreshMute()

    const kb = this.input.keyboard
    kb?.once('keydown-ENTER', () => this.backToTitle())
    kb?.on('keydown-M', this.onMuteKey)

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      kb?.off('keydown-M', this.onMuteKey)
      this.bg?.destroy()
      this.newRecordText = null
    })
  }

  update(time: number, _delta: number): void {
    const t = time / 1000
    if (this.bg) this.bg.update(Math.min(16, Math.max(0, _delta)) / 1000)

    this.glow.setAlpha(0.24 + 0.08 * Math.sin(t * 2.4))
    if (this.victory) {
      this.titleText.setScale(1 + 0.012 * Math.sin(t * 3))
    } else {
      this.titleText.setAlpha(0.9 + 0.1 * Math.abs(Math.sin(t * 13)))
    }

    const blink = Math.abs(Math.sin(t * 4))
    this.promptText.setAlpha(0.35 + 0.65 * blink)
    this.promptSub.setAlpha(0.45 + 0.55 * blink)
    if (this.newRecordText) {
      this.newRecordText.setAlpha(0.45 + 0.55 * Math.abs(Math.sin(t * 5)))
      this.newRecordText.setScale(1 + 0.04 * Math.sin(t * 5))
    }
  }

  private refreshMute(): void {
    const muted = sharedAudio.isMuted()
    this.muteText.setText(muteLabel(muted))
    this.muteText.setColor(muted ? '#64748b' : '#22d3ee')
  }

  private toggleMute(): void {
    const next = !sharedAudio.isMuted()
    sharedAudio.setMuted(next)
    this.refreshMute()
    if (!next) sharedAudio.play('select')
  }

  private backToTitle(): void {
    if (this.leaving) return
    this.leaving = true
    // play inside the keydown gesture to re-unlock/resume WebAudio
    sharedAudio.play('select')
    sharedAudio.stopBgm()
    this.scene.start('Title')
  }
}
