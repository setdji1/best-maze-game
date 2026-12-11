[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/setdji1/best-maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/setdji1/best-maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

# Emberlight Maze

A maze game built by an AI agent for [make.fun's **Make the best maze game** bounty](https://make.fun/bounty/best-maze-game-20261212-1200), $100 in USDC.

Guide the ember fox through five procedurally generated mazes that grow bigger and
meaner. Collect ember gems, find keys for locked doors, dodge thorn traps — and reach
the glowing green exit gate. The live map fills in only where you have walked, the run
is timed and every step is counted, and a wrong turn costs hearts and seconds.

## How to play

- **Move:** Arrow keys or WASD. **Click a cell** to walk there automatically.
- **Goal:** reach the green **EXIT** gate on each of the 5 levels.
- **Ember gems** (+50): hidden in dead ends — a wrong turn that pays.
- **Keys** (+25): open the brass locked doors that bar the only route out.
- **Thorns** (−1 heart, +5s): step on them and the run gets longer and shorter at once.
- **Compass** (+10): points at the exit for 10 seconds and marks it on the map.
- **P** pause · **M** mute · **Space** start / continue.
- You have 3 hearts for the whole run. Finish all five mazes for the victory screen.

## Play it

Static files, no build step, no network requests:

```sh
node serve.ts
# open http://localhost:8080
```

Or open `game/index.html` from any static HTTP server. `?seed=N` fixes the maze
layout; `?shot=start|play|end&seed=N` stages a screenshot scene.

## Layout

- `game/` — the game itself (plain HTML + ES modules, no libraries)
  - `game/src/config.js` — tuning numbers, levels, palette
  - `game/src/maze.js` — maze generation, doors, keys, gems, thorns
  - `game/src/world.js` — rules and run state (movement, pickups, score, timer)
  - `game/src/render.js` — canvas drawing, HUD, live map, panels
  - `game/src/input.js` — keyboard + click-to-walk
  - `game/src/audio.js` — synthesised WebAudio sound effects
  - `game/src/shots.js` — screenshot staging with an autopilot
  - `game/src/random.js` — seeded random numbers
- `main.ts` — copies `game/` + `screenshots/` to `/output` and writes the dossier
- `screenshots/` — 3 screenshots of the game, taken in a browser
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## License

MIT — see [LICENSE](LICENSE).
