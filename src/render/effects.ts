/**
 * Visual effects driven by SimEvents: explosions, hit sparks, screen shake,
 * bomb flash, trails. OWNER: W4 (render-audio).
 */
import type Phaser from 'phaser'
import type { SimEvent } from '../sim/types'

export class Effects {
  constructor(scene: Phaser.Scene) {
    // TODO(W4): set up particle emitters / sprite pools
    void scene
  }

  /** Consume the events emitted by the simulation this frame. */
  handle(_events: SimEvent[]): void {
    // TODO(W4): explosion, hit, playerHit, bomb, shake, bossPhase, stageClear visuals
  }

  update(_dt: number): void {
    // TODO(W4)
  }

  destroy(): void {
    // TODO(W4)
  }
}
