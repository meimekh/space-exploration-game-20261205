// The scanner. A pulse leaves the Kestrel and, as its wavefront reaches a body, charts it; a
// wreck or an anomaly charted this way also yields the power core aboard. What a scan does lives
// here, apart from the world, so the rule is one small file.

import { KINDS, SCAN } from './config.js';

/** A pulse's wavefront radius, growing from the hull to the scanner's reach over its duration. */
export function pulseRadius(pulse) {
  return Math.min(1, pulse.t / SCAN.duration) * SCAN.radius;
}

/** Starts a fresh pulse at the ship. */
export function firePulse(state) {
  state.pulses.push({ x: state.ship.x, y: state.ship.y, t: 0 });
}

/** True when a body gives up a power core the first time it is charted. */
export function isCoreSource(kind) {
  return kind === KINDS.WRECK || kind === KINDS.ANOMALY;
}

/**
 * Grows the live pulses, removes the finished ones, and returns the bodies the wavefronts have now
 * reached: `{ body, first }` with `first` set the first time a body is charted.
 */
export function updatePulses(state, dt) {
  const reached = [];
  for (let i = state.pulses.length - 1; i >= 0; i -= 1) {
    const pulse = state.pulses[i];
    pulse.t += dt;
    const radius = pulseRadius(pulse);
    for (const body of state.bodies) {
      if (body.discovered) continue;
      if (body.kind === KINDS.GATE) continue;
      if (Math.hypot(body.x - pulse.x, body.y - pulse.y) <= radius + body.r) {
        body.discovered = true;
        reached.push({ body, first: true });
      }
    }
    if (pulse.t >= SCAN.duration) state.pulses.splice(i, 1);
  }
  return reached;
}
