# Player & Weapons Notes (W2)

Implemented in `src/sim/player.ts` and `src/sim/weapons.ts`; tested in `tests/player-weapons.test.ts`.

## Movement / life cycle
- 8-direction movement at `PLAYER_SPEED` (320 px/s), diagonals normalized.
- Clamp margins: x in [16, WORLD_W-16], y in [24, WORLD_H-24].
- `invuln` ticks down every `updatePlayer` call (even when dead/gameOver).
- On lethal hit (`hitPlayer`):
  - emits `playerHit`, `explosion` (scale 1.6), `sfx player_hit`, `shake 0.012`.
  - `invuln = 0`, `alive = false`.
  - if `lives > 0`: decrement reserve, `respawnTimer = PLAYER_RESPAWN_DELAY` (1.2 s).
  - else: `respawnTimer = 0`, `gameOver = true`.
  - Respawn resets x/y to start, gives `PLAYER_INVULN_ON_RESPAWN` (2.5 s) and zeroes
    weapon cooldowns; weapon type/levels and bombs are preserved.
- Bomb input while alive and `bombs > 0` calls `useBomb`.

## Weapon balance (v0.1)
Main gun cadence: **0.11 s** (vulcan), **0.13 s** (laser). Auto-fire while `input.fire` held.
Bullets spawn at `y = player.y - 14`; offsets are relative to `player.x`.

| Weapon | Level | Shots | Shot details |
|---|---|---|---|
| Vulcan (`bullet-vulcan`, dmg 2, r 4, no pierce, vy -900) | 1 | 2 | offsetX -6/+6, vx 0 |
| | 2 | 3 | center (0, vx 0), ±6 with vx ±120 |
| | 3 | 5 | center (0, vx 0), ±6 with vx ±160, ±10 with vx ±320 |
| Laser (`bullet-laser`, dmg 8, r 4, pierce, vy -1400) | 1 | 1 | offsetX 0 |
| | 2 | 2 | offsetX -7/+7 |
| | 3 | 3 | offsetX -12/0/+12 |
| Missile (`missile`, dmg 6, r 5, homing, vy -420) | 0 | 0 | none |
| | 1 | 1 | offsetX 0, vx 0 |
| | 2 | 2 | offsetX -10/+10, vx ∓60 |
| | 3 | 3 | offsetX -10/0/+10, vx -60/0/+60 |

Missile cadence: **0.45 s**. Patterns clamp out-of-range levels to the nearest valid level
(vulcan/laser 1..3, missiles 0..3).

Approximate main-gun DPS at level 1: vulcan 2 shots * 2 dmg / 0.11 s ≈ 36; laser
8 dmg / 0.13 s ≈ 62 (piercing, single stream). Missiles add 6 dmg * count / 0.45 s (up to ~40).

## Bomb
- Requires `player.alive` and `bombs > 0`.
- Consumes 1 bomb, increments `state.bombsUsed`, sets
  `invuln = max(invuln, PLAYER_INVULN_ON_BOMB)` (2.0 s).
- Emits `bomb`, `sfx bomb`, `shake 0.02`.
- Marks every enemy-owned bullet `alive = false` (player bullets untouched).
- Deals 60 damage to each live enemy via `damageEnemy` (over a copy of `state.enemies`)
  and 120 damage to a live boss via `damageBoss`.

## Known limitations / follow-ups
- `updatePlayerWeapons` returns immediately when the player is dead, so cooldowns freeze
  during the respawn delay (cleared on respawn anyway).
- Pattern-level clamping uses `Math.round` before clamping, so fractional levels snap to
  the nearest integer level.
- Bomb damage/clear relies on W3's `damageEnemy`/`damageBoss`; in isolation those are stubs,
  so tests verify W2-owned state/events (bomb count, invuln, enemy bullets, events) and only
  assert damage-function calls if ESM spying is supported by the runtime.
