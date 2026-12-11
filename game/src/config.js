// Emberlight Maze: every tuning number and colour in one place. The playfield is a fixed
// 1280x720 logical area; the renderer scales it to the window, so no rule below depends on
// the screen size. The maze sits left, a sidebar with the live map and run stats sits right.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** HUD strip across the top; the maze area and the sidebar live below it. */
export const LAYOUT = { hudHeight: 56, sidebarWidth: 272, margin: 16 };

/** One full run is five mazes; each level grows the maze and adds more hazards. */
export const LEVELS = [
  { cols: 15, rows: 11, doors: 0, gems: 6, thorns: 2, compass: false },
  { cols: 19, rows: 13, doors: 1, gems: 8, thorns: 3, compass: true },
  { cols: 23, rows: 15, doors: 1, gems: 10, thorns: 4, compass: true },
  { cols: 27, rows: 17, doors: 2, gems: 12, thorns: 5, compass: true },
  { cols: 31, rows: 19, doors: 2, gems: 14, thorns: 6, compass: true },
];

export const PLAYER = {
  /** Cells crossed per second while walking. */
  speed: 5.2,
  /** Seconds of mercy after a thorn before another can bite. */
  invulnerable: 1.2,
};

export const HEARTS = 3;

export const SCORE = {
  gem: 50,
  key: 25,
  compass: 10,
  thorn: -50,
  /** Level bonus: 1200 minus 10 per second spent on the level, never below 100. */
  levelBase: 1200,
  levelPerSecond: 10,
  levelMin: 100,
};

/** Seconds added to the run clock when a thorn bites: a wrong turn costs time. */
export const THORN_TIME_PENALTY = 5;

export const PALETTE = {
  backdrop: '#0d0f14',
  hud: '#161a23',
  sidebar: '#141821',
  panel: '#1d2330',
  panelEdge: '#39415a',
  floor: '#232838',
  floorVisited: '#2e3550',
  floorUnexplored: '#171b28',
  wall: '#4a5878',
  wallTop: '#6b7ba6',
  grid: '#1a1f2e',
  exit: '#39d98a',
  exitGlow: '#7dffb0',
  gem: '#ffb02e',
  key: '#ffd94d',
  door: '#c98a3d',
  thorn: '#e5534b',
  compass: '#4fc3f7',
  player: '#ff8c42',
  playerBelly: '#ffe3c2',
  text: '#eef1f5',
  muted: '#9aa3b8',
  accent: '#ffb02e',
  danger: '#e5534b',
  good: '#39d98a',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberlight-maze.best';
export const BEST_TIME_KEY = 'emberlight-maze.best-time';
