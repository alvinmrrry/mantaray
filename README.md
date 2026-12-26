# Mantaray · 蝠鲼战机

An original Raiden-style vertical shoot 'em up built with **Phaser 3 (WebGL) + TypeScript + Vite**.
Every asset is generated at runtime — procedural pixel-art ships, parallax ocean/coast background,
particles/explosions, and WebAudio synthesized SFX + a looping stage theme — so there are no external
art or audio files to load.

## Play online

Deployed to GitHub Pages: <https://alvinmrrry.github.io/mantaray/>

## Features

- **Arcade shoot 'em up gameplay**: 8-way movement with aircraft banking, cast drop shadows,
  pixel-perfect small hitbox, reserve ships, respawn invulnerability and six escalating stages
  (Coastal Approach → Open Sea Armada → Tempest Front → Bioluminescent Reef → Abyssal Trench →
  Mantaray Citadel), each with its own bespoke 3-layer HD parallax environment, live weather FX
  (storm rain & lightning, bioluminescent spores, volcanic embers, citadel speed streaks),
  faction-painted evolving enemies, and a unique 3-phase HD Boss with distinct silhouette and
  attack patterns (`IRON MANTA`, `AEGIS CARRIER`, `TEMPEST TWIN`, `PRISM NAUTILUS`,
  `ABYSSAL MAGMA`, `OMEGA CITADEL`).
- **Weapons & pickups**: red Vulcan spread gun, blue piercing Laser (both Lv1–3; switching
  weapons preserves your current upgrade level), homing missiles (Lv0–3), screen-clearing bombs
  (max 5), medal score pickups, and a pickup magnet.
- **Boss fight**: boss warning banner, HP bar with phase readout, phase flashes, big explosion
  sequence, STAGE CLEAR celebration and automatic progression to the next stage; the final
  stage boss ends the run with MISSION COMPLETE.
- **Complete HUD**: score, hi-score, current stage indicator, reserve ships, bombs,
  weapon/missile levels, boss HP bar, powerup toasts, stage-clear/boss-warning banners,
  PAUSED overlay and a mute indicator.
- **Presentation polish**: additive bullet/missile glow, trails, pooled particle explosions,
  shockwaves, screen shake, bomb flash, drifting title-screen ships and responsive FIT scaling
  (logical 480×800 playfield, desktop keyboard and smartphone touch controls).
- **Audio**: WebAudio synthesized SFX for every game event plus one looping 140 BPM stage BGM,
  started on the first user gesture (Enter on Title). BGM never stacks across restarts; `M` mutes
  and unmutes at any time with visible feedback.
- **Persistence**: hi-score is stored in `localStorage` and shown on the Title and results screens.

## Controls

| Key | Action |
|---|---|
| Arrow keys / WASD | Move |
| Z / J / Space | Fire (hold for auto-fire) |
| X / K | Bomb (edge-triggered; one bomb per press) |
| P / Esc | Pause / resume (`PAUSED` overlay freezes the game) |
| Enter | Start from Title / return to Title from Game Over |
| M | Mute / unmute sound |

**Smartphone / touch controls**:
- Tap Title / Game Over to start or return; tap `[M] SOUND` or the HUD `||` pause icon anytime.
- Drag anywhere on the playfield for relative 1:1 ship steering (auto-fire enabled by default, toggleable via `AUTO`).
- Tap the on-screen `BOMB` button to fire a bomb while steering with your other thumb.

## Development

```bash
npm ci
npm run dev        # http://127.0.0.1:5173
npm run typecheck
npm test           # vitest (node environment, no browser needed)
npm run build      # typecheck + production build
npm run preview    # serve the production build locally
```

Project layout and the simulation/presentation contract: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
Renderer, audio and QA implementation notes: [docs/NOTES-render.md](docs/NOTES-render.md).

### Browser smoke check (optional, no extra npm dependencies)

With the dev server running (`npm run dev -- --port 5173 --host 127.0.0.1`) and Orca's embedded
browser available (`ORCA_CLI_COMMAND`, or `orca-ide` on PATH):

```bash
node scripts/browser-smoke.mjs            # ~25 s: title → game → pause/bomb/mute → results → restart
node scripts/browser-smoke.mjs --soak 60  # adds a 60 s gameplay pool/memory soak
node scripts/browser-smoke.mjs --keep-tab # leave the smoke-test tab open for inspection
```

The script drives a real browser tab through the Orca CLI, asserts scene/HUD/audio/input state via
the DEV-only `window.__mantaray` handle (stripped from production builds), fails on console
errors/warnings, and copies screenshots to `/tmp/mantaray-smoke-<timestamp>/`.
