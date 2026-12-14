# Render / Audio notes (W4)

## Audio lifecycle

- `sharedAudio` in `src/audio/AudioSystem.ts` is a module-level `AudioSystem` singleton used by
  `TitleScene`, `GameScene` and `GameOverScene`. Scenes never call `destroy()` on it, so the
  `AudioContext` is created once and reused.
- The `AudioContext` is created/resumed lazily on the first `play()` / `startBgm()` call.
  `TitleScene` calls `sharedAudio.play('select')` and `sharedAudio.startBgm()` inside the Enter
  keydown handler, so it is created within a user gesture.
- BGM is one looping 4-bar, 140 BPM 16th-note sequencer (bassline + square arpeggio + noise
  kick/snare/hi-hats) scheduled with a 25 ms `setInterval` lookahead (~120 ms). `startBgm()` is
  idempotent, so there is never a duplicate loop.
- `GameScene` stops BGM in its `SHUTDOWN` cleanup (which also runs when transitioning to
  `GameOver`), and `GameOverScene` also calls `stopBgm()` on create. Returning to Title and
  pressing Enter restarts it. `GameOverScene` Enter also plays `select` to re-unlock audio.
- All methods are safe no-ops when `AudioContext` is unavailable (Node/vitest).
- Mute state lives in `sharedAudio`; `M` toggles it on Title (and also on GameOver / Game).

## Rendering

- `buildTextures(scene)` paints every key in `REQUIRED_TEXTURES` (plus effect/background keys)
  onto 2D canvases with deterministic pixel recipes (no external assets, no `Math.random`).
  Pure key/size metadata lives in `src/render/textureSpec.ts` so Node tests can import it without
  loading Phaser (`phaser` touches `window` at module load).
- `Background` uses three vertically-tiled `TileSprite` layers baked deterministically into
  textures: water 70 px/s, islands 105 px/s, clouds 150 px/s, at negative depth (behind gameplay).
- `Effects` uses `ObjectPool` (`src/render/pool.ts`) for `glow` / `spark` / `explosion` /
  `shockwave` sprites with ADD blend at depth 60 (above gameplay, below the HUD scene). It
  consumes all `SimEvent`s; `bossWarn`/`powerup` are forwarded to the HUD via `GameScene` and
  `sfx` events go to audio.
- `GameScene` keys bullets/enemies/pickups by sim entity id and recycles `Phaser.GameObjects.Image`
  instances from per-type pools. Player/boss hit flashes are detected locally by watching HP
  decrease between frames. `state.events` is spliced once per frame after stepping.
- `GameScene` owns the fixed-step accumulator (`STEP = 1/60`, delta clamped to 100 ms), and the
  bomb edge is latched in `bombQueued` so it fires on the first sub-step of a frame (and is never
  lost if the accumulator has no full step that frame).
- `HudScene` launches alongside `GameScene`, polls `getState()` / `isPaused()` and the
  `getBanner()` / `getToast()` helpers on `GameScene`; it is defensive when `Game` does not exist.

## Known follow-ups

- No headless browser is available in the worker environment, so visual tuning was verified by
  typecheck/tests/build and code review rather than screenshots.
- Sim events `bossPhase` only trigger a red camera flash; per-phase boss visuals depend on W3's
  final boss phase data.
