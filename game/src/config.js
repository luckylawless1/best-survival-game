// Every tuning number and colour in one place. The playfield is a fixed 1280x720 logical
// area; the renderer scales it to the window, so no rule below depends on screen size.
// EMBERFALL: one survivor, one campfire, a forest that gets hungry after dark.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display rate. */
export const STEP = 1 / 60;

/** One full day: dawn, day, dusk, night. A night is survived when dawn breaks again. */
export const DAY_LENGTH = 120;
export const PHASE = {
  dawn: 0.0,
  day: 0.125,
  dusk: 0.5,
  night: 0.625,
};

export const PLAYER = {
  radius: 16,
  speed: 265,
  swingCooldown: 0.45,
  swingReach: 58,
  swingArc: 1.9,
  invulnerable: 1.0,
  carryWoodMax: 12,
  carryBerryMax: 8,
};

export const FIRE = {
  x: 640,
  y: 360,
  maxFuel: 100,
  startFuel: 62,
  drainDay: 0.45,
  drainNight: 0.95,
  feedAmount: 22,
  lightBase: 150,
  lightPerFuel: 2.1,
  wolfFearRadius: 190,
};

export const WOOD = { chopsPerTree: 3, woodPerTree: 3, treeCount: 18 };
export const BERRY = { bushCount: 6, berriesPerBush: 3, regrowSeconds: 45 };
export const TRAP = { costWood: 3, maxTraps: 6, hits: 2, damage: 1, triggerRadius: 30 };

export const WOLF = {
  radius: 15,
  speedDay: 95,
  speedNight: 165,
  speedPerNight: 12,
  maxSpeed: 230,
  hitsToKill: 2,
  biteDamage: 18,
  biteCooldown: 1.2,
  spawnNightInterval: 9,
  spawnDayInterval: 24,
  maxAlive: 2,
  maxAlivePerNight: 1,
  score: 15,
};

export const VITALS = {
  healthMax: 100,
  hungerMax: 100,
  hungerDrain: 0.5,
  berryFood: 26,
  starveDamage: 2.5,
  regenHungerAbove: 40,
  regenPerSecond: 1.6,
  nightBonus: 100,
  woodScore: 5,
};

/** How many wolves, trees, berries and traps can exist at once; pools allocated once. */
export const POOL = { wolves: 16, trees: 20, bushes: 8, traps: 8, embers: 90, pickups: 24 };

export const PALETTE = {
  backdrop: '#0a0d12',
  groundDay: '#3d5a34',
  groundNight: '#16241a',
  groundDusk: '#2c3a26',
  clearing: '#4a6b3f',
  clearingNight: '#1d2f22',
  treeDark: '#0e2417',
  tree: '#1d4a2c',
  treeLight: '#2f6b3d',
  trunk: '#4a3220',
  fireCore: '#ffd166',
  fireMid: '#f4842b',
  fireEdge: '#c73e1d',
  ember: '#ffb347',
  playerCloak: '#7a5c2e',
  playerHood: '#8a6d3b',
  playerFace: '#e8c39a',
  wolfBody: '#3a3f4a',
  wolfDark: '#23262e',
  wolfEye: '#ffb020',
  berry: '#c0392b',
  bush: '#2c5a2e',
  trapWood: '#8a6d3b',
  trapSpike: '#d8d8d8',
  panel: '#141a20',
  panelEdge: '#2e3a46',
  text: '#f2ead8',
  muted: '#9aa48f',
  hp: '#d64545',
  hunger: '#e8a13c',
  fuel: '#ff8c2b',
  night: '#7fa3d8',
  day: '#ffd166',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'emberfall.best';
