/**
 * Gameplay scene: feeds keyboard input into the pure simulation, renders the
 * simulation state with Phaser, and forwards SimEvents to effects/audio.
 * OWNER: W4 (render-audio). Integration contract with the sim is in docs/ARCHITECTURE.md.
 */
import Phaser from 'phaser'
import { STEP } from '../sim/constants'
import { createGame, stepGame } from '../sim/engine'
import { loadHiScore } from '../sim/scoring'
import type { GameState, InputState } from '../sim/types'
import { Background } from '../render/background'
import { Effects } from '../render/effects'
import { AudioSystem } from '../audio/AudioSystem'

export class GameScene extends Phaser.Scene {
  private state!: GameState
  private background!: Background
  private effects!: Effects
  private audio!: AudioSystem
  private playerSprite!: Phaser.GameObjects.Image
  private accumulator = 0
  private paused = false
  private settled = false
  private keys!: Record<string, Phaser.Input.Keyboard.Key>

  constructor() {
    super('Game')
  }

  create(): void {
    this.settled = false
    this.paused = false
    this.accumulator = 0
    this.state = createGame(Date.now() >>> 0, loadHiScore())

    this.background = new Background(this)
    this.effects = new Effects(this)
    this.audio = new AudioSystem()

    this.playerSprite = this.add.image(this.state.player.x, this.state.player.y, 'player')

    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,Z,J,SPACE,X,K,P,ESC',
    ) as Record<string, Phaser.Input.Keyboard.Key>
    this.input.keyboard!.addCapture('UP,DOWN,LEFT,RIGHT,SPACE')

    this.scene.launch('Hud')
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup())
  }

  /** Public accessor used by HudScene. */
  getState(): GameState {
    return this.state
  }

  isPaused(): boolean {
    return this.paused
  }

  private readInput(): InputState {
    const k = this.keys
    const kb = this.input.keyboard!
    return {
      up: k.UP.isDown || k.W.isDown,
      down: k.DOWN.isDown || k.S.isDown,
      left: k.LEFT.isDown || k.A.isDown,
      right: k.RIGHT.isDown || k.D.isDown,
      fire: k.Z.isDown || k.J.isDown || k.SPACE.isDown,
      bomb: Phaser.Input.Keyboard.JustDown(k.X) || Phaser.Input.Keyboard.JustDown(k.K),
    }
  }

  update(_time: number, delta: number): void {
    if (this.settled) return

    if (
      Phaser.Input.Keyboard.JustDown(this.keys.P) ||
      Phaser.Input.Keyboard.JustDown(this.keys.ESC)
    ) {
      this.paused = !this.paused
    }

    if (!this.paused) {
      const input = this.readInput()
      this.accumulator += Math.min(delta, 100) / 1000
      let first = true
      while (this.accumulator >= STEP) {
        stepGame(this.state, first ? input : { ...input, bomb: false }, STEP)
        this.accumulator -= STEP
        first = false
      }
      if (first && input.bomb) {
        // frame shorter than one step: keep bomb press for next step
      }
      this.background.update(STEP)
      if (this.state.events.length > 0) {
        const events = this.state.events.splice(0, this.state.events.length)
        this.effects.handle(events)
        for (const ev of events) {
          if (ev.type === 'sfx') this.audio.play(ev.name)
        }
      }
      this.effects.update(STEP)
    }

    this.syncVisuals()

    if (this.state.gameOver || this.state.phase === 'clear') {
      this.settled = true
      this.time.delayedCall(1500, () => {
        this.scene.stop('Hud')
        this.scene.start('GameOver', {
          score: this.state.score,
          hiScore: this.state.hiScore,
          victory: this.state.phase === 'clear',
        })
      })
    }
  }

  private syncVisuals(): void {
    // TODO(W4): pool and sync ALL sim entities:
    //  - player (blink while invuln, hide while dead)
    //  - bullets (use b.texture), enemies ('enemy-' + kind), boss ('boss'), pickups ('pickup-' + kind)
    //  - additive glow, trails, rotation for homing missiles
    this.playerSprite.setPosition(this.state.player.x, this.state.player.y)
    this.playerSprite.setVisible(this.state.player.alive)
    this.playerSprite.setAlpha(this.state.player.invuln > 0 && Math.floor(this.state.player.invuln * 12) % 2 === 0 ? 0.4 : 1)
  }

  private cleanup(): void {
    this.background.destroy()
    this.effects.destroy()
    this.audio.destroy()
  }
}
