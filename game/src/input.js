// Keyboard and pointer input. Held keys steer the fox; one-shot presses (start, pause,
// mute) are queued as bit flags and taken once by the loop, so a press between two frames
// is never lost and never counted twice. A click on the maze queues a walk target in
// canvas pixels; the caller turns it into a cell with the renderer's layout.

import { EAST, NORTH, SOUTH, WEST } from './maze.js';

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_MUTE = 4;

const KEY_DIRS = new Map([
  ['ArrowUp', NORTH],
  ['KeyW', NORTH],
  ['ArrowRight', EAST],
  ['KeyD', EAST],
  ['ArrowDown', SOUTH],
  ['KeyS', SOUTH],
  ['ArrowLeft', WEST],
  ['KeyA', WEST],
]);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const MUTE = new Set(['KeyM']);

export function createInput(canvas) {
  const held = new Set();
  let actions = 0;
  const clicks = [];

  window.addEventListener('keydown', (event) => {
    if (KEY_DIRS.has(event.code)) {
      held.add(KEY_DIRS.get(event.code));
      event.preventDefault();
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
      event.preventDefault();
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
      event.preventDefault();
    } else if (MUTE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_MUTE;
    }
  });
  window.addEventListener('keyup', (event) => {
    if (KEY_DIRS.has(event.code)) held.delete(KEY_DIRS.get(event.code));
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => held.clear());
  canvas.addEventListener('pointerdown', (event) => {
    const rect = canvas.getBoundingClientRect();
    clicks.push({ x: event.clientX - rect.left, y: event.clientY - rect.top });
  });

  // The most recent held direction wins; opposite keys cancel each other out.
  const order = [NORTH, EAST, SOUTH, WEST];
  return {
    /** The direction currently steered, or null. */
    direction() {
      for (let i = order.length - 1; i >= 0; i -= 1) {
        if (held.has(order[i])) return order[i];
      }
      return null;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
    /** Click positions since the last call, in CSS pixels relative to the canvas. */
    takeClicks() {
      return clicks.splice(0, clicks.length);
    },
  };
}
