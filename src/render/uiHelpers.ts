/**
 * Pure, Node-safe presentation helpers shared by Title / Hud / GameOver /
 * Game scenes. OWNER: W4/W6 (render-audio / qa-polish).
 *
 * This module intentionally has NO Phaser / DOM imports so the vitest Node
 * environment can import it without loading Phaser (`phaser` touches `window`
 * at module load).
 */
import type { PickupKind } from '../sim/types'

const MONO = '"Courier New", "Lucida Console", monospace'

/** Font stack used by every HUD / menu text object. */
export const UI_FONT = MONO

/** Formats a score as a zero-padded 7-digit arcade score (never negative/NaN). */
export function padScore(n: number, width = 7): string {
  const v = Math.max(0, Math.floor(Number.isFinite(n) ? n : 0))
  return String(v).padStart(Math.max(1, Math.floor(width)), '0')
}

/** Rank badge for the game-over results panel. */
export interface ScoreRank {
  rank: string
  color: string
}

/** Maps a score to the arcade rank letter + colour. */
export function rankForScore(score: number): ScoreRank {
  const s = Number.isFinite(score) ? Math.max(0, score) : 0
  if (s >= 100000) return { rank: 'S', color: '#fde047' }
  if (s >= 50000) return { rank: 'A', color: '#86efac' }
  if (s >= 20000) return { rank: 'B', color: '#67e8f9' }
  if (s >= 5000) return { rank: 'C', color: '#cbd5e1' }
  return { rank: 'D', color: '#94a3b8' }
}

/**
 * True only when this run strictly beat the previous best (a tie with the
 * previous record is NOT a new record). `previousHiScore` must be the score
 * loaded BEFORE the run started (captured in GameScene.create()).
 */
export function isNewRecord(score: number, previousHiScore: number): boolean {
  const s = Number.isFinite(score) ? Math.max(0, Math.floor(score)) : 0
  const prev = Number.isFinite(previousHiScore)
    ? Math.max(0, Math.floor(previousHiScore))
    : 0
  return s > 0 && s > prev
}

/** HUD toast label for a collected powerup. */
export function powerupLabel(kind: PickupKind): string {
  switch (kind) {
    case 'red':
      return 'VULCAN UP!'
    case 'blue':
      return 'LASER UP!'
    case 'missile':
      return 'MISSILE +1'
    case 'bomb':
      return 'BOMB +1'
    case 'medal':
      return 'MEDAL +500'
  }
}

/** Consistent mute indicator label across Title / Game HUD / GameOver. */
export function muteLabel(muted: boolean): string {
  return `[M] SOUND: ${muted ? 'OFF' : 'ON'}`
}
