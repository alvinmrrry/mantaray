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

- 1400 HP, radius 56, spawns at `(240, -90)`; ~2 s eased entry to `y = 130`, then
  phase 1 with `bossPhase` + `boss_warn` events.
- HP thresholds checked in `updateBoss` and `damageBoss` (shared `syncBossPhase`, emits
  once per transition): `>66%` phase 1, `(33%, 66%]` phase 2, `<=33%` phase 3.
- Strafes within `x = 120..360`; muzzle at `(x, y + radius*0.6)`.
  - Phase 1: 7-way `enemy-orb` fan ±35° every 1.1 s.
  - Phase 2: 3 `enemy-needle` spread + 2 slow `enemy-big` orbs every 0.9 s.
  - Phase 3: rotating 14-bullet `enemy-orb` ring + 5-way aimed needle fan every 0.8 s.
- Death: `alive = false`, 5 explosions (scale 1.6–2.5) across the body, `explosion_big`,
  `shake(0.02)`, `+SCORE_BOSS`; engine owns the `phase = 'clear'` flip.
