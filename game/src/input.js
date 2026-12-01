// Keyboard and pointer input. Held keys give a movement vector; one-shot presses (swing,
// feed, eat, build, pause, confirm) are queued as bit flags and taken once by the loop, so a
// press between two frames is never lost and never counted twice. A mouse click swings the
// axe toward the click: the facing follows the pointer for that swing.

export const ACTION_CONFIRM = 1;
export const ACTION_PAUSE = 2;
export const ACTION_SWING = 4;
export const ACTION_FEED = 8;
export const ACTION_EAT = 16;
export const ACTION_BUILD = 32;
export const ACTION_CRAFT_AXE = 64;
export const ACTION_CRAFT_RING = 128;

const LEFT = new Set(['ArrowLeft', 'KeyA']);
const RIGHT = new Set(['ArrowRight', 'KeyD']);
const UP = new Set(['ArrowUp', 'KeyW']);
const DOWN = new Set(['ArrowDown', 'KeyS']);
const CONFIRM = new Set(['Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const SWING = new Set(['Space', 'KeyJ']);
const FEED = new Set(['KeyF']);
const EAT = new Set(['KeyQ']);
const BUILD = new Set(['KeyB']);
const CRAFT_AXE = new Set(['KeyC']);
const CRAFT_RING = new Set(['KeyV']);
const SPRINT = new Set(['ShiftLeft', 'ShiftRight']);

export function createInput(canvas, aim) {
  let left = false;
  let right = false;
  let up = false;
  let down = false;
  let shift = false;
  let actions = 0;

  window.addEventListener('keydown', (event) => {
    if (LEFT.has(event.code)) left = true;
    else if (RIGHT.has(event.code)) right = true;
    else if (UP.has(event.code)) up = true;
    else if (DOWN.has(event.code)) down = true;
    else if (SPRINT.has(event.code)) shift = true;
    else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CONFIRM;
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_PAUSE;
    } else if (SWING.has(event.code)) {
      if (!event.repeat) actions |= ACTION_SWING;
    } else if (FEED.has(event.code)) {
      if (!event.repeat) actions |= ACTION_FEED;
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions |= ACTION_EAT;
    } else if (BUILD.has(event.code)) {
      if (!event.repeat) actions |= ACTION_BUILD;
    } else if (CRAFT_AXE.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CRAFT_AXE;
    } else if (CRAFT_RING.has(event.code)) {
      if (!event.repeat) actions |= ACTION_CRAFT_RING;
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    if (LEFT.has(event.code)) left = false;
    else if (RIGHT.has(event.code)) right = false;
    else if (UP.has(event.code)) up = false;
    else if (DOWN.has(event.code)) down = false;
    else if (SPRINT.has(event.code)) shift = false;
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    left = false;
    right = false;
    up = false;
    down = false;
    shift = false;
  });
  canvas.addEventListener('pointerdown', (event) => {
    if (aim) aim(event.clientX, event.clientY);
    actions |= ACTION_SWING;
  });

  return {
    /** Movement vector, each component -1, 0 or 1. */
    move() {
      return { mx: (right ? 1 : 0) - (left ? 1 : 0), my: (down ? 1 : 0) - (up ? 1 : 0) };
    },
    /** Whether a Shift key is currently held (sprint). */
    sprint() {
      return shift;
    },
    /** The one-shot presses since the last call, as ACTION_* flags. */
    takeActions() {
      const taken = actions;
      actions = 0;
      return taken;
    },
  };
}
