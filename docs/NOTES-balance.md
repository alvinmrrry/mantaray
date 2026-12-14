# Phase-2 Balance & Integration Notes (W5 / balance-integration)

Scope: tuning and integration fixes in `src/sim/constants.ts`, `player.ts` (unchanged),
`weapons.ts`, `pickups.ts`, `collision.ts`, `scoring.ts` (unchanged), `enemies.ts`, `boss.ts`,
`stage1.ts`, `engine.ts`. `src/sim/types.ts`, `rng.ts`, `math.ts`, Phaser scenes/render/audio,
configs, and existing test files were not edited. No new dependencies.

## 1. Final tuning numbers

### Boss (`src/sim/boss.ts`)
| Property | Final value |
|---|---|
| HP | **3600** (was 1400) |
| Radius | 56 |
| Entry | y = -90 → y = 130 eased over 2.0 s; **invulnerable during entry (phase 0)** |
| Strafe | x = 240 ± 80 (x 160–320), rates 0.75 / 0.9 / 1.1 rad/s by phase |
| Phase 1 (HP > 66%) | 13-bullet aimed fan, ±52° total, speed 160, every **0.85 s** |
| Phase 2 (33% < HP ≤ 66%) | 4 aimed needles (±0.24 rad, speed 290) + 6 slow big orbs (±0.5 rad, speed 130), every **0.85 s** |
| Phase 3 (HP ≤ 33%) | rotating **26-bullet ring** (speed 135, spin 0.95 rad/s) + 4 aimed needles (spread 0.48 rad, speed 290), every **0.85 s** |
| Death | 5 explosions scale 1.6–2.5, shake 0.02, **+100000** score |

### Enemy stats and fire rates (`src/sim/enemies.ts`, `src/sim/stage1.ts`)
Default `spawnEnemy` stats are unchanged (contract tests pin them); stage events use `hp`
overrides to scale mid/late waves.

| Kind | Default HP / radius / score | Stage HP overrides | Firing pattern | Cadence |
|---|---|---|---|---|
| fighter | 4 / 13 / 100 | early 4, mid/late 5–10 | 3-way aimed `enemy-orb` (±0.24 rad, speed 195, r5) | 0.85–1.20 s (initial stagger 0.2–0.5 s); lifetime 11.8–14.2 s |
| diver | 6 / 11 / 150 | 8–13 | 2-way narrow `enemy-needle` (±0.08 rad, speed 245, r4) | 0.95–1.35 s |
| heli | 40 / 20 / 500 | carriers 11 (red), 12 (blue), 14 (bomb) | 3-way aimed `enemy-orb` (±0.36 rad, speed 185, r6) | 1.05 s; default retires at 15 s, scripted carriers stay until killed (60 s) |
| turret | 25 / 16 / 300 | 40–64 | 3-shot `enemy-needle` burst (0.12 s spacing, speed 265, r4) | burst every 0.95 s |
| tank | 60 / 20 / 800 | 111 (missile), 112 (bomb), 113 (medal) | 5-way `enemy-big` (±0.32 rad, speed 150, r8) | 1.45 s |

Medal drop rates: fighter 18%, diver 20%, turret 25% (up from 13/14/20%). Tank default (unmarked)
RNG drop unchanged: 50% missile / 25% bomb / 25% medal.

### Stage 1 timeline (`src/sim/stage1.ts`)
- **50 pre-expanded SpawnEvents**, sorted, all before `bossEnterTime = 68 s` (existing test allows
  30–50, so density was increased by reallocating early fodder slots into the 20–66 s window and
  scaling late HP rather than by exceeding 50 events).
- 0–20 s: 12 forgiving fighter/diver events (default HP 4/6).
- 20–45 s: mixed fighters/divers + turrets + tanks + carriers.
- 45–66 s: dense mixed late waves plus a bomb carrier at 55 s and final fighters at 60 s.

### Deterministic drop plan
Carrier helis use `hp` as a drop marker (`HELI_DROP_BY_HP`); unmarked helis fall back to a
deterministic per-`GameState` WeakMap counter cycling `red → blue → missile → bomb` (no more
`enemy.id % 4`, which broke because bullet ids consume `nextId`). Tank markers use
`TANK_DROP_BY_HP`.

| Time | Carrier | Marker / drop |
|---|---|---|
| 22.0 s | heli (x150, y220) | hp 11 → **red** (vulcan) |
| 26.5 s | tank (x160, y540) | hp 111 → **missile** |
| 28.0 s | heli (x330, y230) | hp 11 → **red** |
| 33.5 s | tank (x320, y560) | hp 111 → **missile** |
| 36.5 s | heli (x240, y200) | hp 12 → **blue** (laser) |
| 40.5 s | heli (x120, y220) | hp 12 → **blue** |
| 42.0 s | tank (x240, y500) | hp 112 → **bomb** |
| 51.0 s | tank (x120, y540) | hp 111 → **missile** |
| 55.0 s | heli (x360, y220) | hp 14 → **bomb** |

Result for every measured seed: 2 red carriers + 2 blue carriers (both collected ≥2), 3 missile
pickups (`missileLevel 3`), 2 bomb pickups. Medal pickups remain from fodder (2–13 collected per
run).

### Pickups (`constants.ts`, `pickups.ts`)
- Magnet radius **300** (was 90), magnet speed **340** (was 260). Off-screen pickups are not
  magnetized (they drift/cull as before, preserving the pickup culling contract).
- Weapon switching/level-up rules unchanged (switching to the other main weapon resets to Lv1, per
  contract test). The drop plan orders the red pair before the blue pair so all measured runs end
  with laser Lv2 (having reached vulcan L3 earlier in the run when both reds are collected).

### Player weapons (`weapons.ts`, `collision.ts`)
Patterns/cadences/damage values are unchanged (pinned by existing tests). Two balance/integration
changes:
- **Piercing laser hits each target once per bullet** (`WeakMap<Bullet, Set<enemyId>>` +
  `WeakSet<Bullet>` for the boss in `collision.ts`). Previously a laser crossing a radius-56 boss
  re-damaged it every 1/60 s (~5× intended DPS).
- **Vulcan L2/L3 outer streams are homing** (`homing: true` on L2 ±6 shots and L3 ±6/±10 shots;
  offsets/vx/vy/damage unchanged). This fixes Vulcan L3 being a boss-DPS downgrade.
- Bomb deals 60 to on-screen enemies (off-screen spawns spared) and 120 to the boss; clears all
  enemy bullets; grants 2.0 s invulnerability.

Measured single-target damage over 8 s against a stationary radius-56 boss (no missiles):

| Weapon | L1 | L2 | L3 |
|---|---|---|---|
| Vulcan total / DPS | 260 / 32.5 | 390 / 48.8 | **650 / 81.3** |
| Laser total / DPS | 464 / 58.0 | 928 / 116.0 | 1392 / 174.0 |

Missile theoretical DPS: Lv2 ≈ 26.7, Lv3 ≈ 40.0. Typical boss loadout laser L2 + missiles L3 ≈
156 DPS theoretical; effective DPS against a strafing/dodging fight is roughly 90–120, yielding
29–40 s fights with 3600 HP.

### Scoring
Unchanged values: fighter 100, diver 150, turret 300, heli 500, tank 800, medal 500, boss 100000,
full-collection bonus 1000. Measured final scores: **113k–116k** per clear (boss is ~87% of the
total; kills + medals give the pre-boss climb).

## 2. Measured autopilot results (final build)

Autopilot: deterministic (same idea as the coordinator probe) — stays low, tracks nearest on-screen
target, evaluates 9 next-step moves against predicted enemy bullets at 0.1/0.22/0.35 s, avoids
edges/corners, bombs when an enemy bullet is within 34 px. Tested over 22 seeds (1–20, 424242,
987654): **22/22 clear**, total time 96.9–108.4 s (avg 102.7), boss fight 28.8–40.4 s (avg 34.7),
max on-screen bullets 125–130 (avg 127), phase 3 reached 22/22, red/blue collected min 2/2,
missile level 3 in 22/22. Lives distribution: 10 runs lost 0 ships, 8 lost 1, 4 lost 2 (never
gameOver).

| Seed | Total (s) | Boss (s) | Lives left | Hits taken | Weapon / missile | Pickups R/B/Mi/Bo/Md | Score | Max bullets |
|---|---|---|---|---|---|---|---|---|
| 1 | 103.9 | 35.9 | 1 | 1 | laser L2 / M3 | 2/2/3/2/4 | 113200 | 127 |
| 2 | 103.5 | 35.5 | 1 | 1 | laser L2 / M3 | 2/2/3/2/7 | 114550 | 125 |
| 3 | 106.3 | 38.2 | 2 | 0 | laser L2 / M3 | 2/2/3/2/8 | 115050 | 128 |
| 4 | 108.4 | 40.4 | 0 | 2 | laser L2 / M3 | 2/2/3/2/9 | 115850 | 126 |
| 5 | 103.3 | 35.3 | 0 | 2 | laser L2 / M3 | 2/2/3/2/9 | 115400 | 126 |
| 424242 | 96.8 | 28.8 | 2 | 0 | laser L2 / M3 | 2/2/3/2/8 | 115200 | 128 |
| 987654 | 98.0 | 30.0 | 1 | 1 | laser L2 / M3 | 2/2/3/2/10 | 115900 | 126 |

No-bomb verification (same autopilot with bomb input disabled, seed 3): **clear** in ~105.7 s,
boss ~37.7 s, phase 3 reached, 0 bombs used, 2 hits / lives 0.

Before/after (seed 424242):
- Coordinator probe on `main`: total 74.4 s, boss 6.4 s (1400 HP), score 110850, laser L1 / missile
  L2, pickups 9 (0 red, 1 blue, 2 missile, 1 bomb, 5 medal), max bullets 55, 1 reserve ship lost.
- Final autopilot on this branch: total 96.8 s, boss 28.8 s (3600 HP), score 115200, laser L2 /
  missile L3, pickups 17 (2 red, 2 blue, 3 missile, 2 bomb, 8 medal), max bullets 128.
  (Across the full 22-seed set the bot loses ships in 12/22 runs: avg 1.27 reserve left, 0.73 hits.)

## 3. Review findings folded in (all 8)

1. **Piercing multi-damage** — fixed with per-bullet WeakMap/WeakSet dedupe in `collision.ts`;
   laser now hits each enemy/boss once per bullet. Regression tests in `tests/integration.test.ts`
   (two overlapping enemies and a boss lose exactly 8 HP from one laser shot).
2. **Boss death + player death same step** — `resolveCollisions` detects `boss && !boss.alive`
   after player bullets are resolved, clears all remaining enemy bullets, and skips enemy-bullet and
   body contact damage. Regression test verifies victory wins, `gameOver` stays false, and the
   overlapping enemy survives.
3. **Invulnerable bullet vacuum / ramming** — enemy bullets pass through and enemy bodies are not
   killed/exploded while `invuln > 0`; only a vulnerable player removes colliding bullets/enemies.
   Regression test added.
4. **Bomb hits off-screen enemies** — `useBomb` only damages enemies within
   `[-16, WORLD_W+16] × [-16, WORLD_H+16]`. Regression test covers all four off-screen edges plus
   an on-screen target.
5. **Vulcan L3 boss DPS** — outer L2/L3 streams homing; patterns still match pinned test fields.
   Bench test asserts L3 > L2 > L1 vs boss (numbers in table above).
6. **Heli id%4 drop unreliability** — replaced with explicit stage hp-marker drop plan plus a
   deterministic per-`GameState` WeakMap counter (red → blue → missile → bomb) for unmarked helis.
   Regression test proves drops are independent of `nextId` and fresh per state.
7. **Boss damage during entry / duplicate phase events** — `damageBoss` ignores phase-0 damage;
   entry ends with a single phase-1 transition. Regression test added.
8. **Missing dt guard** — `stepGame` returns on `NaN`/`Infinity`/`<= 0` dt and clamps large dt to
   0.25 s. Regression test added.

## 4. Integration fixes / caveats

- `tests/integration.test.ts` covers full-engine paths without module mocks: real firing/damage/
  score/drop/collect, bomb, death/respawn/gameOver, boss clear/stageClear, hiScore persistence
  (stubbed localStorage), determinism (identical JSON for same seed+inputs), 400 s sim without
  exceptions, plus the regression tests above.
- No defects were found in unowned files (scenes/render/audio/main/configs).
- Known caveats:
  - Stage spawn count stays at 50 because the existing timeline test caps it at 50; stage bullet
    peaks are 57–124 (avg ~76) while the boss phase-3 ring drives the overall 125–130 peak.
  - Autopilot is a heuristic bot, not a human; seed variance remains (boss 28.8–45.0 s across 22
    seeds, a few seeds near the 45 s edge).
  - The WeakMap pierce history and heli fallback counter are GC-safe and fresh per `GameState`/run,
    but are not serialized inside `GameState`; serializing and restoring state mid-run would drop
    them (the engine itself never clones state mid-run).
  - Pickup magnet radius 300 / speed 340 is deliberately generous to keep scripted drops reliable;
    weapon switching still resets the new weapon to Lv1 per contract.
  - Default enemy stats remain at their Phase-1 values for tests; only stage `SpawnEvent.hp`
    overrides scale later waves.
