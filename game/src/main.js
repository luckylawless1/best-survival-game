// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s
// steps (several in a slow frame, none in a fast one), and the renderer paints what is there.
// The game moves between four screens: title, play, paused and game over. A mouse click
// swings the axe toward the click; the keyboard swings it where you face. One-shot presses
// are taken once per frame and spent on the first fixed step, so a press between two frames
// is never lost and never counted twice.
//
// ?seed=N fixes the forest. ?shot=start|day|play|end (with &seed=N) stages that scene
// instead of running the loop, paints it twice and sets window.__shotReady for a screenshot.
import { BEST_KEY, STEP } from './config.js';
import { createRandom } from './random.js';
import { createWorld, EVENT_ALPHA, EVENT_CRAFT, EVENT_EAT, EVENT_FEED, EVENT_HIT, EVENT_KILL, EVENT_NIGHT, EVENT_OVER, EVENT_RAIN, EVENT_TRAP } from './world.js';
import { ACTION_BUILD, ACTION_CONFIRM, ACTION_CRAFT_AXE, ACTION_CRAFT_RING, ACTION_EAT, ACTION_FEED, ACTION_PAUSE, ACTION_SWING, createInput } from './input.js';
import { createRenderer, SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';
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

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, scene.best);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let aimPoint = null;
  const input = createInput(canvas, (clientX, clientY) => {
    const rect = canvas.getBoundingClientRect();
    const scale = Math.min(rect.width / 1280, rect.height / 720);
    const ox = (rect.width - 1280 * scale) / 2;
    const oy = (rect.height - 720 * scale) / 2;
    aimPoint = { x: (clientX - rect.left - ox) / scale, y: (clientY - rect.top - oy) / scale };
  });
  let screen = SCREEN_TITLE;
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  // Screen readers (and anyone watching the page's text) hear the screen changes and events.
  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = SCREEN_PLAY;
    announce('Playing. Keep the fire burning. Night 1.');
  }

  function endGame() {
    screen = SCREEN_OVER;
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  function handleActions(actions) {
    // Space and click both swing the axe in play — and both start (or restart) the game
    // from the title and game-over screens, as the panels promise.
    if ((actions & (ACTION_CONFIRM | ACTION_SWING)) && (screen === SCREEN_TITLE || screen === SCREEN_OVER)) startGame();
    else if (actions & ACTION_PAUSE && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    } else if (actions & (ACTION_PAUSE | ACTION_CONFIRM) && screen === SCREEN_PAUSED) {
      screen = SCREEN_PLAY;
      announce('Playing.');
    }
  }

  function stepInput(actions) {
    const move = input.move();
    if (aimPoint !== null && (actions & ACTION_SWING)) {
      const dx = aimPoint.x - world.state.player.x;
      const dy = aimPoint.y - world.state.player.y;
      const len = Math.hypot(dx, dy) || 1;
      world.state.player.faceX = dx / len;
      world.state.player.faceY = dy / len;
      aimPoint = null;
    }
    return {
      mx: move.mx,
      my: move.my,
      swing: Boolean(actions & ACTION_SWING),
      feed: Boolean(actions & ACTION_FEED),
      eat: Boolean(actions & ACTION_EAT),
      build: Boolean(actions & ACTION_BUILD),
      craftAxe: Boolean(actions & ACTION_CRAFT_AXE),
      craftRing: Boolean(actions & ACTION_CRAFT_RING),
      sprint: input.sprint(),
    };
  }

  function step(actions) {
    if (screen === SCREEN_TITLE) {
      world.step(STEP, { mx: 0, my: 0, swing: false, feed: false, eat: false, build: false, craftAxe: false, craftRing: false, sprint: false }, true);
      return;
    }
    const events = world.step(STEP, stepInput(actions), false);
    if (events & EVENT_OVER) endGame();
    else {
      if (events & EVENT_HIT) announce(`A wolf bit you. Health ${Math.round(world.state.health)}.`);
      if (events & EVENT_KILL) announce(`Wolf driven off. Score ${world.state.score}.`);
      if (events & EVENT_TRAP) announce('A spike trap caught a wolf.');
      if (events & EVENT_FEED) announce(`Fire fed. Fuel ${Math.round(world.state.fire.fuel)}.`);
      if (events & EVENT_EAT) announce('Ate a berry.');
      if (events & EVENT_CRAFT) announce(world.state.player.fireRing && world.state.player.stoneAxe
        ? 'Crafted. The camp is stronger now.'
        : 'Crafted. Stone serves the camp now.');
      if (events & EVENT_RAIN) announce('Rain. The fire hates this — keep it fed.');
      if (events & EVENT_ALPHA) announce('Something bigger moves in the dark.');
      if (events & EVENT_NIGHT) announce(`Night ${world.state.night}. It gets darker out there.`);
    }
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;
    const actions = input.takeActions();
    handleActions(actions);
    if (screen === SCREEN_TITLE || screen === SCREEN_PLAY) {
      let first = true;
      while (accumulator >= STEP && (screen === SCREEN_TITLE || screen === SCREEN_PLAY)) {
        step(first ? actions : 0);
        first = false;
        accumulator -= STEP;
      }
    } else {
      accumulator = 0;
    }
    renderer.draw(world.state, screen, best);
  }

  // Leaving the tab pauses a running game rather than letting the fire die unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === SCREEN_PLAY) {
      screen = SCREEN_PAUSED;
      announce('Paused.');
    }
  });

  announce('Emberfall. Press Space or click to survive the first night.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
