// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is
// there. The game moves between six screens: title, play, paused, level clear, game over
// and victory. A click on the maze walks the fox there; a wrong turn costs time and hearts.
//
// ?seed=N fixes the maze layout. ?shot=start|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, BEST_TIME_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_COMPASS, EVENT_DOOR, EVENT_GEM, EVENT_KEY, EVENT_LEVEL, EVENT_OVER, EVENT_THORN, EVENT_WIN } from './world.js';
import { ACTION_CONFIRM, ACTION_MUTE, ACTION_PAUSE, createInput } from './input.js';
import { createRenderer, SCREEN_LEVEL, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE, SCREEN_WIN } from './render.js';
import { isMuted, setMuted, sfx, unlockAudio } from './audio.js';
import { stageShot } from './shots.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(createRandom(seed));
const renderer = createRenderer(canvas);

function readBest(key) {
  try {
    return Number.parseInt(window.localStorage.getItem(key) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(key, value) {
  try {
    window.localStorage.setItem(key, String(value));
  } catch {
    // Storage can be off (private windows): the best then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best, 0, performance.now());
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  const input = createInput(canvas);
  let screen = SCREEN_TITLE;
  let best = readBest(BEST_KEY);
  let bestTime = readBest(BEST_TIME_KEY);
  let accumulator = 0;
  let last = performance.now();
  let lastStepSound = 0;
  let lastCell = '0,0';

  // Screen readers (and anyone watching the page's text) hear the screen changes.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    unlockAudio();
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Find the green exit gate.');
  }

  function finishRun() {
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(BEST_KEY, best);
    }
    if (world.state.finished && (bestTime === 0 || world.state.elapsed < bestTime)) {
      bestTime = Math.round(world.state.elapsed);
      saveBest(BEST_TIME_KEY, bestTime);
    }
  }

  function handleEvents(events) {
    if (events & EVENT_GEM) sfx.gem();
    if (events & EVENT_KEY) sfx.key();
    if (events & EVENT_DOOR) sfx.door();
    if (events & EVENT_COMPASS) sfx.compass();
    if (events & EVENT_THORN) {
      sfx.thorn();
      announce(`Thorns! ${world.state.hearts} hearts left. Five seconds added.`);
    }
    if (events & EVENT_LEVEL) {
      sfx.level();
      screen = SCREEN_LEVEL;
      announce(`Level ${world.state.level} clear. Bonus ${world.state.levelBonus}.`);
    } else if (events & EVENT_WIN) {
      sfx.win();
      finishRun();
      screen = SCREEN_WIN;
      announce(`You cleared every maze. Score ${world.state.score}.`);
    } else if (events & EVENT_OVER) {
      sfx.over();
      finishRun();
      screen = SCREEN_OVER;
      announce(`Game over. Score ${world.state.score}. Best ${best}.`);
    }
  }

  function handleActions() {
    const actions = input.takeActions();
    if (actions & ACTION_MUTE) {
      setMuted(!isMuted());
      announce(isMuted() ? 'Sound off.' : 'Sound on.');
    }
    if (actions & ACTION_CONFIRM) {
      unlockAudio();
      if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
      else if (screen === SCREEN_LEVEL) {
        world.nextLevel();
        screen = SCREEN_PLAY;
        announce(`Level ${world.state.level}. Find the green exit gate.`);
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
      return;
    }
    if (actions & ACTION_PAUSE) {
      if (screen === SCREEN_PLAY) {
        screen = SCREEN_PAUSED;
        announce('Paused.');
      } else if (screen === SCREEN_PAUSED) {
        screen = SCREEN_PLAY;
        announce('Playing.');
      }
    }
  }

  function handleClicks() {
    unlockAudio();
    if (screen !== SCREEN_PLAY) {
      // A click anywhere on a panel screen confirms it, like Space does.
      if (input.takeClicks().length > 0) {
        unlockAudio();
        if (screen === SCREEN_TITLE || screen === SCREEN_OVER || screen === SCREEN_WIN) startGame();
        else if (screen === SCREEN_LEVEL) {
          world.nextLevel();
          screen = SCREEN_PLAY;
        } else if (screen === SCREEN_PAUSED) screen = SCREEN_PLAY;
      }
      return;
    }
    for (const click of input.takeClicks()) {
      const cell = renderer.cellAt(click.x, click.y);
      if (cell === null) continue;
      if (world.walkTo(cell.x, cell.y)) sfx.click();
    }
  }

  function step() {
    if (screen === SCREEN_TITLE) {
      // The maze behind the title idles: nothing moves, nothing scores.
      return;
    }
    const events = world.step(STEP, input.direction());
    const at = `${world.state.toX},${world.state.toY}`;
    if (world.state.moving && at !== lastCell && performance.now() - lastStepSound > 120) {
      lastCell = at;
      lastStepSound = performance.now();
      sfx.step();
    }
    if (world.state.bumped) {
      world.state.bumped = false;
      sfx.bump();
    }
    handleEvents(events);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    handleActions();
    handleClicks();
    if (screen === SCREEN_PLAY) {
      while (accumulator >= STEP && screen === SCREEN_PLAY) {
        step();
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best, bestTime, now);
  }

  // Leaving the tab pauses a running game rather than letting the clock run unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberlight Maze. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
