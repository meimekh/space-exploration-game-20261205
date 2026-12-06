// The whole game state and the rule that advances it one step: the sector's bodies, the Kestrel,
// the fuel it burns, the scanner's pulses, the survey log and the mission's outcome. step() is pure
// rules — no drawing and no browser — so the renderer only has to read state.

import { FUEL, GOAL, KINDS, SCAN, STATUS } from './config.js';
import { generateSector } from './sector.js';
import { createShip, shipSpeed, updateShip } from './ship.js';
import { firePulse, isCoreSource, updatePulses } from './scan.js';

/** How long a drifting hull is tolerated before the mission counts it lost. */
const ADRIFT_SECONDS = 2.5;
/** How many survey lines the log keeps. */
const LOG_LINES = 40;

export function createWorld(random) {
  const sector = generateSector(random);
  const total = sector.bodies.filter((b) => b.kind !== KINDS.GATE).length;
  const state = {
    status: STATUS.PLAY,
    tick: 0,
    clock: 0,
    fuel: FUEL.start,
    cores: 0,
    charted: 0,
    total,
    cooldown: 0,
    scoop: 0,
    gateReady: false,
    adrift: 0,
    warned: false,
    ship: null,
    bodies: sector.bodies,
    gate: sector.gate,
    start: sector.start,
    stars: sector.stars,
    nebula: sector.nebula,
    pulses: [],
    log: [],
    sounds: [],
  };

  /** Appends one line to the survey log, newest first. */
  function log(text, tone) {
    state.log.unshift({ clock: state.clock, text, tone });
    if (state.log.length > LOG_LINES) state.log.pop();
  }

  /** Puts the mission back to its start: fresh hull, no discoveries, an opening log. */
  function reset() {
    state.status = STATUS.PLAY;
    state.tick = 0;
    state.clock = 0;
    state.fuel = FUEL.start;
    state.cores = 0;
    state.charted = 0;
    state.cooldown = 0;
    state.scoop = 0;
    state.gateReady = false;
    state.adrift = 0;
    state.warned = false;
    state.pulses.length = 0;
    state.log.length = 0;
    state.sounds.length = 0;
    state.ship = createShip(state.start.x, state.start.y, -0.6);
    for (const body of state.bodies) {
      body.discovered = body.kind === KINDS.GATE;
      body.salvaged = false;
      body.scooped = false;
    }
    log('SYSTEM · Kestrel under way. Sector K-7.', 'sys');
    log(`OBJECTIVE · salvage ${GOAL.cores} cores, then jump`, 'sys');
  }

  /** Every gas giant within scoop range of the hull; fuels it and charts it the first time. */
  function scoopFuel(dt) {
    state.scoop = 0;
    if (state.fuel >= FUEL.start) return;
    const ship = state.ship;
    for (const body of state.bodies) {
      if (body.kind !== KINDS.GAS) continue;
      if (Math.hypot(body.x - ship.x, body.y - ship.y) > body.r + FUEL.scoopRange) continue;
      state.fuel = Math.min(FUEL.start, state.fuel + FUEL.scoop * dt);
      state.scoop = 1;
      if (!body.scooped) {
        body.scooped = true;
        if (!body.discovered) {
          body.discovered = true;
          state.charted += 1;
        }
        state.sounds.push('chart');
        log(`SCOOP · ${body.name} — fuel replenished`, 'fuel');
      }
      break;
    }
  }

  /** One fixed step: fly, scan, scoop, then judge the mission's state. */
  function step(dt, controls) {
    state.tick += dt;
    if (state.status !== STATUS.PLAY) {
      updatePulses(state, dt);
      return;
    }
    state.clock += dt;
    state.fuel = updateShip(state.ship, controls, dt, state.fuel);

    state.cooldown = Math.max(0, state.cooldown - dt);
    if (controls.scan && state.cooldown === 0) {
      firePulse(state);
      state.sounds.push('scan');
      state.cooldown = SCAN.cooldown;
    }

    scoopFuel(dt);

    for (const { body } of updatePulses(state, dt)) {
      state.charted += 1;
      if (isCoreSource(body.kind)) {
        state.cores += 1;
        body.salvaged = true;
        state.sounds.push('salvage');
        log(`SALVAGE · +1 core — ${body.name}`, 'core');
      } else {
        state.sounds.push('chart');
        log(`CHART · ${body.name} — ${body.descriptor}`, 'chart');
      }
      if (state.cores >= GOAL.cores && !state.gateReady) {
        state.gateReady = true;
        state.sounds.push('salvage');
        log('GATE READY — the jump gate is open', 'sys');
      }
    }

    if (!state.warned && state.fuel <= FUEL.low) {
      state.warned = true;
      state.sounds.push('warn');
      log(`WARNING · fuel low (${Math.round(state.fuel)}%)`, 'warn');
    }

    const ship = state.ship;
    const gate = state.gate;
    if (state.gateReady && Math.hypot(ship.x - gate.x, ship.y - gate.y) <= gate.r) {
      state.status = STATUS.WON;
      state.sounds.push('jump');
      log('JUMP · sector K-7 charted — mission complete', 'sys');
      return;
    }

    if (state.fuel <= 0 && shipSpeed(ship) < 10) {
      state.adrift += dt;
      if (state.adrift >= ADRIFT_SECONDS) {
        state.status = STATUS.LOST;
        state.sounds.push('warn');
        log('ADRIFT · no fuel aboard — mission over', 'bad');
      }
    } else {
      state.adrift = 0;
    }
  }

  /** Advances only the animation clock and the live pulses: what a paused or ended world does. */
  function idle(dt) {
    state.tick += dt;
    updatePulses(state, dt);
  }

  reset();
  return { state, reset, step, idle, log, sector };
}
