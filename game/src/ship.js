// The Kestrel's flight model and the fuel it spends. Thrust along the hull's heading with a little
// drag gives the game its drift: a turn commits you, and stopping means burning against your own
// momentum. The ship is plain numbers, so the world owns and resets it.

import { FUEL, SECTOR, SHIP } from './config.js';

export function createShip(x, y, angle) {
  return { x, y, angle, vx: 0, vy: 0, thrusting: false, boosting: false, trail: [] };
}

/** The hull's speed, in sector units a second. */
export function shipSpeed(ship) {
  return Math.hypot(ship.vx, ship.vy);
}

/**
 * Advances the ship one step from `controls` ({ turn, thrust, boost }) and returns the fuel left
 * after the burn. The hull turns, thrusts along its heading, coasts with drag, and is turned back
 * gently at the sector's edge so it never leaves the map.
 */
export function updateShip(ship, controls, dt, fuel) {
  ship.angle += controls.turn * SHIP.turn * dt;

  const thrusting = controls.thrust === true && fuel > 0;
  const boosting = thrusting && controls.boost === true;
  let spent = 0;
  if (thrusting) {
    const power = boosting ? SHIP.boost : SHIP.thrust;
    ship.vx += Math.cos(ship.angle) * power * dt;
    ship.vy += Math.sin(ship.angle) * power * dt;
    spent = (boosting ? FUEL.boostBurn : FUEL.burn) * dt;
  }
  ship.thrusting = thrusting;
  ship.boosting = boosting;

  const damp = Math.max(0, 1 - SHIP.drag * dt);
  ship.vx *= damp;
  ship.vy *= damp;

  const speed = Math.hypot(ship.vx, ship.vy);
  if (speed > SHIP.maxSpeed) {
    const scale = SHIP.maxSpeed / speed;
    ship.vx *= scale;
    ship.vy *= scale;
  }

  ship.x += ship.vx * dt;
  ship.y += ship.vy * dt;

  const edge = SECTOR.edge * 0.5;
  if (ship.x < edge) {
    ship.x = edge;
    ship.vx = Math.abs(ship.vx) * 0.35;
  } else if (ship.x > SECTOR.width - edge) {
    ship.x = SECTOR.width - edge;
    ship.vx = -Math.abs(ship.vx) * 0.35;
  }
  if (ship.y < edge) {
    ship.y = edge;
    ship.vy = Math.abs(ship.vy) * 0.35;
  } else if (ship.y > SECTOR.height - edge) {
    ship.y = SECTOR.height - edge;
    ship.vy = -Math.abs(ship.vy) * 0.35;
  }

  ship.trail.push(ship.x, ship.y);
  const keep = SHIP.trail * 2;
  if (ship.trail.length > keep) ship.trail.splice(0, ship.trail.length - keep);

  return Math.max(0, fuel - spent);
}
