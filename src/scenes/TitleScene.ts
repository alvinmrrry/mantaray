/**
 * Title screen. OWNER: W4 (render-audio).
 *
 * Animated parallax ocean background, airborne enemy patrol, hero ship with
 * tactical reticle & thruster glow, modern emblem title lockup, chamfered
 * flight-controls card, hi-score badge, PRESS ENTER pill CTA and M mute toggle.
 */
import Phaser from 'phaser'
import { Background } from '../render/background'
import { sharedAudio } from '../audio/AudioSystem'
import { loadHiScore } from '../sim/scoring'
import {
  DISPLAY_FONT,
  muteLabel,
  padScore,
  UI_FONT as MONO,
  UI_THEME,
} from '../render/uiHelpers'
import { drawChamferPanel, drawChamferPill } from '../render/uiFrame'
import { SPRITE_DISPLAY_SCALE } from '../render/textureSpec'

interface Drifter {
  img: Phaser.GameObjects.Image
  shadow: Phaser.GameObjects.Image
  baseY: number
  speed: number
  offset: number
  phase: number
}

const CONTROL_ROWS: ReadonlyArray<readonly [string, string]> = [
  ['MOVE', 'ARROWS / WASD'],
  ['FIRE', 'Z / J / SPACE'],
  ['BOMB', 'X / K'],
  ['PAUSE', 'P / ESC'],
  ['MUTE', 'M'],
]

export class TitleScene extends Phaser.Scene {
  private bg!: Background
  private titleGlow!: Phaser.GameObjects.Image
  private titleEmblem!: Phaser.GameObjects.Image
  private heroReticle!: Phaser.GameObjects.Graphics
  private heroShip!: Phaser.GameObjects.Image
  private heroShadow!: Phaser.GameObjects.Image
  private heroGlow!: Phaser.GameObjects.Image
  private drifters: Drifter[] = []
  private pressFrame!: Phaser.GameObjects.Graphics
  private pressText!: Phaser.GameObjects.Text
  private pressSub!: Phaser.GameObjects.Text
  private muteText!: Phaser.GameObjects.Text
  private starting = false

  private readonly onMuteKey = (): void => {
    this.toggleMute()
  }

  constructor() {
    super('Title')
  }

  create(): void {
    this.starting = false
    const W = this.scale.width
    const H = this.scale.height

    this.bg = new Background(this)

    // Smooth atmospheric framing scrims (no hard horizontal cutoff seams)
    this.add.rectangle(W / 2, H / 2, W, H, UI_THEME.bgDeep, 0.18).setDepth(0)
    const scrim = this.add.graphics().setDepth(0)
    const topSteps = 16
    for (let i = 0; i < topSteps; i++) {
      const a = 0.56 * Math.pow(1 - i / topSteps, 1.5)
      scrim.fillStyle(UI_THEME.bgDeep, a)
      scrim.fillRect(0, i * 16, W, 16)
    }
    const botSteps = 20
    for (let i = 0; i < botSteps; i++) {
      const a = 0.62 * Math.pow(i / (botSteps - 1), 1.4)
      scrim.fillStyle(UI_THEME.bgDeep, a)
      scrim.fillRect(0, H - (botSteps - i) * 18, W, 18)
    }

    // --- Modern Emblem & Title Lockup ------------------------------------
    this.titleGlow = this.add
      .image(W / 2, 128, 'glow')
      .setScale(10, 3.8)
      .setTint(UI_THEME.accentCyan)
      .setAlpha(0.22)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(1)

    this.titleEmblem = this.add
      .image(W / 2, 128, 'title-emblem')
      .setAlpha(0.92)
      .setDepth(2)

    this.add
      .text(W / 2, 74, 'ABYSSAL INTERCEPTOR // 01', {
        fontFamily: DISPLAY_FONT,
        fontSize: '10px',
        fontStyle: 'bold',
        color: UI_THEME.textCyan,
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setAlpha(0.88)
      .setDepth(3)

    this.add
      .text(W / 2, 122, 'MANTARAY', {
        fontFamily: DISPLAY_FONT,
        fontSize: '46px',
        fontStyle: 'bold',
        color: UI_THEME.textPrimary,
        letterSpacing: 6,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 6)
      .setShadow(0, 4, '#020617', 0, false, true)
      .setDepth(3)

    const titleRules = this.add.graphics().setDepth(3)
    titleRules.lineStyle(1, UI_THEME.accentCyan, 0.45)
    titleRules.beginPath()
    titleRules.moveTo(W / 2 - 140, 168)
    titleRules.lineTo(W / 2 - 64, 168)
    titleRules.moveTo(W / 2 + 64, 168)
    titleRules.lineTo(W / 2 + 140, 168)
    titleRules.strokePath()

    this.add
      .text(W / 2, 168, '蝠鲼战机', {
        fontFamily: DISPLAY_FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#bae6fd',
        letterSpacing: 4,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 4)
      .setDepth(3)

    this.add
      .text(W / 2, 200, 'VERTICAL STRIKE', {
        fontFamily: DISPLAY_FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: UI_THEME.textCyan,
        letterSpacing: 5,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 3)
      .setDepth(3)

    // --- Drifting airborne enemy squadrons --------------------------------
    const makeDrifter = (
      key: string,
      x: number,
      baseY: number,
      speed: number,
      scale: number,
      phase: number,
    ): void => {
      const tex = `enemy-${key}`
      const hdScale = scale * SPRITE_DISPLAY_SCALE
      const shadow = this.add
        .image(x + 8, baseY + 14, tex)
        .setScale(hdScale * 0.92)
        .setTint(0x020617)
        .setAlpha(0.32)
        .setDepth(1)
      const img = this.add
        .image(x, baseY, tex)
        .setScale(hdScale)
        .setAlpha(0.94)
        .setDepth(2)
      this.drifters.push({ img, shadow, baseY, speed, offset: x, phase })
    }
    makeDrifter('heli', 18, 276, 26, 0.9, 0.4)
    makeDrifter('fighter', 120, 256, 40, 0.8, 2.1)
    makeDrifter('fighter', 310, 286, 34, 0.72, 3.6)
    makeDrifter('diver', 435, 264, 52, 0.8, 1.3)

    // --- Hero ship showcase + tactical telemetry reticle ------------------
    this.heroReticle = this.add.graphics().setPosition(W / 2, 352).setDepth(2)
    this.heroReticle.lineStyle(1.2, UI_THEME.accentCyan, 0.32)
    this.heroReticle.strokeCircle(0, 0, 38)
    this.heroReticle.lineStyle(1.5, UI_THEME.accentTeal, 0.45)
    this.heroReticle.beginPath()
    this.heroReticle.arc(0, 0, 46, -0.5, 0.5)
    this.heroReticle.strokePath()
    this.heroReticle.beginPath()
    this.heroReticle.arc(0, 0, 46, Math.PI - 0.5, Math.PI + 0.5)
    this.heroReticle.strokePath()

    this.heroShadow = this.add
      .image(W / 2 + 10, 368, 'player')
      .setScale(1.45 * SPRITE_DISPLAY_SCALE)
      .setTint(0x020617)
      .setAlpha(0.34)
      .setDepth(2)

    this.heroGlow = this.add
      .image(W / 2, 352, 'glow')
      .setTint(UI_THEME.accentCyan)
      .setAlpha(0.32)
      .setScale(2.5, 2.0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3)

    this.heroShip = this.add
      .image(W / 2, 352, 'player')
      .setScale(1.65 * SPRITE_DISPLAY_SCALE)
      .setDepth(4)

    this.add
      .image(W / 2, 382, 'glow')
      .setTint(0xfb923c)
      .setAlpha(0.75)
      .setScale(1.2, 0.85)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3)
      .setName('heroThruster')

    // --- Chamfered Controls Card ------------------------------------------
    const cardW = 352
    const cardH = 176
    const cardX = W / 2 - cardW / 2
    const cardY = 426
    const panel = this.add.graphics().setDepth(2)
    drawChamferPanel(panel, {
      x: cardX,
      y: cardY,
      w: cardW,
      h: cardH,
      cut: 12,
      fill: UI_THEME.panelFill,
      fillAlpha: 0.78,
      stroke: UI_THEME.accentCyan,
      strokeAlpha: 0.38,
      accentColor: UI_THEME.accentCyan,
      accentAlpha: 0.65,
    })

    this.add
      .text(W / 2, cardY + 18, 'FLIGHT CONTROLS', {
        fontFamily: DISPLAY_FONT,
        fontSize: '11px',
        fontStyle: 'bold',
        color: UI_THEME.textCyan,
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setDepth(3)

    panel.lineStyle(1, UI_THEME.accentCyan, 0.16)
    panel.beginPath()
    panel.moveTo(cardX + 22, cardY + 32)
    panel.lineTo(cardX + cardW - 22, cardY + 32)
    panel.strokePath()

    CONTROL_ROWS.forEach(([action, keys], idx) => {
      const ry = cardY + 50 + idx * 26
      // Action label
      this.add
        .text(cardX + 28, ry, action, {
          fontFamily: DISPLAY_FONT,
          fontSize: '12px',
          fontStyle: 'bold',
          color: '#94a3b8',
          letterSpacing: 1.5,
        })
        .setOrigin(0, 0.5)
        .setDepth(3)

      // Keycap pill
      const pillW = 166
      drawChamferPill(
        panel,
        cardX + cardW - 26 - pillW / 2,
        ry,
        pillW,
        20,
        4,
        UI_THEME.panelInner,
        0.92,
        UI_THEME.accentCyan,
        0.24,
        1,
      )
      this.add
        .text(cardX + cardW - 26 - pillW / 2, ry, keys, {
          fontFamily: MONO,
          fontSize: '12px',
          fontStyle: 'bold',
          color: UI_THEME.textPrimary,
        })
        .setOrigin(0.5)
        .setDepth(3)
    })

    // --- Hi-score badge & PRESS ENTER CTA ---------------------------------
    const hi = loadHiScore()
    drawChamferPill(
      panel,
      W / 2,
      632,
      244,
      28,
      6,
      UI_THEME.panelFill,
      0.84,
      UI_THEME.accentAmber,
      0.34,
      1,
    )
    this.add
      .text(W / 2, 632, `HI-SCORE  ${padScore(hi)}`, {
        fontFamily: MONO,
        fontSize: '14px',
        fontStyle: 'bold',
        color: UI_THEME.textGold,
      })
      .setOrigin(0.5)
      .setDepth(3)

    this.pressFrame = this.add.graphics().setDepth(2)
    drawChamferPill(
      this.pressFrame,
      W / 2,
      690,
      248,
      44,
      10,
      0x082f49,
      0.66,
      UI_THEME.accentCyan,
      0.78,
      1.5,
    )

    this.pressText = this.add
      .text(W / 2, 690, 'PRESS ENTER', {
        fontFamily: DISPLAY_FONT,
        fontSize: '20px',
        fontStyle: 'bold',
        color: UI_THEME.textPrimary,
        letterSpacing: 3,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 4)
      .setDepth(3)

    this.pressSub = this.add
      .text(W / 2, 728, '点击屏幕或按 Enter 开始', {
        fontFamily: DISPLAY_FONT,
        fontSize: '12px',
        color: '#cbd5e1',
        letterSpacing: 1,
      })
      .setOrigin(0.5)
      .setStroke(UI_THEME.strokeDark, 3)
      .setDepth(3)

    this.muteText = this.add
      .text(W / 2, 768, '', {
        fontFamily: MONO,
        fontSize: '12px',
        fontStyle: 'bold',
        color: UI_THEME.textMuted,
      })
      .setOrigin(0.5)
      .setDepth(3)
    this.refreshMute()

    // Touch & pointer support: tapping mute toggles audio; tapping elsewhere starts.
    const muteHit = this.add
      .zone(W / 2, 768, 176, 36)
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

    const startHit = this.add
      .zone(W / 2, 690, 256, 52)
      .setInteractive({ useHandCursor: true })
      .setDepth(5)
    startHit.on(
      'pointerdown',
      (
        _p: Phaser.Input.Pointer,
        _lx: number,
        _ly: number,
        event: Phaser.Types.Input.EventData,
      ) => {
        event.stopPropagation()
        this.begin()
      },
    )

    const onScenePointerDown = (pointer: Phaser.Input.Pointer): void => {
      // Ignore taps directly on the mute control row if propagation wasn't stopped
      if (pointer.y >= 746 && Math.abs(pointer.x - W / 2) <= 92) return
      this.begin()
    }
    this.input.on('pointerdown', onScenePointerDown)

    const kb = this.input.keyboard
    kb?.once('keydown-ENTER', () => this.begin())
    kb?.on('keydown-M', this.onMuteKey)

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.input.off('pointerdown', onScenePointerDown)
      kb?.off('keydown-M', this.onMuteKey)
      this.bg?.destroy()
      this.drifters = []
    })
  }

  update(time: number, delta: number): void {
    const dt = Math.min(delta, 100) / 1000
    const W = this.scale.width
    this.bg?.update(dt)
    const t = time / 1000

    this.titleGlow.setAlpha(0.18 + 0.06 * Math.sin(t * 2.0))
    this.titleEmblem.setAlpha(0.86 + 0.1 * Math.sin(t * 2.0))

    // Hero ship gentle hover + rotating telemetry reticle
    const sx = W / 2 + Math.sin(t * 0.8) * 74
    const sy = 352 + Math.sin(t * 1.7) * 7
    const rot = Math.sin(t * 0.8) * 0.07
    this.heroShip.setPosition(sx, sy).setRotation(rot)
    this.heroShadow.setPosition(sx + 10, sy + 16).setRotation(rot)
    this.heroReticle.setPosition(sx, sy).setRotation(t * 0.55)
    this.heroGlow.setPosition(sx, sy).setAlpha(0.24 + 0.07 * Math.sin(t * 3))
    const thruster = this.children.getByName('heroThruster') as Phaser.GameObjects.Image | null
    if (thruster) {
      thruster
        .setPosition(sx, sy + 29)
        .setScale(1.1, 0.72 + 0.16 * Math.sin(t * 24))
        .setAlpha(0.55 + 0.2 * Math.sin(t * 24))
    }

    // Drifting airborne enemies + ocean shadows
    for (const d of this.drifters) {
      const span = W + 140
      const x = (((t * d.speed + d.offset) % span) + span) % span - 70
      const y = d.baseY + Math.sin(t * 1.6 + d.phase) * 7
      const drot = Math.sin(t * 1.3 + d.phase) * 0.1
      d.img.setPosition(x, y).setRotation(drot)
      d.shadow.setPosition(x + 8, y + 14).setRotation(drot)
    }

    const pulse = 0.5 + 0.5 * Math.sin(t * 4.2)
    this.pressFrame.setAlpha(0.65 + 0.35 * pulse)
    this.pressText.setAlpha(0.75 + 0.25 * pulse)
    this.pressSub.setAlpha(0.55 + 0.35 * pulse)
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

  private begin(): void {
    if (this.starting) return
    this.starting = true
    // This runs inside the Enter keydown gesture, unlocking WebAudio.
    sharedAudio.play('select')
    sharedAudio.startBgm()
    this.scene.start('Game')
  }
}
