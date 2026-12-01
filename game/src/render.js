// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Canvas shapes and gradients only, no images: a night forest, a campfire's glow,
// wolves with lit eyes. Text that holds a number is rebuilt only when the number changes.
import { DAY_LENGTH, FIELD, FIRE, FONT, PALETTE, PHASE, PLAYER, TRAP } from './config.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** 0 by day, up to ~0.85 in the dead of night; smooth across the phase edges. */
export function darknessAt(dayTime) {
  const t = dayTime / DAY_LENGTH;
  if (t < PHASE.day) return 0.45 * (1 - t / PHASE.day) + 0.05;
  if (t < PHASE.dusk) return 0.05;
  if (t < PHASE.night) {
    const u = (t - PHASE.dusk) / (PHASE.night - PHASE.dusk);
    return 0.05 + 0.5 * u;
  }
  const u = (t - PHASE.night) / (1 - PHASE.night);
  return 0.55 + 0.3 * Math.sin(u * Math.PI * 0.5);
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('Score ');
  const nightLabel = cachedLabel('Night ');
  const bestLabel = cachedLabel('Best ');
  const woodLabel = cachedLabel('Wood ');
  const berryLabel = cachedLabel('Berries ');
  const stoneLabel = cachedLabel('Stone ');
  const fonts = new Map();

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

  function text(value, x, y, size, color, align) {
    if (!fonts.has(size)) fonts.set(size, `${size}px ${FONT}`);
    context.font = fonts.get(size);
    context.fillStyle = color;
    context.textAlign = align || 'left';
    context.textBaseline = 'alphabetic';
    context.fillText(value, x, y);
  }

  function bar(x, y, w, h, frac, color, label) {
    context.fillStyle = 'rgba(0,0,0,0.55)';
    context.fillRect(x - 2, y - 2, w + 4, h + 4);
    context.fillStyle = '#20262e';
    context.fillRect(x, y, w, h);
    context.fillStyle = color;
    context.fillRect(x, y, w * clamp01(frac), h);
    text(label, x, y + h + 15, 13, PALETTE.text, 'left');
  }

  function drawGround(state) {
    const dark = darknessAt(state.dayTime);
    const ground = dark > 0.5 ? PALETTE.groundNight : dark > 0.2 ? PALETTE.groundDusk : PALETTE.groundDay;
    context.fillStyle = ground;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // The trampled clearing around the fire.
    const clearing = dark > 0.5 ? PALETTE.clearingNight : PALETTE.clearing;
    context.fillStyle = clearing;
    context.beginPath();
    context.ellipse(FIRE.x, FIRE.y, 250, 185, 0, 0, Math.PI * 2);
    context.fill();
    // Grass tufts, fixed by index so they never jump around.
    context.strokeStyle = dark > 0.5 ? '#243b28' : '#55763f';
    context.lineWidth = 2;
    for (let i = 0; i < 90; i += 1) {
      const gx = ((i * 137.5) % 1240) + 20;
      const gy = ((i * 89.3) % 680) + 20;
      if (Math.hypot(gx - FIRE.x, gy - FIRE.y) < 150) continue;
      context.beginPath();
      context.moveTo(gx, gy);
      context.lineTo(gx - 4, gy - 9);
      context.moveTo(gx + 3, gy);
      context.lineTo(gx + 6, gy - 8);
      context.stroke();
    }
  }

  function drawTree(tree, elapsed) {
    const sway = Math.sin(elapsed * 0.7 + tree.sway) * 2;
    const r = tree.radius;
    context.fillStyle = PALETTE.trunk;
    context.fillRect(tree.x - 5, tree.y - 6, 10, 26);
    context.fillStyle = PALETTE.treeDark;
    for (let layer = 0; layer < 3; layer += 1) {
      const w = r * (1.5 - layer * 0.38);
      const y = tree.y - 14 - layer * 26;
      context.beginPath();
      context.moveTo(tree.x + sway * (layer + 1) * 0.4 - w, y + 22);
      context.lineTo(tree.x + sway * (layer + 1) * 0.4, y - 22);
      context.lineTo(tree.x + sway * (layer + 1) * 0.4 + w, y + 22);
      context.closePath();
      context.fill();
    }
    context.fillStyle = PALETTE.tree;
    const w = r * 1.1;
    context.beginPath();
    context.moveTo(tree.x + sway - w, tree.y + 8);
    context.lineTo(tree.x + sway, tree.y - 34);
    context.lineTo(tree.x + sway + w, tree.y + 8);
    context.closePath();
    context.fill();
    if (tree.chops < 3) {
      context.fillStyle = '#e8d8a8';
      text('✕'.repeat(3 - tree.chops), tree.x, tree.y - 58, 14, '#e8d8a8', 'center');
    }
  }

  function drawBush(bush) {
    context.fillStyle = PALETTE.bush;
    context.beginPath();
    context.arc(bush.x - 12, bush.y, 16, 0, Math.PI * 2);
    context.arc(bush.x + 12, bush.y, 16, 0, Math.PI * 2);
    context.arc(bush.x, bush.y - 10, 18, 0, Math.PI * 2);
    context.fill();
    for (let i = 0; i < bush.berries; i += 1) {
      const bx = bush.x - 14 + i * 14;
      const by = bush.y - 6 + (i % 2) * 8;
      context.fillStyle = PALETTE.berry;
      context.beginPath();
      context.arc(bx, by, 5, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#e88a80';
      context.beginPath();
      context.arc(bx - 1.5, by - 1.5, 1.8, 0, Math.PI * 2);
      context.fill();
    }
  }

  function drawRock(rock) {
    context.fillStyle = PALETTE.rockDark;
    context.beginPath();
    context.ellipse(rock.x, rock.y + 4, 26, 15, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.rock;
    context.beginPath();
    context.ellipse(rock.x - 3, rock.y - 2, 21, 14, -0.15, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = 'rgba(255,255,255,0.20)';
    context.beginPath();
    context.ellipse(rock.x - 9, rock.y - 8, 8, 4.5, -0.3, 0, Math.PI * 2);
    context.fill();
    // One crack per swing it has already taken.
    if (rock.swings < 2) {
      context.strokeStyle = PALETTE.rockCrack;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(rock.x - 12, rock.y - 10);
      context.lineTo(rock.x - 2, rock.y - 1);
      context.lineTo(rock.x - 8, rock.y + 7);
      context.stroke();
    }
  }

  function drawTrap(trap) {
    context.fillStyle = PALETTE.trapWood;
    context.beginPath();
    context.ellipse(trap.x, trap.y, 26, 10, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.trapSpike;
    for (let i = -1; i <= 1; i += 1) {
      context.beginPath();
      context.moveTo(trap.x + i * 12 - 4, trap.y + 4);
      context.lineTo(trap.x + i * 12, trap.y - 14);
      context.lineTo(trap.x + i * 12 + 4, trap.y + 4);
      context.closePath();
      context.fill();
    }
  }

  function drawFire(state) {
    const flicker = 1 + Math.sin(state.elapsed * 9) * 0.06 + Math.sin(state.elapsed * 23) * 0.04;
    const fuel = state.fire.fuel;
    const radius = (FIRE.lightBase + fuel * FIRE.lightPerFuel) * flicker;
    const glow = context.createRadialGradient(FIRE.x, FIRE.y, 10, FIRE.x, FIRE.y, radius);
    glow.addColorStop(0, 'rgba(255, 209, 102, 0.55)');
    glow.addColorStop(0.35, 'rgba(244, 132, 43, 0.28)');
    glow.addColorStop(1, 'rgba(244, 132, 43, 0)');
    context.fillStyle = glow;
    context.fillRect(FIRE.x - radius, FIRE.y - radius, radius * 2, radius * 2);
    // Stone ring and logs: a crafted ring is bigger, tighter and prouder.
    const ringBuilt = state.player.fireRing;
    context.fillStyle = ringBuilt ? '#7a7d80' : '#5a5a58';
    const ringStones = ringBuilt ? 12 : 8;
    for (let i = 0; i < ringStones; i += 1) {
      const a = (i / ringStones) * Math.PI * 2;
      context.beginPath();
      context.arc(FIRE.x + Math.cos(a) * 34, FIRE.y + Math.sin(a) * 26, ringBuilt ? 8.5 : 7, 0, Math.PI * 2);
      context.fill();
    }
    context.strokeStyle = '#3a2415';
    context.lineWidth = 7;
    context.beginPath();
    context.moveTo(FIRE.x - 18, FIRE.y + 8);
    context.lineTo(FIRE.x + 18, FIRE.y - 6);
    context.moveTo(FIRE.x + 18, FIRE.y + 8);
    context.lineTo(FIRE.x - 18, FIRE.y - 6);
    context.stroke();
    // Flame: two stacked teardrops, taller when the fire is well fed.
    const h = 26 + fuel * 0.35;
    context.fillStyle = PALETTE.fireEdge;
    context.beginPath();
    context.ellipse(FIRE.x, FIRE.y - h * 0.4, 15 * flicker, h * 0.62, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.fireMid;
    context.beginPath();
    context.ellipse(FIRE.x, FIRE.y - h * 0.32, 10 * flicker, h * 0.45, 0, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.fireCore;
    context.beginPath();
    context.ellipse(FIRE.x, FIRE.y - h * 0.22, 6 * flicker, h * 0.28, 0, 0, Math.PI * 2);
    context.fill();
    // Rising embers.
    context.fillStyle = PALETTE.ember;
    for (let i = 0; i < 14; i += 1) {
      const age = ((state.elapsed * 0.7 + i * 0.37) % 1);
      const ex = FIRE.x + Math.sin(i * 2.7 + state.elapsed) * 14 * (1 - age * 0.4);
      const ey = FIRE.y - 10 - age * 90;
      context.globalAlpha = (1 - age) * 0.9;
      context.beginPath();
      context.arc(ex, ey, 2.2, 0, Math.PI * 2);
      context.fill();
    }
    context.globalAlpha = 1;
  }

  function drawWolf(wolf, elapsed) {
    const bob = Math.sin(elapsed * 6 + wolf.seed) * 2;
    const ang = Math.atan2(wolf.y - FIRE.y, wolf.x - FIRE.x);
    const s = wolf.alpha ? 1.4 : 1;
    context.save();
    context.translate(wolf.x, wolf.y + bob * 0.4);
    context.rotate(0);
    context.fillStyle = wolf.alpha ? '#2c2f38' : PALETTE.wolfBody;
    context.beginPath();
    context.ellipse(0, 0, 22 * s, 12 * s, 0, 0, Math.PI * 2);
    context.fill();
    const hx = Math.cos(ang) * 20 * s;
    const hy = Math.sin(ang) * 8 * s - 4 * s;
    context.fillStyle = PALETTE.wolfDark;
    context.beginPath();
    context.arc(hx, hy, 10 * s, 0, Math.PI * 2);
    context.fill();
    context.beginPath();
    context.moveTo(hx - 6 * s, hy - 7 * s);
    context.lineTo(hx - 3 * s, hy - 15 * s);
    context.lineTo(hx + 1 * s, hy - 8 * s);
    context.moveTo(hx + 6 * s, hy - 7 * s);
    context.lineTo(hx + 9 * s, hy - 15 * s);
    context.lineTo(hx + 3 * s, hy - 8 * s);
    context.fill();
    // Glowing eyes, always facing the fire — and you. The alpha's burn red.
    context.fillStyle = wolf.alpha ? PALETTE.alphaEye : PALETTE.wolfEye;
    context.beginPath();
    context.arc(hx - 3.5 * s, hy - 1, 2.2 * s, 0, Math.PI * 2);
    context.arc(hx + 3.5 * s, hy - 1, 2.2 * s, 0, Math.PI * 2);
    context.fill();
    context.strokeStyle = PALETTE.wolfDark;
    context.lineWidth = 4 * s;
    context.beginPath();
    context.moveTo(-20 * s, -2);
    context.quadraticCurveTo(-32 * s, -6 * s + bob, -30 * s, 6 * s + bob);
    context.stroke();
    context.restore();
    const maxHp = wolf.alpha ? 4 : 2;
    if (wolf.hp < maxHp) {
      const w = wolf.alpha ? 40 : 24;
      context.fillStyle = '#20262e';
      context.fillRect(wolf.x - w / 2, wolf.y - 26 * s, w, 4);
      context.fillStyle = '#ff5a4e';
      context.fillRect(wolf.x - w / 2, wolf.y - 26 * s, (w * wolf.hp) / maxHp, 4);
    }
  }

  function drawPlayer(state) {
    const p = state.player;
    const blink = p.invulnerable > 0 && Math.floor(p.invulnerable * 10) % 2 === 0;
    if (blink) context.globalAlpha = 0.35;
    // Shadow.
    context.fillStyle = 'rgba(0,0,0,0.35)';
    context.beginPath();
    context.ellipse(p.x, p.y + 14, 16, 6, 0, 0, Math.PI * 2);
    context.fill();
    // Cloak.
    context.fillStyle = PALETTE.playerCloak;
    context.beginPath();
    context.moveTo(p.x, p.y - 18);
    context.quadraticCurveTo(p.x + 15, p.y - 2, p.x + 13, p.y + 14);
    context.lineTo(p.x - 13, p.y + 14);
    context.quadraticCurveTo(p.x - 15, p.y - 2, p.x, p.y - 18);
    context.fill();
    // Hood and face.
    context.fillStyle = PALETTE.playerHood;
    context.beginPath();
    context.arc(p.x, p.y - 12, 11, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = PALETTE.playerFace;
    context.beginPath();
    context.arc(p.x + p.faceX * 3, p.y - 11 + p.faceY * 2, 6, 0, Math.PI * 2);
    context.fill();
    // The axe, raised while swinging.
    const ang = Math.atan2(p.faceY, p.faceX);
    const swingA = p.swing > 0 ? (1 - p.swing) * 1.6 : 0.25;
    const ax = p.x + Math.cos(ang) * 16;
    const ay = p.y + Math.sin(ang) * 12;
    context.save();
    context.translate(ax, ay);
    context.rotate(ang - 0.6 + swingA);
    context.strokeStyle = '#6b4a26';
    context.lineWidth = 4;
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(16, 0);
    context.stroke();
    // A crafted stone axe trades the bright steel edge for heavy grey flint.
    context.fillStyle = p.stoneAxe ? '#9aa0a8' : '#cfd6dd';
    context.beginPath();
    context.moveTo(16, -7);
    context.lineTo(26, 0);
    context.lineTo(16, 7);
    context.closePath();
    context.fill();
    context.restore();
    context.globalAlpha = 1;
  }

  function drawDarkness(state) {
    const dark = darknessAt(state.dayTime);
    if (dark <= 0.02) return;
    const fuel = state.fire.fuel;
    const radius = FIRE.lightBase + fuel * FIRE.lightPerFuel;
    const g = context.createRadialGradient(FIRE.x, FIRE.y, radius * 0.45, FIRE.x, FIRE.y, radius * 1.9);
    g.addColorStop(0, `rgba(3, 5, 12, ${dark * 0.12})`);
    g.addColorStop(0.55, `rgba(3, 5, 12, ${dark * 0.55})`);
    g.addColorStop(1, `rgba(3, 5, 12, ${dark})`);
    context.fillStyle = g;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    // A small pool of light follows the survivor.
    const p = state.player;
    const pg = context.createRadialGradient(p.x, p.y, 8, p.x, p.y, 90);
    pg.addColorStop(0, 'rgba(255, 220, 150, 0.10)');
    pg.addColorStop(1, 'rgba(255, 220, 150, 0)');
    context.fillStyle = pg;
    context.fillRect(p.x - 90, p.y - 90, 180, 180);
  }

  /** Rain: a cold veil over the field and a field of falling streaks, fixed by index. */
  function drawRain(state) {
    if (!state.weather.raining) return;
    context.fillStyle = 'rgba(30, 45, 70, 0.16)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.strokeStyle = PALETTE.rain;
    context.lineWidth = 1.6;
    context.beginPath();
    for (let i = 0; i < 110; i += 1) {
      const fall = (state.elapsed * 620 + i * 173) % (FIELD.height + 40);
      const rx = ((i * 269.3) % (FIELD.width + 60)) - 30 + (fall * 0.18) % 60;
      const ry = fall - 20;
      context.moveTo(rx, ry);
      context.lineTo(rx - 3.5, ry + 15);
    }
    context.stroke();
  }

  function drawHud(state, best) {
    const p = state.player;
    context.fillStyle = 'rgba(10, 13, 18, 0.72)';
    context.fillRect(0, 0, FIELD.width, 92);
    bar(18, 12, 190, 14, state.health / 100, PALETTE.hp, 'HEALTH');
    bar(228, 12, 190, 14, state.hunger / 100, PALETTE.hunger, 'HUNGER');
    bar(438, 12, 190, 14, state.fire.fuel / 100, PALETTE.fuel, 'CAMPFIRE');
    bar(18, 56, 190, 8, p.stamina / 100, PALETTE.stamina, '');
    text('STAMINA', 216, 66, 11, PALETTE.muted, 'left');
    text(stoneLabel(p.stone), 438, 66, 15, PALETTE.text, 'left');
    const craftBits = [];
    craftBits.push(p.stoneAxe ? 'Stone axe' : 'C axe: 2 wood + 2 stone');
    craftBits.push(p.fireRing ? 'Fire ring' : 'V ring: 4 stone at fire');
    text(craftBits.join(' · '), 560, 66, 13, PALETTE.muted, 'left');
    text(woodLabel(p.wood), 660, 26, 17, PALETTE.text, 'left');
    text(berryLabel(p.berries), 660, 48, 17, PALETTE.text, 'left');
    text(nightLabel(state.night), 830, 26, 17, PALETTE.text, 'left');
    const phaseName = state.phase.charAt(0).toUpperCase() + state.phase.slice(1);
    text(phaseName, 830, 48, 17, state.phase === 'night' ? PALETTE.night : PALETTE.day, 'left');
    if (state.weather.raining) text('Rain', 1010, 70, 14, PALETTE.night, 'left');
    text(scoreLabel(state.score), 1010, 26, 17, PALETTE.text, 'left');
    text(bestLabel(Math.max(best, state.score)), 1010, 48, 15, PALETTE.muted, 'left');
    text('WASD move · Shift sprint · Click/Space chop & fight · F feed fire · Q eat berry · B trap (3 wood) · C stone axe · V fire ring · P pause', 18, 112, 13, PALETTE.muted, 'left');
  }

  function panel(title, lines, prompt) {
    context.fillStyle = 'rgba(8, 10, 14, 0.78)';
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    const w = 640;
    const h = 150 + lines.length * 34;
    const x = (FIELD.width - w) / 2;
    const y = (FIELD.height - h) / 2;
    context.fillStyle = PALETTE.panel;
    context.fillRect(x, y, w, h);
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.strokeRect(x, y, w, h);
    text(title, FIELD.width / 2, y + 58, 40, PALETTE.fireCore, 'center');
    lines.forEach((line, i) => {
      text(line, FIELD.width / 2, y + 108 + i * 34, 18, PALETTE.text, 'center');
    });
    text(prompt, FIELD.width / 2, y + h - 28, 16, PALETTE.muted, 'center');
  }

  function draw(state, screen, best) {
    resize();
    context.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(-view.x / view.scale, -view.y / view.scale, FIELD.width + (view.x * 2) / view.scale, FIELD.height + (view.y * 2) / view.scale);
    drawGround(state);
    for (const tree of state.trees) if (tree.active) drawTree(tree, state.elapsed);
    for (const bush of state.bushes) if (bush.active) drawBush(bush);
    for (const rock of state.rocks) if (rock.active) drawRock(rock);
    for (const trap of state.traps) if (trap.active) drawTrap(trap);
    drawFire(state);
    for (const wolf of state.wolves) if (wolf.active) drawWolf(wolf, state.elapsed);
    drawPlayer(state);
    drawDarkness(state);
    drawRain(state);
    if (screen === SCREEN_PLAY || screen === SCREEN_PAUSED) drawHud(state, best);
    if (screen === SCREEN_TITLE) {
      panel('EMBERFALL', [
        'Last campfire. Keep it burning, keep yourself fed,',
        'and do not let the wolves take the night from you.',
        'Chop wood · feed the fire · eat berries · build spike traps',
        'Crack stone · craft a stone axe and a stone fire ring · mind the rain',
      ], 'Press Space or click to survive the first night');
    } else if (screen === SCREEN_PAUSED) {
      panel('Paused', ['The fire waits. The wolves do not, quite.'], 'Press P or Space to keep going');
    } else if (screen === SCREEN_OVER) {
      const cause = state.overCause === 'fire'
        ? 'The fire died. The dark took the clearing.'
        : 'The wolves got you. The fire burns on without you.';
      panel('The night wins', [
        cause,
        `Nights survived: ${Math.max(0, state.night - 1)} · Wolves driven off: ${state.kills} · Wood gathered: ${state.woodGathered}`,
        `Stone gathered: ${state.stoneGathered} · Stone axe: ${state.player.stoneAxe ? 'crafted' : 'never made'} · Fire ring: ${state.player.fireRing ? 'built' : 'never built'}`,
        `Score ${state.score} · Best ${Math.max(best, state.score)}`,
      ], 'Press Space or click to try again');
    }
  }

  return { draw, resize };
}
