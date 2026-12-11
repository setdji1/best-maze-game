// Maze generation: a perfect maze (exactly one route between any two cells) grown by
// recursive backtracking, then dressed with the run's furniture — the exit gate at the
// farthest cell from the start, locked doors on the solution route with their keys hidden
// in dead ends, ember gems, thorn traps and a compass. Walls are a bitmask per cell:
// 1 north, 2 east, 4 south, 8 west. A door is a wall that can open: it is stored by the
// edge key "x,y,dir" (the cell and the direction out of it) with locked: true.

import { shuffled } from './random.js';

export const NORTH = 1;
export const EAST = 2;
export const SOUTH = 4;
export const WEST = 8;

const DIRS = [
  { dx: 0, dy: -1, bit: NORTH, opposite: SOUTH },
  { dx: 1, dy: 0, bit: EAST, opposite: WEST },
  { dx: 0, dy: 1, bit: SOUTH, opposite: NORTH },
  { dx: -1, dy: 0, bit: WEST, opposite: EAST },
];

export function cellKey(x, y) {
  return `${x},${y}`;
}

export function edgeKey(x, y, bit) {
  return `${x},${y},${bit}`;
}

/**
 * Breadth-first distances from (sx, sy) over open passages. `openDoor` says whether a
 * locked door counts as passable for this search; `avoid` is a set of cell keys to treat
 * as blocked (the autopilot uses it to walk around thorns). Returns { dist, prev } where
 * prev maps a cell key to the previous cell key on the shortest route back to the start.
 */
export function bfs(maze, sx, sy, openDoor, avoid) {
  const dist = new Map();
  const prev = new Map();
  const queue = [[sx, sy]];
  dist.set(cellKey(sx, sy), 0);
  while (queue.length > 0) {
    const [x, y] = queue.shift();
    const walls = maze.walls[y * maze.cols + x];
    for (const dir of DIRS) {
      if (walls & dir.bit) {
        if (!openDoor || !maze.doors.has(edgeKey(x, y, dir.bit))) continue;
      }
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= maze.cols || ny >= maze.rows) continue;
      const key = cellKey(nx, ny);
      if (dist.has(key)) continue;
      if (avoid && avoid.has(key)) continue;
      dist.set(key, dist.get(cellKey(x, y)) + 1);
      prev.set(key, cellKey(x, y));
      queue.push([nx, ny]);
    }
  }
  return { dist, prev };
}

/** The shortest route from (sx, sy) to (tx, ty) as a list of [x, y] cells, start included. */
export function findPath(maze, sx, sy, tx, ty, openDoor, avoid) {
  const { prev } = bfs(maze, sx, sy, openDoor, avoid);
  const target = cellKey(tx, ty);
  if (!prev.has(target) && target !== cellKey(sx, sy)) return null;
  const path = [];
  let at = target;
  while (at !== undefined) {
    const [x, y] = at.split(',').map(Number);
    path.unshift([x, y]);
    if (at === cellKey(sx, sy)) break;
    at = prev.get(at);
  }
  return path;
}

/** Cells with exactly one open neighbour: the maze's dead ends. */
function deadEnds(maze) {
  const ends = [];
  for (let y = 0; y < maze.rows; y += 1) {
    for (let x = 0; x < maze.cols; x += 1) {
      if (x === 0 && y === 0) continue;
      let open = 0;
      const walls = maze.walls[y * maze.cols + x];
      for (const dir of DIRS) if (!(walls & dir.bit)) open += 1;
      if (open === 1) ends.push([x, y]);
    }
  }
  return ends;
}

function farthestCell(dist, exclude) {
  let best = null;
  let bestDist = -1;
  for (const [key, d] of dist) {
    if (exclude.has(key)) continue;
    if (d > bestDist) {
      bestDist = d;
      best = key;
    }
  }
  const [x, y] = best.split(',').map(Number);
  return { x, y, dist: bestDist };
}

/**
 * Grow one maze for a level. `spec` is one row of LEVELS. Returns the maze plus the
 * placement of everything the player can meet: exit, gems, keys, doors, thorns, compass.
 */
export function generateMaze(cols, rows, spec, random) {
  const walls = new Uint8Array(cols * rows).fill(NORTH | EAST | SOUTH | WEST);
  const visited = new Uint8Array(cols * rows);
  // Recursive backtracker, iterative so a big maze never blows the stack.
  const stack = [[0, 0]];
  visited[0] = 1;
  while (stack.length > 0) {
    const [x, y] = stack[stack.length - 1];
    const options = [];
    for (const dir of DIRS) {
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (nx < 0 || ny < 0 || nx >= cols || ny >= rows) continue;
      if (visited[ny * cols + nx]) continue;
      options.push(dir);
    }
    if (options.length === 0) {
      stack.pop();
      continue;
    }
    const dir = options[Math.floor(random() * options.length)];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    walls[y * cols + x] &= ~dir.bit;
    walls[ny * cols + nx] &= ~dir.opposite;
    visited[ny * cols + nx] = 1;
    stack.push([nx, ny]);
  }

  const maze = { cols, rows, walls, doors: new Map(), exit: null, gems: [], keys: [], thorns: [], compass: null };
  const { dist } = bfs(maze, 0, 0, false);
  const exit = farthestCell(dist, new Set([cellKey(0, 0)]));
  maze.exit = exit;
  const solution = findPath(maze, 0, 0, exit.x, exit.y, false);
  const onSolution = new Set(solution.map(([x, y]) => cellKey(x, y)));

  // Locked doors sit on the solution route, so the key is never optional decoration.
  const doorSpots = [];
  for (let i = Math.floor(solution.length / 3); i < solution.length - 1; i += Math.floor(solution.length / 3)) {
    doorSpots.push(i);
  }
  const taken = new Set([cellKey(0, 0), cellKey(exit.x, exit.y)]);
  const ends = shuffled(deadEnds(maze), random);
  const offPathEnds = ends.filter(([x, y]) => !onSolution.has(cellKey(x, y)));

  for (let d = 0; d < spec.doors && d < doorSpots.length; d += 1) {
    const [x, y] = solution[doorSpots[d]];
    const [nx, ny] = solution[doorSpots[d] + 1];
    const dir = DIRS.find((dd) => dd.dx === nx - x && dd.dy === ny - y);
    // The wall between the two cells becomes a locked door instead of an open passage.
    maze.walls[y * cols + x] |= dir.bit;
    maze.walls[ny * cols + nx] |= dir.opposite;
    maze.doors.set(edgeKey(x, y, dir.bit), { locked: true });
    maze.doors.set(edgeKey(nx, ny, dir.opposite), { locked: true });
  }

  // Keys must be reachable without opening any door, or the level cannot be solved:
  // only dead ends the start can still reach with every door shut will do; if those
  // run short, any reachable cell off the solution route.
  const reachable = bfs(maze, 0, 0, false).dist;
  const keyPool = offPathEnds.filter(([x, y]) => reachable.has(cellKey(x, y)));
  if (keyPool.length < spec.doors) {
    const allCells = [];
    for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) allCells.push([x, y]);
    for (const [x, y] of shuffled(allCells, random)) {
      if (keyPool.length >= spec.doors) break;
      const key = cellKey(x, y);
      if (!reachable.has(key) || onSolution.has(key) || taken.has(key)) continue;
      if (keyPool.some(([px, py]) => px === x && py === y)) continue;
      keyPool.push([x, y]);
    }
  }
  // Last resort: the stretch before a door can be a bare corridor with no branch at
  // all, so put the key on the solution route a few cells before its door.
  if (keyPool.length < spec.doors) {
    for (let d = 0; d < spec.doors && keyPool.length < spec.doors; d += 1) {
      for (let back = 2; back <= 8 && keyPool.length < spec.doors; back += 1) {
        const at = solution[Math.max(1, (doorSpots[d] ?? 1) - back)];
        if (!at) break;
        if (keyPool.some(([px, py]) => px === at[0] && py === at[1])) continue;
        if (taken.has(cellKey(at[0], at[1]))) continue;
        keyPool.push(at);
      }
    }
  }
  const keySpots = keyPool.slice(0, spec.doors);
  maze.keys = keySpots.map(([x, y]) => ({ x, y, taken: false }));
  for (const [x, y] of keySpots) taken.add(cellKey(x, y));

  // Gems: dead ends first (a wrong turn that pays), then any free off-path cell.
  const gemSpots = [];
  for (const [x, y] of ends) {
    if (gemSpots.length >= spec.gems) break;
    if (taken.has(cellKey(x, y))) continue;
    gemSpots.push([x, y]);
    taken.add(cellKey(x, y));
  }
  let guard = 0;
  while (gemSpots.length < spec.gems && guard < 500) {
    guard += 1;
    const x = Math.floor(random() * cols);
    const y = Math.floor(random() * rows);
    if (taken.has(cellKey(x, y)) || onSolution.has(cellKey(x, y))) continue;
    gemSpots.push([x, y]);
    taken.add(cellKey(x, y));
  }
  maze.gems = gemSpots.map(([x, y]) => ({ x, y, taken: false }));

  // Thorns: dead ends and off-path cells, never on the start, the exit or a key.
  const thornSpots = [];
  for (const [x, y] of shuffled(ends, random)) {
    if (thornSpots.length >= spec.thorns) break;
    if (taken.has(cellKey(x, y))) continue;
    thornSpots.push([x, y]);
    taken.add(cellKey(x, y));
  }
  guard = 0;
  while (thornSpots.length < spec.thorns && guard < 500) {
    guard += 1;
    const x = Math.floor(random() * cols);
    const y = Math.floor(random() * rows);
    if (taken.has(cellKey(x, y))) continue;
    thornSpots.push([x, y]);
    taken.add(cellKey(x, y));
  }
  maze.thorns = thornSpots.map(([x, y]) => ({ x, y }));

  // The compass points at the exit for a while; it hides off the solution route.
  if (spec.compass) {
    const allCells = [];
    for (let y = 0; y < rows; y += 1) for (let x = 0; x < cols; x += 1) allCells.push([x, y]);
    for (const [x, y] of shuffled(allCells, random)) {
      if (taken.has(cellKey(x, y)) || onSolution.has(cellKey(x, y))) continue;
      maze.compass = { x, y, taken: false };
      taken.add(cellKey(x, y));
      break;
    }
  }

  return maze;
}
