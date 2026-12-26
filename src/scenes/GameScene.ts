/**
 * Gameplay scene: feeds keyboard input into the pure simulation, renders the
 * simulation state with Phaser, and forwards SimEvents to effects/audio.
 * OWNER: W4 (render-audio). Integration contract with the sim is in docs/ARCHITECTURE.md.
 */
import Phaser from 'phaser'
import { STEP, WORLD_H, WORLD_W } from '../sim/constants'
import { createGame, stepGame } from '../sim/engine'
import { loadHiScore } from '../sim/scoring'
import { STAGES } from '../sim/stages'
import type { GameState, InputState } from '../sim/types'
import { Background } from '../render/background'
import { Effects } from '../render/effects'
import { BOSS_THEME_TEXTURES, THEME_BOSS_SCALES, THEME_ENEMY_TINTS } from '../render/textureSpec'
import { TouchFlightController, detectTouchEnvironment } from '../render/touchFlight'
import { isNewRecord, powerupLabel } from '../render/uiHelpers'
import { sharedAudio } from '../audio/AudioSystem'

interface BulletHandle {
  img: Phaser.GameObjects.Image
  trailTimer: number
}

interface EnemyHandle {
  img: Phaser.GameObjects.Image
  hp: number
  flash: number
  texture: string
}

interface PickupHandle {
  img: Phaser.GameObjects.Image
  texture: string
}

interface BannerState {
  kind: 'bossWarn' | 'stageClear'
  start: number
  duration: number
}

interface ToastState {
  text: string
  start: number
  duration: number
}

export class GameScene extends Phaser.Scene {
  private state!: GameState
  private background!: Background
  private effects!: Effects
  private playerSprite!: Phaser.GameObjects.Image
  private thruster!: Phaser.GameObjects.Image
  private hitCore!: Phaser.GameObjects.Image
  private bossSprite!: Phaser.GameObjects.Image
  private bossHp = 0
  private bossFlash = 0

  private accumulator = 0
  private paused = false
  private settled = false
  private bombQueued = false
  private uiTime = 0
  /** Hi-score loaded before this run, used to decide NEW RECORD honestly. */
  private startHiScore = 0
  private banner: BannerState | null = null
  private toast: ToastState | null = null
  private keys!: Record<string, Phaser.Input.Keyboard.Key>
  private touchFlight!: TouchFlightController

  private readonly onMuteKey = (): void => {
    const next = !sharedAudio.isMuted()
    sharedAudio.setMuted(next)
    if (!next) sharedAudio.play('select')
  }

  private readonly onWindowBlur = (): void => {
    this.touchFlight?.resetInteraction()
  }

  private readonly onPointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.wasTouch) return
    this.touchFlight.markTouchActive()
    if (this.paused || this.settled) return
    // Reserve HUD bar, bottom-left touch action buttons, and bottom-right mute zone
    if (pointer.y <= 64) return
    if (pointer.y >= 686 && pointer.x <= 185) return
    if (pointer.y >= 754 && pointer.x >= WORLD_W - 140) return
    this.touchFlight.startDrag(
      pointer.id,
      pointer.x,
      pointer.y,
      this.state.player.x,
      this.state.player.y,
    )
  }

  private readonly onPointerMove = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.wasTouch || !pointer.isDown || this.paused || this.settled) return
    this.touchFlight.moveDrag(
      pointer.id,
      pointer.x,
      pointer.y,
      this.state.player.x,
      this.state.player.y,
    )
  }

  private readonly onPointerUp = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.wasTouch) return
    this.touchFlight.endDrag(pointer.id)
  }

  private bulletMap = new Map<number, BulletHandle>()
  private enemyMap = new Map<number, EnemyHandle>()
  private pickupMap = new Map<number, PickupHandle>()
  private bulletPool: Phaser.GameObjects.Image[] = []
  private enemyPool: Phaser.GameObjects.Image[] = []
  private pickupPool: Phaser.GameObjects.Image[] = []

  constructor() {
    super('Game')
  }

  create(): void {
    this.settled = false
    this.paused = false
    this.accumulator = 0
    this.bombQueued = false
    this.uiTime = 0
    this.banner = null
    this.toast = null
    this.bossHp = 0
    this.bossFlash = 0
    this.bulletMap = new Map()
    this.enemyMap = new Map()
    this.pickupMap = new Map()
    this.bulletPool = []
    this.enemyPool = []
    this.pickupPool = []

    this.startHiScore = loadHiScore()
    this.state = createGame(Date.now() >>> 0, this.startHiScore)

    this.background = new Background(this)
    this.effects = new Effects(this)

    const p = this.state.player
    this.thruster = this.add
      .image(p.x, p.y + 16, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff9f43)
      .setAlpha(0.85)
      .setDepth(15)
    this.playerSprite = this.add.image(p.x, p.y, 'player').setDepth(16)
    this.hitCore = this.add
      .image(p.x, p.y, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x67e8f9)
      .setScale(0.24)
      .setAlpha(0.55)
      .setDepth(17)
    // Depth 9: above regular enemies (8), below pickups (10), bullets (12) and player (16).
    this.bossSprite = this.add.image(WORLD_W / 2, -120, 'boss').setDepth(9).setVisible(false)

    this.keys = this.input.keyboard!.addKeys(
      'W,A,S,D,UP,DOWN,LEFT,RIGHT,Z,J,SPACE,X,K,P,ESC',
    ) as Record<string, Phaser.Input.Keyboard.Key>
    this.input.keyboard!.addCapture('UP,DOWN,LEFT,RIGHT,SPACE')
    this.input.keyboard!.on('keydown-M', this.onMuteKey)

    this.touchFlight = new TouchFlightController(detectTouchEnvironment())
    this.input.on('pointerdown', this.onPointerDown)
    this.input.on('pointermove', this.onPointerMove)
    this.input.on('pointerup', this.onPointerUp)
    this.input.on('pointerupoutside', this.onPointerUp)
    window.addEventListener('blur', this.onWindowBlur)

    // Title starts BGM on Enter; calling again here is an idempotent safeguard
    // (startBgm never creates a second loop).
    sharedAudio.startBgm()

    this.scene.launch('Hud')
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.cleanup())
  }

  /** Public accessor used by HudScene. */
  getState(): GameState {
    return this.state
  }

  /** Lightweight counters for the DEV browser smoke-check (and QA profiling). */
  getDebugStats(): {
    elapsed: number
    stageIndex: number
    paused: boolean
    settled: boolean
    bullets: number
    enemies: number
    pickups: number
    pooledBullets: number
    pooledEnemies: number
    pooledPickups: number
    effectsActive: number
    effectsPooled: number
  } {
    return {
      elapsed: this.state?.time ?? 0,
      stageIndex: this.state?.stageIndex ?? 0,
      paused: this.paused,
      settled: this.settled,
      bullets: this.bulletMap.size,
      enemies: this.enemyMap.size,
      pickups: this.pickupMap.size,
      pooledBullets: this.bulletPool.length,
      pooledEnemies: this.enemyPool.length,
      pooledPickups: this.pickupPool.length,
      effectsActive: this.effects?.activeCount ?? 0,
      effectsPooled: this.effects?.pooledCount ?? 0,
    }
  }

  isPaused(): boolean {
    return this.paused
  }

  isTouchMode(): boolean {
    return this.touchFlight?.isTouchActive() ?? false
  }

  isAutoFire(): boolean {
    return this.touchFlight?.isAutoFire() ?? false
  }

  toggleAutoFire(): boolean {
    return this.touchFlight ? this.touchFlight.toggleAutoFire() : false
  }

  togglePause(): void {
    if (this.settled) return
    this.paused = !this.paused
    this.bombQueued = false
    this.touchFlight.resetInteraction()
    Phaser.Input.Keyboard.JustDown(this.keys.X)
    Phaser.Input.Keyboard.JustDown(this.keys.K)
  }

  triggerTouchBomb(): void {
    if (this.paused || this.settled) return
    this.touchFlight.queueBomb()
    this.bombQueued = true
  }

  /** Active banner (boss warning / stage clear) for HudScene, if any. */
  getBanner(): { kind: 'bossWarn' | 'stageClear'; elapsed: number; duration: number } | null {
    if (!this.banner) return null
    const elapsed = this.uiTime - this.banner.start
    if (elapsed < 0 || elapsed > this.banner.duration) {
      this.banner = null
      return null
    }
    return { kind: this.banner.kind, elapsed, duration: this.banner.duration }
  }

  /** Active powerup pickup toast for HudScene, if any. */
  getToast(): { text: string; elapsed: number; duration: number } | null {
    if (!this.toast) return null
    const elapsed = this.uiTime - this.toast.start
    if (elapsed < 0 || elapsed > this.toast.duration) {
      this.toast = null
      return null
    }
    return { text: this.toast.text, elapsed, duration: this.toast.duration }
  }

  update(_time: number, delta: number): void {
    const frameDt = Math.min(delta, 100) / 1000

    if (!this.settled) {
      const pDown = Phaser.Input.Keyboard.JustDown(this.keys.P)
      const escDown = Phaser.Input.Keyboard.JustDown(this.keys.ESC)
      if (pDown || escDown) {
        this.togglePause()
      }
    }

    if (this.paused) {
      // Poll and discard bomb edges while paused. Phaser's Key._justDown flag
      // is only cleared by JustDown(); without this, pressing X/K while paused
      // would fire a bomb on the first frame after resuming.
      Phaser.Input.Keyboard.JustDown(this.keys.X)
      Phaser.Input.Keyboard.JustDown(this.keys.K)
      this.touchFlight.clearBomb()
      this.bombQueued = false
      this.syncVisuals(0)
      return
    }

    this.uiTime += frameDt

    if (!this.settled) {
      const input = this.readInput()
      if (input.bomb) this.bombQueued = true

      this.accumulator = Math.min(this.accumulator + frameDt, 0.25)
      let steps = 0
      while (this.accumulator >= STEP && steps < 8) {
        const stepInput: InputState = {
          ...input,
          // Bomb is edge-triggered on the first sub-step of this frame only.
          bomb: steps === 0 && this.bombQueued,
        }
        if (stepInput.bomb) this.bombQueued = false
        stepGame(this.state, stepInput, STEP)
        this.accumulator -= STEP
        steps++
      }
      if (steps > 0) this.bombQueued = false

      if (this.state.events.length > 0) this.consumeEvents()

      this.background.update(frameDt)
      this.effects.update(frameDt)
      this.syncVisuals(frameDt)

      if (!this.settled && (this.state.gameOver || this.state.phase === 'clear')) {
        this.settled = true
        this.time.delayedCall(1600, () => {
          this.scene.stop('Hud')
          this.scene.start('GameOver', {
            score: this.state.score,
            hiScore: this.state.hiScore,
            victory: this.state.phase === 'clear',
            newRecord: isNewRecord(this.state.score, this.startHiScore),
          })
        })
      }
    } else {
      // Let the final explosions / banners play out before leaving the scene.
      this.background.update(frameDt)
      this.effects.update(frameDt)
      this.syncVisuals(frameDt)
    }
  }

  private readInput(): InputState {
    const k = this.keys
    const bombX = Phaser.Input.Keyboard.JustDown(k.X)
    const bombK = Phaser.Input.Keyboard.JustDown(k.K)
    const touch = this.touchFlight.readInput(this.state.player.x, this.state.player.y)
    return {
      up: k.UP.isDown || k.W.isDown || touch.up,
      down: k.DOWN.isDown || k.S.isDown || touch.down,
      left: k.LEFT.isDown || k.A.isDown || touch.left,
      right: k.RIGHT.isDown || k.D.isDown || touch.right,
      fire: k.Z.isDown || k.J.isDown || k.SPACE.isDown || touch.fire,
      bomb: bombX || bombK || touch.bomb,
    }
  }

  private consumeEvents(): void {
    const events = this.state.events.splice(0, this.state.events.length)
    this.effects.handle(events)

    let playedBossWarn = false
    let playedStageClear = false
    for (const ev of events) {
      if (ev.type === 'sfx') {
        sharedAudio.play(ev.name)
        if (ev.name === 'boss_warn') playedBossWarn = true
        if (ev.name === 'stage_clear') playedStageClear = true
      }
    }

    for (const ev of events) {
      if (ev.type === 'bossWarn') {
        this.banner = { kind: 'bossWarn', start: this.uiTime, duration: 2.2 }
        if (!playedBossWarn) sharedAudio.play('boss_warn')
      } else if (ev.type === 'stageClear') {
        this.banner = { kind: 'stageClear', start: this.uiTime, duration: 3.0 }
        if (!playedStageClear) sharedAudio.play('stage_clear')
      } else if (ev.type === 'stageAdvance') {
        // Announce the next stage right after the STAGE CLEAR banner.
        const stage = STAGES[ev.stage]
        const name = stage?.name ?? `Stage ${ev.stage + 1}`
        this.toast = { text: name, start: this.uiTime, duration: 2.6 }
        // Switch the background palette to the new stage theme.
        this.background.setTheme(stage?.theme ?? 'coast')
      } else if (ev.type === 'powerup') {
        this.toast = { text: powerupLabel(ev.kind), start: this.uiTime, duration: 1.4 }
      }
    }
  }

  private syncVisuals(dt: number): void {
    const s = this.state
    const p = s.player
    // Current stage theme drives enemy tint and boss style variants.
    const theme = STAGES[s.stageIndex]?.theme ?? 'coast'

    // --- Player -----------------------------------------------------------
    this.playerSprite.setPosition(p.x, p.y).setVisible(p.alive)
    const blink = p.invuln > 0 && p.alive && Math.floor(p.invuln * 14) % 2 === 0
    this.playerSprite.setAlpha(blink ? 0.35 : 1)
    this.hitCore.setPosition(p.x, p.y).setVisible(p.alive).setAlpha(p.invuln > 0 ? 0.95 : 0.5)
    this.thruster.setPosition(p.x, p.y + 16).setVisible(p.alive)
    if (p.alive) {
      const flicker = 0.62 + 0.14 * Math.sin(this.uiTime * 42 + p.x * 0.05)
      this.thruster.setScale(0.62, flicker)
      this.thruster.setAlpha(blink ? 0.3 : 0.85)
    }

    // --- Bullets ----------------------------------------------------------
    const seenBullets = new Set<number>()
    for (const b of s.bullets) {
      if (!b.alive) continue
      let h = this.bulletMap.get(b.id)
      if (!h) {
        const img = this.acquireImage(this.bulletPool, b.texture, 12)
        img.setBlendMode(b.owner === 'player' ? Phaser.BlendModes.ADD : Phaser.BlendModes.NORMAL)
        h = { img, trailTimer: 0 }
        this.bulletMap.set(b.id, h)
      }
      seenBullets.add(b.id)
      const img = h.img
      if (img.texture.key !== b.texture) img.setTexture(b.texture)
      img.setPosition(b.x, b.y)
      const speed = Math.hypot(b.vx, b.vy)
      if (speed > 1 && b.texture !== 'enemy-orb' && b.texture !== 'enemy-big') {
        img.setRotation(Math.atan2(b.vy, b.vx) + Math.PI / 2)
      } else {
        img.setRotation(0)
      }
      if (b.texture === 'enemy-orb' || b.texture === 'enemy-big') {
        img.setScale(1 + 0.07 * Math.sin(b.age * 18))
      } else if (b.texture === 'missile') {
        img.setScale(1.05)
      } else {
        img.setScale(1)
      }
      img.setAlpha(1)
      if (b.texture === 'missile' || b.homing) {
        h.trailTimer -= dt
        if (h.trailTimer <= 0) {
          h.trailTimer = 0.035
          this.effects.spawnTrail(b.x - b.vx * 0.015, b.y - b.vy * 0.015, 0xffd24d)
        }
      }
    }
    for (const [id, h] of this.bulletMap) {
      if (!seenBullets.has(id)) {
        this.releaseImage(this.bulletPool, h.img)
        this.bulletMap.delete(id)
      }
    }

    // --- Enemies ----------------------------------------------------------
    const seenEnemies = new Set<number>()
    for (const e of s.enemies) {
      if (!e.alive) continue
      const texture = `enemy-${e.kind}`
      let h = this.enemyMap.get(e.id)
      if (!h) {
        const img = this.acquireImage(this.enemyPool, texture, 8)
        h = { img, hp: e.hp, flash: 0, texture }
        this.enemyMap.set(e.id, h)
      } else if (h.texture !== texture) {
        h.img.setTexture(texture)
        h.texture = texture
      }
      seenEnemies.add(e.id)
      if (e.hp < h.hp) h.flash = 0.09
      h.hp = e.hp
      if (h.flash > 0) {
        h.flash = Math.max(0, h.flash - dt)
        h.img.setTintFill(0xffffff)
      } else {
        // Stage-theme enemy palette tint (undefined = original texture).
        const enemyTint = THEME_ENEMY_TINTS[theme]
        if (enemyTint === undefined) h.img.clearTint()
        else h.img.setTint(enemyTint)
      }
      h.img.setPosition(e.x, e.y)
      h.img.setAlpha(1)
    }
    for (const [id, h] of this.enemyMap) {
      if (!seenEnemies.has(id)) {
        this.releaseImage(this.enemyPool, h.img)
        this.enemyMap.delete(id)
      }
    }

    // --- Boss -------------------------------------------------------------
    const boss = s.boss
    if (boss && boss.alive) {
      if (!this.bossSprite.visible) {
        this.bossHp = boss.hp
        this.bossFlash = 0
        // Stage-theme boss style: variant texture + scale.
        this.bossSprite.setTexture(BOSS_THEME_TEXTURES[theme])
        this.bossSprite.setScale(THEME_BOSS_SCALES[theme])
        this.bossSprite.setVisible(true)
      }
      if (boss.hp < this.bossHp) this.bossFlash = 0.08
      this.bossHp = boss.hp
      if (this.bossFlash > 0) {
        this.bossFlash = Math.max(0, this.bossFlash - dt)
        this.bossSprite.setTintFill(0xffffff)
      } else {
        this.bossSprite.clearTint()
      }
      const bob = Math.sin(boss.age * 2.2) * 3
      this.bossSprite.setPosition(boss.x, boss.y + bob)
    } else {
      this.bossSprite.setVisible(false)
      this.bossSprite.clearTint()
    }

    // --- Pickups ----------------------------------------------------------
    const seenPickups = new Set<number>()
    for (const pk of s.pickups) {
      if (!pk.alive) continue
      const texture = `pickup-${pk.kind}`
      let h = this.pickupMap.get(pk.id)
      if (!h) {
        const img = this.acquireImage(this.pickupPool, texture, 10)
        h = { img, texture }
        this.pickupMap.set(pk.id, h)
      } else if (h.texture !== texture) {
        h.img.setTexture(texture)
        h.texture = texture
      }
      seenPickups.add(pk.id)
      const pop = Math.min(1, 0.45 + pk.age * 7)
      const pulse = 1 + 0.06 * Math.sin(pk.age * 8)
      h.img.setPosition(pk.x, pk.y + Math.sin(pk.age * 5) * 3)
      h.img.setScale(pop * pulse)
      h.img.setRotation(Math.sin(pk.age * 3) * 0.06)
      h.img.setAlpha(1)
    }
    for (const [id, h] of this.pickupMap) {
      if (!seenPickups.has(id)) {
        this.releaseImage(this.pickupPool, h.img)
        this.pickupMap.delete(id)
      }
    }
  }

  private acquireImage(
    pool: Phaser.GameObjects.Image[],
    texture: string,
    depth: number,
  ): Phaser.GameObjects.Image {
    const img = pool.pop()
    if (img) {
      img.setTexture(texture)
      img.setVisible(true)
      img.setActive(true)
      img.setAlpha(1)
      img.setScale(1)
      img.setRotation(0)
      img.clearTint()
      img.setDepth(depth)
      img.setBlendMode(Phaser.BlendModes.NORMAL)
      return img
    }
    return this.add.image(0, 0, texture).setDepth(depth).setVisible(true).setActive(true)
  }

  private releaseImage(pool: Phaser.GameObjects.Image[], img: Phaser.GameObjects.Image): void {
    img.setVisible(false)
    img.setActive(false)
    img.clearTint()
    pool.push(img)
  }

  private cleanup(): void {
    this.time.removeAllEvents()
    this.input.keyboard?.off('keydown-M', this.onMuteKey)
    this.input.off('pointerdown', this.onPointerDown)
    this.input.off('pointermove', this.onPointerMove)
    this.input.off('pointerup', this.onPointerUp)
    this.input.off('pointerupoutside', this.onPointerUp)
    window.removeEventListener('blur', this.onWindowBlur)
    this.touchFlight?.resetInteraction()
    this.background?.destroy()
    this.effects?.destroy()
    // Shared audio is NOT destroyed here so Title/GameOver can reuse it.
    // Stopping BGM on GameScene shutdown avoids overlapping loops in GameOver.
    sharedAudio.stopBgm()
    this.bulletMap.clear()
    this.enemyMap.clear()
    this.pickupMap.clear()
    this.bulletPool.length = 0
    this.enemyPool.length = 0
    this.pickupPool.length = 0
  }
}
