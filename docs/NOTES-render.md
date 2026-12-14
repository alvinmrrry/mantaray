# Render / Audio notes (W4 + W6 QA polish)

## Audio lifecycle

- `sharedAudio` in `src/audio/AudioSystem.ts` is a module-level `AudioSystem` singleton used by
  `TitleScene`, `GameScene`, `HudScene` and `GameOverScene`. Scenes never call `destroy()` on it, so
  the `AudioContext` is created once and reused.
- The `AudioContext` is created/resumed lazily on the first `play()` / `startBgm()` call.
  `TitleScene` calls `sharedAudio.play('select')` and `sharedAudio.startBgm()` inside the Enter
  keydown handler, so it is created within a user gesture. `resume()` rejections and `close()`
  rejections are swallowed so blocked autoplay never produces unhandled promise rejections.
- BGM is one looping 4-bar, 140 BPM 16th-note sequencer (bassline + square arpeggio + noise
  kick/snare/hi-hats) scheduled with a 25 ms `setInterval` lookahead (~120 ms). `startBgm()` is
  idempotent (`bgmPlaying` guard), `stopBgm()` clears the one timer and resets the step cursor, and
  `isBgmPlaying()` exposes state for QA/tests. There is never a duplicate loop.
- `GameScene` stops BGM in its `SHUTDOWN` cleanup (which runs on transition to `GameOver`);
  `GameOverScene` also stops it on create. Returning to Title and pressing Enter restarts it.
  `GameOverScene` Enter plays `select` to re-unlock audio.
- Mute state lives in `sharedAudio`; `M` toggles it on Title, in Game and on GameOver. Title and
  GameOver show `[M] SOUND: ON/OFF`; the in-game HUD has a bottom-right indicator that turns amber
  while muted so the toggle has visible feedback during play. Unmuting plays the `select` blip.
- All methods are safe no-ops when `AudioContext` is unavailable (Node/vitest).

## Rendering

- `buildTextures(scene)` paints every key in `REQUIRED_TEXTURES` (plus effect/background keys)
  onto 2D canvases with deterministic pixel recipes (no external assets, no `Math.random`). Pure
  key/size metadata lives in `src/render/textureSpec.ts` so Node tests can import it without
  loading Phaser (`phaser` touches `window` at module load).
- `Background` uses three vertically-tiled `TileSprite` layers baked deterministically into
  textures: water 70 px/s, islands 105 px/s, clouds 150 px/s, at negative depth (behind gameplay).
- `Effects` uses `ObjectPool` (`src/render/pool.ts`) for `glow` / `spark` / `explosion` /
  `shockwave` sprites with ADD blend at depth 60 (above gameplay, below the HUD scene). It
  consumes all `SimEvent`s; `bossWarn`/`powerup` are forwarded to the HUD via `GameScene` and
  `sfx` events go to audio. `activeCount` / `pooledCount` getters expose pool state for the soak
  check.
- `GameScene` keys bullets/enemies/pickups by sim entity id and recycles `Phaser.GameObjects.Image`
  instances from per-type pools. Boss depth is 9 (above regular enemies at 8, below pickups 10,
  bullets 12 and player 16) so ordinary enemies never draw over the boss. Player/boss hit flashes
  are detected locally by watching HP decrease between frames. `state.events` is spliced once per
  frame after stepping.
- `GameScene` owns the fixed-step accumulator (`STEP = 1/60`, delta clamped to 100 ms), and the
  bomb edge is latched in `bombQueued` so it fires on the first sub-step of a frame (and is never
  lost if the accumulator has no full step that frame). While paused, X/K are still polled with
  `JustDown()` and discarded so a key press during pause cannot become a stale bomb edge after
  resume; `bombQueued` is also cleared on pause/resume toggles. OS key-repeat does not re-trigger a
  held bomb.
- Pause toggling happens before the paused early-return, so `P`/`Esc` works while paused. The HUD
  is a separate scene launched above `Game`; its pause overlay dims the playfield, shows `PAUSED`
  and help text, and says above all gameplay/effects. HUD text is laid out for the logical 480×800
  canvas and scales with Phaser's FIT mode.
- `TitleScene` / `GameScene` / `GameOverScene` register `keydown-M` listeners and explicitly remove
  them and their `Background` in their `SHUTDOWN` handlers. Phaser's keyboard plugin already clears
  keys/listeners on scene shutdown, and the explicit cleanup keeps restart behaviour obvious and
  duplicate-free. `GameScene.create()` resets all maps/pools/timers/flags; the HUD is started once
  per game and stopped before GameOver, so `Title → Game → GameOver → Title → Game` leaves one HUD,
  one BGM loop and one fresh simulation.
- Game-over results receive `newRecord` computed from the pre-run hi-score captured in
  `GameScene.create()` (`score > previousBest` strictly; a tie is not a record). `GameOverScene`
  resets `newRecordText = null` at the start of `create()` so a later lower-score run never
  animates a destroyed Text object.
- Pure presentation helpers live in `src/render/uiHelpers.ts` (`padScore`, `rankForScore`,
  `isNewRecord`, `powerupLabel`, `muteLabel`) so the vitest Node suite can test them without
  importing Phaser.
- `BootScene` installs a DEV-only `window.__mantaray = { game, audio }` handle when
  `import.meta.env.DEV` is true. It is statically stripped from production builds and is only used
  by `scripts/browser-smoke.mjs`.

## Browser QA findings (W6, Orca embedded browser + dev server)

Real-browser QA was performed on the Vite dev server (`http://127.0.0.1:5173/`) using Orca's
embedded browser (`orca` CLI: `tab create`, `screenshot`, `eval`, `keypress`, `console`,
`viewport`). Screenshots were saved under `/tmp/orca-browser-screenshots/` and the automated smoke
run copied its captures to `/tmp/mantaray-smoke-<timestamp>/`.

Verified visually and programmatically:

- Title screen renders with readable title, controls panel, hi-score, blinking PRESS ENTER and
  `[M] SOUND: ON/OFF`; Enter starts gameplay and BGM; no console errors/warnings.
- In game: movement (Arrows/WASD via held keys), fire (hold Z), bomb (X), pause (P and Esc) with
  PAUSED overlay and frozen sim time, HUD updates (score, hi-score, lives, bombs, weapon/missile
  levels, boss HP bar, warning banner, powerup toast, mute indicator), and no stale/duplicate HUD.
- Bomb edge behaviour: one press = one bomb, holding X (including a synthetic repeat keydown) does
  not repeat; pressing X while paused does not fire a bomb after resuming (W7 regression).
- Result screens: defeat, tie-with-previous-best (no NEW RECORD), victory (`STAGE CLEAR!` /
  `MISSION COMPLETE`), and a genuine NEW RECORD when the pre-run best is beaten. A following
  zero-score run renders cleanly without a stale NEW RECORD object.
- Restart flows `Title → Game` twice and `GameOver → Title → Game` show a single HUD/score bar,
  fresh state (score 0, lives ×2, bombs ×2), BGM restarting once, and no console errors.
- Mute toggles on Title/Game/GameOver; HUD indicator switches between `SOUND: ON` and amber
  `SOUND: OFF`.
- Window blur resets held keys (no stuck movement/fire); returning focus resumes normally.
- FIT scaling checked at 480×800 (1:1), ~900×600 (centered 360×600) and the default desktop
  viewport; canvas stays crisp and HUD/text remain readable.
- 60 s soak (invulnerable, continuous fire, sweeping movement): samples showed maps/pools bounded
  and plateauing (max bullets map 44, pooled bullets 29, pooled enemies 7, pickups 1, effect pool
  plateaued at 118; no console errors/warnings).
- Deployed Pages build (`https://alvinmrrry.github.io/mantaray/`) loaded, title and game started and
  played with no console errors (it reflects the current `main` presentation layer).

Issues found and fixed in this pass:

1. `GameOverScene` always showed `★ NEW RECORD ★` for any positive score (`score >= hiScore` after
   hi-score had already been raised) and did not reset `newRecordText` between runs. Now GameScene
   captures `loadHiScore()` before the run, passes `newRecord` based on a strict `>` comparison, and
   GameOver resets `newRecordText` in `create()` (also fixed the W7 review finding).
2. Pressing X/K while paused could leave Phaser's `Key._justDown` flag set and fire a bomb on the
   first frame after resume. Paused frames now poll/discard X/K and clear `bombQueued` on
   pause/resume toggles (W7 review finding).
3. In-game mute had no visible HUD feedback; added a bottom-right `[M] SOUND: ON/OFF` indicator
   (amber when muted, drawn above the pause dim) and made unmuting in Game play the select blip.
4. Boss sprite depth (6) was below regular enemies (8); raised to 9 so enemies do not draw on top
   of the boss while remaining below pickups/bullets/player.
5. Explicit `keydown-M` listener removal on scene shutdown; `AudioSystem.destroy()` now catches a
   rejected `ctx.close()` promise; `stopBgm()` fully resets its scheduler cursor.
6. Extracted pure UI helpers into `src/render/uiHelpers.ts` and added Node tests (helpers +
   AudioSystem lifecycle with a fake WebAudio context).

Known limitations / follow-ups:

- Audio behaviour was verified by state, lifecycle unit tests with a fake AudioContext and by
  checking for console errors; the subjective sound mix/levels were not auditioned by ear in this
  environment.
- Touch/mobile controls are intentionally out of scope (desktop keyboard only).
- The deployed GitHub Pages site reflects the pre-PR `main`; the fixes above ship once this branch
  is merged and Pages redeploys.
- Effect pools retain their peak sprite count for reuse during a game session (bounded, measured
  above); they are destroyed and recreated per `GameScene` lifecycle.
- No automated CI browser run: `scripts/browser-smoke.mjs` needs a running dev server and Orca's
  embedded browser, so it is a local QA tool rather than part of `npm test`.
