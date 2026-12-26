/**
 * Shared contracts for the pure-TS game simulation (no Phaser imports allowed here).
 *
 * OWNERSHIP: coordinator owns this file. Workers must NOT edit it.
 * If a change is required, ask the coordinator via Orca `ask`.
 */

export interface InputState {
  up: boolean
  down: boolean
  left: boolean
  right: boolean
  /** held while the fire key is down */
  fire: boolean
  /** true ONLY on the simulation step where the bomb key was pressed */
  bomb: boolean
}

/** Convenience factory used by tests and the scene. */
export function emptyInput(): InputState {
  return { up: false, down: false, left: false, right: false, fire: false, bomb: false }
}

export type WeaponType = 'vulcan' | 'laser'

export type PickupKind = 'red' | 'blue' | 'missile' | 'bomb' | 'medal'

export type EnemyKind = 'fighter' | 'diver' | 'heli' | 'turret' | 'tank' | 'boss'

/** Texture keys the renderer must provide (see docs/ARCHITECTURE.md). */
export type BulletTexture =
  | 'bullet-vulcan'
  | 'bullet-laser'
  | 'missile'
  | 'enemy-orb'
  | 'enemy-needle'
  | 'enemy-big'

export interface Bullet {
  id: number
  owner: 'player' | 'enemy'
  x: number
  y: number
  vx: number
  vy: number
  radius: number
  damage: number
  texture: BulletTexture
  /** pierces through enemies when true (laser) */
  pierce: boolean
  /** steers toward the nearest enemy when true */
  homing: boolean
  age: number
  alive: boolean
}

export interface Enemy {
  id: number
  kind: Exclude<EnemyKind, 'boss'>
  x: number
  y: number
  vx: number
  vy: number
  hp: number
  maxHp: number
  radius: number
  score: number
  /** seconds since spawn */
  age: number
  /** generic AI timer, reset by AI scripts as needed */
  timer: number
  /** generic AI state / phase number */
  phase: number
  fireTimer: number
  alive: boolean
  /** optional scripted destination (for entry paths / turret anchors) */
  targetX: number
  targetY: number
}

export interface BossState {
  x: number
  y: number
  hp: number
  maxHp: number
  /** 0 = entering, 1..3 = attack phases */
  phase: number
  timer: number
  fireTimer: number
  /** seconds since spawn */
  age: number
  alive: boolean
  radius: number
}

export interface Pickup {
  id: number
  kind: PickupKind
  x: number
  y: number
  vx: number
  vy: number
  age: number
  alive: boolean
}

export interface PlayerState {
  x: number
  y: number
  alive: boolean
  /** seconds of invulnerability remaining */
  invuln: number
  /** seconds until respawn; only meaningful while alive === false */
  respawnTimer: number
  weapon: WeaponType
  /** 1..MAX_WEAPON_LEVEL */
  weaponLevel: number
  /** 0..MAX_MISSILE_LEVEL */
  missileLevel: number
  /** 0..PLAYER_MAX_BOMBS */
  bombs: number
  fireCooldown: number
  missileCooldown: number
}

export type SfxName =
  | 'shoot_vulcan'
  | 'shoot_laser'
  | 'shoot_missile'
  | 'enemy_shoot'
  | 'explosion_small'
  | 'explosion_big'
  | 'player_hit'
  | 'powerup'
  | 'bomb'
  | 'boss_warn'
  | 'select'
  | 'stage_clear'

export type SimEvent =
  | { type: 'explosion'; x: number; y: number; scale: number }
  | { type: 'hit'; x: number; y: number }
  | { type: 'playerHit'; x: number; y: number }
  | { type: 'bomb'; x: number; y: number }
  | { type: 'powerup'; x: number; y: number; kind: PickupKind }
  | { type: 'bossWarn' }
  | { type: 'bossPhase'; phase: number }
  | { type: 'stageClear' }
  | { type: 'stageAdvance'; stage: number }
  | { type: 'sfx'; name: SfxName }
  | { type: 'shake'; intensity: number }

export interface RngState {
  /** unsigned 32-bit LCG state */
  s: number
}

export interface GameState {
  seed: number
  rng: RngState
  /** simulation time in seconds since start */
  time: number
  /** 'playing' = stage waves, 'boss' = boss fight, 'clear' = all stages cleared */
  phase: 'playing' | 'boss' | 'clear'
  /** index of the current stage in STAGES (0-based) */
  stageIndex: number
  /** seconds on the CURRENT stage timeline (reset to 0 on stage advance) */
  stageTime: number
  /** set once the player has no lives left and no ship remains */
  gameOver: boolean
  player: PlayerState
  bullets: Bullet[]
  enemies: Enemy[]
  boss: BossState | null
  pickups: Pickup[]
  /** index of the next SpawnEvent in the stage timeline */
  spawnIndex: number
  /** monotonic id source for bullets/enemies/pickups */
  nextId: number
  score: number
  hiScore: number
  /** reserve ships, NOT counting the ship currently on screen */
  lives: number
  bombsUsed: number
  events: SimEvent[]
}

/** A single player-bullet spawn descriptor returned by weapon pattern functions. */
export interface ShotSpec {
  /** horizontal offset from the player, in px */
  offsetX: number
  /** horizontal velocity, px/s */
  vx: number
  /** vertical velocity, px/s (negative = up) */
  vy: number
  damage: number
  radius: number
  texture: BulletTexture
  pierce?: boolean
  homing?: boolean
}

export interface SpawnEvent {
  /** seconds on the stage timeline when this event fires */
  time: number
  kind: Exclude<EnemyKind, 'boss'>
  x: number
  y: number
  /** number of enemies to spawn (default 1) */
  count?: number
  /** seconds between each spawned enemy (default 0) */
  interval?: number
  /** overrides the default hp for this kind */
  hp?: number
  /** optional scripted destination used by enemy AI */
  targetX?: number
  targetY?: number
}

/** Visual theme per stage: drives background palette, enemy tint and boss style. */
export type StageTheme = 'coast' | 'sea' | 'storm' | 'reef' | 'trench' | 'nest'

export interface StageDef {
  name: string
  /** total timeline length in seconds before boss warning */
  duration: number
  spawns: SpawnEvent[]
  /** time when the boss warning / boss fight begins */
  bossEnterTime: number
  /** boss max HP for this stage (default 3600 when omitted) */
  bossMaxHp?: number
  /** visual/skill theme for this stage (default 'coast' when omitted) */
  theme?: StageTheme
}
