/**
 * Modern tactical glassmorphic HUD overlay (zero text overlap):
 *  - Row 1: SCORE (left) | compact STAGE pill (center) | HI-SCORE (right)
 *  - Row 2: Lives | Bombs | Weapon + 3-pip bar | Missiles | Pause button (far right)
 *  - Dynamic Boss HP bar with stage-specific Boss codename & SHIELDED entry readout
 *  - Context-aware Stage Clear / Boss Warning banners, powerup toast, pause modal
 */
import Phaser from 'phaser'
import type { GameScene } from './GameScene'
import { sharedAudio } from '../audio/AudioSystem'
import {
  DISPLAY_FONT,
  muteLabel,
  padScore,
  UI_FONT as MONO,
  UI_THEME,
} from '../render/uiHelpers'
import { drawChamferPanel, drawChamferPill } from '../render/uiFrame'
import { SPRITE_DISPLAY_SCALE } from '../render/textureSpec'
import { BOSS_PROFILES } from '../sim/boss'
import { STAGES, TOTAL_STAGES } from '../sim/stages'
import type { StageTheme } from '../sim/types'

type Toggleable = { setVisible(value: boolean): unknown }

const SHORT_STAGE_LABELS: Record<StageTheme, string> = {
  coast: 'COASTAL',
  sea: 'ARMADA',
  storm: 'TEMPEST',
  reef: 'REEF',
  trench: 'TRENCH',
  nest: 'CITADEL',
}

export class HudScene extends Phaser.Scene {
  private scoreText!: Phaser.GameObjects.Text
  private hiText!: Phaser.GameObjects.Text
  private stageText!: Phaser.GameObjects.Text
  private shipsText!: Phaser.GameObjects.Text
  private bombsText!: Phaser.GameObjects.Text
  private weaponText!: Phaser.GameObjects.Text
  private weaponPips!: Phaser.GameObjects.Graphics
  private mslText!: Phaser.GameObjects.Text

  private bossName!: Phaser.GameObjects.Text
  private bossBarBg!: Phaser.GameObjects.Rectangle
  private bossBarFill!: Phaser.GameObjects.Rectangle
  private bossBarTicks!: Phaser.GameObjects.Graphics
  private bossUi: Toggleable[] = []

  private warningBand!: Phaser.GameObjects.Rectangle
  private warningLines!: Phaser.GameObjects.Graphics
  private warningText!: Phaser.GameObjects.Text
  private warningSub!: Phaser.GameObjects.Text
  private warningUi: Toggleable[] = []

  private clearBand!: Phaser.GameObjects.Rectangle
  private clearLines!: Phaser.GameObjects.Graphics
  private clearText!: Phaser.GameObjects.Text
  private clearSub!: Phaser.GameObjects.Text
  private clearUi: Toggleable[] = []

  private pauseDim!: Phaser.GameObjects.Rectangle
  private pauseCard!: Phaser.GameObjects.Graphics
  private pauseHit!: Phaser.GameObjects.Zone
  private pauseText!: Phaser.GameObjects.Text
  private pauseSub!: Phaser.GameObjects.Text
  private pauseHelp!: Phaser.GameObjects.Text
  private pauseUi: Toggleable[] = []

  private bombBtnFrame!: Phaser.GameObjects.Graphics
  private bombBtnIcon!: Phaser.GameObjects.Image
  private bombBtnText!: Phaser.GameObjects.Text
  private bombBtnHit!: Phaser.GameObjects.Zone
  private autoBtnFrame!: Phaser.GameObjects.Graphics
  private autoBtnText!: Phaser.GameObjects.Text
  private autoBtnHit!: Phaser.GameObjects.Zone
  private touchUi: Toggleable[] = []

  private toastText!: Phaser.GameObjects.Text
  private muteText!: Phaser.GameObjects.Text

  constructor() {
    super('Hud')
  }

  create(): void {
    const W = this.scale.width
    const H = this.scale.height

    // Sleek 2-row tactical glass HUD bar (height 64px)
    const hudFrame = this.add.graphics().setDepth(0)
    hudFrame.fillStyle(UI_THEME.bgDeep, 0.78)
    hudFrame.fillRect(0, 0, W, 64)
    hudFrame.lineStyle(1, UI_THEME.accentCyan, 0.36)
    hudFrame.beginPath()
    hudFrame.moveTo(0, 64)
    hudFrame.lineTo(W, 64)
    hudFrame.strokePath()

    // Horizontal subtle row divider
    hudFrame.lineStyle(1, UI_THEME.accentCyan, 0.14)
    hudFrame.beginPath()
    hudFrame.moveTo(10, 30)
    hudFrame.lineTo(W - 10, 30)
    hudFrame.strokePath()

    // Vertical telemetry separators on row 2
    hudFrame.lineStyle(1, UI_THEME.accentCyan, 0.18)
    for (const sx of [72, 138, 294, 412]) {
      hudFrame.beginPath()
      hudFrame.moveTo(sx, 36)
      hudFrame.lineTo(sx, 57)
      hudFrame.strokePath()
    }
    // Corner accent ticks
    hudFrame.fillStyle(UI_THEME.accentCyan, 0.72)
    hudFrame.fillRect(0, 63, 28, 2)
    hudFrame.fillRect(W - 28, 63, 28, 2)

    // Compact stage badge pill centered on Row 1 (never collides with SCORE or HI)
    drawChamferPill(
      hudFrame,
      W / 2,
      15,
      138,
      20,
      5,
      UI_THEME.panelInner,
      0.92,
      UI_THEME.accentCyan,
      0.38,
      1,
    )

    const stroke = (t: Phaser.GameObjects.Text, color: string = UI_THEME.strokeDark, thickness = 3) =>
      t.setStroke(color, thickness)

    // --- Row 1: SCORE | STAGE BADGE | HI ---------------------------------
    this.scoreText = stroke(
      this.add
        .text(10, 7, 'SCORE 0000000', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: UI_THEME.textPrimary,
        })
        .setDepth(2),
    )

    this.stageText = this.add
      .text(W / 2, 15, 'STG 1 · COASTAL', {
        fontFamily: DISPLAY_FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: '#7dd3fc',
        letterSpacing: 1.2,
      })
      .setOrigin(0.5)
      .setDepth(2)

    this.hiText = stroke(
      this.add
        .text(W - 10, 8, 'HI 0000000', {
          fontFamily: MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: UI_THEME.textGold,
        })
        .setOrigin(1, 0)
        .setDepth(2),
    )

    // --- Row 2: LIVES | BOMBS | WEAPON + PIPS | MISSILES | PAUSE ---------
    this.add
      .image(20, 46, 'player')
      .setScale(0.56 * SPRITE_DISPLAY_SCALE)
      .setDepth(2)
    this.shipsText = stroke(
      this.add
        .text(33, 37, '×2', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#e2e8f0',
        })
        .setDepth(2),
    )

    this.add
      .image(88, 46, 'pickup-bomb')
      .setScale(0.7 * SPRITE_DISPLAY_SCALE)
      .setDepth(2)
    this.bombsText = stroke(
      this.add
        .text(101, 37, '×2', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#fed7aa',
        })
        .setDepth(2),
    )

    this.weaponText = stroke(
      this.add
        .text(150, 35, 'VULCAN Lv1', {
          fontFamily: MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fca5a5',
        })
        .setDepth(2),
    )
    this.weaponPips = this.add.graphics().setDepth(2)

    this.mslText = stroke(
      this.add
        .text(306, 37, 'MSL Lv0', {
          fontFamily: MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: UI_THEME.textMuted,
        })
        .setDepth(2),
    )

    // Tappable Pause icon pill (||) cleanly placed on far right of Row 2
    const pauseIcon = this.add.graphics().setDepth(2)
    drawChamferPill(pauseIcon, 444, 46, 36, 22, 5, UI_THEME.panelInner, 0.88, UI_THEME.accentCyan, 0.4, 1)
    pauseIcon.fillStyle(0xe2e8f0, 0.92)
    pauseIcon.fillRect(439, 40, 3, 12)
    pauseIcon.fillRect(446, 40, 3, 12)
    const topPauseHit = this.add
      .zone(444, 46, 48, 30)
      .setInteractive({ useHandCursor: true })
      .setDepth(6)
    topPauseHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        const game = this.scene.get('Game') as GameScene | undefined
        game?.togglePause?.()
      },
    )

    // --- Boss HP bar ------------------------------------------------------
    this.bossName = stroke(
      this.add
        .text(W / 2, 74, 'BOSS · IRON MANTA', {
          fontFamily: DISPLAY_FONT,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#fecdd3',
          letterSpacing: 2,
        })
        .setOrigin(0.5)
        .setDepth(3),
      '#2a0505',
      4,
    )
    this.bossBarBg = this.add
      .rectangle(W / 2, 90, 362, 12, UI_THEME.panelFill, 0.88)
      .setDepth(3)
      .setStrokeStyle(1.5, 0x9f1239, 0.95)
    this.bossBarFill = this.add
      .rectangle(62, 90, 356, 7, 0xef4444, 1)
      .setOrigin(0, 0.5)
      .setDepth(3)
    this.bossBarTicks = this.add.graphics().setDepth(4)
    this.bossBarTicks.lineStyle(1.5, UI_THEME.bgDeep, 0.9)
    for (const frac of [1 / 3, 2 / 3]) {
      const tx = Math.round(62 + 356 * frac)
      this.bossBarTicks.beginPath()
      this.bossBarTicks.moveTo(tx, 86)
      this.bossBarTicks.lineTo(tx, 94)
      this.bossBarTicks.strokePath()
    }
    this.bossUi = [this.bossName, this.bossBarBg, this.bossBarFill, this.bossBarTicks]

    // --- Boss warning banner ---------------------------------------------
    this.warningBand = this.add
      .rectangle(0, 190, W, 92, 0x3b0712, 0.76)
      .setOrigin(0, 0)
      .setDepth(3)
    this.warningLines = this.add.graphics().setDepth(4)
    this.warningLines.lineStyle(1.5, UI_THEME.accentCrimson, 0.88)
    this.warningLines.beginPath()
    this.warningLines.moveTo(0, 190)
    this.warningLines.lineTo(W, 190)
    this.warningLines.moveTo(0, 282)
    this.warningLines.lineTo(W, 282)
    this.warningLines.strokePath()

    this.warningText = stroke(
      this.add
        .text(W / 2, 222, 'WARNING', {
          fontFamily: DISPLAY_FONT,
          fontSize: '40px',
          fontStyle: 'bold',
          color: '#fb7185',
          letterSpacing: 8,
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#2a0505',
      6,
    )
    this.warningSub = stroke(
      this.add
        .text(W / 2, 260, 'BOSS APPROACHING', {
          fontFamily: DISPLAY_FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#fecdd3',
          letterSpacing: 3,
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#2a0505',
      4,
    )
    this.warningUi = [this.warningBand, this.warningLines, this.warningText, this.warningSub]

    // --- Stage clear banner ----------------------------------------------
    this.clearBand = this.add
      .rectangle(0, 196, W, 100, 0x042f2e, 0.76)
      .setOrigin(0, 0)
      .setDepth(3)
    this.clearLines = this.add.graphics().setDepth(4)
    this.clearLines.lineStyle(1.5, UI_THEME.accentTeal, 0.88)
    this.clearLines.beginPath()
    this.clearLines.moveTo(0, 196)
    this.clearLines.lineTo(W, 196)
    this.clearLines.moveTo(0, 296)
    this.clearLines.lineTo(W, 296)
    this.clearLines.strokePath()

    this.clearText = stroke(
      this.add
        .text(W / 2, 228, 'STAGE CLEAR!', {
          fontFamily: DISPLAY_FONT,
          fontSize: '36px',
          fontStyle: 'bold',
          color: '#fde047',
          letterSpacing: 4,
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#451a03',
      6,
    )
    this.clearSub = stroke(
      this.add
        .text(W / 2, 272, '任务完成 · MISSION COMPLETE', {
          fontFamily: DISPLAY_FONT,
          fontSize: '13px',
          fontStyle: 'bold',
          color: '#6ee7b7',
          letterSpacing: 1.5,
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#052e16',
      4,
    )
    this.clearUi = [this.clearBand, this.clearLines, this.clearText, this.clearSub]

    // --- Pause overlay (frosted chamfered modal) -------------------------
    this.pauseDim = this.add
      .rectangle(0, 0, W, H, UI_THEME.bgDeep, 0.64)
      .setOrigin(0, 0)
      .setDepth(20)
    this.pauseCard = this.add.graphics().setDepth(20)
    drawChamferPanel(this.pauseCard, {
      x: W / 2 - 186,
      y: 312,
      w: 372,
      h: 168,
      cut: 14,
      fill: UI_THEME.panelFill,
      fillAlpha: 0.9,
      stroke: UI_THEME.accentAmber,
      strokeAlpha: 0.55,
      accentColor: UI_THEME.accentAmber,
      accentAlpha: 0.75,
    })

    this.pauseText = stroke(
      this.add
        .text(W / 2, 360, 'PAUSED', {
          fontFamily: DISPLAY_FONT,
          fontSize: '40px',
          fontStyle: 'bold',
          color: '#fde047',
          letterSpacing: 6,
        })
        .setOrigin(0.5)
        .setDepth(21),
      '#422006',
      5,
    )
    this.pauseSub = stroke(
      this.add
        .text(W / 2, 412, 'P / ESC 继续 · RESUME', {
          fontFamily: DISPLAY_FONT,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#e2e8f0',
          letterSpacing: 1.5,
        })
        .setOrigin(0.5)
        .setDepth(21),
      UI_THEME.strokeDark,
      4,
    )
    this.pauseHelp = this.add
      .text(W / 2, 446, '方向键/WASD 移动 · Z/J/空格 射击 · X/K 炸弹', {
        fontFamily: DISPLAY_FONT,
        fontSize: '12px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(21)
    this.pauseHit = this.add
      .zone(W / 2, 396, 372, 168)
      .setInteractive({ useHandCursor: true })
      .setDepth(23)
    this.pauseHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        const game = this.scene.get('Game') as GameScene | undefined
        if (game?.isPaused?.()) game.togglePause()
      },
    )
    this.pauseUi = [
      this.pauseDim,
      this.pauseCard,
      this.pauseHit,
      this.pauseText,
      this.pauseSub,
      this.pauseHelp,
    ]

    // --- Smartphone touch action buttons (shown in touch mode) ------------
    this.bombBtnFrame = this.add.graphics().setDepth(12)
    drawChamferPill(
      this.bombBtnFrame,
      54,
      736,
      72,
      56,
      10,
      UI_THEME.panelFill,
      0.84,
      UI_THEME.accentAmber,
      0.7,
      1.5,
    )
    this.bombBtnIcon = this.add
      .image(54, 726, 'pickup-bomb')
      .setScale(1.0 * SPRITE_DISPLAY_SCALE)
      .setDepth(13)
    this.bombBtnText = stroke(
      this.add
        .text(54, 750, 'BOMB', {
          fontFamily: DISPLAY_FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#fed7aa',
          letterSpacing: 1.5,
        })
        .setOrigin(0.5)
        .setDepth(13),
      UI_THEME.strokeDark,
      3,
    )
    this.bombBtnHit = this.add
      .zone(54, 736, 80, 64)
      .setInteractive({ useHandCursor: true })
      .setDepth(14)
    this.bombBtnHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        const game = this.scene.get('Game') as GameScene | undefined
        game?.triggerTouchBomb?.()
      },
    )

    this.autoBtnFrame = this.add.graphics().setDepth(12)
    drawChamferPill(
      this.autoBtnFrame,
      136,
      746,
      70,
      34,
      7,
      UI_THEME.panelFill,
      0.82,
      UI_THEME.accentCyan,
      0.65,
      1.2,
    )
    this.autoBtnText = stroke(
      this.add
        .text(136, 746, 'AUTO ON', {
          fontFamily: DISPLAY_FONT,
          fontSize: '10px',
          fontStyle: 'bold',
          color: UI_THEME.textCyan,
          letterSpacing: 1,
        })
        .setOrigin(0.5)
        .setDepth(13),
      UI_THEME.strokeDark,
      3,
    )
    this.autoBtnHit = this.add
      .zone(136, 746, 76, 44)
      .setInteractive({ useHandCursor: true })
      .setDepth(14)
    this.autoBtnHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        const game = this.scene.get('Game') as GameScene | undefined
        game?.toggleAutoFire?.()
      },
    )

    this.touchUi = [
      this.bombBtnFrame,
      this.bombBtnIcon,
      this.bombBtnText,
      this.bombBtnHit,
      this.autoBtnFrame,
      this.autoBtnText,
      this.autoBtnHit,
    ]

    // --- Powerup / Stage announcement toast -------------------------------
    this.toastText = stroke(
      this.add
        .text(W / 2, 672, '', {
          fontFamily: DISPLAY_FONT,
          fontSize: '18px',
          fontStyle: 'bold',
          color: '#a5f3fc',
          letterSpacing: 2,
        })
        .setOrigin(0.5)
        .setDepth(5),
      '#083344',
      5,
    )

    // Mute state indicator (bottom-right, tappable)
    this.muteText = stroke(
      this.add
        .text(W - 10, H - 8, muteLabel(false), {
          fontFamily: MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: UI_THEME.textMuted,
        })
        .setOrigin(1, 1)
        .setDepth(22),
      UI_THEME.strokeDark,
      3,
    )
    const muteHit = this.add
      .zone(W - 64, H - 16, 128, 34)
      .setInteractive({ useHandCursor: true })
      .setDepth(25)
    muteHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        const next = !sharedAudio.isMuted()
        sharedAudio.setMuted(next)
        if (!next) sharedAudio.play('select')
      },
    )

    for (const el of [
      ...this.bossUi,
      ...this.warningUi,
      ...this.clearUi,
      ...this.pauseUi,
      ...this.touchUi,
    ]) {
      el.setVisible(false)
    }
    this.toastText.setVisible(false)
  }

  update(): void {
    const game = this.scene.get('Game') as GameScene | undefined
    const state = game?.getState?.()
    if (!state || !state.player) return

    const p = state.player
    const stageDef = STAGES[state.stageIndex]
    const theme: StageTheme = stageDef?.theme ?? 'coast'
    const bossProfile = BOSS_PROFILES[theme]

    this.scoreText.setText(`SCORE ${padScore(state.score)}`)
    this.hiText.setText(`HI ${padScore(Math.max(state.hiScore, state.score))}`)
    this.stageText.setText(`STG ${state.stageIndex + 1}/${TOTAL_STAGES} · ${SHORT_STAGE_LABELS[theme]}`)
    this.shipsText.setText(`×${state.lives}`)
    this.bombsText.setText(`×${p.bombs}`)
    this.weaponText.setText(`${p.weapon.toUpperCase()} Lv${p.weaponLevel}`)
    const isLaser = p.weapon === 'laser'
    this.weaponText.setColor(isLaser ? '#93c5fd' : '#fca5a5')

    // 3-pip weapon level bar under weapon text
    this.weaponPips.clear()
    const pipColor = isLaser ? 0x60a5fa : 0xf87171
    for (let i = 0; i < 3; i++) {
      const filled = i < p.weaponLevel
      this.weaponPips.fillStyle(filled ? pipColor : 0x1e293b, filled ? 0.95 : 0.75)
      this.weaponPips.fillRect(150 + i * 32, 54, 26, 3.5)
    }

    this.mslText.setText(`MSL Lv${p.missileLevel}`)
    this.mslText.setColor(p.missileLevel > 0 ? UI_THEME.textGold : UI_THEME.textMuted)

    // --- Mute indicator ---------------------------------------------------
    const muted = sharedAudio.isMuted()
    this.muteText.setText(muteLabel(muted))
    this.muteText.setColor(muted ? '#f59e0b' : UI_THEME.textMuted)
    this.muteText.setAlpha(muted ? 1 : 0.85)

    // --- Pause ------------------------------------------------------------
    const paused = game?.isPaused?.() ?? false
    for (const el of this.pauseUi) el.setVisible(paused)
    if (paused) {
      const t = this.time.now
      this.pauseText.setAlpha(0.78 + 0.22 * Math.sin(t * 0.006))
    }

    // --- Touch action buttons ---------------------------------------------
    const showTouch = (game?.isTouchMode?.() ?? false) && !paused && !state.gameOver
    for (const el of this.touchUi) el.setVisible(showTouch)
    if (showTouch) {
      const hasBomb = p.bombs > 0
      this.bombBtnFrame.setAlpha(hasBomb ? 1 : 0.42)
      this.bombBtnIcon.setAlpha(hasBomb ? 1 : 0.35)
      this.bombBtnText.setColor(hasBomb ? '#fed7aa' : UI_THEME.textMuted)
      const autoOn = game?.isAutoFire?.() ?? true
      this.autoBtnText.setText(autoOn ? 'AUTO ON' : 'AUTO OFF')
      this.autoBtnText.setColor(autoOn ? UI_THEME.textCyan : UI_THEME.textMuted)
      this.autoBtnFrame.setAlpha(autoOn ? 1 : 0.55)
    }

    // --- Boss HP bar ------------------------------------------------------
    const boss = state.boss
    const showBoss = !!boss && boss.alive
    for (const el of this.bossUi) el.setVisible(showBoss)
    if (boss && boss.alive) {
      const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)))
      this.bossBarFill.setScale(ratio, 1)
      const color =
        boss.phase === 0
          ? 0x38bdf8
          : ratio > 0.55
            ? 0x22c55e
            : ratio > 0.25
              ? 0xeab308
              : 0xef4444
      this.bossBarFill.setFillStyle(color, 1)
      const phaseTag = boss.phase === 0 ? 'SHIELDED' : `PHASE ${Math.max(1, Math.min(3, boss.phase))}`
      this.bossName.setText(`BOSS · ${bossProfile.name}  ·  ${phaseTag}`)
    }

    // --- Banners ----------------------------------------------------------
    const banner = game?.getBanner?.() ?? null
    let showWarn = false
    let warnElapsed = 0
    if (banner?.kind === 'bossWarn') {
      showWarn = true
      warnElapsed = banner.elapsed
    } else if (state.phase === 'boss' && boss && boss.alive && boss.age < 1.8) {
      showWarn = true
      warnElapsed = boss.age
    }
    for (const el of this.warningUi) el.setVisible(showWarn)
    if (showWarn) {
      this.warningSub.setText(`${bossProfile.name} · ${bossProfile.subtitle}`)
      const pulse = Math.sin(warnElapsed * 9)
      const blink = Math.abs(pulse)
      this.warningText.setAlpha(0.62 + 0.38 * blink)
      this.warningText.setScale(1 + 0.025 * pulse)
      this.warningBand.setAlpha(0.45 + 0.25 * blink)
    }

    let showClear = false
    let clearElapsed = 0
    let clearedStageIdx = state.stageIndex
    if (banner?.kind === 'stageClear') {
      showClear = true
      clearElapsed = banner.elapsed
      clearedStageIdx = banner.stageIndex
    } else if (state.phase === 'clear') {
      showClear = true
      clearElapsed = 0.4
      clearedStageIdx = TOTAL_STAGES - 1
    }
    for (const el of this.clearUi) el.setVisible(showClear)
    if (showClear) {
      if (state.phase === 'clear' || clearedStageIdx >= TOTAL_STAGES - 1) {
        this.clearText.setText('ALL STAGES CLEAR!')
        this.clearSub.setText('任务完成 · MISSION COMPLETE')
      } else {
        const nextStage = STAGES[clearedStageIdx + 1]
        const nextLabel = nextStage ? nextStage.name.toUpperCase() : `STAGE ${clearedStageIdx + 2}`
        this.clearText.setText(`STAGE ${clearedStageIdx + 1} CLEAR!`)
        this.clearSub.setText(`NEXT: ${nextLabel}  ·  +1 BOMB`)
      }
      this.clearText.setAlpha(0.8 + 0.2 * Math.sin(clearElapsed * 8))
      this.clearText.setScale(1 + 0.018 * Math.sin(clearElapsed * 5))
    }

    // --- Powerup toast ----------------------------------------------------
    const toast = game?.getToast?.() ?? null
    if (toast) {
      this.toastText.setText(toast.text).setVisible(true)
      const prog = Math.max(0, Math.min(1, toast.elapsed / Math.max(0.001, toast.duration)))
      const alpha =
        prog < 0.12 ? prog / 0.12 : prog > 0.75 ? Math.max(0, (1 - prog) / 0.25) : 1
      this.toastText.setAlpha(alpha)
      this.toastText.setScale(0.88 + 0.16 * Math.min(1, prog * 8))
    } else {
      this.toastText.setVisible(false)
    }
  }
}
