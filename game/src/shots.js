// The screenshot scenes behind ?shot=start|day|play|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (chop the nearest tree, feed the fire when it runs low, eat when hungry, build a trap when
// rich, swing at any wolf that closes in), so each frame is what a real game looks like and
// the same seed always gives the same frame.
import { DAY_LENGTH, FIRE, PHASE, STEP, TRAP } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PAUSED, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 6;
const DAY_SECONDS = 26;
const END_LIMIT_SECONDS = 60;

/** Steer `state` for one step: returns the input object the world expects. */
export function autopilot(state, careless) {
  const p = state.player;
  const input = { mx: 0, my: 0, swing: false, feed: false, eat: false, build: false, craftAxe: false, craftRing: false, sprint: false };
  const dx = (x, y) => x - p.x;
  const dy = (x, y) => y - p.y;
  const dist = (x, y) => Math.hypot(dx(x, y), dy(x, y));

  if (careless) return input;

  // A wolf on top of us outranks everything: face it and swing.
  let wolf = null;
  let wolfD = Infinity;
  for (const w of state.wolves) {
    if (!w.active) continue;
    const d = dist(w.x, w.y);
    if (d < wolfD) { wolfD = d; wolf = w; }
  }
  if (wolf !== null && wolfD < 110) {
    // On top of us: stand and swing — chasing a wolf that is already chewing your boots
    // only walks you past it and turns your back to it.
    if (wolfD < 45) {
      input.mx = 0;
      input.my = 0;
      input.swing = true;
      return input;
    }
    const len = wolfD || 1;
    input.mx = dx(wolf.x, wolf.y) / len;
    input.my = dy(wolf.x, wolf.y) / len;
    input.swing = wolfD < 75;
    return input;
  }
  // Hungry and holding food: eat first.
  if (state.hunger < 55 && p.berries > 0) input.eat = true;
  // The fire comes before gathering — and rain makes it hungrier, so top it up sooner.
  const fuelLow = state.weather.raining ? 65 : 55;
  if (state.fire.fuel < fuelLow && p.wood > 0 && dist(FIRE.x, FIRE.y) < 95) {
    input.feed = true;
    return input;
  }
  if (state.fire.fuel < fuelLow && p.wood > 0) {
    const len = dist(FIRE.x, FIRE.y) || 1;
    input.mx = dx(FIRE.x, FIRE.y) / len;
    input.my = dy(FIRE.x, FIRE.y) / len;
    return input;
  }
  // Stone rich and the fire still bare: build the ring that keeps it thrifty.
  if (!p.fireRing && p.stone >= 4) {
    if (dist(FIRE.x, FIRE.y) < 110) {
      input.craftRing = true;
      return input;
    }
    const len = dist(FIRE.x, FIRE.y) || 1;
    input.mx = dx(FIRE.x, FIRE.y) / len;
    input.my = dy(FIRE.x, FIRE.y) / len;
    return input;
  }
  // Rich in wood and light on defences: build a spike trap by the fire.
  let traps = 0;
  for (const t of state.traps) if (t.active) traps += 1;
  if (p.wood >= TRAP.costWood + 2 && traps < 3) {
    if (dist(FIRE.x, FIRE.y) < 130) {
      input.build = true;
      return input;
    }
    const len = dist(FIRE.x, FIRE.y) || 1;
    input.mx = dx(FIRE.x, FIRE.y) / len;
    input.my = dy(FIRE.x, FIRE.y) / len;
    return input;
  }
  // Empty-handed and getting hungry: forage the nearest bush that still has berries,
  // before an empty stomach starts eating health instead.
  if (p.berries === 0 && state.hunger < 50) {
    let bush = null;
    let bushD = Infinity;
    for (const b of state.bushes) {
      if (!b.active || b.berries === 0) continue;
      const d = dist(b.x, b.y);
      if (d < bushD) { bushD = d; bush = b; }
    }
    if (bush !== null) {
      const len = bushD || 1;
      input.mx = dx(bush.x, bush.y) / len;
      input.my = dy(bush.x, bush.y) / len;
      input.swing = bushD < 78;
      return input;
    }
  }
  // Well stocked and the fire is fed: tend the camp instead of stripping the forest
  // bare — drift around the fire's ring, ready for whatever comes out of the trees.
  if (p.wood >= 9 && state.fire.fuel >= 50) {
    // First, though: stone buys the two crafts that make later nights shorter work.
    // Craft the axe when its stone is in hand; while either craft is still unmade and
    // its stone is short, crack the nearest boulder instead of drifting.
    if (!p.stoneAxe && p.stone >= 2 && p.wood >= 5) {
      input.craftAxe = true;
      return input;
    }
    if ((!p.stoneAxe && p.stone < 2) || (!p.fireRing && p.stone < 4)) {
      let rock = null;
      let rockD = Infinity;
      for (const r of state.rocks) {
        if (!r.active) continue;
        const d = dist(r.x, r.y);
        if (d < rockD) { rockD = d; rock = r; }
      }
      if (rock !== null && rockD < 300) {
        const len = rockD || 1;
        input.mx = dx(rock.x, rock.y) / len;
        input.my = dy(rock.x, rock.y) / len;
        input.swing = rockD < 78;
        return input;
      }
    }
    const ga = state.elapsed * 0.12;
    const gx = FIRE.x + Math.cos(ga) * 150;
    const gy = FIRE.y + Math.sin(ga) * 110;
    const gd = dist(gx, gy);
    if (gd > 24) {
      input.mx = dx(gx, gy) / gd;
      input.my = dy(gx, gy) / gd;
    }
    return input;
  }
  // After dark, never wander far from the fire's light: guard the ring, chop only trees
  // close to it, and let the wolves come to the light instead of chasing them into the dark.
  if (state.phase === 'night' || state.phase === 'dusk') {
    let tree = null;
    let treeD = Infinity;
    for (const t of state.trees) {
      if (!t.active) continue;
      if (Math.hypot(t.x - FIRE.x, t.y - FIRE.y) > 240) continue;
      const d = dist(t.x, t.y);
      if (d < treeD) { treeD = d; tree = t; }
    }
    if (tree !== null) {
      const len = treeD || 1;
      input.mx = dx(tree.x, tree.y) / len;
      input.my = dy(tree.x, tree.y) / len;
      input.swing = treeD < 78;
      return input;
    }
    // No close tree: hold a guard point on the fire's ring, drifting slowly around it.
    const ga = state.elapsed * 0.12;
    const gx = FIRE.x + Math.cos(ga) * 150;
    const gy = FIRE.y + Math.sin(ga) * 110;
    const gd = dist(gx, gy);
    if (gd > 24) {
      input.mx = dx(gx, gy) / gd;
      input.my = dy(gx, gy) / gd;
    }
    return input;
  }
  // Otherwise chop the nearest tree that still stands.
  let tree = null;
  let treeD = Infinity;
  for (const t of state.trees) {
    if (!t.active) continue;
    const d = dist(t.x, t.y);
    if (d < treeD) { treeD = d; tree = t; }
  }
  if (tree !== null) {
    const len = treeD || 1;
    input.mx = dx(tree.x, tree.y) / len;
    input.my = dy(tree.x, tree.y) / len;
    input.swing = treeD < 78;
    return input;
  }
  // Nothing left to chop: wander the clearing.
  input.mx = Math.sin(state.elapsed * 0.3) > 0 ? 0.6 : -0.6;
  return input;
}

function runFor(world, seconds, careless) {
  const steps = Math.floor(seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const events = world.step(STEP, autopilot(world.state, careless), false);
    if (events & EVENT_OVER) break;
  }
}

/**
 * Set `world` to the named scene (start, day, play or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'day' && name !== 'play' && name !== 'end') {
    for (let i = 0; i < START_SECONDS / STEP; i += 1) world.step(STEP, { mx: 0, my: 0, swing: false, feed: false, eat: false, build: false, craftAxe: false, craftRing: false, sprint: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'day') {
    world.state.dayTime = PHASE.day * DAY_LENGTH + 12;
    world.state.phase = 'day';
    runFor(world, DAY_SECONDS, false);
    const over = world.state.overCause !== null;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'play') {
    // Gather and build by day first, so the night frame shows a lived-in camp: traps set,
    // fire fed, wood in hand — then a short guarded night with wolves closing in.
    world.state.dayTime = PHASE.day * DAY_LENGTH + 12;
    world.state.phase = 'day';
    runFor(world, 26, false);
    if (world.state.overCause === null) {
      world.state.dayTime = PHASE.night * DAY_LENGTH + 4;
      world.state.phase = 'night';
      world.state.fire.fuel = Math.max(world.state.fire.fuel, 55);
      runFor(world, 14, false);
    }
    const over = world.state.overCause !== null;
    return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
  }
  // end: a careless survivor who never feeds the fire, on a cold night.
  world.state.dayTime = PHASE.night * DAY_LENGTH + 10;
  world.state.phase = 'night';
  world.state.fire.fuel = 7;
  runFor(world, END_LIMIT_SECONDS, true);
  return { screen: SCREEN_OVER, best: world.state.score };
}
