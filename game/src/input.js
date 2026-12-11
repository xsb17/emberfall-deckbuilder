// Mouse and keyboard input. The renderer registers clickable zones each frame
// (see render.js `zones`); this module turns a pointer position into the zone
// under it and hands key presses to the game.
import { W, H } from './config.js';

/** Convert a client pointer position to logical 1280x720 coordinates. */
export function toLogical(canvas, clientX, clientY) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((clientX - rect.left) / rect.width) * W,
    y: ((clientY - rect.top) / rect.height) * H,
  };
}

/** The zone containing the point, or null. Zones are checked last-drawn first. */
export function zoneAt(zones, x, y) {
  for (let i = zones.length - 1; i >= 0; i -= 1) {
    const z = zones[i];
    if (x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h) return z;
  }
  return null;
}

/**
 * Wire the canvas and keyboard. `handlers` gets:
 *   onZone(zone) for clicks, onKey(key) for keydown, onHover(x, y) for moves.
 */
export function createInput(canvas, handlers) {
  canvas.addEventListener('click', (event) => {
    const p = toLogical(canvas, event.clientX, event.clientY);
    handlers.onClick(p.x, p.y);
  });
  canvas.addEventListener('mousemove', (event) => {
    const p = toLogical(canvas, event.clientX, event.clientY);
    handlers.onHover(p.x, p.y);
  });
  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    handlers.onKey(event.key.toLowerCase());
  });
}
