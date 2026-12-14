/**
 * Scoring + high score persistence. OWNER: W1 (core-systems).
 */
import type { GameState } from './types'

/** Adds points to the score and keeps hiScore at least equal to score. */
export function addScore(state: GameState, points: number): void {
  state.score += points
  if (state.score > state.hiScore) state.hiScore = state.score
}

const HI_SCORE_KEY = 'mantaray.hiscore.v1'

export function loadHiScore(): number {
  // TODO(W1): read from localStorage, guard against missing storage and invalid values
  try {
    const raw = globalThis.localStorage?.getItem(HI_SCORE_KEY)
    const n = raw ? Number.parseInt(raw, 10) : 0
    return Number.isFinite(n) && n > 0 ? n : 0
  } catch {
    return 0
  }
}

export function saveHiScore(score: number): void {
  // TODO(W1): persist to localStorage, guard against missing storage
  try {
    globalThis.localStorage?.setItem(HI_SCORE_KEY, String(Math.max(0, Math.floor(score))))
  } catch {
    /* ignore */
  }
}
