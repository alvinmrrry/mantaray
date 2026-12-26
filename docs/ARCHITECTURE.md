# Mantaray Architecture & Parallel-Development Contract

Mantaray is a Raiden-style vertical shoot 'em up: **Phaser 3 (WebGL) renders, a pure TypeScript
simulation decides**. The simulation (`src/sim/**`) has **no Phaser imports** and is fully
deterministic and unit-testable. Rendering reads `GameState` and consumes `SimEvent`s.

```
src/
  main.ts                Phaser bootstrap                       [coordinator, frozen]
  sim/                   PURE game simulation (no Phaser!)      -> unit tested with vitest
    types.ts             ALL shared types                       [coordinator, frozen]
    constants.ts         world + balance constants              [coordinator, frozen in Phase 1]
    rng.ts math.ts scoring.ts pickups.ts collision.ts engine.ts [W1 core-systems]
    player.ts weapons.ts                                        [W2 player-weapons]
    enemies.ts boss.ts stage1.ts                                [W3 enemies-stage]
  scenes/ render/ audio/ Phaser presentation                    [W4 render-audio]
  audio/AudioSystem.ts
tests/                   vitest tests, one file per area        (each worker adds its own)
docs/                    this contract, worker notes
```

## Hard rules for every worker

1. **Only edit files you own** (table below) plus new tests under `tests/`. Never edit
   `src/sim/types.ts`, `src/sim/constants.ts`, `src/main.ts`, `package.json`, `vite.config.ts`,
   `tsconfig.json`, `.github/**`. Those are coordinator-owned.
2. If the contract (a type, an exported function signature, or the texture list) is missing
   something, **ask the coordinator** with the Orca `ask` tool instead of editing shared files.
3. Do **not add dependencies**. Everything you need is Phaser 3.90 + TypeScript + vitest.
4. Keep exported function names/signatures from the scaffold. Internals are yours.
5. `npm run typecheck && npm test && npm run build` must pass before you open a PR.
6. Do not use `git push --force`. Push to a fresh branch and open a PR against `main`.
7. Coordinate system: world 480x800, origin top-left, +x right, +y **down**; player bullets fly
   with negative `vy`. Angles: 0 = +x (right), PI/2 = +y (down).

## Simulation contract

`GameState` and friends live in `src/sim/types.ts`. Key points:

- `state.events` accumulates `SimEvent`s; the renderer consumes and clears them once per frame.
  The simulation never clears `state.events` itself.
- `state.nextId++` is the only id source.
- Time is seconds; `stepGame` is called at a fixed `STEP = 1/60`.
- `state.phase`: `'playing'` (stage waves) → `'boss'` → `'clear'`. `state.gameOver` is a separate
  flag set when the player runs out of ships.
- `state.stageIndex` indexes the current stage in `STAGES` (0-based); `state.stageTime` is the
  seconds on the CURRENT stage timeline (reset to 0 when a stage is cleared and the next one
  starts). `state.time` stays cumulative (seconds since run start) for stats/debug.
- `state.lives` = reserve ships (not counting the ship currently on screen).
- Player hitbox radius = `PLAYER_HIT_RADIUS` (6 px), even though the sprite is bigger.
  Enemy/bullet collision radii come from `Bullet.radius`, `Enemy.radius`, `BossState.radius`.

### Step order (`engine.ts`, owned by W1)

```
guard (gameOver || clear) -> time += dt; stageTime += dt
-> updatePlayer -> updatePlayerWeapons -> updateSpawning -> updateEnemies
-> updateBoss -> updateBullets -> updatePickups -> resolveCollisions
-> post: boss death emits stageClear; if stageIndex < TOTAL_STAGES - 1 advance to the next
   stage (stageIndex++, stageTime = 0, spawnIndex = 0, boss = null, phase = 'playing',
   bombs +1 capped at PLAYER_MAX_BOMBS, emit stageAdvance); otherwise phase = 'clear'
   + saveHiScore; gameOver saves hiScore
-> filter out dead bullets, dead enemies, dead pickups (alive === false)
```

### Module APIs (contract — keep signatures; internals are the owner's)

**W1 — `src/sim/rng.ts`, `math.ts`, `scoring.ts`, `pickups.ts`, `collision.ts`, `engine.ts`**

```ts
createRng(seed): RngState
rngNext(rng): number            // [0,1)
rngRange(rng, min, max): number
rngInt(rng, min, max): number   // inclusive
clamp(v, min, max): number
dist2(ax, ay, bx, by): number
angleTo(ax, ay, bx, by): number

addScore(state, points): void
loadHiScore(): number
saveHiScore(score): void

spawnPickup(state, x, y, kind): Pickup
updatePickups(state, dt): void
collectPickup(state, pickup): void

circleHit(ax, ay, ar, bx, by, br): boolean
resolveCollisions(state): void

updateBullets(state, dt): void  // movement, homing steering, culling
createGame(seed?, hiScore?): GameState
stepGame(state, input, dt): void
```

**W2 — `src/sim/player.ts`, `src/sim/weapons.ts`**

```ts
updatePlayer(state, input, dt): void
hitPlayer(state): void

vulcanPattern(level): ShotSpec[]
laserPattern(level): ShotSpec[]
missilePattern(level): ShotSpec[]
updatePlayerWeapons(state, input, dt): void
useBomb(state): void
```

**W3 — `src/sim/enemies.ts`, `src/sim/boss.ts`, `src/sim/stage1.ts`, `src/sim/stages.ts`**

```ts
updateSpawning(state, dt): void
spawnEnemy(state, ev: SpawnEvent, x?, y?): Enemy
updateEnemies(state, dt): void
damageEnemy(state, enemy, damage, hitX, hitY): void
spawnEnemyBullet(state, x, y, vx, vy, texture, radius, damage): Bullet

spawnBoss(state): void
updateBoss(state, dt): void
damageBoss(state, boss, damage, hitX, hitY): void

STAGE1: StageDef
STAGES: StageDef[]  // 6 stages, index matches GameState.stageIndex
TOTAL_STAGES: number
// StageDef.theme: StageTheme ('coast'|'sea'|'storm'|'reef'|'trench'|'nest') drives
// background tint, enemy tint, boss style texture/scale and boss skill modifiers.
```

Boss skills per theme (`THEME_BOSS_SKILLS` + `THEME_BOSS_STRAFE` in `boss.ts`) vary fan
spread, ring spin/count and strafing movement while keeping bullet density at the
stage-1 baseline so the autopilot balance tests hold.

**W4 — `src/scenes/*`, `src/render/*`, `src/audio/*`** (presentation, no sim edits)

```ts
// engine contract used by GameScene
createGame(seed?, hiScore?): GameState
stepGame(state, input, dt): void
// scoring
loadHiScore(): number
// textures: buildTextures(scene) creates ALL REQUIRED_TEXTURES (see src/render/textures.ts)
// plus boss style variants per stage theme (boss-sea/boss-storm/boss-reef/
// boss-trench/boss-nest, palette-blended copies of the base boss)
// theme metadata: BOSS_THEME_TEXTURES / THEME_BG_TINTS / THEME_ENEMY_TINTS /
// THEME_BOSS_SCALES in src/render/textureSpec.ts (pure, vitest-safe)
// Background.setTheme(theme) tints parallax layers; GameScene applies enemy/boss
// theme tint/scale/variant textures from the current stageIndex theme
```

## Gameplay design (v0.1)

### Player
- 8-direction movement with `PLAYER_SPEED`, clamped to the playfield.
- Main weapon: `vulcan` (red, spread) or `laser` (blue, fast, piercing) at levels 1–3.
- Secondary: homing missiles at levels 0–3.
- Bombs 0–5: clears all enemy bullets, heavy screen-wide damage, brief invulnerability.
- Lives: 1 ship on screen + `state.lives` reserve (starts at 2 → 3 ships per credit).
  On hit while vulnerable: explosion + sfx, lose ship; if reserve > 0, respawn after
  `PLAYER_RESPAWN_DELAY` with `PLAYER_INVULN_ON_RESPAWN`; else `state.gameOver = true`.

### Pickups (dropped by enemies, drift down)
- `red` → switch to / level up Vulcan (max 3)
- `blue` → switch to / level up Laser (max 3)
- `missile` → missile level +1 (max 3)
- `bomb` → bombs +1 (max `PLAYER_MAX_BOMBS`; score bonus if already full)
- `medal` → +`SCORE_MEDAL`
- All emit `{ type: 'powerup', x, y, kind }` + `{ type: 'sfx', name: 'powerup' }`.
- Magnet: walk toward the player when within `PICKUP_MAGNET_RADIUS`.

### Enemies (W3)
| kind | role | suggested behavior |
|---|---|---|
| `fighter` | formation fodder | enters in a line/V, holds formation, aimed single shots |
| `diver` | pressure | fast swooping arc / sine path across the screen, occasional shot |
| `heli` | mid enemy | slow descent, stops, fires 3-way spread, drops powerup sometimes |
| `turret` | ground obstacle | stationary at target position, aimed bursts |
| `tank` | ground heavy | drives sideways along the bottom half, lobs slow heavy shots |
| boss | stage boss | enters top-center, 3 phases (see below) |

Enemy bullets: use `'enemy-orb'` (round), `'enemy-needle'` (fast aimed), `'enemy-big'` (slow heavy).
Drops: mostly `medal`, occasional `red`/`blue`/`missile`/`bomb`. Tune so the first 30 s give the
player at least 2–3 powerups.

### Stage 1 (W3, `stage1.ts`)
- ~60–75 s timeline, escalating: fighter formations → divers → turrets/tanks → helis + mixed waves
- `bossEnterTime` ends the wave phase: `updateSpawning` emits `{ type: 'bossWarn' }`, sets
  `state.phase = 'boss'`, spawns the boss (a short warning delay before spawn is fine).
- `STAGE1.spawns` MUST be **pre-expanded: one `SpawnEvent` per enemy**, sorted by `time`
  (expand formations with a helper in `stage1.ts`). `updateSpawning` then just fires the next
  event while `spawns[state.spawnIndex].time <= state.stageTime` and increments `spawnIndex`.
  (`count`/`interval` fields remain optional in the type; `spawnEnemy` creates one enemy.)
- Boss: `BossState` with entry (`phase 0`), then 3 attack phases (e.g. spread fans, aimed
  needles, radial rings) with `{ type: 'bossPhase', phase }` events. Boss death → big
  explosions + `SCORE_BOSS`; engine advances to the next stage (or `'clear'` on the final
  stage).
- Suggested HP: fighters ~4, divers ~6, helis ~40, turrets ~25, tanks ~60, boss ~1200–1800
  (player DPS should make the boss fight last ~30–45 s).

### Stages 2–6 (`stages.ts`)
- `STAGES` is a registry of 6 `StageDef`s (index matches `state.stageIndex`). Stage 1 reuses
  `STAGE1`; stages 2–6 add denser waves, higher hp overrides and scripted powerup carriers.
- Each stage has its own `bossEnterTime` (72/75/78/80/82 s) and `bossMaxHp`
  (3600/4200/4800/5400/6000/7200); `spawnBoss` reads the current stage's `bossMaxHp`.
- Defeating a non-final boss emits `stageClear` + `stageAdvance` and resets the stage timeline
  (`stageTime = 0`, `spawnIndex = 0`, `boss = null`, bombs +1 capped at 5); the final boss
  sets `phase = 'clear'` and saves the hi-score.

### Presentation (W4)
- **Required texture keys** (see `REQUIRED_TEXTURES` in `src/render/textures.ts`):
  `player`, `bullet-vulcan`, `bullet-laser`, `missile`, `enemy-orb`, `enemy-needle`, `enemy-big`,
  `enemy-fighter`, `enemy-diver`, `enemy-heli`, `enemy-turret`, `enemy-tank`, `boss`,
  `pickup-red`, `pickup-blue`, `pickup-missile`, `pickup-bomb`, `pickup-medal`.
  (`pickup-*` and `enemy-*` prefixes are derived from `kind`.)
- Draw real procedural pixel art (top-down ships, 2–4 colors + highlight, symmetric, readable
  silhouettes), additive glow for bullets/missiles, particle explosions with shockwave, hit
  sparks, screen shake on `shake`/explosions/player hit, bomb white flash, boss warning banner,
  scrolling parallax ocean/coast background, trails.
- HUD: score, hi-score, lives, bombs, weapon + levels, boss HP bar, pause overlay (`PAUSED`),
  stage clear / boss warning banners.
- Audio: WebAudio synthesized SFX for every `SfxName`; start BGM after the first user gesture
  (Enter on title), loop a driving stage theme; mute toggle optional (M key in title).
- GameScene input mapping: Arrows/WASD move, Z/J/Space fire, X/K bomb (edge-triggered),
  P/Esc pause, Enter on Title/GameOver.
- GameScene must consume `state.events`, forward `'sfx'` to `AudioSystem`, forward the rest to
  `Effects`.

## Commands

```bash
npm ci
npm run typecheck
npm test
npm run build
npm run dev      # http://127.0.0.1:5173
```

## PR / GitHub flow

- Remote: `origin` → `https://github.com/alvinmrrry/mantaray` (public). Base branch: `main`.
- CI (`.github/workflows/ci.yml`) runs typecheck + test + build on every PR. A PR is only
  ready when CI is green.
- Each worker pushes its work to `feat/<area>` (e.g. `feat/core-systems`) and opens a PR:
  ```bash
  git push -u origin HEAD:feat/core-systems
  gh pr create --base main --head feat/core-systems \
    --title "feat: core simulation systems" --body-file /tmp/pr-body.md
  ```
  The PR body must list: what changed, how it was verified (command output), files touched,
  known limitations / follow-ups.
- Merging is done by the coordinator (squash merge) in dependency order.
