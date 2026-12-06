// The interface: the top bar, the resource figures, the survey log, the sector map, the nav
// readout and the mission overlays. Everything is drawn in the fixed logical viewport, so the HUD
// reads the same at any window size. No rule lives here — the HUD only reports the world's state.

import { FIELD, FONT, GOAL, KINDS, MONO, PALETTE, SECTOR, STATUS } from './config.js';
import { createText, panel, rgba, roundRect } from './ui.js';
import { isCoreSource } from './scan.js';

const TAU = Math.PI * 2;

const TOP = { height: 56 };
const RES = { x: 16, y: 62, w: 1248, h: 44 };
const LOGP = { x: 958, y: 116, w: 306, h: 486 };
const MAP = { x: 16, y: 452, w: 224, h: 244 };
const HINT = { x: 248, y: 452, w: 690, h: 124 };
const NAV = { x: 248, y: 592, w: 380, h: 104 };

const TONES = {
  sys: '#bcd4f2',
  chart: '#9fe0ff',
  core: '#ffd47a',
  fuel: '#7fe6b6',
  warn: '#ffab6b',
  bad: '#ff8a8a',
};

function clockText(seconds) {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/** A filled diamond pip, used for the cores aboard. */
function diamond(ctx, cx, cy, radius, color) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - radius);
  ctx.lineTo(cx + radius, cy);
  ctx.lineTo(cx, cy + radius);
  ctx.lineTo(cx - radius, cy);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
}

/** A small ship silhouette for the title bar. */
function shipGlyph(ctx, x, y, scale) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);
  ctx.beginPath();
  ctx.moveTo(11, 0);
  ctx.lineTo(1, -3);
  ctx.lineTo(-4, -7);
  ctx.lineTo(-2, -2);
  ctx.lineTo(-7, -3);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-7, 3);
  ctx.lineTo(-2, 2);
  ctx.lineTo(-4, 7);
  ctx.lineTo(1, 3);
  ctx.closePath();
  ctx.fillStyle = PALETTE.hull;
  ctx.fill();
  ctx.strokeStyle = rgba(PALETTE.accent, 0.9);
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
}

/** Wraps one string to a width, at most `maxLines` of it. */
function wrapLines(ctx, value, width, maxLines) {
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const next = line === '' ? word : `${line} ${word}`;
    if (ctx.measureText(next).width > width && line !== '') {
      lines.push(line);
      line = word;
      if (lines.length === maxLines - 1) break;
    } else {
      line = next;
    }
  }
  if (line !== '' && lines.length < maxLines) lines.push(line);
  return lines;
}

export function createHud(ctx) {
  const text = createText(ctx, { sans: FONT, mono: MONO });

  /** The nearest thing worth flying to, so the HUD can always point the way. */
  function findObjective(state) {
    const ship = state.ship;
    if (state.gateReady) return state.gate;
    let best = null;
    let bestCost = Infinity;
    const consider = (body, weight) => {
      const cost = Math.hypot(body.x - ship.x, body.y - ship.y) / weight;
      if (cost < bestCost) {
        bestCost = cost;
        best = body;
      }
    };
    if (state.fuel < 34) for (const body of state.bodies) if (body.kind === KINDS.GAS) consider(body, 1.5);
    for (const body of state.bodies) {
      if (body.kind === KINDS.GATE || body.discovered) continue;
      consider(body, 1);
    }
    if (best === null) {
      for (const body of state.bodies) if (isCoreSource(body.kind) && !body.salvaged) consider(body, 1);
    }
    return best ?? state.gate;
  }

  function drawTopBar(state) {
    const bar = ctx.createLinearGradient(0, 0, 0, TOP.height);
    bar.addColorStop(0, 'rgba(16,26,48,0.95)');
    bar.addColorStop(1, 'rgba(9,15,30,0.9)');
    ctx.fillStyle = bar;
    ctx.fillRect(0, 0, FIELD.width, TOP.height);
    ctx.strokeStyle = PALETTE.edge;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, TOP.height + 0.5);
    ctx.lineTo(FIELD.width, TOP.height + 0.5);
    ctx.stroke();

    shipGlyph(ctx, 34, 26, 1.15);
    text('KESTREL REACH', 56, 27, 21, '#eef5ff');
    text('DEEP FIELD SURVEY · SECTOR K-7', 56, 45, 11, PALETTE.muted);

    const ready = state.gateReady;
    text(`◈ ${ready ? 'REACH THE JUMP GATE' : `SALVAGE ${GOAL.cores} POWER CORES · REACH THE JUMP GATE`}`, FIELD.width / 2, 34, 14, ready ? PALETTE.good : PALETTE.accent2, 'center');

    text(`T+ ${clockText(state.clock)}`, FIELD.width - 24, 27, 16, '#eef5ff', 'right', 'mono');
    text('MISSION CLOCK', FIELD.width - 24, 45, 11, PALETTE.muted, 'right');
  }

  function drawResources(state) {
    panel(ctx, RES.x, RES.y, RES.w, RES.h, PALETTE.panel, PALETTE.edge, 10);
    const row = RES.y;
    const labelBaseline = row + 18;
    const valueBaseline = row + 37;

    // Fuel: a bar whose colour falls from green to amber to red as the tanks empty.
    text('FUEL', RES.x + 16, labelBaseline, 11, PALETTE.muted);
    const barX = RES.x + 16;
    const barY = row + 24;
    const barW = 224;
    const barH = 13;
    roundRect(ctx, barX, barY, barW, barH, 4);
    ctx.fillStyle = 'rgba(139,160,192,0.16)';
    ctx.fill();
    const ratio = Math.max(0, Math.min(1, state.fuel / 100));
    const fuelColor = ratio > 0.5 ? PALETTE.good : ratio > 0.22 ? PALETTE.warn : PALETTE.bad;
    if (ratio > 0) {
      roundRect(ctx, barX, barY, barW * ratio, barH, 4);
      ctx.fillStyle = fuelColor;
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(139,160,192,0.35)';
    ctx.lineWidth = 1;
    roundRect(ctx, barX, barY, barW, barH, 4);
    ctx.stroke();
    text(`${String(Math.round(state.fuel)).padStart(3, '0')}%`, barX + barW + 14, valueBaseline, 16, fuelColor, 'left', 'mono');

    // Power cores aboard, as three pips.
    const coreX = RES.x + 340;
    text('POWER CORES', coreX, labelBaseline, 11, PALETTE.muted);
    for (let i = 0; i < GOAL.cores; i += 1) {
      diamond(ctx, coreX + 12 + i * 26, row + 31, 9, i < state.cores ? PALETTE.accent2 : 'rgba(139,160,192,0.28)');
    }
    text(`${state.cores} / ${GOAL.cores}`, coreX + 104, valueBaseline, 16, PALETTE.text, 'left', 'mono');

    text('CHARTED', RES.x + 540, labelBaseline, 11, PALETTE.muted);
    text(`${String(state.charted).padStart(2, '0')} / ${String(state.total).padStart(2, '0')}`, RES.x + 540, valueBaseline, 16, PALETTE.text, 'left', 'mono');

    const speed = Math.hypot(state.ship.vx, state.ship.vy);
    text('SPEED', RES.x + 690, labelBaseline, 11, PALETTE.muted);
    text(`${Math.round(speed)} u/s`, RES.x + 690, valueBaseline, 16, PALETTE.text, 'left', 'mono');

    const heading = ((state.ship.angle * 180) / Math.PI + 360) % 360;
    text('HEADING', RES.x + 820, labelBaseline, 11, PALETTE.muted);
    text(`${String(Math.round(heading)).padStart(3, '0')}°`, RES.x + 820, valueBaseline, 16, PALETTE.text, 'left', 'mono');

    text('GATE', RES.x + 930, labelBaseline, 11, PALETTE.muted);
    text(state.gateReady ? 'READY' : 'LOCKED', RES.x + 930, valueBaseline, 16, state.gateReady ? PALETTE.good : PALETTE.muted, 'left', 'mono');

    text('TARGET', RES.x + 1070, labelBaseline, 11, PALETTE.muted);
    const objective = findObjective(state);
    let name = objective === state.gate ? 'Jump Gate' : objective.name;
    if (name.length > 15) name = `${name.slice(0, 14)}…`;
    text(name, RES.x + 1070, valueBaseline, 15, PALETTE.accent);
  }

  function drawLog(state) {
    panel(ctx, LOGP.x, LOGP.y, LOGP.w, LOGP.h, PALETTE.panelSolid, PALETTE.edge, 12);
    text('SURVEY LOG', LOGP.x + 16, LOGP.y + 28, 15, '#eef5ff');
    text(`${String(state.log.length).padStart(2, '0')} ENTRIES`, LOGP.x + LOGP.w - 16, LOGP.y + 28, 11, PALETTE.muted, 'right', 'mono');
    ctx.strokeStyle = 'rgba(120,170,230,0.22)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(LOGP.x + 14, LOGP.y + 40);
    ctx.lineTo(LOGP.x + LOGP.w - 14, LOGP.y + 40);
    ctx.stroke();

    let y = LOGP.y + 64;
    const lineH = 15;
    const maxWidth = LOGP.w - 32;
    for (const entry of state.log) {
      if (y > LOGP.y + LOGP.h - 24) break;
      text(clockText(entry.clock), LOGP.x + 16, y, 11, 'rgba(139,160,192,0.7)', 'left', 'mono');
      const bodyLines = wrapLines(ctx, entry.text, maxWidth - 52, 2);
      for (let i = 0; i < bodyLines.length; i += 1) {
        if (y > LOGP.y + LOGP.h - 24) break;
        text(bodyLines[i], LOGP.x + 68, y, 12, TONES[entry.tone] ?? '#d6e2f2');
        y += lineH;
      }
      y += 3;
    }
  }

  function drawMap(state, cam) {
    panel(ctx, MAP.x, MAP.y, MAP.w, MAP.h, PALETTE.radar, PALETTE.edge, 12);
    text('SECTOR MAP', MAP.x + 14, MAP.y + 24, 13, '#eef5ff');
    const inner = { x: MAP.x + 14, y: MAP.y + 36, w: MAP.w - 28, h: MAP.h - 52 };
    const scale = Math.min(inner.w / SECTOR.width, inner.h / SECTOR.height);
    const originX = inner.x + (inner.w - SECTOR.width * scale) / 2;
    const originY = inner.y + (inner.h - SECTOR.height * scale) / 2;
    ctx.fillStyle = 'rgba(6,11,24,0.7)';
    ctx.fillRect(originX, originY, SECTOR.width * scale, SECTOR.height * scale);
    ctx.strokeStyle = 'rgba(120,170,230,0.3)';
    ctx.lineWidth = 1;
    ctx.strokeRect(originX, originY, SECTOR.width * scale, SECTOR.height * scale);

    for (const body of state.bodies) {
      const bx = originX + body.x * scale;
      const by = originY + body.y * scale;
      if (body.kind === KINDS.GATE) {
        ctx.strokeStyle = state.gateReady ? PALETTE.good : 'rgba(139,160,192,0.7)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, TAU);
        ctx.stroke();
        continue;
      }
      if (!body.discovered) {
        ctx.fillStyle = 'rgba(139,160,192,0.5)';
        ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
        continue;
      }
      ctx.fillStyle = isCoreSource(body.kind) ? PALETTE.accent2 : body.kind === KINDS.GAS ? PALETTE.good : PALETTE.accent;
      ctx.beginPath();
      ctx.arc(bx, by, body.kind === KINDS.GAS ? 3 : 2.4, 0, TAU);
      ctx.fill();
    }

    const shipX = originX + state.ship.x * scale;
    const shipY = originY + state.ship.y * scale;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.moveTo(shipX + 4, shipY);
    ctx.lineTo(shipX - 3, shipY - 3);
    ctx.lineTo(shipX - 3, shipY + 3);
    ctx.closePath();
    ctx.fill();

    const viewX = originX + (cam.x - FIELD.width / 2) * scale;
    const viewY = originY + (cam.y - FIELD.height / 2) * scale;
    ctx.strokeStyle = 'rgba(120,200,255,0.4)';
    ctx.lineWidth = 1;
    ctx.strokeRect(viewX, viewY, FIELD.width * scale, FIELD.height * scale);
  }

  function drawNav(state) {
    panel(ctx, NAV.x, NAV.y, NAV.w, NAV.h, PALETTE.panel, PALETTE.edge, 12);
    text('NAVIGATION', NAV.x + 16, NAV.y + 24, 13, '#eef5ff');
    const cols = [
      ['SECTOR', `${String.fromCharCode(65 + Math.floor(state.ship.x / 800))}${Math.floor(state.ship.y / 800) + 1}`],
      ['COORDS', `${Math.round(state.ship.x)} · ${Math.round(state.ship.y)}`],
      ['CLOCK', clockText(state.clock)],
      ['DRIFT', `${Math.round(Math.hypot(state.ship.vx, state.ship.vy))} u/s`],
    ];
    for (let i = 0; i < cols.length; i += 1) {
      const x = NAV.x + 16 + (i % 2) * 176;
      const y = NAV.y + 48 + Math.floor(i / 2) * 32;
      text(cols[i][0], x, y, 11, PALETTE.muted);
      text(cols[i][1], x, y + 17, 15, PALETTE.text, 'left', 'mono');
    }
  }

  function drawHint(state) {
    panel(ctx, HINT.x, HINT.y, HINT.w, HINT.h, PALETTE.panel, PALETTE.edge, 12);
    text('FLIGHT CONTROLS', HINT.x + 16, HINT.y + 26, 13, '#eef5ff');
    text('A / D or ← →', HINT.x + 16, HINT.y + 54, 13, PALETTE.text);
    text('turn', HINT.x + 150, HINT.y + 54, 13, PALETTE.muted);
    text('W or ↑', HINT.x + 250, HINT.y + 54, 13, PALETTE.text);
    text('thrust', HINT.x + 350, HINT.y + 54, 13, PALETTE.muted);
    text('SHIFT', HINT.x + 450, HINT.y + 54, 13, PALETTE.text);
    text('afterburner', HINT.x + 530, HINT.y + 54, 13, PALETTE.muted);
    text('SPACE or E', HINT.x + 16, HINT.y + 82, 13, PALETTE.text);
    text('scan a contact', HINT.x + 150, HINT.y + 82, 13, PALETTE.muted);
    text('ENTER', HINT.x + 250, HINT.y + 82, 13, PALETTE.text);
    text('launch / restart', HINT.x + 350, HINT.y + 82, 13, PALETTE.muted);
    ctx.strokeStyle = 'rgba(120,170,230,0.2)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(HINT.x + 14, HINT.y + 96);
    ctx.lineTo(HINT.x + HINT.w - 14, HINT.y + 96);
    ctx.stroke();
    const scanning = state.pulses.length > 0;
    const scoop = state.scoop > 0;
    const status = scanning ? 'SCANNING…' : scoop ? 'SCOOPING FUEL…' : state.gateReady ? 'GATE OPEN — JUMP WHEN READY' : `FUEL ${Math.round(state.fuel)}% · ${state.cores}/${GOAL.cores} CORES · ${state.charted}/${state.total} CHARTED`;
    text(status, HINT.x + 16, HINT.y + 116, 14, scanning ? PALETTE.accent : scoop ? PALETTE.good : state.gateReady ? PALETTE.good : PALETTE.text, 'left', 'mono');
  }

  function drawWaypoint(state, cam) {
    const objective = findObjective(state);
    const dx = objective.x - state.ship.x;
    const dy = objective.y - state.ship.y;
    const distance = Math.hypot(dx, dy);
    const sx = objective.x - cam.x + FIELD.width / 2;
    const sy = objective.y - cam.y + FIELD.height / 2;
    const margin = 74;
    const label = objective === state.gate ? 'JUMP GATE' : objective.name;
    const inside = sx > margin && sx < FIELD.width - margin && sy > margin + 40 && sy < FIELD.height - margin;
    if (inside) {
      const pulse = 6 + 2 * Math.sin(state.tick * 4);
      ctx.strokeStyle = rgba(PALETTE.accent2, 0.85);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(sx, sy - 26 - pulse);
      ctx.lineTo(sx + 9, sy - 17 - pulse);
      ctx.lineTo(sx, sy - 8 - pulse);
      ctx.lineTo(sx - 9, sy - 17 - pulse);
      ctx.closePath();
      ctx.stroke();
      text(label, sx, sy - 34 - pulse, 12, '#ffe6ae', 'center');
      text(`${Math.round(distance)} u`, sx, sy + 28, 12, 'rgba(255,230,174,0.8)', 'center', 'mono');
      return;
    }
    const angle = Math.atan2(dy, dx);
    const cx = Math.min(FIELD.width - margin, Math.max(margin, FIELD.width / 2 + Math.cos(angle) * (FIELD.width / 2 - margin)));
    const cy = Math.min(FIELD.height - margin, Math.max(margin + 40, FIELD.height / 2 + Math.sin(angle) * (FIELD.height / 2 - margin)));
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.fillStyle = rgba(PALETTE.accent2, 0.9);
    ctx.beginPath();
    ctx.moveTo(14, 0);
    ctx.lineTo(-6, -9);
    ctx.lineTo(-6, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
    text(label, cx, cy - 18, 12, '#ffe6ae', 'center');
    text(`${Math.round(distance)} u`, cx, cy + 30, 12, 'rgba(255,230,174,0.8)', 'center', 'mono');
  }

  function drawScrim(alpha) {
    ctx.fillStyle = `rgba(3,6,14,${alpha})`;
    ctx.fillRect(0, 0, FIELD.width, FIELD.height);
  }

  function drawTitle(state) {
    drawScrim(0.55);
    const x = FIELD.width / 2;
    text('KESTREL REACH', x, 250, 58, '#eaf6ff', 'center');
    text('A deep-field survey of sector K-7', x, 292, 20, PALETTE.accent, 'center');
    text('Chart the unknown. Salvage three power cores.', x, 356, 18, '#d6e2f2', 'center');
    text('The jump gate unlocks once the cores are aboard.', x, 384, 18, '#d6e2f2', 'center');
    ctx.strokeStyle = rgba(PALETTE.accent2, 0.5);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x - 260, 414);
    ctx.lineTo(x + 260, 414);
    ctx.stroke();
    text('A / D turn · W thrust · SHIFT afterburner · SPACE scan · ENTER launch', x, 448, 15, PALETTE.muted, 'center');
    text('PRESS SPACE TO LAUNCH', x, 512, 22, PALETTE.accent2, 'center');
    text(`BEST · ${state.bestCores ?? 0} CORES`, x, 548, 13, PALETTE.muted, 'center', 'mono');
  }

  function drawEnd(state, won) {
    drawScrim(0.6);
    const x = FIELD.width / 2;
    const y = 230;
    text(won ? 'SECTOR CHARTED' : 'ADRIFT', x, y, 52, won ? PALETTE.good : PALETTE.bad, 'center');
    text(won ? 'The Kestrel jumps home with its cargo.' : 'The tanks are empty and the hull is still.', x, y + 42, 18, '#d6e2f2', 'center');
    const stats = [
      ['POWER CORES', `${state.cores} / ${GOAL.cores}`],
      ['SITES CHARTED', `${state.charted} / ${state.total}`],
      ['MISSION TIME', clockText(state.clock)],
    ];
    for (let i = 0; i < stats.length; i += 1) {
      const sx = x - 260 + i * 260;
      text(stats[i][0], sx, y + 116, 12, PALETTE.muted, 'center');
      text(stats[i][1], sx, y + 148, 26, '#eef5ff', 'center', 'mono');
    }
    text('PRESS SPACE TO FLY AGAIN', x, y + 236, 20, PALETTE.accent2, 'center');
  }

  function draw(state, screen, cam) {
    drawWaypoint(state, cam);
    drawTopBar(state);
    drawResources(state);
    drawLog(state);
    drawMap(state, cam);
    drawNav(state);
    drawHint(state);
    if (screen === 'title') drawTitle(state);
    else if (screen === 'over') drawEnd(state, state.status === STATUS.WON);
  }

  return { draw };
}
