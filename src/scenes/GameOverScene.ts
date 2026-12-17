/**
 * Game over / stage clear screen. OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'
import { Background } from '../render/background'
import { sharedAudio } from '../audio/AudioSystem'
import {
  DISPLAY_FONT,
  muteLabel,
  padScore,
  rankForScore,
  UI_FONT as MONO,
  UI_THEME,
} from '../render/uiHelpers'
import { drawChamferPanel, drawChamferPill } from '../render/uiFrame'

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
  private promptFrame!: Phaser.GameObjects.Graphics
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
    this.add.rectangle(W / 2, H / 2, W, H, UI_THEME.bgDeep, victory ? 0.46 : 0.62).setDepth(0)

    const accent = victory ? UI_THEME.accentEmerald : UI_THEME.accentCrimson
    this.glow = this.add
      .image(W / 2, 162, 'glow')
      .setScale(10, 3.6)
      .setTint(victory ? UI_THEME.accentAmber : UI_THEME.accentCrimson)
      .setAlpha(0.22)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(1)

    // --- Header -----------------------------------------------------------
    this.add
      .text(W / 2, 114, victory ? 'OPERATION DEBRIEF // CLEAR' : 'OPERATION DEBRIEF // LOST', {
        fontFamily: DISPLAY_FONT,
        fontSize: '10px',
        fontStyle: 'bold',
        color: victory ? '#6ee7b7' : '#fda4af',
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setAlpha(0.88)
      .setDepth(3)

    this.titleText = this.add
      .text(W / 2, 164, victory ? 'STAGE CLEAR!' : 'GAME OVER', {
        fontFamily: DISPLAY_FONT,
        fontSize: victory ? '44px' : '46px',
        fontStyle: 'bold',
        color: victory ? '#fde047' : '#fb7185',
        letterSpacing: 4,
      })
      .setOrigin(0.5)
      .setStroke(victory ? '#422006' : '#3b0712', 6)
      .setShadow(0, 4, '#020617', 0, false, true)
      .setDepth(3)

    const subRules = this.add.graphics().setDepth(3)
    subRules.lineStyle(1, accent, 0.45)
    subRules.beginPath()
    subRules.moveTo(W / 2 - 178, 218)
    subRules.lineTo(W / 2 - 122, 218)
    subRules.moveTo(W / 2 + 122, 218)
    subRules.lineTo(W / 2 + 178, 218)
    subRules.strokePath()

    this.add
      .text(W / 2, 218, victory ? '任务完成 · MISSION COMPLETE' : '任务失败 · MISSION FAILED', {
        fontFamily: DISPLAY_FONT,
        fontSize: '14px',
        fontStyle: 'bold',
        color: victory ? '#86efac' : '#fecdd3',
        letterSpacing: 1.5,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 4)
      .setDepth(3)

    // --- Chamfered Debrief Panel -----------------------------------------
    const cardW = 364
    const cardH = 264
    const cardX = W / 2 - cardW / 2
    const cardY = 290
    const panel = this.add.graphics().setDepth(2)
    drawChamferPanel(panel, {
      x: cardX,
      y: cardY,
      w: cardW,
      h: cardH,
      cut: 14,
      fill: UI_THEME.panelFill,
      fillAlpha: 0.82,
      stroke: accent,
      strokeAlpha: 0.48,
      accentColor: accent,
      accentAlpha: 0.72,
    })

    const labelStyle: Phaser.Types.GameObjects.Text.TextStyle = {
      fontFamily: DISPLAY_FONT,
      fontSize: '11px',
      fontStyle: 'bold',
      color: '#94a3b8',
      letterSpacing: 3,
    }
    this.add.text(W / 2, cardY + 30, 'SCORE', labelStyle).setOrigin(0.5).setDepth(3)
    this.add
      .text(W / 2, cardY + 66, padScore(score), {
        fontFamily: MONO,
        fontSize: '36px',
        fontStyle: 'bold',
        color: UI_THEME.textPrimary,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 4)
      .setDepth(3)

    panel.lineStyle(1, accent, 0.2)
    panel.beginPath()
    panel.moveTo(cardX + 34, cardY + 102)
    panel.lineTo(cardX + cardW - 34, cardY + 102)
    panel.strokePath()

    this.add.text(W / 2, cardY + 124, 'HI-SCORE', labelStyle).setOrigin(0.5).setDepth(3)
    this.add
      .text(W / 2, cardY + 154, padScore(hiScore), {
        fontFamily: MONO,
        fontSize: '24px',
        fontStyle: 'bold',
        color: UI_THEME.textGold,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 4)
      .setDepth(3)

    const { rank, color } = rankForScore(score)
    const rankColorNum = Number.parseInt(color.slice(1), 16)
    drawChamferPill(
      panel,
      W / 2,
      cardY + 198,
      138,
      30,
      7,
      UI_THEME.panelInner,
      0.92,
      rankColorNum,
      0.55,
      1.2,
    )
    this.add
      .text(W / 2, cardY + 198, `RANK  ${rank}`, {
        fontFamily: DISPLAY_FONT,
        fontSize: '15px',
        fontStyle: 'bold',
        color,
        letterSpacing: 2,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 3)
      .setDepth(3)

    // Prefer GameScene's explicit flag (compares against the pre-run best).
    // Fallback treats data.hiScore as the previous best; a tie is not a record.
    const rawPrevHi = Math.max(0, Math.floor(Number.isFinite(data.hiScore) ? data.hiScore! : 0))
    const newRecord =
      typeof data.newRecord === 'boolean' ? data.newRecord : score > 0 && score > rawPrevHi
    if (newRecord) {
      this.newRecordText = this.add
        .text(W / 2, cardY + 236, '★ NEW RECORD ★', {
          fontFamily: DISPLAY_FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#fde047',
          letterSpacing: 2,
        })
        .setOrigin(0.5)
        .setStroke('#422006', 4)
        .setDepth(3)
    }

    // --- Prompt CTA -------------------------------------------------------
    this.promptFrame = this.add.graphics().setDepth(2)
    drawChamferPill(
      this.promptFrame,
      W / 2,
      628,
      244,
      42,
      10,
      0x082f49,
      0.66,
      UI_THEME.accentCyan,
      0.75,
      1.5,
    )

    this.promptText = this.add
      .text(W / 2, 628, 'PRESS ENTER', {
        fontFamily: DISPLAY_FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: UI_THEME.textPrimary,
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 4)
      .setDepth(3)

    this.promptSub = this.add
      .text(W / 2, 668, '点击屏幕或按 Enter 返回标题', {
        fontFamily: DISPLAY_FONT,
        fontSize: '13px',
        color: '#cbd5e1',
        letterSpacing: 1,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 3)
      .setDepth(3)

    this.muteText = this.add
      .text(W / 2, 764, '', {
        fontFamily: MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: UI_THEME.textMuted,
      })
      .setOrigin(0.5)
      .setDepth(3)
    this.refreshMute()

    // Touch & pointer support: tap mute to toggle, tap elsewhere to return to Title.
    const muteHit = this.add
      .zone(W / 2, 764, 176, 36)
      .setInteractive({ useHandCursor: true })
      .setDepth(6)
    muteHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        this.toggleMute()
      },
    )

    const backHit = this.add
      .zone(W / 2, 628, 256, 52)
      .setInteractive({ useHandCursor: true })
      .setDepth(5)
    backHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        this.backToTitle()
      },
    )

    const onScenePointerDown = (pointer: Phaser.Input.Pointer): void => {
      if (pointer.y >= 742 && Math.abs(pointer.x - W / 2) <= 92) return
      this.backToTitle()
    }
    this.input.on('pointerdown', onScenePointerDown)

    const kb = this.input.keyboard
    kb?.once('keydown-ENTER', () => this.backToTitle())
    kb?.on('keydown-M', this.onMuteKey)

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown', onScenePointerDown)
      kb?.off('keydown-M', this.onMuteKey)
      this.bg?.destroy()
      this.newRecordText = null
    })
  }

  update(time: number, _delta: number): void {
    const t = time / 1000
    if (this.bg) this.bg.update(Math.min(16, Math.max(0, _delta)) / 1000)

    this.glow.setAlpha(0.18 + 0.06 * Math.sin(t * 2.2))
    if (this.victory) {
      this.titleText.setScale(1 + 0.01 * Math.sin(t * 3))
    } else {
      this.titleText.setAlpha(0.92 + 0.08 * Math.abs(Math.sin(t * 10)))
    }

    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2)
    this.promptFrame.setAlpha(0.65 + 0.35 * pulse)
    this.promptText.setAlpha(0.75 + 0.25 * pulse)
    this.promptSub.setAlpha(0.55 + 0.35 * pulse)
    if (this.newRecordText) {
      this.newRecordText.setAlpha(0.55 + 0.45 * Math.abs(Math.sin(t * 5)))
      this.newRecordText.setScale(1 + 0.03 * Math.sin(t * 5))
    }
  }

  private refreshMute(): void {
    const muted = sharedAudio.isMuted()
    this.muteText.setText(muteLabel(muted))
    this.muteText.setColor(muted ? UI_THEME.textMuted : UI_THEME.textCyan)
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
