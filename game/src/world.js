// The game's rules and state, with no drawing and no browser in it: the maze, the fox's
// smooth cell-to-cell walk, keys and locked doors, gems, thorns, the compass, the timer,
// the move counter, hearts and score. step() advances one fixed step and returns what
// happened as bit flags, so the caller can react (sound, announcements) without the world
// knowing about screens or speakers.

import { HEARTS, LEVELS, PLAYER, SCORE, THORN_TIME_PENALTY } from './config.js';
import { cellKey, EAST, edgeKey, findPath, generateMaze, NORTH, SOUTH, WEST } from './maze.js';

export const EVENT_GEM = 1;
export const EVENT_KEY = 2;
export const EVENT_DOOR = 4;
export const EVENT_THORN = 8;
export const EVENT_COMPASS = 16;
export const EVENT_LEVEL = 32;
export const EVENT_WIN = 64;
export const EVENT_OVER = 128;

const DIRS = [
  { dx: 0, dy: -1, bit: NORTH },
  { dx: 1, dy: 0, bit: EAST },
  { dx: 0, dy: 1, bit: SOUTH },
  { dx: -1, dy: 0, bit: WEST },
];

function levelBonus(levelSeconds) {
  return Math.max(SCORE.levelMin, SCORE.levelBase - Math.round(levelSeconds) * SCORE.levelPerSecond);
}

export function createWorld(random) {
  const state = {
    level: 1,
    maze: null,
    // The fox's position in cell coordinates (fractions while walking between cells).
    px: 0,
    py: 0,
    fromX: 0,
    fromY: 0,
    toX: 0,
    toY: 0,
    moving: false,
    progress: 0,
    facing: EAST,
    autoPath: null,
    queuedDir: null,
    hearts: HEARTS,
    keys: 0,
    gems: 0,
    gemsTotal: 0,
    score: 0,
    moves: 0,
    elapsed: 0,
    levelTime: 0,
    levelBonus: 0,
    explored: new Set(),
    exploredTotal: 0,
    compassTime: 0,
    invulnerable: 0,
    bumped: false,
    doorOpened: false,
    finished: false,
    over: false,
  };

  function startLevel(level) {
    const spec = LEVELS[level - 1];
    const maze = generateMaze(spec.cols, spec.rows, spec, random);
    state.level = level;
    state.maze = maze;
    state.px = 0;
    state.py = 0;
    state.fromX = 0;
    state.fromY = 0;
    state.toX = 0;
    state.toY = 0;
    state.moving = false;
    state.progress = 0;
    state.facing = EAST;
    state.autoPath = null;
    state.queuedDir = null;
    state.keys = 0;
    state.gems = 0;
    state.gemsTotal = maze.gems.length;
    state.levelTime = 0;
    state.levelBonus = 0;
    state.explored = new Set([cellKey(0, 0)]);
    state.exploredTotal = spec.cols * spec.rows;
    state.compassTime = 0;
    state.invulnerable = 0;
    state.bumped = false;
  }

  function reset() {
    state.hearts = HEARTS;
    state.score = 0;
    state.moves = 0;
    state.elapsed = 0;
    state.finished = false;
    state.over = false;
    startLevel(1);
  }

  /** Can the fox step from (x, y) toward `bit`? A locked door needs a key in hand. */
  function canPass(x, y, bit) {
    const walls = state.maze.walls[y * state.maze.cols + x];
    if (!(walls & bit)) return 'open';
    const door = state.maze.doors.get(edgeKey(x, y, bit));
    if (door && door.locked) return state.keys > 0 ? 'door' : 'locked';
    return 'wall';
  }

  function openDoor(x, y, bit) {
    const dir = DIRS.find((d) => d.bit === bit);
    const opposite = bit === NORTH ? SOUTH : bit === SOUTH ? NORTH : bit === EAST ? WEST : EAST;
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    state.maze.walls[y * state.maze.cols + x] &= ~bit;
    state.maze.walls[ny * state.maze.cols + nx] &= ~opposite;
    state.maze.doors.delete(edgeKey(x, y, bit));
    state.maze.doors.delete(edgeKey(nx, ny, opposite));
    state.keys -= 1;
    state.doorOpened = true;
  }

  function arrive(x, y) {
    state.px = x;
    state.py = y;
    state.moves += 1;
    state.explored.add(cellKey(x, y));
    const maze = state.maze;
    let events = 0;
    for (const gem of maze.gems) {
      if (!gem.taken && gem.x === x && gem.y === y) {
        gem.taken = true;
        state.gems += 1;
        state.score += SCORE.gem;
        events |= EVENT_GEM;
      }
    }
    for (const key of maze.keys) {
      if (!key.taken && key.x === x && key.y === y) {
        key.taken = true;
        state.keys += 1;
        state.score += SCORE.key;
        events |= EVENT_KEY;
      }
    }
    if (maze.compass && !maze.compass.taken && maze.compass.x === x && maze.compass.y === y) {
      maze.compass.taken = true;
      state.compassTime = 10;
      state.score += SCORE.compass;
      events |= EVENT_COMPASS;
    }
    for (const thorn of maze.thorns) {
      if (thorn.x === x && thorn.y === y && state.invulnerable <= 0) {
        state.hearts -= 1;
        state.invulnerable = PLAYER.invulnerable;
        state.elapsed += THORN_TIME_PENALTY;
        state.score += SCORE.thorn;
        events |= EVENT_THORN;
        if (state.hearts <= 0) {
          state.over = true;
          events |= EVENT_OVER;
        }
      }
    }
    if (!state.over && x === maze.exit.x && y === maze.exit.y) {
      state.levelBonus = levelBonus(state.levelTime);
      state.score += state.levelBonus;
      if (state.level >= LEVELS.length) {
        state.finished = true;
        events |= EVENT_WIN;
      } else {
        events |= EVENT_LEVEL;
      }
    }
    return events;
  }

  function nextLevel() {
    startLevel(state.level + 1);
  }

  /** Click-to-walk: plot a route to (tx, ty) and follow it. Returns false when unreachable. */
  function walkTo(tx, ty) {
    const path = findPath(state.maze, Math.round(state.px), Math.round(state.py), tx, ty, state.keys > 0);
    if (!path || path.length < 2) return false;
    state.autoPath = path.slice(1);
    return true;
  }

  function pickStep() {
    const cx = Math.round(state.px);
    const cy = Math.round(state.py);
    let dir = null;
    if (state.queuedDir !== null) {
      dir = state.queuedDir;
      state.queuedDir = null;
    } else if (state.autoPath && state.autoPath.length > 0) {
      const [nx, ny] = state.autoPath[0];
      dir = DIRS.find((d) => d.dx === nx - cx && d.dy === ny - cy) ?? null;
      if (dir === null) state.autoPath = null;
    }
    if (dir === null) return 0;
    const result = canPass(cx, cy, dir.bit);
    if (result === 'wall') return 0;
    if (result === 'locked') {
      state.autoPath = null;
      state.bumped = true;
      return 0;
    }
    if (result === 'door') {
      openDoor(cx, cy, dir.bit);
    }
    if (state.autoPath && state.autoPath.length > 0) state.autoPath.shift();
    state.fromX = cx;
    state.fromY = cy;
    state.toX = cx + dir.dx;
    state.toY = cy + dir.dy;
    state.facing = dir.bit;
    state.moving = true;
    state.progress = 0;
    return 0;
  }

  /**
   * One fixed step. `direction` is a wall bit (NORTH/EAST/SOUTH/WEST) or null; a fresh
   * press steers at the next cell centre, a held one keeps steering. Returns event flags.
   */
  function step(dt, direction) {
    let events = 0;
    if (state.finished || state.over) return events;
    state.elapsed += dt;
    state.levelTime += dt;
    if (state.invulnerable > 0) state.invulnerable = Math.max(0, state.invulnerable - dt);
    if (state.compassTime > 0) state.compassTime = Math.max(0, state.compassTime - dt);
    if (direction !== null && direction !== undefined) {
      state.queuedDir = direction;
      state.autoPath = null;
    }
    if (state.moving) {
      state.progress += PLAYER.speed * dt;
      if (state.progress >= 1) {
        state.moving = false;
        state.progress = 0;
        events |= arrive(state.toX, state.toY);
        if (state.finished || state.over) return events;
      } else {
        state.px = state.fromX + (state.toX - state.fromX) * state.progress;
        state.py = state.fromY + (state.toY - state.fromY) * state.progress;
      }
    }
    if (!state.moving && !state.finished && !state.over) {
      pickStep();
    }
    if (state.doorOpened) {
      state.doorOpened = false;
      events |= EVENT_DOOR;
    }
    return events;
  }

  reset();
  return { state, reset, step, nextLevel, walkTo, startLevel };
}
