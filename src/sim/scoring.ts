/**
 * Scoring + high score persistence. OWNER: W1 (core-systems).
 */
import type { GameState } from './types'

/** Adds points to the score and keeps hiScore at least equal to score. */
export function addScore(state: GameState, points: number): void {
  if (!Number.isFinite(points)) return
  state.score += points
  if (state.score > state.hiScore) state.hiScore = state.score
}

const HI_SCORE_KEY = 'mantaray.hiscore.v1'

export function loadHiScore(): number {
  try {
    const raw = globalThis.localStorage?.getItem(HI_SCORE_KEY)
    if (raw === null || raw === undefined || raw === '') return 0
    const n = Number(raw)
    if (!Number.isFinite(n) || n <= 0) return 0
    return Math.floor(n)
  } catch {
    return 0
  }
}

/**
 * Saves the hi-score, preserving any existing stored record: a lower score
 * never overwrites a higher stored best.
 */
export function saveHiScore(score: number): void {
  try {
    const current = loadHiScore()
    const n = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0
    globalThis.localStorage?.setItem(HI_SCORE_KEY, String(Math.max(n, current)))
  } catch {
    /* ignore */
  }
}
