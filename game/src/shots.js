// The screenshot scenes behind ?shot=start|play|end. Each one plays the real rules
// forward from a fresh world, steered by an autopilot that walks the shortest route to
// its next objective — the key first when a locked door bars the exit, else the exit —
// so the frame is what a real game looks like and the same seed always gives the same
// frame. The play scene stops mid-level with the map half filled in; the end scene plays
// the whole run through to the victory panel.

import { STEP } from './config.js';
import { cellKey, findPath } from './maze.js';
import { EVENT_LEVEL, EVENT_OVER, EVENT_WIN } from './world.js';
import { SCREEN_LEVEL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';

const PLAY_STEPS = 60 * 15;
const MAX_STEPS = 60 * 60 * 20;

/** Cells the autopilot refuses to step on: thorn traps (a wrong turn costs hearts). */
function thornCells(world) {
  return new Set(world.state.maze.thorns.map((t) => cellKey(t.x, t.y)));
}

/** The fox's next objective: a key when the exit is unreachable without one, else the exit. */
function objective(world) {
  const state = world.state;
  const maze = state.maze;
  const px = Math.round(state.px);
  const py = Math.round(state.py);
  const avoid = thornCells(world);
  if (findPath(maze, px, py, maze.exit.x, maze.exit.y, state.keys > 0, avoid) !== null) {
    return [maze.exit.x, maze.exit.y];
  }
  for (const key of maze.keys) {
    if (!key.taken) return [key.x, key.y];
  }
  return [maze.exit.x, maze.exit.y];
}

/** One autopilot step: steer along the shortest route to the current objective. */
function autopilotStep(world) {
  const state = world.state;
  const maze = state.maze;
  const px = Math.round(state.px);
  const py = Math.round(state.py);
  const [tx, ty] = objective(world);
  const avoid = thornCells(world);
  const path = findPath(maze, px, py, tx, ty, state.keys > 0, avoid);
  if (path === null || path.length < 2) return;
  const [nx, ny] = path[1];
  if (world.walkTo(nx, ny)) return;
  world.walkTo(tx, ty);
}

function playSteps(world, count) {
  for (let i = 0; i < count; i += 1) {
    autopilotStep(world);
    const events = world.step(STEP, null);
    if (events & (EVENT_LEVEL | EVENT_WIN | EVENT_OVER)) return events;
  }
  return 0;
}

/**
 * Set `world` to the named scene (start, play or end; any other name is start) and return
 * the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'end') {
    // Reveal the first half of the solution route, so the maze reads behind the title.
    const maze = world.state.maze;
    const route = findPath(maze, 0, 0, maze.exit.x, maze.exit.y, false) ?? [];
    for (const [x, y] of route.slice(0, Math.ceil(route.length / 2))) {
      world.state.explored.add(cellKey(x, y));
    }
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'play') {
    // Level 2, partway through: the map is half filled and the run is visibly underway.
    world.nextLevel();
    playSteps(world, PLAY_STEPS);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // End: play the whole run to the victory panel.
  for (let i = 0; i < MAX_STEPS; i += 1) {
    autopilotStep(world);
    const events = world.step(STEP, null);
    if (events & EVENT_WIN) return { screen: SCREEN_WIN, best: world.state.score };
    if (events & EVENT_OVER) return { screen: SCREEN_OVER, best: world.state.score };
    if (events & EVENT_LEVEL) world.nextLevel();
  }
  return { screen: SCREEN_LEVEL, best: world.state.score };
}
