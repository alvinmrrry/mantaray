/**
 * Title screen. OWNER: W4 (render-audio).
 *
 * Animated parallax ocean background, drifting enemy ships, hero ship with
 * thruster glow, glowing title, controls panel, hi-score, blinking PRESS ENTER
 * and M mute toggle. Enter unlocks audio (sharedAudio) and starts BGM.
 */
import Phaser from 'phaser'
import { Background } from '../render/background'
import { sharedAudio } from '../audio/AudioSystem'
import { loadHiScore } from '../sim/scoring'
import { muteLabel, padScore, UI_FONT as MONO } from '../render/uiHelpers'

interface Drifter {
  img: Phaser.GameObjects.Image
  baseY: number
  speed: number
  offset: number
  phase: number
}

export class TitleScene extends Phaser.Scene {
  private bg!: Background
  private titleGlow!: Phaser.GameObjects.Image
  private heroShip!: Phaser.GameObjects.Image
  private heroGlow!: Phaser.GameObjects.Image
  private drifters: Drifter[] = []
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

    // readability vignette
    this.add.rectangle(W / 2, H / 2, W, H, 0x020617, 0.16)
    this.add.rectangle(W / 2, 90, W, 210, 0x020617, 0.28)
    this.add.rectangle(W / 2, 640, W, 320, 0x020617, 0.32)

    // --- Glowing title ----------------------------------------------------
    this.titleGlow = this.add
      .image(W / 2, 138, 'glow')
      .setScale(11, 4)
      .setTint(0x22d3ee)
      .setAlpha(0.3)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(1)

    this.add
      .text(W / 2, 138, 'MANTARAY', {
        fontFamily: MONO,
        fontSize: '60px',
        fontStyle: 'bold',
        color: '#67e8f9',
      })
      .setOrigin(0.5)
      .setStroke('#0e7490', 10)
      .setAlpha(0.5)
      .setDepth(2)

    this.add
      .text(W / 2, 136, 'MANTARAY', {
        fontFamily: MONO,
        fontSize: '60px',
        fontStyle: 'bold',
        color: '#f0fdff',
      })
      .setOrigin(0.5)
      .setStroke('#0e7490', 4)
      .setShadow(0, 0, '#22d3ee', 16, true, true)
      .setDepth(3)

    this.add
      .text(W / 2, 184, '蝠鲼战机', {
        fontFamily: MONO,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#f0f9ff',
      })
      .setOrigin(0.5)
      .setStroke('#0e7490', 4)
      .setDepth(3)

    this.add
      .text(W / 2, 220, '— VERTICAL STRIKE —', {
        fontFamily: MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#67e8f9',
      })
      .setOrigin(0.5)
      .setStroke('#05060f', 4)
      .setDepth(3)

    // --- Drifting enemy ships (decorative) --------------------------------
    const makeDrifter = (
      key: string,
      x: number,
      baseY: number,
      speed: number,
      scale: number,
      phase: number,
    ): void => {
      const img = this.add
        .image(x, baseY, `enemy-${key}`)
        .setScale(scale)
        .setAlpha(0.92)
        .setDepth(2)
      this.drifters.push({ img, baseY, speed, offset: x, phase })
    }
    makeDrifter('heli', 10, 292, 26, 0.9, 0.4)
    makeDrifter('fighter', 110, 274, 40, 0.8, 2.1)
    makeDrifter('fighter', 300, 302, 34, 0.7, 3.6)
    makeDrifter('diver', 440, 282, 54, 0.8, 1.3)

    // --- Hero ship --------------------------------------------------------
    this.heroGlow = this.add
      .image(W / 2, 380, 'glow')
      .setTint(0x67e8f9)
      .setAlpha(0.35)
      .setScale(2.4, 2.0)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3)
    this.heroShip = this.add.image(W / 2, 352, 'player').setScale(1.55).setDepth(4)
    this.add
      .image(W / 2, 380, 'glow')
      .setTint(0xff9f43)
      .setAlpha(0.75)
      .setScale(1.3, 0.9)
      .setBlendMode(Phaser.BlendModes.ADD)
      .setDepth(3)
      .setName('heroThruster')

    // --- Controls panel ---------------------------------------------------
    const panel = this.add.graphics().setDepth(2)
    panel.fillStyle(0x05060f, 0.65)
    panel.fillRoundedRect(W / 2 - 172, 428, 344, 168, 10)
    panel.lineStyle(2, 0x22d3ee, 0.45)
    panel.strokeRoundedRect(W / 2 - 172, 428, 344, 168, 10)

    this.add
      .text(W / 2, 444, 'CONTROLS', {
        fontFamily: MONO,
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#67e8f9',
      })
      .setOrigin(0.5)
      .setDepth(3)

    this.add
      .text(
        W / 2,
        512,
        'MOVE   ARROWS / WASD\nFIRE   Z / J / SPACE\nBOMB   X / K\nPAUSE  P / ESC\nMUTE   M',
        {
          fontFamily: MONO,
          fontSize: '14px',
          color: '#cbd5e1',
          align: 'center',
          lineSpacing: 5,
        },
      )
      .setOrigin(0.5)
      .setDepth(3)

    // --- Hi-score / prompt ------------------------------------------------
    const hi = loadHiScore()
    this.add
      .text(W / 2, 636, `HI-SCORE  ${padScore(hi)}`, {
        fontFamily: MONO,
        fontSize: '16px',
        fontStyle: 'bold',
        color: '#fde68a',
      })
      .setOrigin(0.5)
      .setStroke('#05060f', 4)
      .setDepth(3)

    this.pressText = this.add
      .text(W / 2, 690, 'PRESS ENTER', {
        fontFamily: MONO,
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#f8fafc',
      })
      .setOrigin(0.5)
      .setStroke('#0e7490', 5)
      .setShadow(0, 0, '#22d3ee', 12, true, true)
      .setDepth(3)

    this.pressSub = this.add
      .text(W / 2, 726, '按 Enter 开始', {
        fontFamily: MONO,
        fontSize: '14px',
        color: '#94a3b8',
      })
      .setOrigin(0.5)
      .setDepth(3)

    this.muteText = this.add
      .text(W / 2, 768, '', {
        fontFamily: MONO,
        fontSize: '13px',
        color: '#64748b',
      })
      .setOrigin(0.5)
      .setDepth(3)
    this.refreshMute()

    const kb = this.input.keyboard
    kb?.once('keydown-ENTER', () => this.begin())
    kb?.on('keydown-M', this.onMuteKey)

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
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

    this.titleGlow.setAlpha(0.26 + 0.1 * Math.sin(t * 2.2))

    // Hero ship gentle hover
    const sx = W / 2 + Math.sin(t * 0.8) * 78
    const sy = 352 + Math.sin(t * 1.7) * 8
    this.heroShip.setPosition(sx, sy).setRotation(Math.sin(t * 0.8) * 0.07)
    this.heroGlow.setPosition(sx, sy).setAlpha(0.28 + 0.08 * Math.sin(t * 3))
    const thruster = this.children.getByName('heroThruster') as Phaser.GameObjects.Image | null
    if (thruster) {
      thruster
        .setPosition(sx, sy + 27)
        .setScale(1.15, 0.75 + 0.18 * Math.sin(t * 24))
        .setAlpha(0.55 + 0.2 * Math.sin(t * 24))
    }

    // Drifting enemies cross the screen and bob
    for (const d of this.drifters) {
      const span = W + 140
      const x = (((t * d.speed + d.offset) % span) + span) % span - 70
      const y = d.baseY + Math.sin(t * 1.6 + d.phase) * 8
      d.img.setPosition(x, y).setRotation(Math.sin(t * 1.3 + d.phase) * 0.12)
    }

    const blink = Math.abs(Math.sin(t * 4))
    this.pressText.setAlpha(0.35 + 0.65 * blink)
    this.pressSub.setAlpha(0.45 + 0.55 * blink)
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

  private begin(): void {
    if (this.starting) return
    this.starting = true
    // This runs inside the Enter keydown gesture, unlocking WebAudio.
    sharedAudio.play('select')
    sharedAudio.startBgm()
    this.scene.start('Game')
  }
}
