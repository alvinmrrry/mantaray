/**
 * Deterministic RNG (LCG). OWNER: W1 (core-systems).
 * Pure functions only; simulation determinism depends on these.
 */
import type { RngState } from './types'

export function createRng(seed: number): RngState {
  return { s: (seed >>> 0) || 1 }
}

/** Returns a float in [0, 1). */
export function rngNext(rng: RngState): number {
  // TODO(W1): proper LCG, e.g. s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 2**32
  rng.s = (Math.imul(rng.s, 1664525) + 1013904223) >>> 0
  return rng.s / 4294967296
}

export function rngRange(rng: RngState, min: number, max: number): number {
  return min + (max - min) * rngNext(rng)
}

/** Inclusive integer range. */
export function rngInt(rng: RngState, min: number, max: number): number {
  return Math.floor(rngRange(rng, min, max + 1))
}
