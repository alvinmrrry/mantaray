# W3 notes: enemies, stage 1 timeline, boss

## Stage 1 (`src/sim/stage1.ts`)

- 49 pre-expanded `SpawnEvent`s (one per enemy, sorted by time), all fired before
  `bossEnterTime = 68 s` (`duration === bossEnterTime`).
- Escalation: fighter V/line formations (2–20.5 s) → divers + first turrets (11.5–27 s)
  → helis, tanks and on-screen ground units (23–44 s) → mixed late waves (46–56 s).
- Air spawns enter at `y = -30`; ground turrets/tanks either enter from above
  (`y = -30` with a lower `targetY`) or spawn directly in the lower half with anchors.
- Powerup carriers: 3 helis, each guaranteed to drop one powerup, cycling
  `['red', 'blue', 'missile', 'bomb']` by `enemy.id % 4`. Tanks also drop
  missile/bomb/medal; fighters/divers/turrets occasionally drop medals.

## Enemy AI (`src/sim/enemies.ts`)

| kind | hp / radius / score | behaviour |
|---|---|---|
| fighter | 4 / 13 / 100 | enters to `targetY`, sine sway on station, aimed `enemy-orb` every 1.6–2.2 s, culled after ~9.5–11.9 s |
| diver | 6 / 11 / 150 | fast swooping sine/arc across the screen, aimed `enemy-needle` every 1.7–2.4 s, culled below/side |
| heli | 40 / 20 / 500 | descends, hovers/strafes, 3-way `enemy-orb` spread every 1.8 s, exits upward after 14 s |
| turret | 25 / 16 / 300 | moves to anchor, then aimed 3-shot `enemy-needle` burst every 2.4 s |
| tank | 60 / 20 / 800 | drives horizontally at 50 px/s bouncing at edges, aimed `enemy-big` every 2.6 s |

- All randomness uses `state.rng`; no `Math.random`.
- `enemy_shoot` SFX is emitted per volley for helis/tanks (probabilistically throttled)
  and only occasionally for fighters/divers/turrets.
- Enemy bullets only spawn while the enemy is on-screen; aim uses the live player position
  when alive, otherwise straight down.

### Drop table (`damageEnemy`)

- fighter: 13% medal
- diver: 14% medal
- heli: 100% powerup, cycling `red → blue → missile → bomb` by `id % 4`
- turret: 20% medal
- tank: 50% missile / 25% bomb / 25% medal

Explosion scales: fighter 0.8, diver 0.9, turret 1.3, heli 1.6, tank 1.8.
Small explosion SFX for fighter/diver/turret; big for heli/tank.

## Boss (`src/sim/boss.ts`)

- `BOSS_MAX_HP = 3600` (stage 1), radius 56, spawns at `(240, -90)`; ~2 s eased entry to
  `y = 130`, then phase 1 with `bossPhase` + `boss_warn` events. `spawnBoss` reads the
  current stage's `bossMaxHp` from `STAGES[state.stageIndex]` (default 3600 when omitted).
- HP thresholds checked in `updateBoss` and `damageBoss` (shared `syncBossPhase`, emits
  once per transition): `>66%` phase 1, `(33%, 66%]` phase 2, `<=33%` phase 3.
- Strafes within `x = 120..360`; muzzle at `(x, y + radius*0.6)`.
  - Phase 1: 7-way `enemy-orb` fan ±35° every 1.1 s.
  - Phase 2: 3 `enemy-needle` spread + 2 slow `enemy-big` orbs every 0.9 s.
  - Phase 3: rotating 14-bullet `enemy-orb` ring + 5-way aimed needle fan every 0.8 s.
- Death: `alive = false`, 5 explosions (scale 1.6–2.5) across the body, `explosion_big`,
  `shake(0.02)`, `+SCORE_BOSS`; engine owns the stage-advance / `phase = 'clear'` flip.

## Stages 2–6 (`src/sim/stages.ts`)

- `STAGES` registry of 6 `StageDef`s; index matches `state.stageIndex`. Stage 1 reuses
  `STAGE1` (bossMaxHp 3600). Stages 2–6 escalate wave density and hp overrides:
  - Stage 2 "Open Sea": fighter/diver waves hp 6–10, bomb carrier, ground ops;
    `bossEnterTime = 72`, `bossMaxHp = 4200`, theme `sea`.
  - Stage 3 "Estuary Storm": mixed waves hp 7–11, laser/missile carriers, heavier turrets;
    `bossEnterTime = 75`, `bossMaxHp = 4800`, theme `storm`.
  - Stage 4 "Reef Maze": tight formations hp 8–12, blue/missile carriers;
    `bossEnterTime = 78`, `bossMaxHp = 5400`, theme `reef`.
  - Stage 5 "Deep Trench": dense diver/fighter pressure hp 7–11, bomb carriers;
    `bossEnterTime = 80`, `bossMaxHp = 6000`, theme `trench`.
  - Stage 6 "Mantaray Nest" (final): hardest waves hp 8–12, medal tanks;
    `bossEnterTime = 82`, `bossMaxHp = 7200`, theme `nest`.
- Every stage keeps scripted powerup carriers (helis hp 11–14 → red/blue/missile/bomb,
  tanks hp 111–113 → missile/bomb/medal) so weapon progression continues across stages.
- Spawns are pre-expanded one event per enemy, sorted by time (same convention as stage1.ts).
- `updateSpawning` schedules against `state.stageTime` (reset to 0 on stage advance);
  `state.time` stays cumulative for stats/debug.
- Engine on boss death: emits `stageClear`; mid-run advances (`stageIndex++`, `stageTime = 0`,
  `spawnIndex = 0`, `boss = null`, `phase = 'playing'`, bombs +1 capped at 5, emits
  `stageAdvance`); the final stage sets `phase = 'clear'` and saves the hi-score.
- Renderer: GameScene toasts the next stage name on `stageAdvance`; HudScene shows a
  `STAGE n · <name>` indicator; GameOverScene shows MISSION COMPLETE on victory.

## Stage themes (`StageTheme` in `src/sim/types.ts`)

Each stage carries a `theme` (`coast | sea | storm | reef | trench | nest`) that drives
visual and skill variation:

- **Background graphics** (`src/render/background.ts`): `Background.setTheme(theme)` tints
  the three parallax layers per theme via `THEME_BG_TINTS` (coast keeps the original
  palette). GameScene applies the new theme on the `stageAdvance` event.
- **Enemy styles** (`src/scenes/GameScene.ts`): enemy sprites are tinted per theme via
  `THEME_ENEMY_TINTS` (applied after the damage flash ends; coast = original palette).
- **Boss styles** (`src/render/textureSpec.ts` + `textures.ts`): each theme maps to a
  distinct boss texture (`BOSS_THEME_TEXTURES`: coast → `boss`, sea → `boss-sea`, …,
  nest → `boss-nest`). Variant textures are generated by deterministically blending the
  base boss pixels toward the theme palette (`buildBossVariant`, factor 0.42, no
  `Math.random`). Boss sprite scale varies per theme (`THEME_BOSS_SCALES`: coast 1,
  sea 1.05, storm 0.95, reef 1.1, trench 1.15, nest 1.3).
- **Boss skills** (`src/sim/boss.ts`): `THEME_BOSS_SKILLS` varies fan spread, ring spin
  rate and ring count per theme while keeping bullet density at the stage-1 baseline
  (fan/ring counts, speeds, cadence) so the autopilot balance holds; `THEME_BOSS_STRAFE`
  varies strafe rate/amplitude per theme (movement pattern).
- Metadata lives in `src/render/textureSpec.ts` (pure, testable in vitest); the theme
  registry order is asserted in `tests/core.test.ts` and the visual/skill contracts in
  `tests/render-audio.test.ts` / `tests/enemies-stage.test.ts`.
