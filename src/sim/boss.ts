/**
 * Stage 1 boss: entry, multi-phase attack patterns, damage, death. OWNER: W3 (enemies-stage).
 */
import type { BossState, GameState } from './types'

/** Creates the boss at the top of the playfield and stores it in state.boss. */
export function spawnBoss(state: GameState): void {
  // TODO(W3)
}

/** Per-step boss update: entry movement, phase transitions (emit bossPhase), bullet patterns. */
export function updateBoss(state: GameState, dt: number): void {
  // TODO(W3)
}

/**
 * Applies damage to state.boss.
 * - emits { type: 'hit', ... }
 * - on death: alive = false, explosion events, big sfx, add SCORE_BOSS score
 *   (phase transition to 'clear' is handled by engine.ts)
 */
export function damageBoss(
  state: GameState,
  boss: BossState,
  damage: number,
  hitX: number,
  hitY: number,
): void {
  // TODO(W3)
}
