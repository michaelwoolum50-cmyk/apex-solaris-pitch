# Solaris Pitch

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/michaelwoolum50-cmyk/apex-solaris-pitch/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/michaelwoolum50-cmyk/apex-solaris-pitch/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

An original 5v5 tactical desktop browser soccer game built for [make.fun](https://make.fun/bounty/best-soccer-game-20261207-1600)'s **"Make the best soccer game"** bounty — featuring real 3D rising ball flight, Magnus curve shots, formation-driven passing triangles, stamina economy, structured second-man pressing, procedural Web Audio stadium acoustics, and a reactive 4-stand crowd that erupts when the ball crosses the line.

## Highlights

- **3D Ball Physics & Rising Curved Shots:** True `x/y/z` velocity, gravity, turf bounce, Magnus lateral curl, crossbar/post ricochets, height-scaled ball rendering with ground-separated shadow, and dynamic flight trajectory arcs.
- **Tactical 5v5 Depth:** Choose between `2-1-1 Diamond`, `1-2-1 Press`, and `2-0-2 Counter` formations. Weighted through-passes lead open runners into space; sprinting drains your radial stamina ring while passing and positioning recover it; holding `Space` triggers timed dispossession lunges and coordinated teammate pressing.
- **Reactive Stadium Atmosphere:** Mowed emerald turf stripes, full regulation pitch markings, fluttering corner flags, 3D-depth goals with physics-rippling nets, animated LED perimeter hoardings, and hundreds of scarf-waving spectators with camera flashes and confetti bursts on every goal.
- **Zero External Dependencies & Offline CSP-Safe:** Pure HTML5 Canvas + ES modules + procedural Web Audio synthesizer — zero network requests, zero third-party bundles.

## Controls

| Input | Action |
|---|---|
| `WASD` / `Arrow Keys` | Move active player |
| `Mouse` | Aim pass lane & shot direction |
| `Left Click` / `J` | Weighted pass / through-ball (or switch to nearest defender off-ball) |
| `Right Click` (hold & release) / `K` (hold) | Charge & launch a rising curved shot |
| `Shift` | Sprint (drains stamina ring) |
| `Space` | Tackle lunge & trigger teammate second-man press |
| `1` / `2` / `3` | Switch formation (`2-1-1 Diamond`, `1-2-1 Press`, `2-0-2 Counter`) |
| `P` / `Esc` | Pause / Resume |
| `R` | Restart match |
| `M` | Toggle procedural audio |

## Module Structure

- `game/index.html`, `game/styles.css` — Offline CSP-safe viewport shell
- `game/src/constants.js` — Pitch geometry, 3D goal dimensions, team kits, formations, physics & stamina rules
- `game/src/ball.js` — 3D flight simulation, Magnus curve, goal-line crossing, post/crossbar physics, trajectory trail
- `game/src/player.js` — Squad creation, movement/acceleration, sprint stamina economy, lunge tackles, loose-ball control
- `game/src/tactics.js` — Dynamic formation anchors, lane-aware pass evaluation, second-man press selection, opponent & goalkeeper AI
- `game/src/match.js` — Match lifecycle, 90-minute broadcast clock, kickoffs, set-piece restarts, goal log, possession & full-time stats
- `game/src/crowd.js` — 4-stand stadium spectators, tension & goal celebrations, scarf waves, camera flashes, confetti cannons
- `game/src/audio.js` — Procedural Web Audio match synthesizer (kicks, referee whistle, net swish, post clang, crowd roar)
- `game/src/renderer.js` — Floodlit stadium turf, pitch markings, 3D rippling goals, original kits, 3D ball & flight arc renderer
- `game/src/hud.js` — Broadcast scoreboard, tactical mini-radar, shot power/stamina telemetry, GOAL! banner, title & full-time summaries
- `game/src/input.js` — Keyboard + mouse aim controller
- `game/src/scenes.js` — Deterministic live-simulation scene staging (`?shot=match|kickoff|goal|fulltime&seed=...`)
- `game/src/main.js` — Game engine orchestration and main render loop

## Run Locally

```bash
node serve.ts
# Open http://127.0.0.1:8080/
```

Build the make.fun submission output & dossier locally:

```bash
MAKEFUN_OUTPUT_DIR=out node main.ts
```
