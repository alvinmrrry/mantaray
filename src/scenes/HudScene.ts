/**
 * HUD overlay: score, hi-score, lives, bombs, weapon, missile level, boss HP
 * bar, boss warning / stage clear banners, powerup toast, pause overlay.
 * OWNER: W4 (render-audio).
 */
import Phaser from 'phaser'
import type { GameScene } from './GameScene'
import { sharedAudio } from '../audio/AudioSystem'
import { muteLabel, padScore, UI_FONT as MONO } from '../render/uiHelpers'

type Toggleable = { setVisible(value: boolean): unknown }

export class HudScene extends Phaser.Scene {
  private scoreText!: Phaser.GameObjects.Text
  private hiText!: Phaser.GameObjects.Text
  private shipsText!: Phaser.GameObjects.Text
  private bombsText!: Phaser.GameObjects.Text
  private weaponText!: Phaser.GameObjects.Text
  private mslText!: Phaser.GameObjects.Text

  private bossName!: Phaser.GameObjects.Text
  private bossBarBg!: Phaser.GameObjects.Rectangle
  private bossBarFill!: Phaser.GameObjects.Rectangle
  private bossUi: Toggleable[] = []

  private warningBand!: Phaser.GameObjects.Rectangle
  private warningText!: Phaser.GameObjects.Text
  private warningSub!: Phaser.GameObjects.Text
  private warningUi: Toggleable[] = []

  private clearBand!: Phaser.GameObjects.Rectangle
  private clearText!: Phaser.GameObjects.Text
  private clearSub!: Phaser.GameObjects.Text
  private clearUi: Toggleable[] = []

  private pauseDim!: Phaser.GameObjects.Rectangle
  private pauseText!: Phaser.GameObjects.Text
  private pauseSub!: Phaser.GameObjects.Text
  private pauseHelp!: Phaser.GameObjects.Text
  private pauseUi: Toggleable[] = []

  private toastText!: Phaser.GameObjects.Text
  private muteText!: Phaser.GameObjects.Text

  constructor() {
    super('Hud')
  }

  create(): void {
    const W = this.scale.width
    const H = this.scale.height

    // top bar backing for readability over gameplay
    this.add.rectangle(0, 0, W, 62, 0x05060f, 0.42).setOrigin(0, 0).setDepth(0)
    this.add.rectangle(0, 62, W, 2, 0x22d3ee, 0.22).setOrigin(0, 0).setDepth(0)

    const stroke = (t: Phaser.GameObjects.Text, color = '#05060f', thickness = 4) =>
      t.setStroke(color, thickness)

    this.scoreText = stroke(
      this.add
        .text(12, 7, 'SCORE 0000000', {
          fontFamily: MONO,
          fontSize: '17px',
          fontStyle: 'bold',
          color: '#f8fafc',
        })
        .setDepth(2),
    )
    this.hiText = stroke(
      this.add
        .text(W - 12, 8, 'HI 0000000', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#fde68a',
        })
        .setOrigin(1, 0)
        .setDepth(2),
    )

    this.add.image(20, 38, 'player').setScale(0.55).setDepth(2)
    this.shipsText = stroke(
      this.add
        .text(33, 30, '×2', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#e2e8f0',
        })
        .setDepth(2),
      '#05060f',
      3,
    )
    this.add.image(92, 38, 'pickup-bomb').setScale(0.65).setDepth(2)
    this.bombsText = stroke(
      this.add
        .text(105, 30, '×2', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#fed7aa',
        })
        .setDepth(2),
      '#05060f',
      3,
    )
    this.weaponText = stroke(
      this.add
        .text(162, 30, 'VULCAN Lv1', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#fca5a5',
        })
        .setDepth(2),
    )
    this.mslText = stroke(
      this.add
        .text(W - 12, 30, 'MSL Lv0', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#64748b',
        })
        .setOrigin(1, 0)
        .setDepth(2),
    )

    // --- Boss HP bar ------------------------------------------------------
    this.bossName = stroke(
      this.add
        .text(W / 2, 74, 'BOSS · IRON MANTA', {
          fontFamily: MONO,
          fontSize: '14px',
          fontStyle: 'bold',
          color: '#fecaca',
        })
        .setOrigin(0.5)
        .setDepth(3),
      '#2a0505',
      4,
    )
    this.bossBarBg = this.add
      .rectangle(W / 2, 94, 360, 14, 0x0b1120, 0.82)
      .setDepth(3)
      .setStrokeStyle(2, 0x7f1d1d, 0.95)
    this.bossBarFill = this.add
      .rectangle(62, 94, 356, 8, 0xef4444, 1)
      .setOrigin(0, 0.5)
      .setDepth(3)
    this.bossUi = [this.bossName, this.bossBarBg, this.bossBarFill]

    // --- Boss warning banner ---------------------------------------------
    this.warningBand = this.add
      .rectangle(0, 190, W, 86, 0x450a0a, 0.55)
      .setOrigin(0, 0)
      .setDepth(3)
    this.warningText = stroke(
      this.add
        .text(W / 2, 216, 'WARNING', {
          fontFamily: MONO,
          fontSize: '44px',
          fontStyle: 'bold',
          color: '#ff3b3b',
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#2a0505',
      8,
    )
    this.warningSub = stroke(
      this.add
        .text(W / 2, 254, 'BOSS APPROACHING', {
          fontFamily: MONO,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#fca5a5',
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#2a0505',
      4,
    )
    this.warningUi = [this.warningBand, this.warningText, this.warningSub]

    // --- Stage clear banner ----------------------------------------------
    this.clearBand = this.add
      .rectangle(0, 198, W, 98, 0x052e2b, 0.55)
      .setOrigin(0, 0)
      .setDepth(3)
    this.clearText = stroke(
      this.add
        .text(W / 2, 226, 'STAGE CLEAR!', {
          fontFamily: MONO,
          fontSize: '42px',
          fontStyle: 'bold',
          color: '#fde047',
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#451a03',
      8,
    )
    this.clearSub = stroke(
      this.add
        .text(W / 2, 272, '任务完成 · MISSION COMPLETE', {
          fontFamily: MONO,
          fontSize: '15px',
          fontStyle: 'bold',
          color: '#86efac',
        })
        .setOrigin(0.5)
        .setDepth(4),
      '#052e16',
      4,
    )
    this.clearUi = [this.clearBand, this.clearText, this.clearSub]

    // --- Pause overlay ----------------------------------------------------
    this.pauseDim = this.add
      .rectangle(0, 0, W, H, 0x020617, 0.56)
      .setOrigin(0, 0)
      .setDepth(20)
    this.pauseText = stroke(
      this.add
        .text(W / 2, 360, 'PAUSED', {
          fontFamily: MONO,
          fontSize: '46px',
          fontStyle: 'bold',
          color: '#facc15',
        })
        .setOrigin(0.5)
        .setDepth(21),
      '#422006',
      6,
    )
    this.pauseSub = stroke(
      this.add
        .text(W / 2, 414, 'P / ESC 继续 · RESUME', {
          fontFamily: MONO,
          fontSize: '16px',
          fontStyle: 'bold',
          color: '#e2e8f0',
        })
        .setOrigin(0.5)
        .setDepth(21),
      '#05060f',
      4,
    )
    this.pauseHelp = this.add
      .text(W / 2, 448, '方向键/WASD 移动 · Z/J/空格 射击 · X/K 炸弹', {
        fontFamily: MONO,
        fontSize: '13px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(21)
    this.pauseUi = [this.pauseDim, this.pauseText, this.pauseSub, this.pauseHelp]

    // --- Powerup toast ----------------------------------------------------
    this.toastText = stroke(
      this.add
        .text(W / 2, 672, '', {
          fontFamily: MONO,
          fontSize: '20px',
          fontStyle: 'bold',
          color: '#a5f3fc',
        })
        .setOrigin(0.5)
        .setDepth(5),
      '#083344',
      5,
    )

    // Mute state indicator (bottom-right, also stays readable above the pause dim).
    this.muteText = stroke(
      this.add
        .text(W - 10, H - 8, muteLabel(false), {
          fontFamily: MONO,
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#64748b',
        })
        .setOrigin(1, 1)
        .setDepth(22),
      '#05060f',
      3,
    )

    // initial visibility
    for (const el of [...this.bossUi, ...this.warningUi, ...this.clearUi, ...this.pauseUi]) {
      el.setVisible(false)
    }
    this.toastText.setVisible(false)
  }

  update(): void {
    const game = this.scene.get('Game') as GameScene | undefined
    const state = game?.getState?.()
    if (!state || !state.player) return

    const p = state.player
    this.scoreText.setText(`SCORE ${padScore(state.score)}`)
    this.hiText.setText(`HI ${padScore(Math.max(state.hiScore, state.score))}`)
    this.shipsText.setText(`×${state.lives}`)
    this.bombsText.setText(`×${p.bombs}`)
    this.weaponText.setText(`${p.weapon.toUpperCase()} Lv${p.weaponLevel}`)
    this.weaponText.setColor(p.weapon === 'laser' ? '#93c5fd' : '#fca5a5')
    this.mslText.setText(`MSL Lv${p.missileLevel}`)
    this.mslText.setColor(p.missileLevel > 0 ? '#fde68a' : '#64748b')

    // --- Mute indicator ---------------------------------------------------
    const muted = sharedAudio.isMuted()
    this.muteText.setText(muteLabel(muted))
    this.muteText.setColor(muted ? '#f59e0b' : '#64748b')
    this.muteText.setAlpha(muted ? 1 : 0.85)

    // --- Pause ------------------------------------------------------------
    const paused = game?.isPaused?.() ?? false
    for (const el of this.pauseUi) el.setVisible(paused)
    if (paused) {
      const t = this.time.now
      this.pauseText.setAlpha(0.75 + 0.25 * Math.sin(t * 0.006))
    }

    // --- Boss HP bar ------------------------------------------------------
    const boss = state.boss
    const showBoss = !!boss && boss.alive
    for (const el of this.bossUi) el.setVisible(showBoss)
    if (boss && boss.alive) {
      const ratio = Math.max(0, Math.min(1, boss.hp / Math.max(1, boss.maxHp)))
      this.bossBarFill.setScale(ratio, 1)
      const color = ratio > 0.55 ? 0x22c55e : ratio > 0.25 ? 0xeab308 : 0xef4444
      this.bossBarFill.setFillStyle(color, 1)
      this.bossName.setText(
        `BOSS · IRON MANTA  ·  PHASE ${Math.max(1, Math.min(3, boss.phase))}`,
      )
    }

    // --- Banners ----------------------------------------------------------
    const banner = game?.getBanner?.() ?? null
    let showWarn = false
    let warnElapsed = 0
    if (banner?.kind === 'bossWarn') {
      showWarn = true
      warnElapsed = banner.elapsed
    } else if (state.phase === 'boss' && boss && boss.alive && boss.age < 1.8) {
      // fallback if the HUD was launched after the event
      showWarn = true
      warnElapsed = boss.age
    }
    for (const el of this.warningUi) el.setVisible(showWarn)
    if (showWarn) {
      const pulse = Math.sin(warnElapsed * 9)
      const blink = Math.abs(pulse)
      this.warningText.setAlpha(0.58 + 0.42 * blink)
      this.warningText.setScale(1 + 0.03 * pulse)
      this.warningBand.setAlpha(0.38 + 0.2 * blink)
    }

    let showClear = false
    let clearElapsed = 0
    if (banner?.kind === 'stageClear') {
      showClear = true
      clearElapsed = banner.elapsed
    } else if (state.phase === 'clear') {
      showClear = true
      clearElapsed = 0.4
    }
    for (const el of this.clearUi) el.setVisible(showClear)
    if (showClear) {
      this.clearText.setAlpha(0.78 + 0.22 * Math.sin(clearElapsed * 8))
      this.clearText.setScale(1 + 0.02 * Math.sin(clearElapsed * 5))
    }

    // --- Powerup toast ----------------------------------------------------
    const toast = game?.getToast?.() ?? null
    if (toast) {
      this.toastText.setText(toast.text).setVisible(true)
      const prog = Math.max(0, Math.min(1, toast.elapsed / Math.max(0.001, toast.duration)))
      const alpha =
        prog < 0.12 ? prog / 0.12 : prog > 0.75 ? Math.max(0, (1 - prog) / 0.25) : 1
      this.toastText.setAlpha(alpha)
      this.toastText.setScale(0.85 + 0.2 * Math.min(1, prog * 8))
    } else {
      this.toastText.setVisible(false)
    }
  }
}
