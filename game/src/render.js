// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred. The maze fills the left, a sidebar
// on the right holds the live map — cells light up there only once the fox has visited
// them, so the map fills as you go — plus the run's stats and a legend.

import { FIELD, FONT, HEARTS, LAYOUT, PALETTE } from './config.js';
import { EAST, NORTH, SOUTH, WEST } from './maze.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LEVEL = 'level';
export const SCREEN_OVER = 'over';
export const SCREEN_WIN = 'win';

function formatTime(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  // The maze's geometry in playfield coordinates, recomputed per frame for cellAt().
  const geo = { cell: 32, ox: 0, oy: 0, cols: 1, rows: 1 };

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function text(value, x, y, size, color, align, baseline) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align ?? 'left';
    context.textBaseline = baseline ?? 'alphabetic';
    context.fillText(value, x, y);
  }

  function mazeGeometry(state) {
    const maze = state.maze;
    const areaX = LAYOUT.margin;
    const areaY = LAYOUT.hudHeight + LAYOUT.margin;
    const areaW = FIELD.width - LAYOUT.sidebarWidth - LAYOUT.margin * 2;
    const areaH = FIELD.height - LAYOUT.hudHeight - LAYOUT.margin * 2;
    const cell = Math.max(10, Math.floor(Math.min(areaW / maze.cols, areaH / maze.rows)));
    const ox = areaX + (areaW - cell * maze.cols) / 2;
    const oy = areaY + (areaH - cell * maze.rows) / 2;
    geo.cell = cell;
    geo.ox = ox;
    geo.oy = oy;
    geo.cols = maze.cols;
    geo.rows = maze.rows;
    return geo;
  }

  /** Canvas CSS pixel -> maze cell, or null when the point is outside the maze. */
  function cellAt(clientX, clientY) {
    const fx = (clientX * (window.devicePixelRatio || 1) - view.x) / view.scale;
    const fy = (clientY * (window.devicePixelRatio || 1) - view.y) / view.scale;
    const x = Math.floor((fx - geo.ox) / geo.cell);
    const y = Math.floor((fy - geo.oy) / geo.cell);
    if (x < 0 || y < 0 || x >= geo.cols || y >= geo.rows) return null;
    return { x, y };
  }

  function drawMaze(state, now) {
    const maze = state.maze;
    const { cell, ox, oy } = mazeGeometry(state);
    const wall = Math.max(3, Math.round(cell * 0.14));

    // Floor: visited cells glow, unvisited ones stay in the dark.
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const visited = state.explored.has(`${x},${y}`);
        context.fillStyle = visited ? PALETTE.floorVisited : PALETTE.floorUnexplored;
        context.fillRect(ox + x * cell, oy + y * cell, cell, cell);
      }
    }
    // Faint grid on visited floor, so corridors read at a glance.
    context.strokeStyle = PALETTE.grid;
    context.lineWidth = 1;
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        if (!state.explored.has(`${x},${y}`)) continue;
        context.strokeRect(ox + x * cell + 0.5, oy + y * cell + 0.5, cell, cell);
      }
    }

    // Exit gate: a glowing green arch on the farthest cell, pulsing gently.
    const ex = ox + maze.exit.x * cell;
    const ey = oy + maze.exit.y * cell;
    const pulse = 0.75 + 0.25 * Math.sin(now / 350);
    context.save();
    context.globalAlpha = 0.25 * pulse;
    context.fillStyle = PALETTE.exitGlow;
    context.fillRect(ex - cell * 0.15, ey - cell * 0.15, cell * 1.3, cell * 1.3);
    context.restore();
    context.fillStyle = PALETTE.exit;
    const gw = cell * 0.62;
    const gh = cell * 0.78;
    context.fillRect(ex + (cell - gw) / 2, ey + (cell - gh) / 2, gw, gh);
    context.fillStyle = '#0d2b1a';
    context.fillRect(ex + (cell - gw) / 2 + gw * 0.2, ey + (cell - gh) / 2 + gh * 0.25, gw * 0.6, gh * 0.55);
    context.fillStyle = PALETTE.exitGlow;
    text('EXIT', ex + cell / 2, ey + cell * 0.68, Math.max(9, cell * 0.22), PALETTE.exitGlow, 'center', 'alphabetic');

    // Gems, keys, compass and thorns, each drawn as a small pictogram.
    for (const gem of maze.gems) {
      if (gem.taken) continue;
      const cx = ox + (gem.x + 0.5) * cell;
      const cy = oy + (gem.y + 0.5) * cell;
      const r = cell * 0.26 * (0.9 + 0.1 * Math.sin(now / 300 + gem.x));
      context.fillStyle = PALETTE.gem;
      context.beginPath();
      context.moveTo(cx, cy - r);
      context.lineTo(cx + r * 0.8, cy);
      context.lineTo(cx, cy + r);
      context.lineTo(cx - r * 0.8, cy);
      context.closePath();
      context.fill();
      context.fillStyle = '#fff3d0';
      context.beginPath();
      context.arc(cx - r * 0.25, cy - r * 0.25, r * 0.22, 0, Math.PI * 2);
      context.fill();
    }
    for (const key of maze.keys) {
      if (key.taken) continue;
      const cx = ox + (key.x + 0.5) * cell;
      const cy = oy + (key.y + 0.5) * cell;
      const r = cell * 0.22;
      context.strokeStyle = PALETTE.key;
      context.lineWidth = Math.max(2, cell * 0.09);
      context.beginPath();
      context.arc(cx - r * 0.4, cy, r * 0.55, 0, Math.PI * 2);
      context.stroke();
      context.beginPath();
      context.moveTo(cx + r * 0.1, cy);
      context.lineTo(cx + r * 1.1, cy);
      context.moveTo(cx + r * 0.8, cy);
      context.lineTo(cx + r * 0.8, cy + r * 0.55);
      context.moveTo(cx + r * 1.05, cy);
      context.lineTo(cx + r * 1.05, cy + r * 0.4);
      context.stroke();
    }
    if (maze.compass && !maze.compass.taken) {
      const cx = ox + (maze.compass.x + 0.5) * cell;
      const cy = oy + (maze.compass.y + 0.5) * cell;
      const r = cell * 0.26;
      context.fillStyle = PALETTE.compass;
      context.beginPath();
      context.arc(cx, cy, r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.moveTo(cx, cy - r * 0.7);
      context.lineTo(cx + r * 0.35, cy + r * 0.4);
      context.lineTo(cx - r * 0.35, cy + r * 0.4);
      context.closePath();
      context.fill();
    }
    for (const thorn of maze.thorns) {
      const cx = ox + (thorn.x + 0.5) * cell;
      const cy = oy + (thorn.y + 0.5) * cell;
      const w = cell * 0.62;
      const h = cell * 0.5;
      context.fillStyle = PALETTE.thorn;
      for (let i = -1; i <= 1; i += 1) {
        context.beginPath();
        context.moveTo(cx + i * w * 0.32 - w * 0.16, cy + h * 0.45);
        context.lineTo(cx + i * w * 0.32, cy - h * 0.5);
        context.lineTo(cx + i * w * 0.32 + w * 0.16, cy + h * 0.45);
        context.closePath();
        context.fill();
      }
    }

    // Walls: thick strokes with a lighter top edge, drawn per cell side.
    context.lineCap = 'square';
    for (let y = 0; y < maze.rows; y += 1) {
      for (let x = 0; x < maze.cols; x += 1) {
        const walls = maze.walls[y * maze.cols + x];
        const px = ox + x * cell;
        const py = oy + y * cell;
        context.strokeStyle = PALETTE.wall;
        context.lineWidth = wall;
        if (walls & NORTH) line(px, py, px + cell, py);
        if (walls & WEST) line(px, py, px, py + cell);
        if (x === maze.cols - 1 && walls & EAST) line(px + cell, py, px + cell, py + cell);
        if (y === maze.rows - 1 && walls & SOUTH) line(px, py + cell, px + cell, py + cell);
      }
    }
    // Locked doors: brass bars across the gap where a wall was turned into a door.
    for (const [key] of maze.doors) {
      const [x, y, bit] = key.split(',').map(Number);
      const px = ox + x * cell;
      const py = oy + y * cell;
      context.fillStyle = PALETTE.door;
      if (bit === EAST || bit === WEST) {
        const bx = bit === EAST ? px + cell - wall / 2 : px - wall / 2;
        context.fillRect(bx - wall * 0.7, py + cell * 0.12, wall * 1.4, cell * 0.76);
        context.fillStyle = '#ffe9a8';
        context.fillRect(bx - wall * 0.2, py + cell * 0.42, wall * 0.4, cell * 0.16);
      } else {
        const by = bit === SOUTH ? py + cell - wall / 2 : py - wall / 2;
        context.fillRect(px + cell * 0.12, by - wall * 0.7, cell * 0.76, wall * 1.4);
        context.fillStyle = '#ffe9a8';
        context.fillRect(px + cell * 0.42, by - wall * 0.2, cell * 0.16, wall * 0.4);
      }
    }

    // The fox: an orange ember fox with ears, a pale belly and a tail, facing its walk.
    const fx = ox + (state.px + 0.5) * cell;
    const fy = oy + (state.py + 0.5) * cell;
    const blink = state.invulnerable > 0 && Math.floor(state.invulnerable * 10) % 2 === 0;
    if (!blink) {
      const r = cell * 0.32;
      const dx = state.facing === EAST ? 1 : state.facing === WEST ? -1 : 0;
      const dy = state.facing === SOUTH ? 1 : state.facing === NORTH ? -1 : 0;
      // Tail behind.
      context.fillStyle = '#e56b1f';
      context.beginPath();
      context.arc(fx - dx * r * 0.9, fy - dy * r * 0.9, r * 0.62, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#fff3e0';
      context.beginPath();
      context.arc(fx - dx * r * 1.15, fy - dy * r * 1.15, r * 0.34, 0, Math.PI * 2);
      context.fill();
      // Ears.
      context.fillStyle = PALETTE.player;
      const ex1 = fx - r * 0.55;
      const ex2 = fx + r * 0.55;
      const eyTop = fy - r * 0.95;
      context.beginPath();
      context.moveTo(ex1 - r * 0.28, fy - r * 0.3);
      context.lineTo(ex1, eyTop);
      context.lineTo(ex1 + r * 0.34, fy - r * 0.42);
      context.closePath();
      context.fill();
      context.beginPath();
      context.moveTo(ex2 + r * 0.28, fy - r * 0.3);
      context.lineTo(ex2, eyTop);
      context.lineTo(ex2 - r * 0.34, fy - r * 0.42);
      context.closePath();
      context.fill();
      // Body and belly.
      context.beginPath();
      context.arc(fx, fy, r, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = PALETTE.playerBelly;
      context.beginPath();
      context.arc(fx + dx * r * 0.25, fy + dy * r * 0.25 + r * 0.18, r * 0.55, 0, Math.PI * 2);
      context.fill();
      // Eyes look where the fox walks.
      context.fillStyle = '#1c1410';
      context.beginPath();
      context.arc(fx - r * 0.32 + dx * r * 0.12, fy - r * 0.15 + dy * r * 0.12, r * 0.11, 0, Math.PI * 2);
      context.arc(fx + r * 0.32 + dx * r * 0.12, fy - r * 0.15 + dy * r * 0.12, r * 0.11, 0, Math.PI * 2);
      context.fill();
    }

    // The compass arrow: while the compass lasts, an arrow at the fox points at the exit.
    if (state.compassTime > 0) {
      const angle = Math.atan2(maze.exit.y - state.py, maze.exit.x - state.px);
      const ax = fx + Math.cos(angle) * cell * 0.85;
      const ay = fy + Math.sin(angle) * cell * 0.85;
      context.save();
      context.translate(ax, ay);
      context.rotate(angle);
      context.fillStyle = PALETTE.compass;
      context.beginPath();
      context.moveTo(cell * 0.3, 0);
      context.lineTo(-cell * 0.2, -cell * 0.16);
      context.lineTo(-cell * 0.2, cell * 0.16);
      context.closePath();
      context.fill();
      context.restore();
      text(`${Math.ceil(state.compassTime)}s`, fx, fy - cell * 0.62, Math.max(10, cell * 0.24), PALETTE.compass, 'center', 'alphabetic');
    }
  }

  function line(x1, y1, x2, y2) {
    context.beginPath();
    context.moveTo(x1, y1);
    context.lineTo(x2, y2);
    context.stroke();
  }

  function drawHud(state, now) {
    context.fillStyle = PALETTE.hud;
    context.fillRect(0, 0, FIELD.width, LAYOUT.hudHeight);
    context.fillStyle = PALETTE.panelEdge;
    context.fillRect(0, LAYOUT.hudHeight - 2, FIELD.width, 2);
    text('EMBERLIGHT MAZE', 20, 35, 24, PALETTE.accent, 'left', 'middle');
    const items = [
      ['LEVEL', `${state.level} / 5`],
      ['TIME', formatTime(state.elapsed)],
      ['MOVES', String(state.moves)],
      ['SCORE', String(state.score)],
      ['GEMS', `${state.gems}/${state.gemsTotal}`],
      ['KEYS', String(state.keys)],
      ['MAP', `${Math.round((state.explored.size / state.exploredTotal) * 100)}%`],
    ];
    let x = 330;
    for (const [label, value] of items) {
      text(label, x, 16, 11, PALETTE.muted, 'left', 'top');
      text(value, x, 44, 20, PALETTE.text, 'left', 'middle');
      x += label === 'TIME' ? 110 : label === 'SCORE' ? 120 : 95;
    }
    // Hearts, top right.
    const hx = FIELD.width - 24;
    for (let i = 0; i < HEARTS; i += 1) {
      const cx = hx - i * 34;
      context.fillStyle = i < state.hearts ? PALETTE.danger : '#3a4152';
      context.beginPath();
      context.moveTo(cx, 40);
      context.bezierCurveTo(cx - 14, 26, cx - 26, 34, cx, 52);
      context.bezierCurveTo(cx + 26, 34, cx + 14, 26, cx, 40);
      context.fill();
    }
    if (state.compassTime > 0) {
      text(`COMPASS ${Math.ceil(state.compassTime)}s`, FIELD.width - 150, 35, 14, PALETTE.compass, 'right', 'middle');
    }
    void now;
  }

  function drawSidebar(state, best, bestTime) {
    const sx = FIELD.width - LAYOUT.sidebarWidth + LAYOUT.margin;
    const sy = LAYOUT.hudHeight + LAYOUT.margin;
    const sw = LAYOUT.sidebarWidth - LAYOUT.margin * 2;
    context.fillStyle = PALETTE.sidebar;
    context.fillRect(sx - LAYOUT.margin / 2, sy - LAYOUT.margin / 2, sw + LAYOUT.margin, FIELD.height - sy - LAYOUT.margin / 2);
    let y = sy + 8;
    text('LIVE MAP', sx, y, 15, PALETTE.text, 'left', 'top');
    y += 24;
    text('fills in as you explore', sx, y, 11, PALETTE.muted, 'left', 'top');
    y += 22;
    // Minimap: one pixel block per cell; visited cells lit, the rest dark.
    const maze = state.maze;
    const mapW = sw;
    const cellW = mapW / maze.cols;
    const cellH = cellW;
    const mapH = cellH * maze.rows;
    for (let my = 0; my < maze.rows; my += 1) {
      for (let mx = 0; mx < maze.cols; mx += 1) {
        const visited = state.explored.has(`${mx},${my}`);
        context.fillStyle = visited ? PALETTE.floorVisited : PALETTE.floorUnexplored;
        context.fillRect(sx + mx * cellW, y + my * cellH, cellW - 0.5, cellH - 0.5);
      }
    }
    // Exit on the map only once found (compass) or visited; the fox always shows.
    const exitKnown = state.compassTime > 0 || state.explored.has(`${maze.exit.x},${maze.exit.y}`);
    if (exitKnown) {
      context.fillStyle = PALETTE.exit;
      context.fillRect(sx + maze.exit.x * cellW - 1, y + maze.exit.y * cellH - 1, cellW + 2, cellH + 2);
    }
    context.fillStyle = PALETTE.player;
    context.beginPath();
    context.arc(sx + (state.px + 0.5) * cellW, y + (state.py + 0.5) * cellH, Math.max(3, cellW * 0.55), 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 1;
    context.strokeRect(sx - 0.5, y - 0.5, mapW + 1, mapH + 1);
    y += mapH + 18;

    text('RUN', sx, y, 15, PALETTE.text, 'left', 'top');
    y += 26;
    const rows = [
      ['Level time', formatTime(state.levelTime)],
      ['Gems found', `${state.gems} / ${state.gemsTotal}`],
      ['Keys carried', String(state.keys)],
      ['Map explored', `${Math.round((state.explored.size / state.exploredTotal) * 100)}%`],
      ['Best score', String(best)],
    ];
    if (bestTime > 0) rows.push(['Best full run', formatTime(bestTime)]);
    for (const [label, value] of rows) {
      text(label, sx, y, 13, PALETTE.muted, 'left', 'top');
      text(value, sx + sw, y, 13, PALETTE.text, 'right', 'top');
      y += 22;
    }
    y += 10;
    text('LEGEND', sx, y, 15, PALETTE.text, 'left', 'top');
    y += 24;
    const legend = [
      [PALETTE.gem, 'Ember gem  +50'],
      [PALETTE.key, 'Key  opens a locked door'],
      [PALETTE.thorn, 'Thorns  −1 heart, +5s'],
      [PALETTE.compass, 'Compass  points at the exit'],
      [PALETTE.exit, 'Exit gate  finish the level'],
    ];
    for (const [color, label] of legend) {
      context.fillStyle = color;
      context.fillRect(sx, y - 9, 12, 12);
      text(label, sx + 20, y, 12, PALETTE.muted, 'left', 'top');
      y += 22;
    }
    y += 8;
    text('Arrows / WASD to walk.', sx, y, 12, PALETTE.muted, 'left', 'top');
    y += 18;
    text('Click a cell to walk there.', sx, y, 12, PALETTE.muted, 'left', 'top');
    y += 18;
    text('P pause · M mute', sx, y, 12, PALETTE.muted, 'left', 'top');
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 190 + lines.length * 32;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.fillStyle = 'rgba(8, 10, 14, 0.72)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, width, height);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x + 1, y + 1, width - 2, height - 2);
    text(title, FIELD.width / 2, y + 72, 44, accent ?? PALETTE.text, 'center', 'middle');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * 32, 20, PALETTE.muted, 'center', 'middle');
    }
    text(prompt, FIELD.width / 2, y + height - 44, 22, PALETTE.accent, 'center', 'middle');
  }

  /** Paint one frame: HUD, maze, sidebar, then a panel for the screen the game is on. */
  function draw(state, screen, best, bestTime, now) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    drawHud(state, now);
    drawMaze(state, now);
    drawSidebar(state, best, bestTime);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'EMBERLIGHT MAZE',
        [
          'Guide the ember fox through five growing mazes.',
          'Collect ember gems, find keys for locked doors,',
          'dodge the thorns — and reach the green exit gate.',
          'The map fills in only where you have walked.',
          best > 0 ? `Best score: ${best}` : 'A fresh trail. No best score yet.',
        ],
        'Press Space or click to start',
        PALETTE.accent,
      );
    } else if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The maze waits for you.'], 'Press P to keep walking', PALETTE.text);
    } else if (screen === SCREEN_LEVEL) {
      drawPanel(
        `LEVEL ${state.level} CLEAR`,
        [
          `Level bonus  +${state.levelBonus}`,
          `Level time  ${formatTime(state.levelTime)}   ·   Gems ${state.gems}/${state.gemsTotal}`,
          `Score  ${state.score}`,
        ],
        state.level + 1 <= 5 ? 'Press Space for the next maze' : 'Press Space',
        PALETTE.good,
      );
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        'THE LIGHT WENT OUT',
        [
          `You reached level ${state.level} of 5.`,
          `Score ${state.score}   ·   Time ${formatTime(state.elapsed)}   ·   Moves ${state.moves}`,
          best > 0 ? `Best score: ${best}` : '',
        ].filter(Boolean),
        'Press Space to try again',
        PALETTE.danger,
      );
    } else if (screen === SCREEN_WIN) {
      drawPanel(
        'THE MAZE IS YOURS',
        [
          `All five mazes cleared in ${formatTime(state.elapsed)}.`,
          `Score ${state.score}   ·   Moves ${state.moves}`,
          `Gems on the last maze: ${state.gems} of ${state.gemsTotal}`,
          bestTime > 0 ? (state.elapsed <= bestTime ? 'A new best run!' : `Best run: ${formatTime(bestTime)}`) : 'Your first full run — well done!',
        ],
        'Press Space to run it again',
        PALETTE.good,
      );
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw, cellAt };
}
