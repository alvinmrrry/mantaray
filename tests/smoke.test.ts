import { describe, expect, it } from 'vitest'
import { PLAYER_START_X, WORLD_H, WORLD_W } from '../src/sim/constants'
import { createGame } from '../src/sim/engine'
import { emptyInput } from '../src/sim/types'

describe('scaffold smoke', () => {
  it('creates a valid initial game state', () => {
    const state = createGame(1234, 500)
    expect(state.player.x).toBe(PLAYER_START_X)
    expect(state.player.alive).toBe(true)
    expect(state.phase).toBe('playing')
    expect(state.hiScore).toBe(500)
    expect(WORLD_W).toBeGreaterThan(0)
    expect(WORLD_H).toBeGreaterThan(WORLD_W)
  })

  it('runs a step without throwing', () => {
    const state = createGame(1234)
    expect(() => stepOnce(state)).not.toThrow()
  })
})

import { stepGame } from '../src/sim/engine'
import { STEP } from '../src/sim/constants'
import type { GameState } from '../src/sim/types'

function stepOnce(state: GameState): void {
  stepGame(state, emptyInput(), STEP)
}
