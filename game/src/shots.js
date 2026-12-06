// The staged screenshot scenes behind ?shot=cover|scan|log. Each one plays the real rules forward
// from a fresh world, steered by a simple autopilot — head for the nearest uncharted body, scan it
// as the hull comes into range, then make for the gate — so the frame is what the game really looks
// like and one seed always paints the same frame.

import { KINDS, SCAN, STATUS, STEP } from './config.js';

const TAU = Math.PI * 2;

/** What each named scene runs to: a step cap, a stop test, and whether to freeze mid-scan. */
const SCENES = {
  cover: {
    seconds: 260,
    steady: (state) => state.gateReady && state.charted >= 8,
    done: (state) => state.gateReady && state.charted >= 8 && heroNear(state),
  },
  scan: { seconds: 200, freezePulse: 0.6, done: () => false },
  log: { seconds: 220, done: (state) => state.charted >= 12 || state.clock > 170 },
};

/** The nearest body the scanner has not charted yet, or the gate when everything is charted. */
function nearestTarget(state) {
  const ship = state.ship;
  let best = state.gate;
  let bestDistance = Infinity;
  for (const body of state.bodies) {
    if (body.kind === KINDS.GATE || body.discovered) continue;
    const distance = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = body;
    }
  }
  return best;
}

/** The nearest big world, used to settle the cover frame on a hero planet. */
function nearestLargeBody(state) {
  const ship = state.ship;
  let best = state.gate;
  let bestDistance = Infinity;
  for (const body of state.bodies) {
    if (body.kind === KINDS.GATE || body.r < 72) continue;
    const distance = Math.hypot(body.x - ship.x, body.y - ship.y);
    if (distance < bestDistance) {
      bestDistance = distance;
      best = body;
    }
  }
  return best;
}

/** Whether a big world is close enough to fill the frame nicely. */
function heroNear(state) {
  const ship = state.ship;
  return state.bodies.some((body) => body.r >= 72 && Math.hypot(body.x - ship.x, body.y - ship.y) <= 340);
}

/** A small angle wrapped into (-pi, pi]. */
function wrapAngle(angle) {
  let value = angle;
  while (value > Math.PI) value -= TAU;
  while (value <= -Math.PI) value += TAU;
  return value;
}

/** Steers for the chosen target, thrusts once roughly aligned, and scans in range. */
export function autopilot(state, choose = nearestTarget) {
  const ship = state.ship;
  const target = choose(state);
  const dx = target.x - ship.x;
  const dy = target.y - ship.y;
  const distance = Math.hypot(dx, dy);
  const error = wrapAngle(Math.atan2(dy, dx) - ship.angle);
  const turn = error > 0.05 ? 1 : error < -0.05 ? -1 : 0;
  const aligned = Math.abs(error) < 0.5;
  return {
    turn,
    thrust: aligned,
    boost: aligned && distance > 900 && state.fuel > 45,
    scan: distance < SCAN.radius * 0.72,
  };
}

/**
 * Puts `world` into the named scene and returns the screen to draw over it. The world's own state
 * is left holding the frame, so the caller only has to paint it.
 */
export function stageShot(name, world) {
  const scene = SCENES[name] ?? SCENES.cover;
  world.reset();
  const state = world.state;
  state.status = STATUS.PLAY;
  const steps = Math.round(scene.seconds / STEP);
  for (let i = 0; i < steps; i += 1) {
    const choose = scene.steady && scene.steady(state) ? nearestLargeBody : nearestTarget;
    world.step(STEP, autopilot(state, choose));
    if (scene.done(state)) break;
    if (scene.freezePulse && state.charted >= 2 && state.pulses.some((pulse) => pulse.t >= scene.freezePulse)) break;
  }
  state.status = STATUS.PLAY;
  state.sounds.length = 0;
  return { screen: 'play' };
}
