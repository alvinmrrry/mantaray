/**
 * Gameplay scene: feeds keyboard/touch input into the pure simulation, renders
 * HD hard-surface ships, cast drop shadows, banking flight feel, boss entry
 * shield, bespoke per-stage environments, and live hi-score persistence.
 */
import Phaser from 'phaser'
import { STEP, WORLD_H, WORLD_W } from '../sim/constants'
import { createGame, stepGame } from '../sim/engine'
import { loadHiScore, saveHiScore } from '../sim/scoring'
import { STAGES } from '../sim/stages'
import type { GameState, InputState, StageTheme } from '../sim/types'
import { Background } from '../render/background'
import { Effects } from '../render/effects'
import {
  BOSS_THEME_TEXTURES,
  SPRITE_DISPLAY_SCALE,
  THEME_BOSS_SCALES,
  enemyThemeTextureKey,
} from '../render/textureSpec'
import { TouchFlightController, detectTouchEnvironment } from '../render/touchFlight'
import { isNewRecord, powerupLabel } from '../render/uiHelpers'
import { sharedAudio } from '../audio/AudioSystem'

interface BulletHandle {
  img: Phaser.GameObjects.Image
  trailTimer: number
}

interface EnemyHandle {
  img: Phaser.GameObjects.Image
  shadow: Phaser.GameObjects.Image | null
  hp: number
  flash: number
  flashCooldown: number
  texture: string
  airborne: boolean
}

interface PickupHandle {
  img: Phaser.GameObjects.Image
  texture: string
}

interface BannerState {
  kind: 'bossWarn' | 'stageClear'
  start: number
  duration: number
  stageIndex: number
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
  private playerShadow!: Phaser.GameObjects.Image
  private playerSprite!: Phaser.GameObjects.Image
  private thruster!: Phaser.GameObjects.Image
  private hitCore!: Phaser.GameObjects.Image
  private bossShadow!: Phaser.GameObjects.Image
  private bossSprite!: Phaser.GameObjects.Image
  private bossShield!: Phaser.GameObjects.Graphics
  private bossHp = 0
  private bossFlash = 0
  private bossFlashCooldown = 0
  private bossTextureKey = ''

  private accumulator = 0
  private paused = false
  private settled = false
  private bombQueued = false
  private uiTime = 0
  private playerBank = 0
  private prevPlayerX = WORLD_W / 2
  private activeTheme: StageTheme = 'coast'
  private activeBossBgm = false
  /** Hi-score loaded before this run, used to decide NEW RECORD honestly. */
  private startHiScore = 0
  private lastSavedHiScore = 0
  private hiSaveTimer = 0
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
    this.flushHiScore()
  }

  private readonly onPageHide = (): void => {
    this.flushHiScore()
  }

  private readonly onPointerDown = (pointer: Phaser.Input.Pointer): void => {
    if (!pointer.wasTouch) return
    this.touchFlight.markTouchActive()
    if (this.paused || this.settled) return
    // Reserve HUD bar, bottom-left touch action buttons, and bottom-right mute zone
    if (pointer.y <= 66) return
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
  private shadowPool: Phaser.GameObjects.Image[] = []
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
    this.playerBank = 0
    this.banner = null
    this.toast = null
    this.bossHp = 0
    this.bossFlash = 0
    this.bossFlashCooldown = 0
    this.bossTextureKey = ''
    this.activeTheme = 'coast'
    this.activeBossBgm = false
    this.hiSaveTimer = 0
    this.bulletMap = new Map()
    this.enemyMap = new Map()
    this.pickupMap = new Map()
    this.bulletPool = []
    this.enemyPool = []
    this.shadowPool = []
    this.pickupPool = []

    this.startHiScore = loadHiScore()
    this.lastSavedHiScore = this.startHiScore
    this.state = createGame(Date.now() >>> 0, this.startHiScore)
    this.prevPlayerX = this.state.player.x

    this.background = new Background(this, 'coast')
    this.effects = new Effects(this)

    const p = this.state.player
    this.playerShadow = this.add
      .image(p.x + 10, p.y + 18, 'player')
      .setScale(SPRITE_DISPLAY_SCALE * 0.9)
      .setTint(0x020617)
      .setAlpha(0.36)
      .setDepth(6)
    this.thruster = this.add
      .image(p.x, p.y + 16, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0xff9f43)
      .setAlpha(0.88)
      .setDepth(15)
    this.playerSprite = this.add
      .image(p.x, p.y, 'player')
      .setScale(SPRITE_DISPLAY_SCALE)
      .setDepth(16)
    this.hitCore = this.add
      .image(p.x, p.y, 'glow')
      .setBlendMode(Phaser.BlendModes.ADD)
      .setTint(0x67e8f9)
      .setScale(0.24)
      .setAlpha(0.55)
      .setDepth(17)

    // Boss + cast drop shadow + invulnerable entry shield graphic
    this.bossShadow = this.add
      .image(WORLD_W / 2 + 14, -96, 'boss')
      .setScale(SPRITE_DISPLAY_SCALE * 0.94)
      .setTint(0x020617)
      .setAlpha(0.38)
      .setDepth(7)
      .setVisible(false)
    this.bossSprite = this.add
      .image(WORLD_W / 2, -120, 'boss')
      .setScale(SPRITE_DISPLAY_SCALE)
      .setDepth(9)
      .setVisible(false)
    this.bossShield = this.add.graphics().setDepth(11)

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
    window.addEventListener('pagehide', this.onPageHide)

    sharedAudio.setBgmTheme('coast', false)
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
    if (this.paused) this.flushHiScore()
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
  getBanner(): {
    kind: 'bossWarn' | 'stageClear'
    elapsed: number
    duration: number
    stageIndex: number
  } | null {
    if (!this.banner) return null
    const elapsed = this.uiTime - this.banner.start
    if (elapsed < 0 || elapsed > this.banner.duration) {
      this.banner = null
      return null
    }
    return {
      kind: this.banner.kind,
      elapsed,
      duration: this.banner.duration,
      stageIndex: this.banner.stageIndex,
    }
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
          bomb: steps === 0 && this.bombQueued,
        }
        if (stepInput.bomb) this.bombQueued = false
        stepGame(this.state, stepInput, STEP)
        this.accumulator -= STEP
        steps++
      }
      if (steps > 0) this.bombQueued = false

      if (this.state.events.length > 0) this.consumeEvents()

      // Live hi-score persistence so progress is never lost on mid-run refresh/exit.
      this.hiSaveTimer += frameDt
      if (this.hiSaveTimer >= 0.5) {
        this.hiSaveTimer = 0
        this.flushHiScore()
      }

      this.background.update(frameDt)
      this.effects.update(frameDt)
      this.syncVisuals(frameDt)

      if (!this.settled && (this.state.gameOver || this.state.phase === 'clear')) {
        this.settled = true
        this.flushHiScore()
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
      this.background.update(frameDt)
      this.effects.update(frameDt)
      this.syncVisuals(frameDt)
    }
  }

  private flushHiScore(): void {
    if (!this.state) return
    const best = Math.max(this.state.hiScore, this.state.score)
    if (best > this.lastSavedHiScore) {
      this.lastSavedHiScore = best
      this.state.hiScore = best
      saveHiScore(best)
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
        this.banner = {
          kind: 'bossWarn',
          start: this.uiTime,
          duration: 2.3,
          stageIndex: this.state.stageIndex,
        }
        if (!playedBossWarn) sharedAudio.play('boss_warn')
      } else if (ev.type === 'stageClear') {
        // Capture cleared stage index (note: engine already incremented stageIndex if mid-run).
        const clearedIdx =
          this.state.phase === 'clear' ? this.state.stageIndex : Math.max(0, this.state.stageIndex - 1)
        this.banner = {
          kind: 'stageClear',
          start: this.uiTime,
          duration: 3.0,
          stageIndex: clearedIdx,
        }
        this.flushHiScore()
        if (!playedStageClear) sharedAudio.play('stage_clear')
      } else if (ev.type === 'stageAdvance') {
        const stage = STAGES[ev.stage]
        const name = stage?.name ?? `Stage ${ev.stage + 1}`
        this.toast = { text: name.toUpperCase(), start: this.uiTime, duration: 2.8 }
        const nextTheme = stage?.theme ?? 'coast'
        this.activeTheme = nextTheme
        this.background.setTheme(nextTheme)
        this.activeBossBgm = false
        sharedAudio.setBgmTheme(nextTheme, false)
      } else if (ev.type === 'powerup') {
        this.toast = { text: powerupLabel(ev.kind), start: this.uiTime, duration: 1.4 }
      }
    }
  }

  private syncVisuals(dt: number): void {
    const s = this.state
    const p = s.player
    const theme = STAGES[s.stageIndex]?.theme ?? 'coast'

    // Keep background & BGM synced even if stageIndex/phase is updated externally.
    if (theme !== this.activeTheme) {
      this.activeTheme = theme
      this.background.setTheme(theme)
    }
    const isBossNow = s.phase === 'boss' && !!s.boss?.alive
    if (isBossNow !== this.activeBossBgm) {
      this.activeBossBgm = isBossNow
      sharedAudio.setBgmTheme(theme, isBossNow)
    }

    // --- Player + Banking Flight Feel + Cast Shadow -----------------------
    if (dt > 0) {
      const vxEst = (p.x - this.prevPlayerX) / Math.max(0.001, dt)
      const targetBank = Math.max(-1, Math.min(1, vxEst / 260))
      this.playerBank += (targetBank - this.playerBank) * Math.min(1, dt * 12)
      this.prevPlayerX = p.x
    }
    const bankScaleX = SPRITE_DISPLAY_SCALE * (1 - Math.abs(this.playerBank) * 0.14)
    const bankRot = this.playerBank * 0.12
    const blink = p.invuln > 0 && p.alive && Math.floor(p.invuln * 14) % 2 === 0

    this.playerSprite
      .setPosition(p.x, p.y)
      .setScale(bankScaleX, SPRITE_DISPLAY_SCALE)
      .setRotation(bankRot)
      .setVisible(p.alive)
      .setAlpha(blink ? 0.38 : 1)

    this.playerShadow
      .setPosition(p.x + 11, p.y + 18)
      .setScale(bankScaleX * 0.9, SPRITE_DISPLAY_SCALE * 0.9)
      .setRotation(bankRot)
      .setVisible(p.alive)
      .setAlpha(blink ? 0.16 : 0.36)

    this.hitCore
      .setPosition(p.x, p.y)
      .setVisible(p.alive)
      .setAlpha(p.invuln > 0 ? 0.95 : 0.5)
    this.thruster.setPosition(p.x, p.y + 15).setVisible(p.alive)
    if (p.alive) {
      const flicker = 0.64 + 0.16 * Math.sin(this.uiTime * 46 + p.x * 0.05)
      this.thruster.setScale(0.62, flicker)
      this.thruster.setAlpha(blink ? 0.3 : 0.88)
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
        img.setScale(SPRITE_DISPLAY_SCALE * (1 + 0.08 * Math.sin(b.age * 18)))
      } else if (b.texture === 'missile') {
        img.setScale(SPRITE_DISPLAY_SCALE * 1.08)
      } else {
        img.setScale(SPRITE_DISPLAY_SCALE)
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

    // --- Enemies (per-stage faction HD textures + cast shadows) -----------
    const seenEnemies = new Set<number>()
    for (const e of s.enemies) {
      if (!e.alive) continue
      const texture = enemyThemeTextureKey(e.kind, theme)
      const airborne = e.kind === 'fighter' || e.kind === 'diver' || e.kind === 'heli'
      let h = this.enemyMap.get(e.id)
      if (!h) {
        const img = this.acquireImage(this.enemyPool, texture, airborne ? 8 : 7)
        img.setScale(SPRITE_DISPLAY_SCALE)
        let shadow: Phaser.GameObjects.Image | null = null
        if (airborne) {
          shadow = this.acquireImage(this.shadowPool, texture, 5)
          shadow.setScale(SPRITE_DISPLAY_SCALE * 0.88).setTint(0x020617).setAlpha(0.32)
        }
        h = { img, shadow, hp: e.hp, flash: 0, flashCooldown: 0, texture, airborne }
        this.enemyMap.set(e.id, h)
      } else if (h.texture !== texture) {
        h.img.setTexture(texture)
        if (h.shadow) h.shadow.setTexture(texture)
        h.texture = texture
      }
      seenEnemies.add(e.id)
      if (h.flashCooldown > 0) h.flashCooldown = Math.max(0, h.flashCooldown - dt)
      if (e.hp < h.hp && h.flashCooldown <= 0) {
        h.flash = 0.045
        h.flashCooldown = 0.14
      }
      h.hp = e.hp
      if (h.flash > 0) {
        h.flash = Math.max(0, h.flash - dt)
        h.img.setTintFill(0xffffff)
      } else {
        h.img.clearTint()
      }
      h.img.setPosition(e.x, e.y).setScale(SPRITE_DISPLAY_SCALE).setAlpha(1)
      if (h.shadow) {
        h.shadow
          .setPosition(e.x + 8, e.y + 13)
          .setScale(SPRITE_DISPLAY_SCALE * 0.88)
          .setAlpha(0.32)
      }
    }
    for (const [id, h] of this.enemyMap) {
      if (!seenEnemies.has(id)) {
        this.releaseImage(this.enemyPool, h.img)
        if (h.shadow) this.releaseImage(this.shadowPool, h.shadow)
        this.enemyMap.delete(id)
      }
    }

    // --- Boss (6 unique HD designs + shadow + entry shield) ---------------
    const boss = s.boss
    this.bossShield.clear()
    if (boss && boss.alive) {
      const targetKey = BOSS_THEME_TEXTURES[theme]
      const targetScale = SPRITE_DISPLAY_SCALE * THEME_BOSS_SCALES[theme]
      if (!this.bossSprite.visible || this.bossTextureKey !== targetKey) {
        this.bossHp = boss.hp
        this.bossFlash = 0
        this.bossFlashCooldown = 0
        this.bossTextureKey = targetKey
        this.bossSprite.setTexture(targetKey).setScale(targetScale).setVisible(true)
        this.bossShadow
          .setTexture(targetKey)
          .setScale(targetScale * 0.94)
          .setTint(0x020617)
          .setAlpha(0.38)
          .setVisible(true)
      }
      if (this.bossFlashCooldown > 0) {
        this.bossFlashCooldown = Math.max(0, this.bossFlashCooldown - dt)
      }
      if (boss.hp < this.bossHp && this.bossFlashCooldown <= 0) {
        this.bossFlash = 0.036
        this.bossFlashCooldown = 0.16
      }
      this.bossHp = boss.hp
      if (this.bossFlash > 0) {
        this.bossFlash = Math.max(0, this.bossFlash - dt)
        this.bossSprite.setTint(0xffe4e6)
      } else {
        this.bossSprite.clearTint()
      }
      const bob = Math.sin(boss.age * 2.2) * 3
      const bx = boss.x
      const by = boss.y + bob
      this.bossSprite.setPosition(bx, by)
      this.bossShadow.setPosition(bx + 14, by + 24)

      // Entry invulnerability energy shield (phase 0) so players see why shots bounce
      if (boss.phase === 0) {
        const pulse = 0.55 + 0.35 * Math.sin(this.uiTime * 14)
        this.bossShield.lineStyle(2.2, 0x38bdf8, pulse)
        this.bossShield.strokeCircle(bx, by, boss.radius + 10)
        this.bossShield.lineStyle(1.2, 0xe0f2fe, pulse * 0.7)
        this.bossShield.strokeCircle(bx, by, boss.radius + 15)
      }
    } else {
      this.bossSprite.setVisible(false)
      this.bossSprite.clearTint()
      this.bossShadow.setVisible(false)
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
      const pulse = 1 + 0.07 * Math.sin(pk.age * 8)
      h.img.setPosition(pk.x, pk.y + Math.sin(pk.age * 5) * 3)
      h.img.setScale(SPRITE_DISPLAY_SCALE * pop * pulse)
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
      img.setScale(SPRITE_DISPLAY_SCALE)
      img.setRotation(0)
      img.clearTint()
      img.setDepth(depth)
      img.setBlendMode(Phaser.BlendModes.NORMAL)
      return img
    }
    return this.add
      .image(0, 0, texture)
      .setScale(SPRITE_DISPLAY_SCALE)
      .setDepth(depth)
      .setVisible(true)
      .setActive(true)
  }

  private releaseImage(pool: Phaser.GameObjects.Image[], img: Phaser.GameObjects.Image): void {
    img.setVisible(false)
    img.setActive(false)
    img.clearTint()
    pool.push(img)
  }

  private cleanup(): void {
    this.flushHiScore()
    this.time.removeAllEvents()
    this.input.keyboard?.off('keydown-M', this.onMuteKey)
    this.input.off('pointerdown', this.onPointerDown)
    this.input.off('pointermove', this.onPointerMove)
    this.input.off('pointerup', this.onPointerUp)
    this.input.off('pointerupoutside', this.onPointerUp)
    window.removeEventListener('blur', this.onWindowBlur)
    window.removeEventListener('pagehide', this.onPageHide)
    this.touchFlight?.resetInteraction()
    this.background?.destroy()
    this.effects?.destroy()
    if (this.bossShield?.scene) this.bossShield.destroy()
    sharedAudio.stopBgm()
    this.bulletMap.clear()
    this.enemyMap.clear()
    this.pickupMap.clear()
    this.bulletPool.length = 0
    this.enemyPool.length = 0
    this.shadowPool.length = 0
    this.pickupPool.length = 0
  }
}
