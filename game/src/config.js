// Every fixed number, colour and label Kestrel Reach reads, gathered in one place so the flight
// model, the fuel economy, the scanner and the HUD layout can be re-balanced without touching the
// code that uses them. Two coordinate spaces: FIELD is the fixed logical viewport the renderer
// scales to the window, SECTOR is the starfield the camera drifts across.

export const FIELD = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

/** The explorable sector, and the soft edge the hull turns back from. */
export const SECTOR = { width: 3000, height: 2000, edge: 200, gap: 170 };

export const SHIP = {
  radius: 15,
  turn: 3.5,        // radians a second while a turn key is held
  thrust: 175,      // units a second squared, main engine
  boost: 320,       // with the afterburner held
  drag: 0.62,       // velocity lost a second, so the hull drifts unless you burn against it
  maxSpeed: 340,
  trail: 26,        // past positions kept for the drift trail
};

export const FUEL = {
  start: 100,
  burn: 1.15,       // a second of main thrust
  boostBurn: 3.4,   // a second of afterburner
  scoop: 36,        // a second, inside a gas giant's scoop ring
  scoopRange: 90,   // how far outside a gas giant's surface the scoop reaches
  low: 22,          // the level the HUD warns at
};

export const SCAN = {
  radius: 380,
  duration: 1.1,    // seconds a pulse takes to reach SCAN.radius
  cooldown: 0.55,
};

export const GATE = { radius: 92, swirl: 1.7 };

/** How many power cores the jump gate needs before it will accept the Kestrel. */
export const GOAL = { cores: 3 };

export const KINDS = { PLANET: 'planet', MOON: 'moon', GAS: 'gas', WRECK: 'wreck', ANOMALY: 'anomaly', GATE: 'gate' };

export const STATUS = { TITLE: 'title', PLAY: 'play', WON: 'won', LOST: 'lost' };

export const PALETTE = {
  space: '#05070f',
  hull: '#dbe6f4',
  hullDark: '#54688a',
  hullLight: '#ffffff',
  flame: '#79d2ff',
  flameCore: '#ffffff',
  accent: '#5bd7ff',
  accent2: '#ffcf5b',
  good: '#63e6a8',
  warn: '#ff9d4d',
  bad: '#ff6a6a',
  violet: '#b79bff',
  text: '#e9effb',
  muted: '#8ba0c0',
  dim: 'rgba(139,160,192,0.55)',
  panel: 'rgba(9,15,30,0.74)',
  panelSolid: 'rgba(9,15,30,0.92)',
  edge: 'rgba(120,170,230,0.30)',
  edgeBright: 'rgba(120,200,255,0.65)',
  grid: 'rgba(120,160,220,0.06)',
  gridText: 'rgba(140,175,225,0.20)',
  radar: 'rgba(6,11,24,0.86)',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
export const MONO = 'ui-monospace, "Cascadia Mono", "Consolas", "Menlo", monospace';

/** Where the best core count is kept between visits (this browser only). */
export const STORAGE_KEY = 'kestrel-reach.best';
