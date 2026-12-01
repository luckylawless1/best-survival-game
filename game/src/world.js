// The game's rules and state, with no drawing and no browser in it: the survivor, the
// campfire, the forest, the wolves, hunger and health, day and night. step() advances one
// fixed step and returns what happened as bit flags, so the caller can react without the
// world knowing about screens or sound. Nothing here allocates after createWorld returns.
import { ALPHA, BERRY, CRAFT, DAY_LENGTH, FIELD, FIRE, PHASE, PLAYER, POOL, STEP, STONE, TRAP, VITALS, WEATHER, WOLF, WOOD } from './config.js';
import { range } from './random.js';

export const EVENT_HIT = 1;
export const EVENT_CHOP = 2;
export const EVENT_OVER = 4;
export const EVENT_FEED = 8;
export const EVENT_EAT = 16;
export const EVENT_KILL = 32;
export const EVENT_TRAP = 64;
export const EVENT_NIGHT = 128;
export const EVENT_BUILD = 256;
export const EVENT_PICK = 512;
export const EVENT_CRAFT = 1024;
export const EVENT_RAIN = 2048;
export const EVENT_ALPHA = 4096;

export const OVER_FIRE = 'fire';
export const OVER_HEALTH = 'health';

function dist2(ax, ay, bx, by) {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
}

function phaseAt(dayTime) {
  const t = dayTime / DAY_LENGTH;
  if (t < PHASE.day) return 'dawn';
  if (t < PHASE.dusk) return 'day';
  if (t < PHASE.night) return 'dusk';
  return 'night';
}

export function createWorld(random) {
  const player = {
    x: 0, y: 0, faceX: 0, faceY: -1, swing: 0, swingTimer: 0,
    invulnerable: 0, wood: 0, berries: 1, stone: 0,
    stoneAxe: false, fireRing: false, stamina: VITALS.staminaMax, staminaDelay: 0,
  };
  const fire = { fuel: FIRE.startFuel };
  const trees = [];
  for (let i = 0; i < POOL.trees; i += 1) {
    trees.push({ active: false, x: 0, y: 0, radius: 26, chops: 0, sway: 0 });
  }
  const bushes = [];
  for (let i = 0; i < POOL.bushes; i += 1) {
    bushes.push({ active: false, x: 0, y: 0, berries: 0, regrow: 0 });
  }
  const wolves = [];
  for (let i = 0; i < POOL.wolves; i += 1) {
    wolves.push({ active: false, x: 0, y: 0, hp: 0, bite: 0, flee: 0, seed: 0 });
  }
  const traps = [];
  for (let i = 0; i < POOL.traps; i += 1) {
    traps.push({ active: false, x: 0, y: 0, hits: 0 });
  }
  const rocks = [];
  for (let i = 0; i < POOL.rocks; i += 1) {
    rocks.push({ active: false, x: 0, y: 0, swings: 0, seed: 0 });
  }
  const state = {
    player, fire, trees, bushes, wolves, traps, rocks,
    health: VITALS.healthMax, hunger: VITALS.hungerMax,
    score: 0, kills: 0, woodGathered: 0, stoneGathered: 0, night: 1,
    elapsed: 0, dayTime: 0, phase: 'dawn',
    spawnTimer: 8, overCause: null,
    weather: { raining: false, timer: 0 },
    alphaNight: 0,
  };

  function scatter(minFireDist) {
    for (let tries = 0; tries < 40; tries += 1) {
      const x = 70 + random() * (FIELD.width - 140);
      const y = 70 + random() * (FIELD.height - 140);
      if (dist2(x, y, FIRE.x, FIRE.y) < minFireDist * minFireDist) continue;
      return { x, y };
    }
    return { x: 120 + random() * 200, y: 120 + random() * 200 };
  }

  function reset() {
    player.x = FIRE.x;
    player.y = FIRE.y + 110;
    player.faceX = 0;
    player.faceY = -1;
    player.swing = 0;
    player.swingTimer = 0;
    player.invulnerable = 0;
    player.wood = 0;
    player.berries = 1;
    player.stone = 0;
    player.stoneAxe = false;
    player.fireRing = false;
    player.stamina = VITALS.staminaMax;
    player.staminaDelay = 0;
    fire.fuel = FIRE.startFuel;
    for (const tree of trees) tree.active = false;
    for (let i = 0; i < WOOD.treeCount; i += 1) {
      const spot = scatter(150);
      trees[i].active = true;
      trees[i].x = spot.x;
      trees[i].y = spot.y;
      trees[i].radius = 22 + random() * 10;
      trees[i].chops = WOOD.chopsPerTree;
      trees[i].sway = random() * Math.PI * 2;
    }
    for (const bush of bushes) bush.active = false;
    for (let i = 0; i < BERRY.bushCount; i += 1) {
      const spot = scatter(130);
      bushes[i].active = true;
      bushes[i].x = spot.x;
      bushes[i].y = spot.y;
      bushes[i].berries = BERRY.berriesPerBush;
      bushes[i].regrow = 0;
    }
    for (const wolf of wolves) { wolf.active = false; wolf.alpha = false; }
    for (const trap of traps) trap.active = false;
    for (const rock of rocks) rock.active = false;
    for (let i = 0; i < STONE.rockCount; i += 1) {
      const spot = scatter(120);
      rocks[i].active = true;
      rocks[i].x = spot.x;
      rocks[i].y = spot.y;
      rocks[i].swings = STONE.swingsPerRock;
      rocks[i].seed = random() * Math.PI * 2;
    }
    state.health = VITALS.healthMax;
    state.hunger = VITALS.hungerMax;
    state.score = 0;
    state.kills = 0;
    state.woodGathered = 0;
    state.stoneGathered = 0;
    state.night = 1;
    state.elapsed = 0;
    state.dayTime = 0;
    state.phase = 'dawn';
    state.spawnTimer = 8;
    state.overCause = null;
    state.weather.raining = false;
    state.weather.timer = range(random, WEATHER.firstRainMin, WEATHER.firstRainMax);
    state.alphaNight = 0;
  }

  function freeWolf() {
    for (const wolf of wolves) if (!wolf.active) return wolf;
    return null;
  }

  function freeTrap() {
    for (const trap of traps) if (!trap.active) return trap;
    return null;
  }

  function spawnWolf() {
    const wolf = freeWolf();
    if (wolf === null) return;
    const side = Math.floor(random() * 4);
    const m = 30;
    if (side === 0) { wolf.x = random() * FIELD.width; wolf.y = -m; }
    else if (side === 1) { wolf.x = FIELD.width + m; wolf.y = random() * FIELD.height; }
    else if (side === 2) { wolf.x = random() * FIELD.width; wolf.y = FIELD.height + m; }
    else { wolf.x = -m; wolf.y = random() * FIELD.height; }
    wolf.active = true;
    wolf.alpha = false;
    wolf.hp = WOLF.hitsToKill;
    wolf.bite = 0;
    wolf.flee = 0;
    wolf.seed = random() * Math.PI * 2;
  }

  /** The alpha: one per night from the second night, bigger and meaner than the pack. */
  function spawnAlpha() {
    const wolf = freeWolf();
    if (wolf === null) return false;
    const side = Math.floor(random() * 4);
    const m = 34;
    if (side === 0) { wolf.x = random() * FIELD.width; wolf.y = -m; }
    else if (side === 1) { wolf.x = FIELD.width + m; wolf.y = random() * FIELD.height; }
    else if (side === 2) { wolf.x = random() * FIELD.width; wolf.y = FIELD.height + m; }
    else { wolf.x = -m; wolf.y = random() * FIELD.height; }
    wolf.active = true;
    wolf.alpha = true;
    wolf.hp = ALPHA.hp;
    wolf.bite = 0;
    wolf.flee = 0;
    wolf.seed = random() * Math.PI * 2;
    return true;
  }

  function aliveWolves() {
    let n = 0;
    for (const wolf of wolves) if (wolf.active) n += 1;
    return n;
  }

  function wolfCap() {
    return Math.min(WOLF.maxAlive + (state.night - 1) * WOLF.maxAlivePerNight, POOL.wolves);
  }

  function wolfSpeed() {
    const night = state.phase === 'night' || state.phase === 'dusk';
    const base = night ? WOLF.speedNight : WOLF.speedDay;
    return Math.min(base + (state.night - 1) * WOLF.speedPerNight, WOLF.maxSpeed);
  }

  /** The axe swing: one target, the nearest thing in reach inside the swing arc. */
  function swing() {
    const px = player.x + player.faceX * 20;
    const py = player.y + player.faceY * 20;
    let best = null;
    let bestD = Infinity;
    const consider = (x, y, kind, ref) => {
      const d = dist2(px, py, x, y);
      if (d > PLAYER.swingReach * PLAYER.swingReach + 900) return;
      // Point blank: a target on top of the survivor is hit whatever way they face —
      // a wolf chewing your boots does not care which way you were walking.
      if (d >= 45 * 45) {
        const dx = x - player.x;
        const dy = y - player.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const dot = (dx * player.faceX + dy * player.faceY) / len;
        if (dot < Math.cos(PLAYER.swingArc)) return;
      }
      if (d < bestD) { bestD = d; best = { kind, ref }; }
    };
    // Wolves first: an axe swing answers a threat before it answers a tree. Only when no
    // wolf is in reach does the swing fall on wood or berries.
    for (const wolf of wolves) if (wolf.active) consider(wolf.x, wolf.y, 'wolf', wolf);
    if (best !== null) {
      best.ref.hp -= 1;
      best.ref.flee = 1.6;
      if (best.ref.hp <= 0) {
        const wasAlpha = best.ref.alpha;
        best.ref.active = false;
        best.ref.alpha = false;
        state.kills += 1;
        state.score += wasAlpha ? ALPHA.score : WOLF.score;
        return EVENT_KILL;
      }
      return EVENT_CHOP;
    }
    best = null;
    bestD = Infinity;
    for (const tree of trees) if (tree.active) consider(tree.x, tree.y, 'tree', tree);
    for (const bush of bushes) if (bush.active && bush.berries > 0) consider(bush.x, bush.y, 'bush', bush);
    if (best === null) {
      // Nothing alive or growing in reach: stone. Rocks answer last — you only crack
      // one when there is nothing better to swing at.
      for (const rock of rocks) if (rock.active) consider(rock.x, rock.y, 'rock', rock);
      if (best === null) return 0;
      best.ref.swings -= 1;
      if (best.ref.swings <= 0) {
        best.ref.active = false;
        player.stone = Math.min(PLAYER.carryStoneMax, player.stone + STONE.stonePerRock);
        state.stoneGathered += STONE.stonePerRock;
        state.score += STONE.scorePerStone * STONE.stonePerRock;
      }
      return EVENT_CHOP;
    }
    if (best.kind === 'tree') {
      // A stone edge bites deeper: three chops become two.
      best.ref.chops -= player.stoneAxe ? 1.5 : 1;
      if (best.ref.chops <= 0) {
        best.ref.active = false;
        player.wood = Math.min(PLAYER.carryWoodMax, player.wood + WOOD.woodPerTree);
        state.woodGathered += WOOD.woodPerTree;
        state.score += VITALS.woodScore * WOOD.woodPerTree;
      }
      return EVENT_CHOP;
    }
    best.ref.berries -= 1;
    player.berries = Math.min(PLAYER.carryBerryMax, player.berries + 1);
    if (best.ref.berries === 0) best.ref.regrow = BERRY.regrowSeconds;
    return EVENT_PICK;
  }

  /**
   * One fixed step. `input` is {mx, my, swing, feed, eat, build, craftAxe, craftRing,
   * sprint} (each an edge or a held value). With `harmless` set (the title screen's backdrop) the clock turns and one wolf
   * circles the dark, but nothing drains, nothing bites and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    const prevTime = state.dayTime;
    state.dayTime += dt;
    if (state.dayTime >= DAY_LENGTH) {
      state.dayTime -= DAY_LENGTH;
      if (!harmless) {
        state.night += 1;
        state.score += VITALS.nightBonus;
        events |= EVENT_NIGHT;
        // Dawn breaks and the alpha slinks back into the trees: it only hunts at night.
        for (const wolf of wolves) {
          if (wolf.active && wolf.alpha) { wolf.active = false; wolf.alpha = false; }
        }
      }
    }
    state.phase = phaseAt(state.dayTime);
    if (prevTime < PHASE.day * DAY_LENGTH && state.dayTime >= PHASE.day * DAY_LENGTH) {
      // Dawn breaks: handled by the night counter above; nothing extra to do.
    }

    // Sprinting burns stamina; rain turns the clearing to mud and slows everyone.
    const moving = input.mx !== 0 || input.my !== 0;
    const sprinting = Boolean(input.sprint) && moving && player.stamina > 0 && !harmless;
    if (sprinting) {
      player.stamina = Math.max(0, player.stamina - VITALS.staminaDrain * dt);
      player.staminaDelay = VITALS.staminaRegenDelay;
    } else if (!harmless) {
      if (player.staminaDelay > 0) player.staminaDelay = Math.max(0, player.staminaDelay - dt);
      else player.stamina = Math.min(VITALS.staminaMax, player.stamina + VITALS.staminaRegen * dt);
    }
    let speed = PLAYER.speed * (sprinting ? PLAYER.sprintMultiplier : 1);
    if (state.weather.raining) speed *= WEATHER.mudSpeedMultiplier;
    const nx = player.x + input.mx * speed * dt;
    const ny = player.y + input.my * speed * dt;
    player.x = Math.min(FIELD.width - 24, Math.max(24, nx));
    player.y = Math.min(FIELD.height - 24, Math.max(24, ny));
    if (input.mx !== 0 || input.my !== 0) {
      const len = Math.sqrt(input.mx * input.mx + input.my * input.my) || 1;
      player.faceX = input.mx / len;
      player.faceY = input.my / len;
    }
    for (const tree of trees) {
      if (!tree.active) continue;
      const dx = player.x - tree.x;
      const dy = player.y - tree.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      const min = tree.radius * 0.55 + PLAYER.radius;
      if (d > 0 && d < min) {
        player.x = tree.x + (dx / d) * min;
        player.y = tree.y + (dy / d) * min;
      }
    }
    if (player.swingTimer > 0) player.swingTimer = Math.max(0, player.swingTimer - dt);
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (input.swing && player.swingTimer === 0 && !harmless) {
      player.swingTimer = PLAYER.swingCooldown;
      player.swing = 1;
      events |= swing();
    }
    if (player.swing > 0) player.swing = Math.max(0, player.swing - dt * 3);

    if (harmless) {
      if (aliveWolves() === 0) spawnWolf();
      for (const wolf of wolves) {
        if (!wolf.active) continue;
        const a = state.elapsed * 0.25 + wolf.seed;
        const tx = FIRE.x + Math.cos(a) * 320;
        const ty = FIRE.y + Math.sin(a) * 220;
        wolf.x += (tx - wolf.x) * dt * 0.5;
        wolf.y += (ty - wolf.y) * dt * 0.5;
      }
      return events;
    }

    // Weather: dry spells and rain fronts alternate, but rain never falls at night —
    // a front that arrives after dark holds off until it can be seen coming.
    state.weather.timer -= dt;
    if (state.weather.timer <= 0) {
      if (state.weather.raining) {
        state.weather.raining = false;
        state.weather.timer = range(random, WEATHER.dryMin, WEATHER.dryMax);
      } else if (state.phase !== 'night') {
        state.weather.raining = true;
        state.weather.timer = range(random, WEATHER.rainMin, WEATHER.rainMax);
        events |= EVENT_RAIN;
      } else {
        state.weather.timer = 5;
      }
    }

    // The fire burns; feeding it is the whole game. A stone ring makes it burn
    // thrifty; rain makes it burn angry.
    let drain = (state.phase === 'night' || state.phase === 'dusk') ? FIRE.drainNight : FIRE.drainDay;
    if (player.fireRing) drain *= CRAFT.ringDrainMultiplier;
    if (state.weather.raining) drain += WEATHER.drainExtra;
    fire.fuel = Math.max(0, fire.fuel - drain * dt);
    if (fire.fuel === 0) {
      state.overCause = OVER_FIRE;
      return events | EVENT_OVER;
    }
    if (input.feed && player.wood > 0 && dist2(player.x, player.y, FIRE.x, FIRE.y) < 95 * 95) {
      player.wood -= 1;
      fire.fuel = Math.min(FIRE.maxFuel, fire.fuel + FIRE.feedAmount);
      events |= EVENT_FEED;
    }
    if (input.eat && player.berries > 0) {
      player.berries -= 1;
      state.hunger = Math.min(VITALS.hungerMax, state.hunger + VITALS.berryFood);
      events |= EVENT_EAT;
    }
    // Crafting: a stone axe anywhere; the fire ring only at the fire it will guard.
    if (input.craftAxe && !player.stoneAxe && player.wood >= CRAFT.axeWood && player.stone >= CRAFT.axeStone) {
      player.wood -= CRAFT.axeWood;
      player.stone -= CRAFT.axeStone;
      player.stoneAxe = true;
      events |= EVENT_CRAFT;
    }
    if (input.craftRing && !player.fireRing && player.stone >= CRAFT.ringStone
      && dist2(player.x, player.y, FIRE.x, FIRE.y) < CRAFT.ringRange * CRAFT.ringRange) {
      player.stone -= CRAFT.ringStone;
      player.fireRing = true;
      events |= EVENT_CRAFT;
    }
    if (input.build && player.wood >= TRAP.costWood) {
      const trap = freeTrap();
      if (trap !== null) {
        let count = 0;
        for (const t of traps) if (t.active) count += 1;
        if (count < TRAP.maxTraps) {
          trap.active = true;
          trap.x = player.x;
          trap.y = player.y;
          trap.hits = TRAP.hits;
          player.wood -= TRAP.costWood;
          events |= EVENT_BUILD;
        }
      }
    }

    // Hunger and health.
    state.hunger = Math.max(0, state.hunger - VITALS.hungerDrain * dt);
    if (state.hunger === 0) {
      state.health = Math.max(0, state.health - VITALS.starveDamage * dt);
    } else if (state.hunger > VITALS.regenHungerAbove && state.health < VITALS.healthMax) {
      state.health = Math.min(VITALS.healthMax, state.health + VITALS.regenPerSecond * dt);
    }
    if (state.health === 0) {
      state.overCause = OVER_HEALTH;
      return events | EVENT_OVER;
    }

    // Berry bushes regrow.
    for (const bush of bushes) {
      if (!bush.active || bush.berries > 0) continue;
      bush.regrow -= dt;
      if (bush.regrow <= 0) bush.berries = BERRY.berriesPerBush;
    }

    // Wolves arrive, mostly after dark.
    state.spawnTimer -= dt;
    const interval = (state.phase === 'night' || state.phase === 'dusk') ? WOLF.spawnNightInterval : WOLF.spawnDayInterval;
    if (state.spawnTimer <= 0) {
      state.spawnTimer = interval * (0.8 + random() * 0.4);
      if (aliveWolves() < wolfCap()) spawnWolf();
    }

    // The alpha joins the hunt once a night, a little after dark has settled.
    if (state.phase === 'night' && state.night >= ALPHA.fromNight && state.alphaNight !== state.night
      && state.dayTime - PHASE.night * DAY_LENGTH > ALPHA.spawnDelay) {
      if (spawnAlpha()) {
        state.alphaNight = state.night;
        events |= EVENT_ALPHA;
      }
    }

    const fear = fire.fuel > 25 ? FIRE.wolfFearRadius + (player.fireRing ? CRAFT.ringFearBonus : 0) : 70;
    const spd = wolfSpeed();
    for (const wolf of wolves) {
      if (!wolf.active) continue;
      if (wolf.bite > 0) wolf.bite = Math.max(0, wolf.bite - dt);
      if (wolf.flee > 0) wolf.flee = Math.max(0, wolf.flee - dt);
      const dx = player.x - wolf.x;
      const dy = player.y - wolf.y;
      const d = Math.sqrt(dx * dx + dy * dy) || 1;
      const fireD = Math.sqrt(dist2(wolf.x, wolf.y, FIRE.x, FIRE.y));
      let vx;
      let vy;
      if (wolf.flee > 0) {
        vx = -dx / d;
        vy = -dy / d;
      } else if (fireD < fear && fire.fuel > 25) {
        // The fire's light holds them: they circle it, looking for an opening.
        const tx = FIRE.x + ((wolf.x - FIRE.x) / (fireD || 1)) * (fear + 30);
        const ty = FIRE.y + ((wolf.y - FIRE.y) / (fireD || 1)) * (fear + 30);
        const cx = tx - wolf.x;
        const cy = ty - wolf.y;
        const cl = Math.sqrt(cx * cx + cy * cy) || 1;
        vx = cx / cl;
        vy = cy / cl;
      } else {
        vx = dx / d;
        vy = dy / d;
      }
      const wolfSpd = wolf.alpha ? spd * ALPHA.speedMultiplier : spd;
      wolf.x += vx * wolfSpd * dt;
      wolf.y += vy * wolfSpd * dt;
      const wolfRadius = wolf.alpha ? ALPHA.radius : WOLF.radius;
      if (d < wolfRadius + PLAYER.radius + 2) {
        if (wolf.bite === 0 && player.invulnerable === 0) {
          wolf.bite = WOLF.biteCooldown;
          state.health = Math.max(0, state.health - (wolf.alpha ? ALPHA.biteDamage : WOLF.biteDamage));
          player.invulnerable = PLAYER.invulnerable;
          // The wolf backs off after a bite, giving the survivor a breath — and a swing.
          wolf.flee = 0.9;
          events |= EVENT_HIT;
          if (state.health === 0) {
            state.overCause = OVER_HEALTH;
            return events | EVENT_OVER;
          }
        }
      }
      for (const trap of traps) {
        if (!trap.active) continue;
        if (dist2(wolf.x, wolf.y, trap.x, trap.y) < TRAP.triggerRadius * TRAP.triggerRadius) {
          trap.hits -= 1;
          if (trap.hits <= 0) trap.active = false;
          wolf.hp -= TRAP.damage;
          wolf.flee = 1.2;
          events |= EVENT_TRAP;
          if (wolf.hp <= 0) {
            const wasAlpha = wolf.alpha;
            wolf.active = false;
            wolf.alpha = false;
            state.kills += 1;
            state.score += wasAlpha ? ALPHA.score : WOLF.score;
            events |= EVENT_KILL;
          }
          break;
        }
      }
    }
    return events;
  }

  reset();
  return { state, reset, step };
}
