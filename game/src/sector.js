// Lays out one sector from a seed: where the jump gate sits, where the worlds, wrecks and anomalies
// are, what each looks like, and the far starfield and nebula the camera drifts past. Pure geometry
// and pre-computed detail, so nothing here builds anything once the sector exists.

import { GATE, KINDS, SECTOR } from './config.js';
import { chance, int, pick, range } from './random.js';
import { createNamePlate } from './names.js';

/** The surface palettes a rocky world is painted from. */
const WORLD_THEMES = [
  { base: '#3f6fb0', light: '#bcdcff', dark: '#14233d', atmos: 'rgba(120,190,255,0.30)' },
  { base: '#b06a3f', light: '#ffd6a6', dark: '#38200f', atmos: 'rgba(255,180,120,0.26)' },
  { base: '#4fa07a', light: '#c4f4d8', dark: '#10331f', atmos: 'rgba(120,255,200,0.24)' },
  { base: '#8a63b0', light: '#e2c8ff', dark: '#241436', atmos: 'rgba(200,150,255,0.26)' },
  { base: '#b04f6a', light: '#ffc6d6', dark: '#38131f', atmos: 'rgba(255,150,190,0.24)' },
  { base: '#6f7bb0', light: '#d8deff', dark: '#1a1e33', atmos: 'rgba(170,185,255,0.26)' },
  { base: '#9a9a76', light: '#eae7c4', dark: '#33321f', atmos: 'rgba(230,230,180,0.22)' },
];
/** The banded palettes a gas giant is painted from. */
const GAS_THEMES = [
  { base: '#c9a24f', light: '#ffe6a8', dark: '#4a3a12', band: '#8a6b2c' },
  { base: '#4fa3c9', light: '#c9f0ff', dark: '#123a4a', band: '#2f6f8a' },
  { base: '#b06fb0', light: '#f0c9ff', dark: '#3a123a', band: '#7a3f7a' },
  { base: '#b07a4f', light: '#ffd8a8', dark: '#3a220f', band: '#7a5030' },
];

const PLANET_DESCRIPTORS = ['temperate world', 'ocean world', 'desert world', 'ice world', 'jungle world', 'barren world', 'volcanic world'];
const MOON_DESCRIPTORS = ['rocky moon', 'cratered moon', 'ice moon', 'tidal moon'];
const NEBULA_COLORS = ['#231a4d', '#123a5a', '#3d1a45', '#10333a', '#2a1a3a', '#1a2444'];

/** A fresh set of star points for one parallax layer. */
function makeStars(random, count, scale) {
  const stars = [];
  for (let i = 0; i < count; i += 1) {
    stars.push({
      x: range(random, 0, SECTOR.width),
      y: range(random, 0, SECTOR.height),
      size: range(random, 0.5, 1.7) * scale,
      alpha: range(random, 0.22, 0.85),
      twinkle: range(random, 0, Math.PI * 2),
    });
  }
  return stars;
}

/** Detail for a rocky world: a handful of darker surface patches, in units of the body's radius. */
function makeBlobs(random, count) {
  const blobs = [];
  for (let i = 0; i < count; i += 1) {
    const angle = range(random, 0, Math.PI * 2);
    const dist = range(random, 0, 0.72);
    blobs.push({
      dx: Math.cos(angle) * dist,
      dy: Math.sin(angle) * dist,
      r: range(random, 0.14, 0.4),
      alpha: range(random, 0.12, 0.3),
    });
  }
  return blobs;
}

/** A wreck's jagged outline: angles around the hull with a broken radius. */
function makeHull(random) {
  const count = int(random, 7, 10);
  const hull = [];
  for (let i = 0; i < count; i += 1) {
    hull.push({ a: (i / count) * Math.PI * 2 + range(random, -0.18, 0.18), d: range(random, 0.62, 1.02) });
  }
  return hull;
}

/** The lit hull plates on a wreck, in units of its radius. */
function makePanels(random) {
  const panels = [];
  for (let i = 0; i < 3; i += 1) {
    panels.push({
      dx: range(random, -0.5, 0.5),
      dy: range(random, -0.5, 0.5),
      spin: range(random, 0, Math.PI),
      w: range(random, 0.08, 0.2),
      h: range(random, 0.03, 0.08),
    });
  }
  return panels;
}

/**
 * One sector: the named bodies, the jump gate, the ship's start and the starfield. Bodies never
 * overlap by more than a hand's width; the placer settles for its roomiest try when the sector is
 * too tight, so a seed always yields a full field.
 */
export function generateSector(random) {
  const name = createNamePlate(random);
  const bodies = [];
  const start = { x: SECTOR.width * 0.2, y: SECTOR.height * 0.78 };

  function roomiest(radius) {
    let best = null;
    let bestGap = -Infinity;
    for (let attempt = 0; attempt < 260; attempt += 1) {
      const x = range(random, SECTOR.edge + radius, SECTOR.width - SECTOR.edge - radius);
      const y = range(random, SECTOR.edge + radius, SECTOR.height - SECTOR.edge - radius);
      let gap = Infinity;
      for (const b of bodies) gap = Math.min(gap, Math.hypot(b.x - x, b.y - y) - (b.r + radius));
      gap = Math.min(gap, Math.hypot(start.x - x, start.y - y) - (90 + radius));
      if (gap >= SECTOR.gap) return { x, y };
      if (gap > bestGap) {
        bestGap = gap;
        best = { x, y };
      }
    }
    return best;
  }

  function add(kind, radius, descriptor, extra) {
    const spot = roomiest(radius);
    const body = { id: bodies.length, kind, name: name(), x: spot.x, y: spot.y, r: radius, descriptor, discovered: false, salvaged: false, spawn: 0, ...extra };
    bodies.push(body);
    return body;
  }

  // The gate, kept in the far quadrant from the ship's start so the run has a direction.
  const gate = {
    id: -1,
    kind: KINDS.GATE,
    name: 'Jump Gate K-7',
    descriptor: 'jump gate',
    x: range(random, SECTOR.width * 0.66, SECTOR.width * 0.86),
    y: range(random, SECTOR.height * 0.12, SECTOR.height * 0.4),
    r: GATE.radius,
    discovered: true,
    salvaged: true,
    spawn: 0,
    ring: false,
    theme: { base: '#2b6f8f', light: '#bff0ff', dark: '#0a2230', atmos: 'rgba(120,230,255,0.35)' },
    blobs: [],
    band: null,
  };
  bodies.push(gate);

  for (let i = 0; i < 3; i += 1) {
    add(KINDS.GAS, int(random, 116, 146), 'gas giant · fuel-rich', {
      theme: pick(random, GAS_THEMES),
      ring: true,
      ringTilt: range(random, -0.5, 0.5),
      blobs: [],
      band: { count: int(random, 5, 8), phase: range(random, 0, 6.28), speed: range(random, 0.05, 0.16) },
      spawn: range(random, 0, 6.28),
    });
  }
  for (let i = 0; i < 4; i += 1) {
    add(KINDS.PLANET, int(random, 66, 108), pick(random, PLANET_DESCRIPTORS), {
      theme: pick(random, WORLD_THEMES),
      ring: chance(random, 0.4),
      ringTilt: range(random, -0.6, 0.6),
      blobs: makeBlobs(random, int(random, 5, 9)),
      band: null,
      spawn: range(random, 0, 6.28),
    });
  }
  for (let i = 0; i < 3; i += 1) {
    add(KINDS.MOON, int(random, 28, 50), pick(random, MOON_DESCRIPTORS), {
      theme: pick(random, WORLD_THEMES),
      ring: false,
      ringTilt: 0,
      blobs: makeBlobs(random, int(random, 4, 7)),
      band: null,
      spawn: range(random, 0, 6.28),
    });
  }
  for (let i = 0; i < 2; i += 1) {
    add(KINDS.WRECK, int(random, 40, 58), 'derelict hulk · core signal', {
      theme: { base: '#7d8798', light: '#dfe6ef', dark: '#20262f', atmos: 'rgba(200,210,230,0.2)' },
      ring: false,
      ringTilt: 0,
      blobs: makeBlobs(random, 3),
      band: null,
      hull: makeHull(random),
      panels: makePanels(random),
      shards: Array.from({ length: int(random, 5, 9) }, () => ({
        angle: range(random, 0, Math.PI * 2),
        dist: range(random, 0.6, 1.5),
        size: range(random, 0.1, 0.26),
        spin: range(random, -2, 2),
      })),
      spawn: range(random, 0, 6.28),
    });
  }
  for (let i = 0; i < 2; i += 1) {
    add(KINDS.ANOMALY, int(random, 44, 66), 'spatial anomaly · core signal', {
      theme: { base: '#8a5cff', light: '#e0c9ff', dark: '#1a0d33', atmos: 'rgba(180,140,255,0.4)' },
      ring: false,
      ringTilt: 0,
      blobs: makeBlobs(random, 2),
      band: null,
      spawn: range(random, 0, 6.28),
    });
  }

  const nebula = [];
  for (let i = 0; i < 7; i += 1) {
    nebula.push({
      x: range(random, 0, SECTOR.width),
      y: range(random, 0, SECTOR.height),
      r: range(random, 420, 900),
      color: pick(random, NEBULA_COLORS),
      alpha: range(random, 0.16, 0.38),
    });
  }

  return {
    bodies,
    gate,
    start,
    stars: {
      far: makeStars(random, 420, 0.8),
      mid: makeStars(random, 300, 1.1),
      near: makeStars(random, 150, 1.5),
    },
    nebula,
  };
}
