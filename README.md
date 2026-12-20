# Dusk Post — Archipelago Mail Run

[![make.fun bounty](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/xylo182/flight-game-19dec/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/xylo182/flight-game-19dec/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200)

A chase-view flight game for the [make.fun best flight game bounty](https://make.fun/bounty/best-flight-game-20261219-1200).
Pilot a small red mail plane over a dusk archipelago in ink-and-watercolour
style: thread golden postmark rings, drop mail sacks by parachute onto harbour
and lighthouse post offices, ride out a reversing monsoon wind, dodge storm
cells and bird flocks, and land on the island runway. Three seeded routes run
from golden hour through the monsoon crossing to a lighthouse night approach,
with a lit instrument panel (altimeter, airspeed, artificial horizon, compass),
an altitude / speed / heading HUD, procedural WebAudio engine, wind and post-horn
music, and a day-book results screen.

## Play

Open `game/index.html` in a desktop browser (or serve `game/` with any static
server). No network, no assets, no build step.

- Arrow keys bank and climb/dive; the mouse also steers
- `W` / `S` throttle, `Space` drops a mail sack
- `P` pause, `M` mute, `Enter` advances screens

## Layout

- `main.ts` — Node 22 program that hands in `game/`, `screenshots/` and `dossier.json`
- `game/` — the playable game: `index.html` plus ES modules in `game/src/`
  (`main.js` flight model and screens, `render.js` all drawing,
  `world.js` seeded routes, `audio.js` synthesized sound, `random.js` seeded PRNG)
- `screenshots/` — four 1280×480 renders: cover, monsoon, night landing, results
- `vendor/makefun-game.ts` — the kit library, copied unchanged
- `shots.json` — the screenshot presets (`?shot=cover|monsoon|night|results`)

Run the hand-in locally with `MAKEFUN_OUTPUT_DIR=out node main.ts`.
