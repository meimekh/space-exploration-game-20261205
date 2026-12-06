// Scene rendering: the parallax starfield and nebula, the sector grid, the bodies and the Kestrel,
// in world coordinates under a camera that follows the hull. The HUD itself lives in hud.js; this
// file only paints what is out there and then hands the frame to it.

import { FIELD, FONT, KINDS, MONO, PALETTE, SECTOR, SHIP } from './config.js';
import { createText, dashedCircle, rgba } from './ui.js';
import { pulseRadius, isCoreSource } from './scan.js';
import { createHud } from './hud.js';

const TAU = Math.PI * 2;

/** The Kestrel's silhouette, in units where the hull is 15 wide: a tapered fuselage with a nose,
 *  two swept wings and two tail fins. The sprite is drawn at 3x this design (SPRITE_SCALE) so the
 *  craft reads as an interplanetary ship at a glance rather than a UI marker. */
const FUSELAGE = [
  [15, 0], [8, -3], [0, -3.6], [-6, -4], [-12, -3.4], [-15, -1.8],
  [-16, 0], [-15, 1.8], [-12, 3.4], [-6, 4], [0, 3.6], [8, 3],
];
/** One swept wing, mirrored to the far side when drawn. */
const WING = [[5, -3.4], [-7, -11], [-11, -10.6], [-12, -4.2]];
/** One tail fin, mirrored to the far side when drawn. */
const FIN = [[-13, -3.6], [-16, -8.6], [-16, -3.6]];
/** How much bigger than its 15-unit design the Kestrel is drawn. */
const SPRITE_SCALE = 3;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const hud = createHud(ctx);
  const text = createText(ctx, { sans: FONT, mono: MONO });
  const view = { scale: 1, x: 0, y: 0 };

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

  /** The point of the sector the camera centres on, held inside its bounds. */
  function cameraOf(state) {
    const halfW = FIELD.width / 2;
    const halfH = FIELD.height / 2;
    return {
      x: Math.min(SECTOR.width - halfW, Math.max(halfW, state.ship.x)),
      y: Math.min(SECTOR.height - halfH, Math.max(halfH, state.ship.y)),
    };
  }

  function beginWorld(cam, parallax) {
    ctx.save();
    ctx.translate(FIELD.width / 2 - cam.x * parallax, FIELD.height / 2 - cam.y * parallax);
  }

  function drawNebula(state, cam) {
    beginWorld(cam, 0.38);
    for (const cloud of state.nebula) {
      const gradient = ctx.createRadialGradient(cloud.x, cloud.y, 0, cloud.x, cloud.y, cloud.r);
      gradient.addColorStop(0, rgba(cloud.color, cloud.alpha));
      gradient.addColorStop(1, rgba(cloud.color, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(cloud.x, cloud.y, cloud.r, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStarLayer(stars, parallax, cam, brightness, twinkle, t) {
    beginWorld(cam, parallax);
    for (const star of stars) {
      const alpha = star.alpha * brightness * (0.78 + 0.22 * Math.sin(t * twinkle + star.twinkle));
      ctx.fillStyle = `rgba(226,236,255,${alpha.toFixed(3)})`;
      ctx.fillRect(star.x, star.y, star.size, star.size);
    }
    ctx.restore();
  }

  function drawStars(state, cam, t) {
    drawStarLayer(state.stars.far, 0.25, cam, 0.5, 1.1, t);
    drawStarLayer(state.stars.mid, 0.5, cam, 0.78, 1.7, t);
    drawStarLayer(state.stars.near, 0.85, cam, 1, 2.3, t);
  }

  /** A faint 400-unit grid with sector labels: the map under the ship. */
  function drawGrid(cam) {
    const x0 = Math.max(0, cam.x - FIELD.width / 2);
    const x1 = Math.min(SECTOR.width, cam.x + FIELD.width / 2);
    const y0 = Math.max(0, cam.y - FIELD.height / 2);
    const y1 = Math.min(SECTOR.height, cam.y + FIELD.height / 2);
    beginWorld(cam, 1);
    ctx.strokeStyle = PALETTE.grid;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let x = Math.ceil(x0 / 400) * 400; x <= x1; x += 400) {
      ctx.moveTo(x, y0);
      ctx.lineTo(x, y1);
    }
    for (let y = Math.ceil(y0 / 400) * 400; y <= y1; y += 400) {
      ctx.moveTo(x0, y);
      ctx.lineTo(x1, y);
    }
    ctx.stroke();
    for (let x = Math.ceil(x0 / 800) * 800; x <= x1; x += 800) {
      for (let y = Math.ceil(y0 / 800) * 800; y <= y1; y += 800) {
        const label = `${String.fromCharCode(65 + Math.floor(x / 800))}${Math.floor(y / 800) + 1}`;
        text(label, x + 7, y + 17, 11, PALETTE.gridText, 'left', 'mono');
      }
    }
    ctx.restore();
  }

  function ringHalf(body, front) {
    const rx = body.r * 1.5;
    const ry = body.r * 0.42;
    ctx.save();
    ctx.translate(body.x, body.y);
    ctx.rotate(body.ringTilt ?? 0);
    ctx.strokeStyle = rgba(body.theme.light, front ? 0.7 : 0.32);
    ctx.lineWidth = Math.max(1.5, body.r * 0.05);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, front ? 0 : Math.PI, front ? Math.PI : TAU);
    ctx.stroke();
    ctx.restore();
  }

  /** A rocky world: a shaded sphere, its surface patches, its night side and its rim. */
  function drawWorld(body) {
    const { x, y, r } = body;
    const theme = body.theme;
    if (body.ring) ringHalf(body, false);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    const sphere = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.05, x, y, r * 1.12);
    sphere.addColorStop(0, theme.light);
    sphere.addColorStop(0.45, theme.base);
    sphere.addColorStop(1, theme.dark);
    ctx.fillStyle = sphere;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    for (const blob of body.blobs) {
      ctx.fillStyle = rgba(theme.dark, blob.alpha);
      ctx.beginPath();
      ctx.ellipse(x + blob.dx * r, y + blob.dy * r, blob.r * r, blob.r * r * 0.82, 0, 0, TAU);
      ctx.fill();
    }
    const shade = ctx.createRadialGradient(x + r * 0.55, y + r * 0.5, r * 0.1, x + r * 0.45, y + r * 0.45, r * 1.25);
    shade.addColorStop(0, rgba(theme.dark, 0));
    shade.addColorStop(1, rgba(theme.dark, 0.78));
    ctx.fillStyle = shade;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    ctx.restore();
    ctx.strokeStyle = theme.atmos;
    ctx.lineWidth = Math.max(1.5, r * 0.05);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    if (body.ring) ringHalf(body, true);
  }

  /** A gas giant: banded atmosphere, a drifting storm eye and a ring around it. */
  function drawGasGiant(body, t) {
    const { x, y, r } = body;
    const theme = body.theme;
    ringHalf(body, false);
    ctx.save();
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.clip();
    const sphere = ctx.createRadialGradient(x - r * 0.35, y - r * 0.4, r * 0.05, x, y, r * 1.15);
    sphere.addColorStop(0, theme.light);
    sphere.addColorStop(0.4, theme.base);
    sphere.addColorStop(1, theme.dark);
    ctx.fillStyle = sphere;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
    const bandHeight = (r * 2) / body.band.count;
    for (let i = 0; i < body.band.count; i += 1) {
      const drift = Math.sin(t * body.band.speed + body.band.phase + i * 0.7) * bandHeight * 0.12;
      const centre = y - r + (i + 0.5) * bandHeight + drift;
      ctx.fillStyle = i % 2 === 0 ? rgba(theme.band, 0.5) : rgba(theme.light, 0.16);
      ctx.beginPath();
      ctx.ellipse(x, centre, r, bandHeight * 0.34, 0, 0, TAU);
      ctx.fill();
    }
    const eye = ctx.createRadialGradient(x + r * 0.28, y + r * 0.18, 1, x + r * 0.28, y + r * 0.18, r * 0.2);
    eye.addColorStop(0, 'rgba(255,255,255,0.35)');
    eye.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = eye;
    ctx.beginPath();
    ctx.ellipse(x + r * 0.28, y + r * 0.18, r * 0.2, r * 0.1, 0, 0, TAU);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = theme.atmos;
    ctx.lineWidth = Math.max(1.5, r * 0.05);
    ctx.beginPath();
    ctx.arc(x, y, r, 0, TAU);
    ctx.stroke();
    ringHalf(body, true);
  }

  /** A derelict hulk: a broken, lit hull ringed with drifting debris. */
  function drawWreck(body, t) {
    const { x, y, r } = body;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(Math.sin(t * 0.15 + body.id) * 0.2);
    ctx.beginPath();
    const count = body.hull.length;
    for (let i = 0; i < count; i += 1) {
      const point = body.hull[i];
      const px = Math.cos(point.a) * point.d * r;
      const py = Math.sin(point.a) * point.d * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fillStyle = '#242b36';
    ctx.fill();
    ctx.strokeStyle = '#93a6c0';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    for (const panel of body.panels) {
      ctx.save();
      ctx.translate(panel.dx * r, panel.dy * r);
      ctx.rotate(panel.spin);
      ctx.fillStyle = rgba(PALETTE.accent, 0.5);
      ctx.fillRect(-panel.w * r, -panel.h * r, panel.w * r * 2, panel.h * r * 2);
      ctx.restore();
    }
    const blink = 0.35 + 0.65 * Math.abs(Math.sin(t * 3 + body.id));
    ctx.fillStyle = rgba(PALETTE.bad, blink);
    ctx.beginPath();
    ctx.arc(0, -r * 0.55, Math.max(2.5, r * 0.07), 0, TAU);
    ctx.fill();
    ctx.restore();
    for (const shard of body.shards) {
      ctx.save();
      ctx.translate(x + Math.cos(shard.angle + t * shard.spin * 0.05) * shard.dist * r, y + Math.sin(shard.angle + t * shard.spin * 0.05) * shard.dist * r);
      ctx.rotate(t * shard.spin);
      ctx.fillStyle = 'rgba(150,168,192,0.55)';
      const size = shard.size * r;
      ctx.fillRect(-size, -size * 0.6, size * 2, size * 1.2);
      ctx.restore();
    }
  }

  /** A spatial anomaly: a violet core wrapped in slowly turning rings. */
  function drawAnomaly(body, t) {
    const { x, y, r } = body;
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 1.7);
    glow.addColorStop(0, rgba(PALETTE.violet, 0.5));
    glow.addColorStop(0.5, rgba(PALETTE.violet, 0.14));
    glow.addColorStop(1, rgba(PALETTE.violet, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.7, 0, TAU);
    ctx.fill();
    for (let i = 0; i < 3; i += 1) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * (0.5 + i * 0.2) + i * 2.1);
      ctx.strokeStyle = rgba(PALETTE.violet, 0.75 - i * 0.18);
      ctx.lineWidth = 2.4 - i * 0.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1.25 - i * 0.22), r * (0.45 - i * 0.1), 0, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    const core = ctx.createRadialGradient(x, y, 1, x, y, r * 0.7);
    core.addColorStop(0, '#ffffff');
    core.addColorStop(0.4, rgba(PALETTE.violet, 0.9));
    core.addColorStop(1, rgba(PALETTE.violet, 0));
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.7, 0, TAU);
    ctx.fill();
  }

  /** The jump gate: three counter-rotating dashed rings around a bright throat. */
  function drawGate(body, t) {
    const { x, y, r } = body;
    const ready = body.ready;
    const main = ready ? PALETTE.accent : '#3f5f7a';
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r * 1.6);
    glow.addColorStop(0, rgba(main, ready ? 0.4 : 0.2));
    glow.addColorStop(1, rgba(main, 0));
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, r * 1.6, 0, TAU);
    ctx.fill();
    const rings = [
      { radius: 0.98, dash: [16, 13], width: 3.5, spin: 0.5, color: main },
      { radius: 1.24, dash: [7, 17], width: 2, spin: -0.9, color: rgba(main, 0.7) },
      { radius: 1.5, dash: [26, 22], width: 1.6, spin: 0.32, color: rgba(main, 0.45) },
    ];
    for (const ring of rings) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(t * ring.spin);
      ctx.setLineDash(ring.dash);
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = ring.width;
      ctx.beginPath();
      ctx.arc(0, 0, r * ring.radius, 0, TAU);
      ctx.stroke();
      ctx.restore();
    }
    const throat = ctx.createRadialGradient(x, y, 0, x, y, r * 0.6);
    throat.addColorStop(0, 'rgba(255,255,255,0.95)');
    throat.addColorStop(0.35, rgba(main, 0.8));
    throat.addColorStop(1, rgba(main, 0));
    ctx.fillStyle = throat;
    ctx.beginPath();
    ctx.arc(x, y, r * 0.6, 0, TAU);
    ctx.fill();
  }

  /** A body's floating name plate, and the contact ring the scanner draws around it. */
  function drawLabel(state, body) {
    const top = body.y - body.r - 15;
    if (body.kind === KINDS.GATE) {
      text('JUMP GATE', body.x, top, 14, '#c9f4ff', 'center');
      const status = state.gateReady ? 'READY — jump aboard' : `LOCKED · ${state.cores} cores`;
      text(status, body.x, top + 17, 11, state.gateReady ? PALETTE.good : PALETTE.muted, 'center');
      return;
    }
    if (!body.discovered) {
      dashedCircle(ctx, body.x, body.y, body.r + 10, [5, 7], rgba(PALETTE.accent, 0.3), 1.5);
      text('? ? ?', body.x, top, 12, 'rgba(157,182,214,0.72)', 'center');
      return;
    }
    dashedCircle(ctx, body.x, body.y, body.r + 10, [], rgba(PALETTE.accent, 0.2), 1.2);
    text(body.name, body.x, top, 13, '#eaf3ff', 'center');
    text(body.descriptor, body.x, top + 15, 11, 'rgba(150,175,210,0.75)', 'center');
    if (isCoreSource(body.kind) && !body.salvaged) text('◆ CORE', body.x, top + 31, 10, PALETTE.accent2, 'center');
  }

  function drawBodies(state, cam, t) {
    const x0 = cam.x - FIELD.width / 2 - 260;
    const x1 = cam.x + FIELD.width / 2 + 260;
    const y0 = cam.y - FIELD.height / 2 - 260;
    const y1 = cam.y + FIELD.height / 2 + 260;
    beginWorld(cam, 1);
    for (const body of state.bodies) {
      if (body.x < x0 || body.x > x1 || body.y < y0 || body.y > y1) continue;
      body.ready = state.gateReady;
      if (body.kind === KINDS.GATE) drawGate(body, t);
      else if (body.kind === KINDS.GAS) drawGasGiant(body, t);
      else if (body.kind === KINDS.PLANET || body.kind === KINDS.MOON) drawWorld(body);
      else if (body.kind === KINDS.WRECK) drawWreck(body, t);
      else drawAnomaly(body, t);
      drawLabel(state, body);
    }
    ctx.restore();
  }

  function drawPulses(state, t) {
    beginWorld(cameraOf(state), 1);
    for (const pulse of state.pulses) {
      const radius = pulseRadius(pulse);
      const fade = 1 - pulse.t / 1.1;
      const gradient = ctx.createRadialGradient(pulse.x, pulse.y, radius * 0.55, pulse.x, pulse.y, radius);
      gradient.addColorStop(0, rgba(PALETTE.accent, 0.16 * fade));
      gradient.addColorStop(1, rgba(PALETTE.accent, 0));
      ctx.fillStyle = gradient;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, radius, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = rgba(PALETTE.accent, 0.6 * fade);
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, radius, 0, TAU);
      ctx.stroke();
      ctx.strokeStyle = rgba(PALETTE.accent, 0.2 * fade);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.arc(pulse.x, pulse.y, radius * 0.86, 0, TAU);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Traces a closed polygon from a list of `[x, y]` points, in the current transform. */
  function pathOf(points) {
    ctx.beginPath();
    for (let i = 0; i < points.length; i += 1) {
      const [px, py] = points[i];
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
  }

  function drawShip(state, cam, t) {
    const ship = state.ship;
    const { x, y } = ship;
    beginWorld(cam, 1);
    const trail = ship.trail;
    ctx.lineCap = 'round';
    if (trail.length > 4) {
      for (let i = 2; i < trail.length; i += 2) {
        const k = i / trail.length;
        ctx.strokeStyle = rgba(PALETTE.accent, 0.04 + 0.15 * k);
        ctx.lineWidth = 1 + 1.6 * k;
        ctx.beginPath();
        ctx.moveTo(trail[i - 2], trail[i - 1]);
        ctx.lineTo(trail[i], trail[i + 1]);
        ctx.stroke();
      }
    }
    const speed = Math.hypot(ship.vx, ship.vy);
    if (speed > 5) {
      const angle = Math.atan2(ship.vy, ship.vx);
      const length = 26 + Math.min(84, speed * 0.32);
      const tx = x + Math.cos(angle) * length;
      const ty = y + Math.sin(angle) * length;
      ctx.strokeStyle = rgba(PALETTE.accent, 0.5);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + Math.cos(angle) * 20, y + Math.sin(angle) * 20);
      ctx.lineTo(tx, ty);
      ctx.stroke();
      ctx.fillStyle = rgba(PALETTE.accent, 0.75);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(tx - Math.cos(angle - 0.4) * 9, ty - Math.sin(angle - 0.4) * 9);
      ctx.lineTo(tx - Math.cos(angle + 0.4) * 9, ty - Math.sin(angle + 0.4) * 9);
      ctx.closePath();
      ctx.fill();
    }

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ship.angle);
    const scale = (SHIP.radius / 15) * SPRITE_SCALE;
    ctx.scale(scale, scale);

    // The engine glow and its plume, trailing behind the tail.
    if (ship.thrusting) {
      const flicker = 0.62 + 0.38 * Math.sin(t * 44);
      const length = (ship.boosting ? 22 : 11) * flicker;
      const glow = ctx.createRadialGradient(-14, 0, 1, -14, 0, 13);
      glow.addColorStop(0, rgba(PALETTE.flame, 0.9));
      glow.addColorStop(0.4, rgba(PALETTE.flame, 0.32));
      glow.addColorStop(1, rgba(PALETTE.flame, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.ellipse(-14, 0, 13, 6.5, 0, 0, TAU);
      ctx.fill();
      const plume = ctx.createLinearGradient(-13, 0, -13 - length, 0);
      plume.addColorStop(0, rgba(PALETTE.flame, 0.95));
      plume.addColorStop(1, rgba(PALETTE.flame, 0));
      ctx.fillStyle = plume;
      ctx.beginPath();
      ctx.moveTo(-13, -4.4);
      ctx.lineTo(-13 - length, 0);
      ctx.lineTo(-13, 4.4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = rgba(PALETTE.flameCore, 0.9);
      ctx.beginPath();
      ctx.moveTo(-13, -1.8);
      ctx.lineTo(-13 - length * 0.55, 0);
      ctx.lineTo(-13, 1.8);
      ctx.closePath();
      ctx.fill();
    }

    // Swept wings and tail fins, mirrored to both sides and set under the fuselage. A flat mid
    // tone keeps them darker than the pale hull, so the ship's silhouette reads at a glance.
    const WING_FILL = '#5b6f92';
    ctx.lineWidth = 0.8;
    ctx.strokeStyle = rgba(PALETTE.accent, 0.7);
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.scale(1, side);
      ctx.fillStyle = WING_FILL;
      pathOf(WING);
      ctx.fill();
      ctx.stroke();
      pathOf(FIN);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // The fuselage: a shaded hull with its nose forward.
    const hull = ctx.createLinearGradient(0, -6, 0, 6);
    hull.addColorStop(0, '#f4f8ff');
    hull.addColorStop(0.5, PALETTE.hull);
    hull.addColorStop(1, PALETTE.hullDark);
    pathOf(FUSELAGE);
    ctx.fillStyle = hull;
    ctx.fill();
    ctx.strokeStyle = rgba(PALETTE.accent, 0.85);
    ctx.lineWidth = 1.1;
    ctx.stroke();

    // The bridge canopy and its glint, then the running lights on the wing tips.
    ctx.fillStyle = rgba(PALETTE.accent, 0.95);
    ctx.beginPath();
    ctx.ellipse(9.5, 0, 3.4, 1.9, 0, 0, TAU);
    ctx.fill();
    ctx.fillStyle = rgba(PALETTE.hullLight, 0.9);
    ctx.beginPath();
    ctx.ellipse(8.6, -0.5, 1.2, 0.6, 0, 0, TAU);
    ctx.fill();
    for (const side of [-1, 1]) {
      ctx.fillStyle = rgba(PALETTE.accent2, 0.9);
      ctx.beginPath();
      ctx.arc(-9.4, side * 10.5, 0.9, 0, TAU);
      ctx.fill();
    }
    // Two engine bells at the tail.
    ctx.fillStyle = '#1b2436';
    ctx.fillRect(-16.2, -3.7, 2.4, 2.6);
    ctx.fillRect(-16.2, 1.1, 2.4, 2.6);
    ctx.restore();
    ctx.restore();
  }

  function draw(state, screen) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = PALETTE.space;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.setTransform(view.scale, 0, 0, view.scale, view.x, view.y);
    const cam = cameraOf(state);
    const t = state.tick ?? state.clock ?? 0;
    // Keep every world thing inside the field, so nothing spills into the margins a taller
    // window leaves above and below the play area.
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, FIELD.width, FIELD.height);
    ctx.clip();
    drawNebula(state, cam);
    drawStars(state, cam, t);
    drawGrid(cam);
    drawBodies(state, cam, t);
    drawPulses(state, t);
    drawShip(state, cam, t);
    hud.draw(state, screen, cam, t);
    ctx.restore();
  }

  resize();
  window.addEventListener('resize', resize);
  return { draw };
}
