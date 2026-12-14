/**
 * WebAudio synthesized sound effects + stage BGM. OWNER: W4 (render-audio).
 * No external audio assets: synthesize everything with oscillators/noise.
 */
import type { SfxName } from '../sim/types'

export class AudioSystem {
  // TODO(W4): lazy-create AudioContext on first user gesture, master gain, mute toggle,
  // synth recipes for every SfxName, looping BGM sequencer.

  play(_name: SfxName): void {
    // TODO(W4)
  }

  startBgm(): void {
    // TODO(W4)
  }

  stopBgm(): void {
    // TODO(W4)
  }

  setMuted(_muted: boolean): void {
    // TODO(W4)
  }

  destroy(): void {
    // TODO(W4)
  }
}
