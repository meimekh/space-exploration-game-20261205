// Small canvas helpers shared by the scene renderer and the HUD: a font-cached text writer, rounded
// panels, dashed contact rings and hex colours with an alpha applied. Nothing here draws the game.

/** Reads a `#rgb` or `#rrggbb` colour and returns its components. */
export function hexToRgb(hex) {
  const value = hex.replace('#', '');
  const full = value.length === 3 ? value.split('').map((c) => c + c).join('') : value;
  const number = Number.parseInt(full, 16);
  return { r: (number >> 16) & 255, g: (number >> 8) & 255, b: number & 255 };
}

/** A hex colour as an rgba() string with `alpha` applied, for the many faint strokes the game draws. */
export function rgba(hex, alpha) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r},${g},${b},${alpha})`;
}

/** A rounded rectangle path, used for every panel. */
export function roundRect(ctx, x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + width, y, x + width, y + height, r);
  ctx.arcTo(x + width, y + height, x, y + height, r);
  ctx.arcTo(x, y + height, x, y, r);
  ctx.arcTo(x, y, x + width, y, r);
  ctx.closePath();
}

/** A translucent panel with a thin border: the HUD's every surface. */
export function panel(ctx, x, y, width, height, fill, edge, radius = 10) {
  roundRect(ctx, x, y, width, height, radius);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (edge) {
    ctx.strokeStyle = edge;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

/** A dashed ring, drawn in the scene around a contact the scanner has not identified yet. */
export function dashedCircle(ctx, x, y, radius, dash, color, width = 1.5) {
  ctx.save();
  ctx.setLineDash(dash);
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.arc(x, y, radius, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

/**
 * Builds a text writer over one context with its font size cached. Passing a face (`'mono'`) keeps
 * the monospace face the readouts use for coordinates and clocks.
 */
export function createText(ctx, faces) {
  const cache = new Map();
  return function text(value, x, y, size, color, align = 'left', face = 'sans') {
    const key = `${face}:${size}`;
    let font = cache.get(key);
    if (font === undefined) {
      font = `${size}px ${faces[face] ?? faces.sans}`;
      cache.set(key, font);
    }
    ctx.font = font;
    ctx.fillStyle = color;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(value, x, y);
  };
}
