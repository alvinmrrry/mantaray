/**
 * Simulation entry points and per-step orchestration. OWNER: W1 (core-systems).
 * This is the ONLY module the renderer (GameScene) imports for game logic.
 */
import {
  CULL_MARGIN,
  PLAYER_INVULN_ON_BOMB,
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

/** Creates a fresh game state ready for stepGame(). */
export function createGame(seed?: number, hiScore = 0): GameState {
  const s = seed ?? (Date.now() >>> 0)
  return {
    seed: s,
    rng: createRng(s),
    time: 0,
    phase: 'playing',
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
 *  2. state.time += dt
 *  3. updatePlayer(state, input, dt)
 *  4. updatePlayerWeapons(state, input, dt)
 *  5. updateSpawning(state, dt)
 *  6. updateEnemies(state, dt)
 *  7. updateBoss(state, dt)
 *  8. updateBullets(state, dt)
 *  9. updatePickups(state, dt)
 * 10. resolveCollisions(state)
 * 11. post: if state.boss && !state.boss.alive && state.phase === 'boss':
 *       state.phase = 'clear'; emit { type: 'stageClear' }; saveHiScore(state.hiScore)
 *     if state.gameOver: saveHiScore(state.hiScore)
 * 12. drop dead bullets (alive === false) from state.bullets
 *
 * Events accumulate in state.events; the renderer clears state.events after consuming them.
 */
export function stepGame(state: GameState, input: InputState, dt: number): void {
  if (state.gameOver || state.phase === 'clear') return
  state.time += dt
  updatePlayer(state, input, dt)
  updatePlayerWeapons(state, input, dt)
  updateSpawning(state, dt)
  updateEnemies(state, dt)
  updateBoss(state, dt)
  updateBullets(state, dt)
  updatePickups(state, dt)
  resolveCollisions(state)
  if (state.boss && !state.boss.alive && state.phase === 'boss') {
    state.phase = 'clear'
    state.events.push({ type: 'stageClear' })
    saveHiScore(state.hiScore)
  }
  if (state.gameOver) saveHiScore(state.hiScore)
  state.bullets = state.bullets.filter((b) => b.alive)
}

/**
 * Moves every bullet by its velocity, steers homing bullets toward the nearest
 * enemy/boss, ticks age, culls off-screen bullets (CULL_MARGIN outside WORLD_W/H).
 */
export function updateBullets(state: GameState, dt: number): void {
  // TODO(W1): movement, homing steering, culling. Homing: find nearest live target
  // (enemies + boss) and rotate velocity toward it at a turn rate; damage/radius unchanged.
  for (const b of state.bullets) {
    if (!b.alive) continue
    b.age += dt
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
