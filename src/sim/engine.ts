/**
 * Simulation entry points and per-step orchestration. OWNER: W1 (core-systems).
 * This is the ONLY module the renderer (GameScene) imports for game logic.
 */
import {
  CULL_MARGIN,
  PLAYER_INVULN_ON_BOMB,
  PLAYER_MAX_BOMBS,
  PLAYER_START_BOMBS,
  PLAYER_START_LIVES,
  PLAYER_START_X,
  PLAYER_START_Y,
  WORLD_H,
  WORLD_W,
} from './constants'
import { createRng, rngNext } from './rng'
import { addScore, saveHiScore } from './scoring'
import type { GameState, InputState } from './types'
import { updatePlayer } from './player'
import { updatePlayerWeapons } from './weapons'
import { updateSpawning, updateEnemies } from './enemies'
import { updateBoss } from './boss'
import { updatePickups } from './pickups'
import { resolveCollisions } from './collision'
import { TOTAL_STAGES } from './stages'

/** Creates a fresh game state ready for stepGame(). */
export function createGame(seed?: number, hiScore = 0): GameState {
  const s = seed ?? (Date.now() >>> 0)
  return {
    seed: s,
    rng: createRng(s),
    time: 0,
    phase: 'playing',
    stageIndex: 0,
    stageTime: 0,
    gameOver: false,
    player: {
      x: PLAYER_START_X,
      y: PLAYER_START_Y,
      alive: true,
      invuln: 1.5,
      respawnTimer: 0,
      weapon: 'vulcan',
      weaponLevel: 1,
      missileLevel: 0,
      bombs: PLAYER_START_BOMBS,
      fireCooldown: 0,
      missileCooldown: 0,
    },
    bullets: [],
    enemies: [],
    boss: null,
    pickups: [],
    spawnIndex: 0,
    nextId: 1,
    score: 0,
    hiScore,
    lives: PLAYER_START_LIVES,
    bombsUsed: 0,
    events: [],
  }
}

/**
 * Advances the simulation by dt seconds (dt = STEP = 1/60).
 * Must be deterministic for a given (seed, input sequence).
 *
 * Order (do not reorder without updating docs/ARCHITECTURE.md):
 *  1. guard: if state.gameOver || state.phase === 'clear' -> return
 *  2. state.time += dt; state.stageTime += dt
 *  3. updatePlayer(state, input, dt)
 *  4. updatePlayerWeapons(state, input, dt)
 *  5. updateSpawning(state, dt)
 *  6. updateEnemies(state, dt)
 *  7. updateBoss(state, dt)
 *  8. updateBullets(state, dt)
 *  9. updatePickups(state, dt)
 * 10. resolveCollisions(state)
 * 11. post: if state.boss && !state.boss.alive && state.phase === 'boss':
 *       emit { type: 'stageClear' }; if the current stage is not the final one,
 *       advance to the next stage (stageIndex++, stageTime = 0, spawnIndex = 0,
 *       boss = null, phase = 'playing', bombs +1 capped at PLAYER_MAX_BOMBS,
 *       emit { type: 'stageAdvance' }); otherwise phase = 'clear' + saveHiScore
 *     if state.gameOver: saveHiScore(state.hiScore)
 * 12. drop dead bullets (alive === false) from state.bullets
 *
 * Events accumulate in state.events; the renderer clears state.events after consuming them.
 */
export function stepGame(state: GameState, input: InputState, dt: number): void {
  if (!Number.isFinite(dt) || dt <= 0) return
  dt = Math.min(dt, 0.25)
  if (state.gameOver || state.phase === 'clear') return
  state.time += dt
  state.stageTime += dt
  updatePlayer(state, input, dt)
  updatePlayerWeapons(state, input, dt)
  updateSpawning(state, dt)
  updateEnemies(state, dt)
  updateBoss(state, dt)
  updateBullets(state, dt)
  updatePickups(state, dt)
  resolveCollisions(state)
  let hiScoreSaved = false
  if (state.boss && !state.boss.alive && state.phase === 'boss') {
    state.events.push({ type: 'stageClear' })
    if (state.stageIndex < TOTAL_STAGES - 1) {
      // Mid-run stage advance: the next stage timeline starts immediately.
      state.stageIndex += 1
      state.stageTime = 0
      state.spawnIndex = 0
      state.boss = null
      state.phase = 'playing'
      state.player.bombs = Math.min(PLAYER_MAX_BOMBS, state.player.bombs + 1)
      state.events.push({ type: 'stageAdvance', stage: state.stageIndex })
    } else {
      // Final stage boss defeated: the whole run is cleared.
      state.phase = 'clear'
      saveHiScore(state.hiScore)
      hiScoreSaved = true
    }
  }
  if (state.gameOver && !hiScoreSaved) saveHiScore(state.hiScore)
  state.bullets = state.bullets.filter((b) => b.alive)
  state.enemies = state.enemies.filter((e) => e.alive)
  state.pickups = state.pickups.filter((p) => p.alive)
}

const HOMING_TURN_RATE = 5

function steerHomingBullet(state: GameState, bullet: GameState['bullets'][number], dt: number): void {
  let nearest: { x: number; y: number } | null = null
  let bestD2 = Infinity

  for (const enemy of state.enemies) {
    if (!enemy.alive) continue
    const dx = enemy.x - bullet.x
    const dy = enemy.y - bullet.y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      bestD2 = d2
      nearest = enemy
    }
  }
  if (state.boss && state.boss.alive) {
    const dx = state.boss.x - bullet.x
    const dy = state.boss.y - bullet.y
    const d2 = dx * dx + dy * dy
    if (d2 < bestD2) {
      bestD2 = d2
      nearest = state.boss
    }
  }
  if (!nearest || bestD2 === 0) return

  const speed = Math.hypot(bullet.vx, bullet.vy)
  if (speed === 0) return

  const current = Math.atan2(bullet.vy, bullet.vx)
  const desired = Math.atan2(nearest.y - bullet.y, nearest.x - bullet.x)
  let diff = desired - current
  while (diff > Math.PI) diff -= Math.PI * 2
  while (diff < -Math.PI) diff += Math.PI * 2

  const maxTurn = HOMING_TURN_RATE * dt
  const angle = Math.abs(diff) <= maxTurn ? desired : current + Math.sign(diff) * maxTurn
  bullet.vx = Math.cos(angle) * speed
  bullet.vy = Math.sin(angle) * speed
}

/**
 * Moves every bullet by its velocity, steers homing bullets toward the nearest
 * enemy/boss, ticks age, culls off-screen bullets (CULL_MARGIN outside WORLD_W/H).
 */
export function updateBullets(state: GameState, dt: number): void {
  for (const b of state.bullets) {
    if (!b.alive) continue
    b.age += dt
    if (b.homing && b.owner === 'player') {
      steerHomingBullet(state, b, dt)
    }
    b.x += b.vx * dt
    b.y += b.vy * dt
    if (
      b.x < -CULL_MARGIN ||
      b.x > WORLD_W + CULL_MARGIN ||
      b.y < -CULL_MARGIN ||
      b.y > WORLD_H + CULL_MARGIN
    ) {
      b.alive = false
    }
  }
}

// Re-export helpers used by tests and tools. Workers: keep these exports stable.
export { addScore } from './scoring'
export { rngNext } from './rng'
export { PLAYER_INVULN_ON_BOMB }
