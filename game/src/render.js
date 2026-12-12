// All canvas drawing for Emberfall Expedition. Two layers:
//   1. A 320x180 pixel frame (background, creature sprites, particle
//      effects) scaled up with smoothing off — the chunky pixel-art scene.
//   2. A crisp vector UI layer (cards, text, bars, buttons) drawn at the
//      canvas backing-store resolution, which tracks the window's real
//      pixels (CSS size x devicePixelRatio, letterboxed to 16:9), so the
//      game is sharp on a 2560x1600 display instead of a blurred upscale.
// Logical field stays 1280x720; zones are registered in logical coords.
import {
  W, H, PALETTE, FAMILY, AURAS, CARD_W, CARD_H, HAND_Y, HAND_SPACING, ENEMY_R,
  HERO_X, HERO_FEET_Y, HERO_Y, REST_HEAL_FRACTION,
} from './config.js';
import { cardStats, CARD_LIST, PAYOFF_IDS } from './cards.js';
import { relicDef, RELIC_LIST } from './relics.js';
import { sigilDef, keeperLevel } from './sigils.js';
import { intentLabel, aliveEnemies, detonatePreview, reactionPreview, POWERS, chainBonus } from './combat.js';
import { NODE_LABELS, NODE_GLYPHS, availableNodes, TOTAL_ROOMS } from './map.js';
import { ENEMY_LIST } from './enemies.js';
import { isMuted } from './audio.js';
import { createFx, PIXEL_W, PIXEL_H } from './fx.js';
import { spriteCanvas, spriteSize, spriteColors, iconCanvas } from './sprites.js';
// Vendored pixelfx subset (MIT — see THIRD-PARTY-NOTICES.md): the big
// elemental-reaction effects, composited into the same 320x180 pixel frame.
import { createFrame, clearFrame, createFx as createPixelfx, composite } from './vendor/pixelfx/core/fx.js';
import * as pixelfxExplosion from './vendor/pixelfx/fx/explosions/small-explosion.js';
import * as pixelfxTornado from './vendor/pixelfx/fx/fire/fire-tornado.js';
import * as pixelfxChain from './vendor/pixelfx/fx/lightning/chain-lightning.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_BOON = 'boon';
export const SCREEN_MAP = 'map';
export const SCREEN_COMBAT = 'combat';
export const SCREEN_REWARD = 'reward';
export const SCREEN_SIGIL = 'sigil';
export const SCREEN_REST = 'rest';
export const SCREEN_EVENT = 'event';
export const SCREEN_VICTORY = 'victory';
export const SCREEN_DEFEAT = 'defeat';

// ---- crisp-layer drawing helpers -------------------------------------------

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, str, x, y, size, color, align = 'left', weight = 'normal') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(str, x, y);
}

function displayText(ctx, str, x, y, size, color, align = 'center') {
  ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.lineWidth = Math.max(3, size / 7);
  ctx.strokeStyle = 'rgba(12,7,4,0.85)';
  ctx.strokeText(str, x, y);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

function wrapText(ctx, str, x, y, maxW, size, color, lineH) {
  ctx.fillStyle = color;
  ctx.font = `${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  const words = str.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (ctx.measureText(test).width > maxW && line) {
      lines.push(line);
      line = word;
    } else line = test;
  }
  if (line) lines.push(line);
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * lineH));
  return lines.length;
}

function bar(ctx, x, y, w, h, fraction, fill, bg) {
  ctx.fillStyle = bg;
  rr(ctx, x, y, w, h, h / 2);
  ctx.fill();
  if (fraction > 0) {
    ctx.fillStyle = fill;
    rr(ctx, x, y, Math.max(h, w * Math.min(1, fraction)), h, h / 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.18)';
    rr(ctx, x + 2, y + 2, Math.max(h - 4, w * Math.min(1, fraction) - 4), h / 2 - 2, h / 4);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

function pill(ctx, x, y, label, opts = {}) {
  const size = opts.size || 14;
  ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
  const w = ctx.measureText(label).width + 26;
  ctx.fillStyle = opts.bg || 'rgba(20,13,9,0.82)';
  rr(ctx, x, y, w, size + 16, (size + 16) / 2);
  ctx.fill();
  ctx.strokeStyle = opts.edge || PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, size + 16, (size + 16) / 2);
  ctx.stroke();
  text(ctx, label, x + w / 2, y + (size + 16) / 2 + 1, size, opts.color || PALETTE.ink, 'center', 'bold');
  return w;
}

/** A pill centred on cx whose font shrinks so the label always fits maxW. */
function fitPill(ctx, cx, y, label, opts = {}) {
  const base = opts.size || 15;
  const maxW = opts.maxW || 1120;
  ctx.font = `bold ${base}px Georgia, 'Times New Roman', serif`;
  const textW = ctx.measureText(label).width;
  const size = textW + 34 > maxW ? Math.max(11, base * (maxW - 34) / textW) : base;
  ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
  const w = ctx.measureText(label).width + 34;
  return pill(ctx, cx - w / 2, y, label, { ...opts, size });
}

const FAMILY_GLYPH = { ember: '🔥', gale: '🍃', stone: '🗿', tide: '💧', volt: '⚡' };
const CARD_ICON = {
  ember_strike: 'flame', cinder_slash: 'sword', ignite: 'flame', flare_up: 'flame',
  wildfire: 'flame', burnout: 'star', backdraft: 'flame', ashen_ward: 'shield',
  emberheart: 'heart', pyre: 'flame', ashfall: 'flame', ember_plate: 'shield',
  quick_cut: 'sword', gust: 'wind', tailwind: 'wind', twin_gale: 'sword',
  flurry: 'sword', cinder_gale: 'wind', expose: 'star', slipstream: 'wind',
  galeforce: 'wind', razor_wind: 'sword', finisher: 'sword', storm_surge: 'wind',
  momentum: 'star', kindling: 'flame', crosswind: 'wind',
  guard: 'shield', stonewall: 'stone', fortify: 'shield', spiked_guard: 'thorn',
  bramble_wall: 'thorn', shatter: 'stone', avalanche: 'rockfall', retaliate: 'thorn',
  heavy_slam: 'stone', stoneskin: 'stone', iron_bloom: 'thorn', bulwark: 'shield',
  second_wind: 'heart',
  tide_splash: 'drop', soaking_rain: 'drop', riptide: 'drop', mist_veil: 'shield',
  tidal_wave: 'drop', maelstrom: 'wave',
  spark_strike: 'bolt', static_field: 'bolt', arc_lash: 'bolt',
  overcharge: 'bolt', thunderclap: 'bolt', tempest: 'storm',
};

// ---- the renderer ------------------------------------------------------------

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const zones = [];
  const fx = createFx(20261212);

  // The pixel frame the scene renders into.
  const pixelCanvas = document.createElement('canvas');
  pixelCanvas.width = PIXEL_W;
  pixelCanvas.height = PIXEL_H;
  const pctx = pixelCanvas.getContext('2d');
  pctx.imageSmoothingEnabled = false;

  // Vendored pixelfx effects live in their own 320x180 frame (color +
  // additive light buffers), composited over the pixel scene each frame.
  const pixelfxFrame = createFrame(PIXEL_W, PIXEL_H);
  const pixelfxCanvas = document.createElement('canvas');
  pixelfxCanvas.width = PIXEL_W;
  pixelfxCanvas.height = PIXEL_H;
  const pixelfxCtx = pixelfxCanvas.getContext('2d');
  const pixelfxImage = typeof ImageData !== 'undefined'
    ? new ImageData(PIXEL_W, PIXEL_H) : null;
  const pixelfxLive = [];
  let pixelfxSeed = 1000;
  // Full-screen impact flash (Overload/Vaporize): held through hit-stop
  // because update() is skipped then, decaying fast once time resumes.
  let screenFlash = null; // {life, maxLife, strength, rgb}
  function flashScreen(strength, rgb) {
    screenFlash = { life: 0.4, maxLife: 0.4, strength, rgb: rgb || '255,196,96' };
  }
  const TORNADO_PALETTES = {
    burn: undefined, // the effect's own fire ramp
    wet: ['#122c3d', '#1d4257', '#2a6484', '#3d8ab0', '#7fc4e0', '#b8e4f4', '#d8f4ff', '#ffffff', '#ffffff'],
    shock: ['#241238', '#3d2a5c', '#5c3d8a', '#9a6ac9', '#c9a8e8', '#e8c85a', '#ffe9a8', '#fff3c8', '#ffffff'],
  };

  /** Spawn a vendored pixelfx effect at logical coords (x, feetY). */
  function spawnPixelfx(item) {
    // Anti-freeze: a broken effect spawn is dropped, never thrown.
    try { spawnPixelfxInner(item); } catch { /* dropped effect */ }
  }

  function spawnPixelfxInner(item) {
    pixelfxSeed += 17;
    const px = item.x / 4;
    const py = item.y / 4;
    let inst = null;
    let maxLife = 2;
    if (item.effect === 'explosion') {
      inst = createPixelfx(pixelfxExplosion, {
        x: px, y: py, size: item.size || 0.5, seed: pixelfxSeed,
        light: item.light ?? 1.0,
      });
      maxLife = 1.45; // the blast's best beats; smoke tail is cut
    } else if (item.effect === 'tornado') {
      // Burn uses the effect's own fire ramp: omit `palette` entirely.
      // Passing palette: undefined would overwrite the vendored default
      // in its options merge and throw inside draw, freezing the frame loop.
      const palette = TORNADO_PALETTES[item.aura || 'burn']
        || TORNADO_PALETTES.wet; // palette fallback for unknown auras
      inst = createPixelfx(pixelfxTornado, {
        x: px, y: py, height: item.height || 68, seed: pixelfxSeed, light: 0.95,
        ...(palette ? { palette } : {}),
      });
      maxLife = 1.7;
    } else if (item.effect === 'chain') {
      inst = createPixelfx(pixelfxChain, {
        x: px, y: py, seed: pixelfxSeed, light: 0.95,
      });
      maxLife = 1.9;
    }
    // Negative age = delayed layer (secondary blasts ripple outward).
    if (inst) {
      // Hard cap: drop the oldest effects so a chain storm can never
      // pile up unbounded live instances.
      while (pixelfxLive.length >= 24) pixelfxLive.shift();
      pixelfxLive.push({ inst, age: -(item.delay || 0), maxLife });
    }
  }

  function updatePixelfx(rawDt) {
    const dt = Math.min(0.05, Math.max(0, rawDt)); // clamp tab-switch jumps
    for (let i = pixelfxLive.length - 1; i >= 0; i -= 1) {
      const live = pixelfxLive[i];
      try {
        live.age += dt;
        if (live.age < 0) continue;
        // Hard回收: force-remove past maxLife + grace even if the
        // effect never reports done().
        if (live.age > live.maxLife + 0.5) { pixelfxLive.splice(i, 1); continue; }
        live.inst.update(dt);
        if (live.age > live.maxLife) live.inst.stop();
        if (live.inst.done()) pixelfxLive.splice(i, 1);
      } catch {
        pixelfxLive.splice(i, 1); // drop the broken effect, keep the loop
      }
    }
  }

  function drawPixelfx() {
    if (pixelfxLive.length === 0 || !pixelfxImage) return;
    clearFrame(pixelfxFrame);
    for (let i = pixelfxLive.length - 1; i >= 0; i -= 1) {
      const live = pixelfxLive[i];
      if (live.age < 0) continue;
      try {
        live.inst.draw(pixelfxFrame);
      } catch {
        pixelfxLive.splice(i, 1); // drop the broken effect, keep the loop
      }
    }
    composite(pixelfxFrame, pixelfxImage.data, null);
    pixelfxCtx.putImageData(pixelfxImage, 0, 0);
    pctx.drawImage(pixelfxCanvas, 0, 0);
  }

  // Crisp scaling: letterbox the canvas CSS box to 16:9 and size the backing
  // store to real device pixels. Input mapping uses the CSS rect, so clicks
  // stay correct at any window size.
  let viewScale = 1;
  function resize() {
    const winW = (typeof window !== 'undefined' && window.innerWidth) || W;
    const winH = (typeof window !== 'undefined' && window.innerHeight) || H;
    const cssW = Math.min(winW, (winH * 16) / 9);
    const cssH = (cssW * 9) / 16;
    const dpr = Math.min(2, (typeof window !== 'undefined' && window.devicePixelRatio) || 1);
    canvas.style.width = `${cssW}px`;
    canvas.style.height = `${cssH}px`;
    canvas.style.left = `${(winW - cssW) / 2}px`;
    canvas.style.top = `${(winH - cssH) / 2}px`;
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    viewScale = canvas.width / W;
    ctx.imageSmoothingEnabled = false;
  }
  resize();
  if (typeof window !== 'undefined' && window.addEventListener) {
    window.addEventListener('resize', resize);
  }

  // Seeded scenery, fixed once so screenshots are stable frame to frame.
  let seed = 987654321;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const ridgeFar = Array.from({ length: 33 }, (_, i) => ({ x: i * 10, y: 74 + rnd() * 22 }));
  const ridgeNear = Array.from({ length: 33 }, (_, i) => ({ x: i * 10, y: 96 + rnd() * 16 }));
  const cracks = Array.from({ length: 30 }, () => ({
    x: rnd() * PIXEL_W, y: 116 + rnd() * 58, len: 5 + rnd() * 16, a: (rnd() - 0.5) * 0.9,
  }));
  const rocks = Array.from({ length: 26 }, () => ({
    x: rnd() * PIXEL_W, y: 110 + rnd() * 12, w: 3 + rnd() * 9, h: 2 + rnd() * 5,
  }));
  const ashSpecks = Array.from({ length: 130 }, () => ({
    x: rnd() * PIXEL_W, y: rnd() * 100, bright: rnd() < 0.24,
  }));
  const towers = [
    { x: 18, w: 12, h: 42 }, { x: 288, w: 14, h: 50 }, { x: 252, w: 9, h: 30 },
    { x: 52, w: 8, h: 24 },
  ];

  function steppedRidge(points, baseY, color) {
    pctx.fillStyle = color;
    for (let i = 0; i < points.length - 1; i += 1) {
      const x0 = points[i].x;
      const x1 = points[i + 1].x;
      for (let x = x0; x < x1; x += 2) {
        const k = (x - x0) / (x1 - x0);
        const y = Math.round(points[i].y + (points[i + 1].y - points[i].y) * k);
        pctx.fillRect(x, y, 2, baseY - y);
      }
    }
  }

  /** Layered pixel ash-waste: banded sky, ember sun, towers, ridges, ground. */
  function drawPixelBackground(t, act) {
    const skyBands = act === 2
      ? ['#160d20', '#22122a', '#33182a', '#47202a', '#5d2a24', '#6e341e']
      : ['#1d1424', '#2a1a26', '#3a211c', '#4a2a18', '#5d341e', '#6e4022'];
    const bandH = Math.ceil(118 / skyBands.length);
    skyBands.forEach((color, i) => {
      pctx.fillStyle = color;
      pctx.fillRect(0, i * bandH, PIXEL_W, bandH);
      // Dither the seam with the next band's colour.
      if (i < skyBands.length - 1) {
        pctx.fillStyle = skyBands[i + 1];
        for (let x = (i % 2) * 2; x < PIXEL_W; x += 4) {
          pctx.fillRect(x, (i + 1) * bandH - 1, 2, 1);
        }
      }
    });
    // Ash specks hanging in the sky.
    for (const s of ashSpecks) {
      pctx.fillStyle = s.bright ? 'rgba(255,179,71,0.75)' : 'rgba(201,180,154,0.4)';
      pctx.fillRect(Math.round(s.x), Math.round(s.y), 1, 1);
    }
    // The ember sun: glow rings, then a stepped disc.
    const sunX = 220;
    const sunY = act === 2 ? 72 : 79;
    const sunR = act === 2 ? 19 : 16;
    pctx.save();
    pctx.globalCompositeOperation = 'lighter';
    const glow = pctx.createRadialGradient(sunX, sunY, 4, sunX, sunY, 86);
    glow.addColorStop(0, 'rgba(255,150,60,0.5)');
    glow.addColorStop(0.4, 'rgba(232,106,44,0.22)');
    glow.addColorStop(1, 'rgba(232,106,44,0)');
    pctx.fillStyle = glow;
    pctx.fillRect(sunX - 86, sunY - 86, 172, 172);
    pctx.restore();
    for (let y = -sunR; y <= sunR; y += 1) {
      const half = Math.floor(Math.sqrt(sunR * sunR - y * y));
      pctx.fillStyle = y < -sunR * 0.35 ? '#f5a54a' : '#e8862c';
      pctx.fillRect(sunX - half, sunY + y, half * 2, 1);
    }
    for (let y = -sunR + 4; y <= sunR - 4; y += 1) {
      const half = Math.floor(Math.sqrt((sunR - 4) ** 2 - y * y));
      pctx.fillStyle = '#ffd696';
      pctx.fillRect(sunX - half, sunY + y, half * 2, 1);
    }
    // Far ridge and ruined towers, then the near ridge.
    steppedRidge(ridgeFar, 118, act === 2 ? '#241422' : '#2b1d20');
    for (const tw of towers) {
      const baseY = 116;
      pctx.fillStyle = '#1d1418';
      pctx.fillRect(tw.x, baseY - tw.h, tw.w, tw.h);
      pctx.fillRect(tw.x - 1, baseY - tw.h - 3, 3, 3);
      pctx.fillRect(tw.x + tw.w - 2, baseY - tw.h - 4, 3, 4);
      pctx.fillRect(tw.x + tw.w / 2 - 1, baseY - tw.h - 2, 3, 2);
      // Lit windows, one flickering.
      pctx.fillStyle = '#ffb347';
      pctx.fillRect(tw.x + tw.w / 2 - 1, baseY - tw.h + 7, 2, 3);
      if (Math.sin(t * 2.3 + tw.x) > -0.4) {
        pctx.fillRect(tw.x + tw.w / 2 - 1, baseY - tw.h + 16, 2, 3);
      }
    }
    steppedRidge(ridgeNear, 122, act === 2 ? '#1a1016' : '#1f1512');
    // Ground: ash plane with a glowing horizon line and cracks.
    const groundBands = ['#2a1c13', '#221610', '#1a110b', '#120c07', '#0d0906'];
    groundBands.forEach((color, i) => {
      pctx.fillStyle = color;
      pctx.fillRect(0, 113 + i * 14, PIXEL_W, 14);
    });
    pctx.fillStyle = 'rgba(255,150,70,0.5)';
    pctx.fillRect(0, 113, PIXEL_W, 1);
    for (const c of cracks) {
      pctx.fillStyle = 'rgba(232,106,44,0.65)';
      const steps = Math.floor(c.len);
      for (let i = 0; i < steps; i += 1) {
        pctx.fillRect(Math.round(c.x + Math.cos(c.a) * i),
          Math.round(c.y + Math.sin(c.a) * i * 0.4), 1, 1);
      }
    }
    pctx.fillStyle = '#150e0a';
    for (const r of rocks) {
      pctx.fillRect(Math.round(r.x), Math.round(r.y), Math.round(r.w), Math.round(r.h));
      pctx.fillRect(Math.round(r.x + r.w * 0.3), Math.round(r.y - 1), Math.round(r.w * 0.4), 1);
    }
    // Vignette in chunky steps.
    pctx.fillStyle = 'rgba(0,0,0,0.35)';
    pctx.fillRect(0, 0, PIXEL_W, 3);
    pctx.fillRect(0, PIXEL_H - 4, PIXEL_W, 4);
    pctx.fillRect(0, 0, 4, PIXEL_H);
    pctx.fillRect(PIXEL_W - 4, 0, 4, PIXEL_H);
    pctx.fillStyle = 'rgba(0,0,0,0.18)';
    pctx.fillRect(0, 3, PIXEL_W, 3);
    pctx.fillRect(4, 0, 4, PIXEL_H);
    pctx.fillRect(PIXEL_W - 8, 0, 4, PIXEL_H);
  }

  // ---- pixel creatures -----------------------------------------------------

  const SPRITE_HEIGHTS = {
    keeper: 60, ember_bat: 30, ash_hound: 34, rust_brute: 42,
    grave_knight: 46, ashen_king: 54, cinder_imp: 27, ash_wraith: 40,
    slag_golem: 44, pyre_witch: 46, ember_sprite: 29,
  };

  function drawSprite(id, cx, cy, targetH, t, opts = {}) {
    const frame = opts.frames ? Math.floor(t * (opts.fps || 5)) % opts.frames : 0;
    const img = spriteCanvas(id, frame, false);
    if (!img) return;
    const size = spriteSize(id, frame);
    const h = targetH;
    const w = (size.w / size.h) * h;
    const bob = opts.bob === false ? 0
      : Math.sin(t * 2.1 + cx * 0.05) * (opts.bobAmp ?? 0.9);
    const x = Math.round(cx - w / 2 + (opts.dx || 0));
    const y = Math.round(cy - h / 2 + bob + (opts.dy || 0));
    // Ground shadow.
    if (opts.shadow !== false) {
      pctx.fillStyle = 'rgba(0,0,0,0.5)';
      pctx.beginPath();
      pctx.ellipse(cx, cy + h / 2 + 2, w * 0.42, 3, 0, 0, Math.PI * 2);
      pctx.fill();
    }
    pctx.drawImage(img, x, y, Math.round(w), Math.round(h));
    if (opts.flash > 0) {
      const flashImg = spriteCanvas(id, frame, true);
      if (flashImg) {
        pctx.save();
        pctx.globalAlpha = Math.min(0.9, opts.flash);
        pctx.drawImage(flashImg, x, y, Math.round(w), Math.round(h));
        pctx.restore();
      }
    }
    return { x, y, w, h };
  }

  function drawKeeperPixel(t, opts = {}) {
    const cx = (opts.x ?? HERO_X) / 4;
    const feetY = (opts.feetY ?? HERO_FEET_Y) / 4;
    const h = opts.h ?? SPRITE_HEIGHTS.keeper;
    drawSprite('keeper', cx, feetY - h / 2, h, t, { flash: opts.flash || 0 });
    // Staff flame glow (the staff sits right of the cloak).
    const size = spriteSize('keeper');
    const w = (size.w / size.h) * h;
    const flameX = cx + w * 0.47;
    const flameY = feetY - h * 0.94 + Math.sin(t * 2.1 + cx * 0.05) * 0.9;
    pctx.save();
    pctx.globalCompositeOperation = 'lighter';
    const flick = 1 + Math.sin(t * 6.3) * 0.14;
    const glow = pctx.createRadialGradient(flameX, flameY, 1, flameX, flameY, 11 * flick);
    glow.addColorStop(0, 'rgba(255,190,90,0.85)');
    glow.addColorStop(0.4, 'rgba(232,106,44,0.4)');
    glow.addColorStop(1, 'rgba(232,106,44,0)');
    pctx.fillStyle = glow;
    pctx.fillRect(flameX - 12, flameY - 12, 24, 24);
    pctx.fillStyle = '#ffe2ae';
    pctx.fillRect(Math.round(flameX) - 1, Math.round(flameY) - 2, 2, 4);
    pctx.restore();
    return { flameX: flameX * 4, flameY: flameY * 4 };
  }

  function drawEnemyPixel(e, t) {
    const cx = e.x / 4 + (e.kx || 0) / 4 - (e.lunge || 0) * 5;
    const cy = e.y / 4;
    const h = SPRITE_HEIGHTS[e.defId] || 38;
    // Aura behind elite / boss / charging foes.
    if (e.elite || e.boss || e.telegraph) {
      pctx.save();
      pctx.globalCompositeOperation = 'lighter';
      const aura = pctx.createRadialGradient(cx, cy, 4, cx, cy, h * 0.95);
      aura.addColorStop(0, e.telegraph ? 'rgba(229,72,77,0.42)' : 'rgba(232,200,90,0.3)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      pctx.fillStyle = aura;
      pctx.fillRect(cx - h, cy - h, h * 2, h * 2);
      pctx.restore();
    }
    const isSprite = e.defId === 'ember_sprite';
    const frames = (e.defId === 'ember_bat' || e.defId === 'ash_wraith' || isSprite) ? 2 : 1;
    // Affixed variants loom larger, ringed in their affix colour.
    const scaleH = e.variant ? h * 1.22 : h;
    // Ember sprites glow in their element's colour, so the aura they
    // were born carrying reads before the badge is even parsed.
    if (isSprite) {
      const glowRgb = { burn: '232,106,44', wet: '61,138,176', shock: '232,200,90' }[e.spriteAura || 'burn'];
      pctx.save();
      pctx.globalCompositeOperation = 'lighter';
      const glow = pctx.createRadialGradient(cx, cy - 4, 2, cx, cy - 4, h * 0.85);
      glow.addColorStop(0, `rgba(${glowRgb},0.5)`);
      glow.addColorStop(1, 'rgba(0,0,0,0)');
      pctx.fillStyle = glow;
      pctx.fillRect(cx - h, cy - h - 4, h * 2, h * 2);
      pctx.restore();
    }
    if (e.variant) {
      pctx.save();
      pctx.strokeStyle = e.variant === 'shielded' ? 'rgba(127,196,224,0.9)' : 'rgba(229,72,77,0.9)';
      pctx.lineWidth = 1.6;
      pctx.beginPath();
      pctx.ellipse(cx, cy + scaleH / 2 + 2, scaleH * 0.52, 4, 0, 0, Math.PI * 2);
      pctx.stroke();
      pctx.restore();
    }
    drawSprite(
      isSprite ? `ember_sprite_${e.spriteAura || 'burn'}` : e.defId,
      cx, cy, scaleH, t,
      {
        flash: e.flash || 0, frames,
        fps: e.defId === 'ember_bat' ? 7 : isSprite ? 6 : 2.4,
        // Sprites hover: lifted off the ground line, bobbing wider,
        // shadow shrunk to a smudge beneath them.
        ...(isSprite ? { dy: -5, bobAmp: 1.9, shadow: false } : {}),
      });
    // King scepter orb glow / witch orb.
    if (e.defId === 'ashen_king' || e.defId === 'pyre_witch') {
      const size = spriteSize(e.defId);
      const w = (size.w / size.h) * h;
      const orbX = cx + w * (e.defId === 'ashen_king' ? 0.52 : 0.42);
      const orbY = cy - h * 0.48;
      pctx.save();
      pctx.globalCompositeOperation = 'lighter';
      const glow = pctx.createRadialGradient(orbX, orbY, 1, orbX, orbY, 9);
      glow.addColorStop(0, e.defId === 'ashen_king' ? 'rgba(255,190,90,0.9)' : 'rgba(143,227,216,0.85)');
      glow.addColorStop(1, 'rgba(232,106,44,0)');
      pctx.fillStyle = glow;
      pctx.fillRect(orbX - 9, orbY - 9, 18, 18);
      pctx.restore();
    }
  }

  // ---- crisp UI pieces -------------------------------------------------------

  function button(x, y, w, h, label, action, data, opts = {}) {
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, opts.disabled ? '#3a2f26' : (opts.hover ? '#6b4626' : '#4a3220'));
    grad.addColorStop(1, opts.disabled ? '#2a211a' : '#33220f');
    ctx.fillStyle = grad;
    rr(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.strokeStyle = opts.accent || PALETTE.panelEdge;
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 9);
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 18,
      opts.disabled ? PALETTE.inkFaint : PALETTE.ink, 'center', 'bold');
    zones.push({ x, y, w, h, action, data });
    return { x, y, w, h };
  }

  function drawTopBar(game) {
    const run = game.run;
    const grad = ctx.createLinearGradient(0, 0, 0, 60);
    grad.addColorStop(0, 'rgba(16,10,7,0.94)');
    grad.addColorStop(1, 'rgba(16,10,7,0.78)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 60);
    ctx.fillStyle = 'rgba(232,106,44,0.5)';
    ctx.fillRect(0, 59, W, 1.5);
    text(ctx, '❤', 22, 31, 22, PALETTE.hp);
    bar(ctx, 46, 18, 182, 24, run.hp / run.maxHp, PALETTE.hp, PALETTE.hpBg);
    displayText(ctx, `${run.hp} / ${run.maxHp}`, 137, 31, 16, PALETTE.ink);
    const sigilGlyphs = (run.sigils || []).slice(0, 4)
      .map((id) => sigilDef(id).glyph).join('');
    const lvW = pill(ctx, 240, 13,
      `✦ Lv.${keeperLevel(run)}${sigilGlyphs ? ` ${sigilGlyphs}` : ''}`,
      { size: 14.5, color: PALETTE.gold, edge: PALETTE.gold });
    // Floor/Rooms gets the measured slot between the Lv pill and the
    // RELICS label; shrink its font rather than ever overlap either.
    const relicsLabel = `RELICS ${run.relics.length}/${RELIC_LIST.length}`;
    ctx.font = 'bold 13px Georgia, serif';
    const relicsLabelW = ctx.measureText(relicsLabel).width;
    const floorLabel = `Floor ${run.act} • Rooms ${run.stats.roomsCleared}/${TOTAL_ROOMS}`;
    const floorX = 240 + lvW + 12;
    const floorSlot = 648 - relicsLabelW - 12 - floorX;
    let floorSize = 15;
    ctx.font = `bold ${floorSize}px Georgia, serif`;
    const floorW = ctx.measureText(floorLabel).width;
    if (floorW > floorSlot) floorSize = Math.max(11, floorSize * floorSlot / floorW);
    text(ctx, floorLabel, floorX, 31, floorSize, PALETTE.inkDim, 'left', 'bold');
    text(ctx, relicsLabel, 648, 31, 13, PALETTE.gold, 'right', 'bold');
    // Relic icons share the strip up to the Deck pill; spacing shrinks
    // as the collection grows so icons never run under it.
    const iconStep = Math.min(44, 276 / Math.max(1, run.relics.length));
    const iconBox = Math.min(38, iconStep - 6);
    let rx = 660;
    for (const id of run.relics) {
      const relic = relicDef(id);
      ctx.fillStyle = '#2a2019';
      rr(ctx, rx, 31 - iconBox / 2, iconBox, iconBox, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.6;
      rr(ctx, rx, 31 - iconBox / 2, iconBox, iconBox, 8);
      ctx.stroke();
      text(ctx, relic.glyph, rx + iconBox / 2, 31, Math.min(20, iconBox * 0.55), PALETTE.ink, 'center');
      rx += iconStep;
    }
    pill(ctx, 946, 13, `🂡 Deck ${run.deck.length} cards`, { size: 14, color: PALETTE.ink });
    button(1120, 11, 140, 38, isMuted() ? '🔇 Muted' : '🔊 Sound', 'mute', null, { size: 14 });
  }

  /**
   * Each family's art-window backdrop is a different code-drawn silhouette,
   * so the five families read apart at a glance, not just by colour:
   * Ember a volcano, Gale wind swirls, Stone a blocky mesa-fortress,
   * Tide layered waves, Volt a storm cloud with rain and lightning.
   * Drawn clipped inside the art window, behind the pixel icon.
   */
  function drawFamilyBackdrop(ax, ay, aw, ah, family, s) {
    const fam = FAMILY[family];
    const base = ay + ah;
    ctx.save();
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = fam.color;
    text(ctx, FAMILY_GLYPH[family], ax + aw * 0.8, ay + ah * 0.42, 54 * s, fam.bright, 'center');
    ctx.restore();
    ctx.fillStyle = 'rgba(10,6,4,0.78)';
    ctx.strokeStyle = 'rgba(10,6,4,0.78)';
    if (family === 'ember') {
      // Volcano cone with a crater notch and lava seams.
      ctx.beginPath();
      ctx.moveTo(ax, base);
      ctx.lineTo(ax + aw * 0.38, ay + ah * 0.3);
      ctx.lineTo(ax + aw * 0.46, ay + ah * 0.38);
      ctx.lineTo(ax + aw * 0.56, ay + ah * 0.38);
      ctx.lineTo(ax + aw * 0.64, ay + ah * 0.3);
      ctx.lineTo(ax + aw, base);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = fam.bright;
      ctx.lineWidth = 2.4 * s;
      ctx.beginPath();
      ctx.moveTo(ax + aw * 0.51, ay + ah * 0.4);
      ctx.lineTo(ax + aw * 0.45, ay + ah * 0.62);
      ctx.lineTo(ax + aw * 0.54, ay + ah * 0.82);
      ctx.moveTo(ax + aw * 0.51, ay + ah * 0.4);
      ctx.lineTo(ax + aw * 0.62, ay + ah * 0.66);
      ctx.stroke();
    } else if (family === 'gale') {
      // Wind swirls: sweeping arcs with curled ends over low dunes.
      ctx.lineWidth = 3.4 * s;
      ctx.strokeStyle = fam.bright;
      for (let i = 0; i < 3; i += 1) {
        const yy = ay + ah * (0.3 + i * 0.2);
        ctx.beginPath();
        ctx.moveTo(ax + aw * 0.06, yy);
        ctx.quadraticCurveTo(ax + aw * 0.55, yy - ah * 0.16, ax + aw * 0.82, yy);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(ax + aw * 0.86, yy - ah * 0.05, ah * 0.09, Math.PI * 0.9, Math.PI * 2.4);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(10,6,4,0.78)';
      ctx.beginPath();
      ctx.moveTo(ax, base);
      ctx.quadraticCurveTo(ax + aw * 0.3, ay + ah * 0.78, ax + aw * 0.55, base);
      ctx.quadraticCurveTo(ax + aw * 0.8, ay + ah * 0.84, ax + aw, base);
      ctx.closePath();
      ctx.fill();
    } else if (family === 'stone') {
      // Blocky mesa-fortress: stepped towers with battlements.
      const tower = (tx, tw, th) => {
        ctx.fillRect(tx, base - th, tw, th);
        for (let bx = tx; bx < tx + tw; bx += tw / 3) {
          ctx.fillRect(bx, base - th - 5 * s, tw / 5, 5 * s);
        }
      };
      tower(ax + aw * 0.04, aw * 0.3, ah * 0.52);
      tower(ax + aw * 0.38, aw * 0.34, ah * 0.72);
      tower(ax + aw * 0.74, aw * 0.24, ah * 0.44);
      ctx.fillStyle = fam.bright;
      ctx.fillRect(ax + aw * 0.52, ay + ah * 0.42, 4 * s, 6 * s);
      ctx.fillRect(ax + aw * 0.16, ay + ah * 0.58, 4 * s, 6 * s);
    } else if (family === 'tide') {
      // Layered waves: three sine crests, foam dots on the top one.
      for (let layer = 0; layer < 3; layer += 1) {
        const yy = ay + ah * (0.52 + layer * 0.17);
        ctx.fillStyle = layer === 0 ? fam.color : 'rgba(10,6,4,0.78)';
        ctx.globalAlpha = layer === 0 ? 0.55 : 1;
        ctx.beginPath();
        ctx.moveTo(ax, base);
        for (let px = 0; px <= aw; px += 4) {
          ctx.lineTo(ax + px, yy + Math.sin((px / aw) * Math.PI * 3 + layer * 1.4) * ah * 0.07);
        }
        ctx.lineTo(ax + aw, base);
        ctx.closePath();
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.fillStyle = fam.bright;
      for (let i = 0; i < 6; i += 1) {
        ctx.beginPath();
        ctx.arc(ax + aw * (0.1 + i * 0.16), ay + ah * 0.46, 2.2 * s, 0, Math.PI * 2);
        ctx.fill();
      }
    } else if (family === 'volt') {
      // Storm cloud bank with slanted rain and a forked bolt.
      ctx.beginPath();
      ctx.arc(ax + aw * 0.3, ay + ah * 0.34, ah * 0.24, 0, Math.PI * 2);
      ctx.arc(ax + aw * 0.52, ay + ah * 0.28, ah * 0.3, 0, Math.PI * 2);
      ctx.arc(ax + aw * 0.74, ay + ah * 0.36, ah * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillRect(ax + aw * 0.12, ay + ah * 0.34, aw * 0.76, ah * 0.2);
      ctx.strokeStyle = fam.bright;
      ctx.lineWidth = 1.8 * s;
      for (let i = 0; i < 7; i += 1) {
        const rx = ax + aw * (0.14 + i * 0.12);
        ctx.beginPath();
        ctx.moveTo(rx, ay + ah * 0.62);
        ctx.lineTo(rx - aw * 0.04, ay + ah * 0.8);
        ctx.stroke();
      }
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = 3 * s;
      ctx.beginPath();
      ctx.moveTo(ax + aw * 0.56, ay + ah * 0.5);
      ctx.lineTo(ax + aw * 0.46, ay + ah * 0.74);
      ctx.lineTo(ax + aw * 0.55, ay + ah * 0.74);
      ctx.lineTo(ax + aw * 0.44, ay + ah * 0.98);
      ctx.stroke();
    }
  }

  function drawCard(x, y, inst, opts = {}) {
    const card = cardStats(inst);
    const fam = FAMILY[card.family];
    const w = opts.w || CARD_W;
    const h = opts.h || CARD_H;
    const s = w / CARD_W;
    const hovered = opts.hovered;
    const selected = opts.selected;
    const cy = selected ? y - 18 : hovered ? y - 22 : y;
    ctx.save();
    if (opts.dim) ctx.globalAlpha = 0.5;
    if (opts.alpha !== undefined) ctx.globalAlpha = opts.alpha;
    if (selected || hovered) {
      ctx.shadowColor = selected ? 'rgba(232,177,60,0.85)' : 'rgba(255,179,71,0.55)';
      ctx.shadowBlur = 22;
    }
    const grad = ctx.createLinearGradient(x, cy, x, cy + h);
    grad.addColorStop(0, fam.deep);
    grad.addColorStop(0.4, PALETTE.cardBack);
    grad.addColorStop(1, '#191008');
    ctx.fillStyle = grad;
    rr(ctx, x, cy, w, h, 12 * s);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = selected ? PALETTE.energy
      : inst.star ? PALETTE.gold : (hovered ? fam.bright : fam.color);
    ctx.lineWidth = selected || hovered || inst.star ? 3.5 : 2.5;
    rr(ctx, x, cy, w, h, 12 * s);
    ctx.stroke();
    ctx.strokeStyle = inst.upgraded ? 'rgba(232,200,90,0.75)' : 'rgba(242,231,213,0.16)';
    ctx.lineWidth = 1.2;
    rr(ctx, x + 5 * s, cy + 5 * s, w - 10 * s, h - 10 * s, 9 * s);
    ctx.stroke();
    // Name auto-shrinks to fit between the cost orb and the upgrade star,
    // so long names (Thunderclap, Bramble Wall) never slide under either.
    const nameAvail = w - 64 * s;
    let nameSize = 16.5 * s;
    ctx.font = `bold ${nameSize}px Georgia, 'Times New Roman', serif`;
    const nameW = ctx.measureText(card.name).width;
    if (nameW > nameAvail) nameSize *= nameAvail / nameW;
    text(ctx, card.name, x + w / 2 + 8 * s, cy + 24 * s, nameSize, PALETTE.ink, 'center', 'bold');
    text(ctx, `${fam.label} • ${card.type}`, x + w / 2 + 8 * s, cy + 43 * s, 11.5 * s, fam.bright, 'center', 'bold');
    // Art window: family sky, ridge silhouette, pixel icon large.
    const ax = x + 11 * s;
    const ay = cy + 54 * s;
    const aw = w - 22 * s;
    const ah = 62 * s;
    const art = ctx.createLinearGradient(ax, ay, ax, ay + ah);
    art.addColorStop(0, fam.deep);
    art.addColorStop(0.65, '#241610');
    art.addColorStop(1, '#120b06');
    ctx.fillStyle = art;
    rr(ctx, ax, ay, aw, ah, 7 * s);
    ctx.fill();
    ctx.save();
    rr(ctx, ax, ay, aw, ah, 7 * s);
    ctx.clip();
    const glow = ctx.createRadialGradient(x + w / 2, ay + ah * 0.55, 4, x + w / 2, ay + ah * 0.55, aw * 0.55);
    glow.addColorStop(0, fam.color + 'aa');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(ax, ay, aw, ah);
    drawFamilyBackdrop(ax, ay, aw, ah, card.family, s);
    const icon = iconCanvas(CARD_ICON[card.id] || 'flame');
    if (icon) {
      const iconSize = 52 * s;
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(icon, x + w / 2 - iconSize / 2, ay + ah / 2 - iconSize / 2, iconSize, iconSize);
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(242,231,213,0.25)';
    ctx.lineWidth = 1;
    rr(ctx, ax, ay, aw, ah, 7 * s);
    ctx.stroke();
    ctx.fillStyle = 'rgba(12,8,5,0.55)';
    rr(ctx, x + 9 * s, cy + 122 * s, w - 18 * s, h - 132 * s, 7 * s);
    ctx.fill();
    wrapText(ctx, opts.textOverride || card.text, x + 15 * s, cy + 138 * s, w - 30 * s,
      13 * s, opts.textOverride ? PALETTE.emberBright : PALETTE.ink, 16.5 * s);
    // Cost orb.
    ctx.save();
    ctx.shadowColor = 'rgba(232,177,60,0.8)';
    ctx.shadowBlur = 12;
    ctx.fillStyle = PALETTE.energy;
    ctx.beginPath();
    ctx.arc(x + 21 * s, cy + 21 * s, 16 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#7a5a10';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(x + 21 * s, cy + 21 * s, 16 * s, 0, Math.PI * 2);
    ctx.stroke();
    text(ctx, String(card.cost), x + 21 * s, cy + 22 * s, 18 * s, '#241a08', 'center', 'bold');
    if (inst.upgraded) {
      // Upgrade star in its own badge, clear of the name line.
      ctx.fillStyle = 'rgba(20,13,9,0.9)';
      ctx.beginPath();
      ctx.arc(x + w - 17 * s, cy + 21 * s, 11 * s, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.4 * s;
      ctx.beginPath();
      ctx.arc(x + w - 17 * s, cy + 21 * s, 11 * s, 0, Math.PI * 2);
      ctx.stroke();
      text(ctx, '★', x + w - 17 * s, cy + 22 * s, 14 * s, PALETTE.gold, 'center');
    }
    // Rarity gem on the bottom border: gold for archetype payoffs,
    // pale blue for powers and heavy cards, grey for the commons.
    const gem = PAYOFF_IDS.includes(card.id) ? PALETTE.gold
      : (card.type === 'power' || card.cost >= 2) ? '#9fc6e8' : '#8d7a64';
    const gx = x + w / 2;
    const gy = cy + h - 1 * s;
    ctx.fillStyle = gem;
    ctx.beginPath();
    ctx.moveTo(gx, gy - 7 * s);
    ctx.lineTo(gx + 6 * s, gy);
    ctx.lineTo(gx, gy + 7 * s);
    ctx.lineTo(gx - 6 * s, gy);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(12,7,4,0.9)';
    ctx.lineWidth = 1.4 * s;
    ctx.stroke();
    ctx.restore();
    return { x, y: cy, w, h };
  }

  function drawEnemyUI(e, hovered, t, foeCount = 3) {
    const r = ENEMY_R * (e.boss ? 1.32 : e.elite ? 1.16 : 1);
    const intent = intentLabel(e);
    const ix = e.x;
    const iy = e.y - r - 58;
    ctx.save();
    if (intent.kind === 'big') {
      ctx.shadowColor = 'rgba(229,72,77,0.8)';
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = intent.kind === 'big' ? '#6e1d1d' : 'rgba(24,16,11,0.92)';
    rr(ctx, ix - 54, iy - 23, 108, 46, 11);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = intent.kind === 'big' ? PALETTE.danger : PALETTE.panelEdge;
    ctx.lineWidth = intent.kind === 'big' ? 3 : 2;
    rr(ctx, ix - 54, iy - 23, 108, 46, 11);
    ctx.stroke();
    text(ctx, `${intent.icon} ${intent.text}`, ix, iy + 1, 23,
      intent.kind === 'big' ? '#ffd2d2' : PALETTE.ink, 'center', 'bold');
    if (intent.kind === 'big') {
      displayText(ctx, intent.telegraphed ? '⚠ INCOMING!' : '⚠ CHARGING', ix, iy + 38, 15, PALETTE.danger);
    }
    if (hovered) {
      ctx.strokeStyle = PALETTE.energy;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.arc(e.x, e.y, r * 1.12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    const nameY = e.y + r + 26;
    // Name plate shrinks to fit a five-foe field (175px spacing) so
    // neighbouring plates never collide.
    const nameLabel = e.name + (e.elite ? ' (Elite)' : '');
    let nameSize = 17;
    ctx.font = `bold ${nameSize}px Georgia, serif`;
    let nameW = ctx.measureText(nameLabel).width + 30;
    if (nameW > 170) {
      nameSize = Math.max(12.5, nameSize * 140 / (nameW - 30));
      ctx.font = `bold ${nameSize}px Georgia, serif`;
      nameW = ctx.measureText(nameLabel).width + 30;
    }
    ctx.fillStyle = 'rgba(16,10,7,0.82)';
    rr(ctx, e.x - nameW / 2, nameY - 14, nameW, 28, 14);
    ctx.fill();
    ctx.strokeStyle = e.elite || e.boss ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    rr(ctx, e.x - nameW / 2, nameY - 14, nameW, 28, 14);
    ctx.stroke();
    text(ctx, nameLabel, e.x, nameY + 1, nameSize, PALETTE.ink, 'center', 'bold');
    bar(ctx, e.x - 72, nameY + 20, 144, 17, e.hp / e.maxHp, PALETTE.hp, PALETTE.hpBg);
    displayText(ctx, `${e.hp}/${e.maxHp}`, e.x, nameY + 29, 12.5, PALETTE.ink);
    const bits = [];
    if (e.block > 0) bits.push(`🛡 ${e.block}`);
    if (e.vuln > 0) bits.push(`💔 ${e.vuln}`);
    if (e.strength > 0) bits.push(`▲ ${e.strength}`);
    if (e.thorns > 0) bits.push(`🌵 ${e.thorns}`);
    if (bits.length > 0) {
      const label = bits.join('   ');
      ctx.font = 'bold 14px Georgia, serif';
      const bw = ctx.measureText(label).width + 26;
      pill(ctx, e.x - bw / 2, nameY + 44, label, { size: 14, color: PALETTE.inkDim });
    }
    // Elemental aura badges: Burn / Wet / Shock stacks, side by side.
    const auras = ['burn', 'wet', 'shock'].filter((a) => e[a] > 0);
    if (auras.length > 0) {
      const by = nameY + (bits.length > 0 ? 86 : 62);
      // Badge width follows the label, so SHOCK 12 never spills its pill;
      // the whole row shrinks to fit the foe spacing (175px at five
      // foes, 195px at four) and clamps inside the 1280 frame.
      const spacing = foeCount >= 5 ? 175 : foeCount === 4 ? 195 : 320;
      const maxTotal = Math.min(320, spacing - 8);
      let badgeSize = 16;
      ctx.font = `bold ${badgeSize}px Georgia, 'Times New Roman', serif`;
      let widths = auras.map((aura) => Math.max(96,
        ctx.measureText(`${AURAS[aura].glyph} ${AURAS[aura].label} ${e[aura]}`).width + 30));
      let gap = 8;
      let totalW = widths.reduce((sum, w) => sum + w, 0) + (auras.length - 1) * gap;
      if (totalW > maxTotal) {
        const k = maxTotal / totalW;
        badgeSize = Math.max(10.5, badgeSize * k);
        widths = widths.map((w) => w * k);
        gap *= k;
        totalW = maxTotal;
      }
      let bx = Math.max(4, Math.min(1280 - totalW - 4, e.x - totalW / 2));
      auras.forEach((aura, i) => {
        const def = AURAS[aura];
        const badgeW = widths[i];
        ctx.save();
        ctx.shadowColor = def.edge;
        ctx.shadowBlur = 13;
        ctx.fillStyle = def.bg;
        rr(ctx, bx, by - 18, badgeW, 36, 11);
        ctx.fill();
        ctx.restore();
        ctx.strokeStyle = def.edge;
        ctx.lineWidth = 2.2;
        rr(ctx, bx, by - 18, badgeW, 36, 11);
        ctx.stroke();
        text(ctx, `${def.glyph} ${def.label} ${e[aura]}`, bx + badgeW / 2, by + 1, badgeSize, def.color, 'center', 'bold');
        bx += badgeW + gap;
      });
    }
  }

  function drawPlayerStatus(game) {
    const combat = game.combat;
    const bits = [];
    if (combat) {
      if (combat.block > 0) bits.push(`🛡 Block ${combat.block}`);
      if (combat.thorns > 0) bits.push(`🌵 Thorns ${combat.thorns}`);
      if (combat.strength > 0) bits.push(`▲ Str ${combat.strength}`);
      if (combat.vuln > 0) bits.push('💔 Vulnerable');
      const powers = Object.keys(combat.powers);
      if (powers.length > 0) {
        bits.push(`✦ ${powers.map((p) => POWERS[p].name).join(' · ')}`);
      }
    }
    if (bits.length > 0) {
      const joined = bits.join('   ');
      ctx.font = 'bold 14px Georgia, serif';
      const bw = ctx.measureText(joined).width + 28;
      pill(ctx, HERO_X - bw / 2, HERO_FEET_Y - 268, joined,
        { size: 14, color: PALETTE.ink, edge: PALETTE.ember });
    }
  }

  function drawPile(x, y, count, label, action) {
    for (const off of [5, 0]) {
      ctx.fillStyle = off ? '#1d140d' : '#2e2015';
      rr(ctx, x + off, y - off, 66, 92, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      ctx.lineWidth = 2;
      rr(ctx, x + off, y - off, 66, 92, 8);
      ctx.stroke();
    }
    text(ctx, '🔥', x + 33, y + 26, 24, PALETTE.ember, 'center');
    displayText(ctx, String(count), x + 33, y + 56, 23, PALETTE.ink);
    text(ctx, label, x + 33, y + 78, 10.5, PALETTE.inkDim, 'center', 'bold');
    zones.push({ x, y: y - 5, w: 71, h: 97, action, data: null });
  }

  // Card-fly ghosts: a played card arcs from its hand slot to its target.
  const cardFlights = [];
  let lastHandRects = [];

  function cardPlayed(inst, handIndex, target) {
    const from = lastHandRects[handIndex] || { x: 560, y: HAND_Y, w: CARD_W, h: CARD_H };
    cardFlights.push({
      inst,
      fromX: from.x, fromY: from.y,
      toX: target ? target.x - 40 : HERO_X - 40,
      toY: target ? target.y - 60 : HERO_Y - 80,
      t: 0, dur: 0.34,
    });
  }

  function drawCombat(game, t) {
    const combat = game.combat;
    function detonatePreviewFor(card) {
      const alive = aliveEnemies(combat);
      if (alive.length === 0) return null;
      let target = null;
      if (game.hoverZone && game.hoverZone.action === 'enemy') {
        const hovered = combat.enemies[game.hoverZone.data];
        if (hovered && hovered.alive) target = hovered;
      }
      if (!target) target = alive.reduce((best, e) => (e.burn > best.burn ? e : best), alive[0]);
      return detonatePreview(combat, card, target);
    }
    drawTopBar(game);
    const banner = combat.tier === 'boss' ? '👑 BOSS — The Ashen King'
      : combat.tier === 'trial' ? '⚜ TRIAL — sigil at stake'
        : combat.tier === 'elite' ? '💀 ELITE BATTLE' : '⚔ BATTLE';
    const reactionCount = game.run.stats.reactions || 0;
    const chainShown = (combat.chain || 0) >= 2;
    // Chain segment already implies reactions; showing both overflowed
    // the banner under the first foe's intent bubble.
    const bannerLabel = `${banner} • Turn ${combat.turn}`
      + (chainShown ? ` • 🔥 CHAIN x${combat.chain} (+${Math.round((chainBonus(combat) - 1) * 100)}% reactions)` : '')
      + (!chainShown && reactionCount > 0 ? ` • ⚡ Reactions ×${reactionCount}` : '');
    // Cap the banner before the leftmost foe's intent bubble (108 wide,
    // centered on the foe): bubble left edge is x=506 in a 3-foe pack
    // but x=446 with 4 foes, so derive the cap from the actual layout.
    const alive = aliveEnemies(combat);
    const bubbleLeft = alive.length > 0 ? Math.min(...alive.map((e) => e.x)) - 54 : 506;
    const capW = Math.min(480, bubbleLeft - 8 - 18);
    let bannerSize = 17;
    ctx.font = `bold ${bannerSize}px Georgia, serif`;
    const bannerW = ctx.measureText(bannerLabel).width + 26;
    if (bannerW > capW) bannerSize = Math.max(11, bannerSize * (capW - 26) / (bannerW - 26));
    pill(ctx, 18, 72, bannerLabel,
      { size: bannerSize, color: combat.tier === 'boss' ? PALETTE.gold : PALETTE.ink, edge: PALETTE.ember });
    const logs = combat.log.slice(-3);
    if (logs.length > 0) {
      ctx.fillStyle = 'rgba(14,9,6,0.66)';
      rr(ctx, 18, 116, 330, 22 + logs.length * 19, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(74,54,38,0.8)';
      ctx.lineWidth = 1.2;
      rr(ctx, 18, 116, 330, 22 + logs.length * 19, 9);
      ctx.stroke();
      logs.forEach((line, i) => {
        // Shrink long lines into the log box so text never spills under
        // the CHAIN popup or foe floats.
        let size = 13;
        ctx.font = `${size}px Georgia, 'Times New Roman', serif`;
        const w = ctx.measureText(line).width;
        if (w > 306) size = Math.max(9.5, size * 306 / w);
        text(ctx, line, 30, 134 + i * 19, size, PALETTE.inkDim, 'left');
      });
    }
    for (const e of combat.enemies) {
      if (!e.alive) continue;
      const hovered = game.hoverZone && game.hoverZone.action === 'enemy'
        && game.hoverZone.data === combat.enemies.indexOf(e);
      drawEnemyUI(e, hovered, t, aliveEnemies(combat).length);
      const r = ENEMY_R * (e.boss ? 1.32 : e.elite ? 1.16 : 1);
      // Zone width caps at the five-foe spacing so clicks never land
      // on a neighbour (zoneAt takes the last zone pushed).
      const zoneW = Math.min((r + 14) * 2, 172);
      zones.push({
        x: e.x - zoneW / 2, y: e.y - r - 84, w: zoneW, h: r * 2 + 190,
        action: 'enemy', data: combat.enemies.indexOf(e),
      });
    }
    drawPlayerStatus(game);
    // Energy orb.
    ctx.save();
    ctx.shadowColor = 'rgba(232,177,60,0.75)';
    ctx.shadowBlur = 20;
    const orb = ctx.createRadialGradient(92, 606, 6, 92, 618, 46);
    orb.addColorStop(0, '#6b4a1e');
    orb.addColorStop(1, '#2e1f0e');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(92, 618, 44, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = PALETTE.energy;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.arc(92, 618, 44, 0, Math.PI * 2);
    ctx.stroke();
    displayText(ctx, `${combat.energy}`, 92, 604, 32, PALETTE.energy);
    text(ctx, `/${combat.energyMax} ENERGY`, 92, 632, 10.5, PALETTE.ink, 'center', 'bold');
    drawPile(24, 482, combat.piles.draw.length, 'DRAW', 'pile-draw');
    drawPile(1190, 482, combat.piles.discard.length, 'DISCARD', 'pile-discard');
    fitPill(ctx, 1216, 584, `Exhaust ${combat.piles.exhaust.length}`,
      { size: 12.5, color: PALETTE.inkDim, maxW: 118 });
    button(1082, 632, 174, 52, 'End Turn  [E]', 'end-turn', null,
      { disabled: !!combat.result, accent: PALETTE.ember, size: 19 });
    // Hand.
    const hand = combat.piles.hand;
    const spacing = hand.length > 1
      ? Math.min(HAND_SPACING, (1120 - CARD_W) / (hand.length - 1))
      : HAND_SPACING;
    const totalW = hand.length * spacing - (spacing - CARD_W);
    const startX = 652 - totalW / 2;
    let selectedRect = null;
    lastHandRects = [];
    hand.forEach((inst, i) => {
      const x = startX + i * spacing;
      const hovered = game.hoverZone && game.hoverZone.action === 'play-card' && game.hoverZone.data === i;
      const selected = combat.selected === i;
      const stats = cardStats(inst);
      let textOverride = null;
      if (selected && stats.dmgPerBurn) {
        const preview = detonatePreviewFor(stats);
        if (preview) {
          textOverride = `Detonate ${preview.burn} Burn → ${preview.dmg} damage. Clears Burn.${preview.stagger ? ' Staggers!' : ''}`;
        }
      }
      const rect = drawCard(x, HAND_Y, inst, {
        hovered, selected, dim: stats.cost > combat.energy && !selected, textOverride,
      });
      lastHandRects[i] = rect;
      if (selected) selectedRect = rect;
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: 'play-card', data: i });
      text(ctx, `[${i + 1}]`, x + CARD_W / 2, HAND_Y + CARD_H + 13, 11, PALETTE.inkFaint, 'center');
    });
    // Targeting arc.
    if (selectedRect && hand[combat.selected]) {
      const sel = cardStats(hand[combat.selected]);
      const preview = sel.dmgPerBurn ? detonatePreviewFor(sel) : null;
      const target = preview ? preview.target : aliveEnemies(combat)[0];
      if (target) {
        const fromX = selectedRect.x + selectedRect.w / 2;
        const fromY = selectedRect.y;
        ctx.save();
        ctx.strokeStyle = 'rgba(255,179,71,0.9)';
        ctx.lineWidth = 3;
        ctx.setLineDash([8, 7]);
        ctx.lineDashOffset = -t * 26;
        ctx.beginPath();
        ctx.moveTo(fromX, fromY);
        ctx.quadraticCurveTo((fromX + target.x) / 2, Math.min(fromY, target.y) - 130, target.x, target.y - 30);
        ctx.stroke();
        ctx.setLineDash([]);
        const pulse = 1 + Math.sin(t * 5) * 0.05;
        ctx.strokeStyle = PALETTE.danger;
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(target.x, target.y, ENEMY_R * 1.18 * pulse, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }
    }
    // Hint bar.
    let hint = 'Click a card to play it  •  Number keys play cards  •  E ends your turn';
    let hintColor = PALETTE.inkDim;
    if (combat.selected >= 0 && hand[combat.selected]) {
      const sel = cardStats(hand[combat.selected]);
      const alive = aliveEnemies(combat);
      let hintTarget = alive[0] || null;
      if (game.hoverZone && game.hoverZone.action === 'enemy') {
        const hovered = combat.enemies[game.hoverZone.data];
        if (hovered && hovered.alive) hintTarget = hovered;
      }
      const reaction = reactionPreview(game.run, combat, sel, hintTarget);
      if (reaction) {
        hint = reaction.text;
        hintColor = PALETTE.emberBright;
      } else if (sel.dmgPerBurn) {
        const preview = detonatePreviewFor(sel);
        if (preview) {
          hint = `💥 Burnout will detonate ${preview.target.name}: ${preview.burn} Burn → ${preview.dmg} damage, clears Burn${preview.stagger ? ' — and STAGGERS its charging attack!' : ''}. Click an enemy to detonate.`;
          hintColor = PALETTE.emberBright;
        }
      } else {
        hint = 'Choose a target — click an enemy, or click the card again to play it on yourself.';
        hintColor = PALETTE.energy;
      }
    }
    ctx.font = 'bold 14.5px Georgia, serif';
    const hintW = Math.min(1120, ctx.measureText(hint).width + 36);
    pill(ctx, 652 - hintW / 2, 448, hint, { size: 14.5, color: hintColor, edge: PALETTE.ember });
    drawFloats(combat);
    drawCardFlights();
  }

  function drawFloats(combat) {
    for (const f of combat.floats) {
      const age = 1 - f.life;
      const pop = 1 + (f.pop ?? 0.4) * Math.max(0, 1 - age * 5);
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life * 2.2));
      displayText(ctx, f.text, f.x, f.y - age * (f.rise ?? 46),
        ((f.size || 20) + 5) * pop, f.color);
      ctx.globalAlpha = 1;
    }
  }

  function drawCardFlights() {
    for (const flight of cardFlights) {
      const k = Math.min(1, flight.t / flight.dur);
      const ease = 1 - (1 - k) * (1 - k);
      const x = flight.fromX + (flight.toX - flight.fromX) * ease;
      const y = flight.fromY + (flight.toY - flight.fromY) * ease - Math.sin(k * Math.PI) * 70;
      const scale = 1 - k * 0.45;
      drawCard(x, y, flight.inst, {
        w: CARD_W * scale, h: CARD_H * scale, alpha: 1 - k * 0.35,
      });
    }
  }

  function drawMap(game, t) {
    const run = game.run;
    drawTopBar(game);
    const floorName = run.act === 1 ? 'FLOOR 1 — THE ASH-WASTE' : 'FLOOR 2 — THE KING\'S PYRE';
    displayText(ctx, `${floorName} — choose your next room`, 640, 94, 27, PALETTE.ink);
    text(ctx, run.act === 1
      ? 'Click a glowing room to travel. The elite at the road\'s end guards the way down.'
      : 'Click a glowing room to travel. Elites and trials grant Ember Sigils; the road ends at the Ashen King.',
    640, 124, 15, PALETTE.inkDim, 'center');
    const map = run.map;
    const avail = availableNodes(map).map((n) => n.id);
    const panelGrad = ctx.createLinearGradient(0, 140, 0, 602);
    panelGrad.addColorStop(0, 'rgba(38,24,15,0.88)');
    panelGrad.addColorStop(0.55, 'rgba(24,15,10,0.88)');
    panelGrad.addColorStop(1, 'rgba(14,9,6,0.92)');
    ctx.fillStyle = panelGrad;
    rr(ctx, 64, 140, 1152, 462, 18);
    ctx.fill();
    ctx.save();
    rr(ctx, 64, 140, 1152, 462, 18);
    ctx.clip();
    const sun = ctx.createRadialGradient(1105, 353, 20, 1105, 353, 340);
    sun.addColorStop(0, 'rgba(232,106,44,0.30)');
    sun.addColorStop(1, 'rgba(232,106,44,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(64, 140, 1152, 462);
    ctx.fillStyle = 'rgba(10,6,4,0.55)';
    const towers = [[90, 70], [210, 110], [350, 64], [500, 96], [660, 72], [820, 118], [980, 80], [1120, 104]];
    for (const [tx, th] of towers) {
      ctx.fillRect(tx, 602 - th, 54, th);
      ctx.beginPath();
      ctx.moveTo(tx - 6, 602 - th);
      ctx.lineTo(tx + 27, 602 - th - 26);
      ctx.lineTo(tx + 60, 602 - th);
      ctx.closePath();
      ctx.fill();
    }
    for (let i = 0; i < 260; i += 1) {
      const ax = 80 + ((i * 173) % 1120);
      const ay = 156 + ((i * 97) % 430);
      ctx.fillStyle = i % 5 === 0 ? 'rgba(255,179,71,0.35)' : 'rgba(201,180,154,0.16)';
      ctx.beginPath();
      ctx.arc(ax, ay, i % 5 === 0 ? 2.2 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(201,180,154,0.10)';
    ctx.lineWidth = 1.5;
    for (const col of map.columns) {
      ctx.beginPath();
      ctx.moveTo(col[0].x, 158);
      ctx.lineTo(col[0].x, 584);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = 'rgba(122,90,58,0.8)';
    ctx.lineWidth = 2;
    rr(ctx, 64, 140, 1152, 462, 18);
    ctx.stroke();
    for (const col of map.columns) {
      for (const node of col) {
        for (const linkId of node.links) {
          const target = map.columns.flat().find((n) => n.id === linkId);
          if (!target) continue;
          const travelled = node.cleared && (target.cleared || map.currentId === target.id);
          const toAvail = map.currentId === node.id && avail.includes(target.id);
          const toBoss = target.type === 'boss';
          // Roads stay readable against the panel: travelled solid and
          // bright, next steps glowing, future roads a clear tan dash —
          // the final approach to the Boss is gold with an arrowhead, so
          // the road's end never looks disconnected.
          ctx.strokeStyle = toAvail ? 'rgba(255,179,71,0.5)'
            : travelled ? 'rgba(255,179,71,0.32)'
              : toBoss ? 'rgba(232,200,90,0.4)' : 'rgba(201,160,100,0.22)';
          ctx.lineWidth = 10;
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.strokeStyle = toAvail ? PALETTE.emberBright
            : travelled ? PALETTE.mapRoadDone
              : toBoss ? PALETTE.gold : '#c9a064';
          ctx.lineWidth = toBoss ? 4.5 : 3.5;
          ctx.setLineDash(travelled || toAvail ? [] : [9, 6]);
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.setLineDash([]);
          if (toBoss) {
            const angle = Math.atan2(target.y - node.y, target.x - node.x);
            const tipX = target.x - Math.cos(angle) * 62;
            const tipY = target.y - Math.sin(angle) * 62;
            ctx.fillStyle = PALETTE.gold;
            ctx.beginPath();
            ctx.moveTo(tipX, tipY);
            ctx.lineTo(tipX - Math.cos(angle - 0.45) * 18, tipY - Math.sin(angle - 0.45) * 18);
            ctx.lineTo(tipX - Math.cos(angle + 0.45) * 18, tipY - Math.sin(angle + 0.45) * 18);
            ctx.closePath();
            ctx.fill();
          }
        }
      }
    }
    for (const col of map.columns) {
      for (const node of col) {
        const isAvail = avail.includes(node.id);
        const isCurrent = map.currentId === node.id;
        const isDone = node.cleared;
        const r = node.type === 'boss' ? 52 : node.type === 'elite' || node.type === 'trial' ? 44 : 40;
        if (isAvail) {
          const pulse = 1 + Math.sin(t * 4.5) * 0.1;
          ctx.strokeStyle = 'rgba(255,179,71,0.75)';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r * 1.28 * pulse, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.save();
        if (isAvail || node.type === 'boss') {
          ctx.shadowColor = node.type === 'boss' ? 'rgba(232,200,90,0.8)' : 'rgba(255,179,71,0.7)';
          ctx.shadowBlur = 18;
        }
        // Visited rooms desaturate to grey-brown; only selectable rooms
        // glow and pulse; the current room is filled and double-ringed.
        const nodeGrad = ctx.createRadialGradient(node.x - r * 0.3, node.y - r * 0.35, 4, node.x, node.y, r);
        nodeGrad.addColorStop(0, isCurrent ? '#8a6428' : isDone ? '#4a4238' : isAvail ? '#7d5327' : '#37291b');
        nodeGrad.addColorStop(1, isCurrent ? '#5c4218' : isDone ? '#2c2620' : isAvail ? '#4a3220' : '#1d140d');
        ctx.fillStyle = nodeGrad;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        if (isCurrent) {
          ctx.strokeStyle = PALETTE.energy;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.strokeStyle = isCurrent ? PALETTE.energy
          : node.type === 'boss' ? PALETTE.gold
            : isAvail ? PALETTE.emberBright : PALETTE.panelEdge;
        ctx.lineWidth = isAvail || isCurrent || node.type === 'boss' ? 3.5 : 2;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.stroke();
        if (node.type === 'treasure') {
          ctx.strokeStyle = PALETTE.gold;
          ctx.lineWidth = 2.5;
          ctx.setLineDash([5, 5]);
          ctx.beginPath();
          ctx.arc(node.x, node.y, r + 9, 0, Math.PI * 2);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        text(ctx, NODE_GLYPHS[node.type], node.x, node.y + 1, node.type === 'boss' ? 44 : 34,
          isDone && !isCurrent ? PALETTE.inkFaint : PALETTE.ink, 'center');
        if (isDone && !isCurrent) {
          // Big check badge on visited rooms.
          const cx = node.x + r * 0.74;
          const cy = node.y - r * 0.74;
          ctx.fillStyle = '#2e4a2e';
          ctx.beginPath();
          ctx.arc(cx, cy, 13, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = PALETTE.good;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, 13, 0, Math.PI * 2);
          ctx.stroke();
          text(ctx, '✓', cx, cy + 1, 17, PALETTE.good, 'center', 'bold');
        }
        if (isCurrent) {
          // Keeper's flag planted on the current room, inside its ring so
          // it never collides with the YOU ARE HERE label above.
          const poleX = node.x + r * 0.52;
          const poleTop = node.y - r * 0.78;
          ctx.strokeStyle = PALETTE.ink;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(poleX, node.y + r * 0.1);
          ctx.lineTo(poleX, poleTop);
          ctx.stroke();
          ctx.fillStyle = PALETTE.ember;
          ctx.beginPath();
          ctx.moveTo(poleX, poleTop);
          ctx.lineTo(poleX + 24, poleTop + 7);
          ctx.lineTo(poleX, poleTop + 14);
          ctx.closePath();
          ctx.fill();
        }
        const gate = run.act === 1 && node.col === map.columns.length - 1;
        const label = NODE_LABELS[node.type]
          + (node.type === 'boss' ? ' — Ashen King' : gate ? ' — way down'
            : node.type === 'treasure' ? ' — relic' : node.type === 'elite' ? ' — relic+sigil'
              : node.type === 'trial' ? ' — sigil' : '');
        ctx.font = 'bold 13.5px Georgia, serif';
        const lw = ctx.measureText(label).width + 22;
        pill(ctx, node.x - lw / 2, node.y + r + 8, label,
          { size: 13.5, color: isAvail ? PALETTE.ink : PALETTE.inkFaint, edge: node.type === 'treasure' ? PALETTE.gold : isAvail ? PALETTE.ember : PALETTE.panelEdge });
        if (isCurrent) displayText(ctx, '▼ YOU ARE HERE', node.x, node.y - r - 18, 14, PALETTE.energy);
        if (isAvail) zones.push({ x: node.x - r, y: node.y - r, w: r * 2, h: r * 2, action: 'map-node', data: node.id });
      }
    }
    const relicNames = run.relics.map((id) => relicDef(id).name).join(', ') || 'none yet';
    const sigilNames = (run.sigils || []).map((id) => `${sigilDef(id).glyph} ${sigilDef(id).name}`).join(', ') || 'none yet';
    const summary = `✦ Lv.${keeperLevel(run)}  •  Sigils: ${sigilNames}  •  Deck ${run.deck.length}  •  Relics: ${relicNames}  •  HP ${run.hp}/${run.maxHp}`;
    fitPill(ctx, 640, 612, summary, { size: 15, color: PALETTE.gold, edge: PALETTE.gold, maxW: 1180 });
    const legend = '⚔ Battle    💀 Elite (relic+sigil)    ⚜ Trial (sigil)    🔥 Rest    💎 Treasure    ? Event    👑 Boss';
    fitPill(ctx, 640, 654, legend, { size: 15, color: PALETTE.inkDim, maxW: 1180 });
  }

  function drawTitle(game, t) {
    displayText(ctx, 'EMBERFALL', 640, 150, 88, PALETTE.emberBright);
    displayText(ctx, 'E X P E D I T I O N', 640, 216, 34, PALETTE.ink);
    text(ctx, 'A lone ember-keeper crosses the cursed ash-waste to dethrone the Ashen King.',
      640, 260, 18, PALETTE.ink, 'center', 'bold');
    displayText(ctx, 'Stack Burn  →  DETONATE  →  stagger their biggest attack', 640, 288, 21, PALETTE.emberBright);
    // Reaction cheat-line on its own dark band, clear of the badges below
    // and of the keeper / King sprites flanking the title.
    const cheat = '🔥+⚡ OVERLOAD   🔥+💧 VAPORIZE   ⚡+💧 ELECTRO-CHARGED   🍃 SWIRL   🗿 CRYSTALLIZE';
    ctx.font = "bold 16px Georgia, 'Times New Roman', serif";
    const cheatW = ctx.measureText(cheat).width + 44;
    ctx.fillStyle = 'rgba(14,9,6,0.78)';
    rr(ctx, 640 - cheatW / 2, 306, cheatW, 34, 17);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    rr(ctx, 640 - cheatW / 2, 306, cheatW, 34, 17);
    ctx.stroke();
    displayText(ctx, cheat, 640, 324, 16, PALETTE.ink);
    const features = [
      `🂡 ${CARD_LIST.length} CARDS`, `⚔ ${ENEMY_LIST.length} FOE KINDS`,
      `🏆 ${RELIC_LIST.length} RELICS`, `🗺 2 FLOORS • ${TOTAL_ROOMS} ROOMS`, '✦ EMBER SIGILS',
    ];
    ctx.font = 'bold 15px Georgia, serif';
    const widths = features.map((f) => ctx.measureText(f).width + 28);
    let fxPos = 640 - (widths.reduce((a, b) => a + b, 0) + (features.length - 1) * 12) / 2;
    features.forEach((f, i) => {
      pill(ctx, fxPos, 350, f, { size: 15, color: PALETTE.ink, edge: PALETTE.ember });
      fxPos += widths[i] + 12;
    });
    button(500, 408, 280, 58, '▶  Begin Expedition', 'begin', null, { size: 22, accent: PALETTE.ember });
    text(ctx, 'Mouse + keyboard  •  Click a card, then an enemy  •  1–9 play cards, E ends turn',
      640, 502, 14, PALETTE.inkDim, 'center');
    text(ctx, 'Seeded runs  •  3 energy a turn  •  5 cards drawn  •  Every enemy shows its intent',
      640, 528, 14, PALETTE.inkFaint, 'center');
    button(1120, 11, 140, 38, isMuted() ? '🔇 Muted' : '🔊 Sound', 'mute', null, { size: 14 });
  }

  function drawBoon(game) {
    const run = game.run;
    drawTopBar(game);
    displayText(ctx, '✦ THE EMBER OFFERS A BOON ✦', 640, 104, 34, PALETTE.gold);
    text(ctx, 'Choose one gift before the road begins. Every run starts differently.',
      640, 142, 16, PALETTE.inkDim, 'center');
    const options = run.boon ? run.boon.options : [];
    const panelW = 300;
    const gap = 36;
    const totalW = options.length * panelW + (options.length - 1) * gap;
    const startX = 640 - totalW / 2;
    options.forEach((opt, i) => {
      const x = startX + i * (panelW + gap);
      const hovered = game.hoverZone && game.hoverZone.action === 'boon-pick' && game.hoverZone.data === i;
      ctx.save();
      if (hovered) {
        ctx.shadowColor = 'rgba(232,200,90,0.7)';
        ctx.shadowBlur = 24;
      }
      const grad = ctx.createLinearGradient(x, 190, x, 560);
      grad.addColorStop(0, 'rgba(52,34,20,0.95)');
      grad.addColorStop(1, 'rgba(24,15,10,0.95)');
      ctx.fillStyle = grad;
      rr(ctx, x, 190, panelW, 370, 16);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = hovered ? PALETTE.gold : PALETTE.panelEdge;
      ctx.lineWidth = hovered ? 3 : 2;
      rr(ctx, x, 190, panelW, 370, 16);
      ctx.stroke();
      if (opt.kind === 'relic') {
        const relic = relicDef(opt.id);
        text(ctx, 'RELIC', x + panelW / 2, 226, 14, PALETTE.gold, 'center', 'bold');
        text(ctx, relic.glyph, x + panelW / 2, 300, 84, PALETTE.ink, 'center');
        displayText(ctx, relic.name, x + panelW / 2, 384, 25, PALETTE.ink);
        wrapText(ctx, relic.text, x + 34, 432, panelW - 68, 16, PALETTE.inkDim, 23);
      } else if (opt.kind === 'card') {
        text(ctx, 'CARD — UPGRADED', x + panelW / 2, 226, 14, PALETTE.emberBright, 'center', 'bold');
        drawCard(x + (panelW - 186) / 2, 252, opt.card, { w: 186, h: 241, hovered });
      } else {
        text(ctx, 'VITALITY', x + panelW / 2, 226, 14, PALETTE.good, 'center', 'bold');
        text(ctx, '❤', x + panelW / 2, 300, 84, PALETTE.hp, 'center');
        displayText(ctx, '+12 Max HP', x + panelW / 2, 384, 25, PALETTE.ink);
        wrapText(ctx, 'Your heart burns larger. Heal 12 HP as well.',
          x + 34, 432, panelW - 68, 16, PALETTE.inkDim, 23);
      }
      text(ctx, `[${i + 1}]`, x + panelW / 2, 586, 14, PALETTE.inkFaint, 'center');
      zones.push({ x, y: 190, w: panelW, h: 370, action: 'boon-pick', data: i });
    });
  }

  function drawReward(game) {
    const run = game.run;
    drawTopBar(game);
    displayText(ctx, game.reward.treasure ? '💎 TREASURE — choose a card'
      : game.reward.trial ? '⚜ TRIAL CLEARED — choose a card'
        : game.reward.elite ? '💀 ELITE FELLED — choose a card' : '🏆 BATTLE WON — choose a card',
    640, 104, 32, PALETTE.good);
    text(ctx, `Add one card to your deck of ${run.deck.length}, or skip. Elites and treasure also grant a relic.`,
      640, 140, 16, PALETTE.inkDim, 'center');
    const cards = game.reward.cards;
    const w = 186;
    const h = 241;
    const gap = 34;
    const totalW = cards.length * w + (cards.length - 1) * gap;
    const startX = 640 - totalW / 2;
    cards.forEach((inst, i) => {
      const x = startX + i * (w + gap);
      const hovered = game.hoverZone && game.hoverZone.action === 'reward-card' && game.hoverZone.data === i;
      const rect = drawCard(x, 176, inst, { w, h, hovered });
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: 'reward-card', data: i });
      text(ctx, `[${i + 1}]`, x + w / 2, 176 + h + 18, 13, PALETTE.inkFaint, 'center');
    });
    if (game.reward.relic) {
      const relic = relicDef(game.reward.relic);
      const label = `🏆 Relic gained: ${relic.glyph} ${relic.name} — ${relic.text}`;
      ctx.font = 'bold 17px Georgia, serif';
      const rw = ctx.measureText(label).width + 40;
      pill(ctx, 640 - rw / 2, 468, label, { size: 17, color: PALETTE.gold, edge: PALETTE.gold });
    }
    button(556, 532, 168, 50, 'Skip  [S]', 'reward-skip', null, { size: 18 });
    text(ctx, `YOUR DECK (${run.deck.length}) — ${CARD_LIST.length} cards, 5 elements; pair auras for reactions: Overload, Vaporize, Electro-Charged, Swirl, Crystallize.`,
      640, 612, 14.5, PALETTE.inkDim, 'center', 'bold');
    const miniW = 46;
    const miniGap = 7;
    const stripW = run.deck.length * (miniW + miniGap) - miniGap;
    run.deck.forEach((inst, i) => {
      const stats = cardStats(inst);
      const fam = FAMILY[stats.family];
      const mx = 640 - stripW / 2 + i * (miniW + miniGap);
      ctx.fillStyle = fam.deep;
      rr(ctx, mx, 630, miniW, 62, 6);
      ctx.fill();
      ctx.strokeStyle = inst.upgraded ? PALETTE.gold : fam.color;
      ctx.lineWidth = 1.6;
      rr(ctx, mx, 630, miniW, 62, 6);
      ctx.stroke();
      text(ctx, FAMILY_GLYPH[stats.family], mx + miniW / 2, 652, 21, PALETTE.ink, 'center');
      text(ctx, String(stats.cost), mx + miniW / 2, 680, 12, PALETTE.energy, 'center', 'bold');
    });
  }

  function drawSigil(game) {
    const run = game.run;
    drawTopBar(game);
    displayText(ctx, '✦ EMBER SIGIL — the keeper grows ✦', 640, 104, 34, PALETTE.gold);
    text(ctx, `Felling the elite kindles a sigil. Choose one — you rise to Lv.${keeperLevel(run) + 1}.`,
      640, 142, 16, PALETTE.inkDim, 'center');
    const options = run.sigil ? run.sigil.options : [];
    const panelW = 300;
    const gap = 36;
    const totalW = options.length * panelW + (options.length - 1) * gap;
    const startX = 640 - totalW / 2;
    options.forEach((id, i) => {
      const sigil = sigilDef(id);
      const fam = FAMILY[sigil.family];
      const x = startX + i * (panelW + gap);
      const hovered = game.hoverZone && game.hoverZone.action === 'sigil-pick' && game.hoverZone.data === i;
      ctx.save();
      if (hovered) {
        ctx.shadowColor = 'rgba(232,200,90,0.75)';
        ctx.shadowBlur = 26;
      }
      const grad = ctx.createLinearGradient(x, 190, x, 560);
      grad.addColorStop(0, fam.deep);
      grad.addColorStop(0.45, 'rgba(36,24,16,0.96)');
      grad.addColorStop(1, 'rgba(20,13,9,0.96)');
      ctx.fillStyle = grad;
      rr(ctx, x, 190, panelW, 370, 16);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = hovered ? PALETTE.gold : fam.color;
      ctx.lineWidth = hovered ? 3.5 : 2.5;
      rr(ctx, x, 190, panelW, 370, 16);
      ctx.stroke();
      text(ctx, 'EMBER SIGIL 烬印', x + panelW / 2, 226, 14, PALETTE.gold, 'center', 'bold');
      text(ctx, sigil.glyph, x + panelW / 2, 302, 88, PALETTE.ink, 'center');
      displayText(ctx, sigil.name, x + panelW / 2, 390, 26, PALETTE.ink);
      wrapText(ctx, sigil.text, x + 34, 440, panelW - 68, 16, PALETTE.inkDim, 23);
      text(ctx, `[${i + 1}]`, x + panelW / 2, 586, 14, PALETTE.inkFaint, 'center');
      zones.push({ x, y: 190, w: panelW, h: 370, action: 'sigil-pick', data: i });
    });
    if (run.sigil && run.sigil.relic) {
      const relic = relicDef(run.sigil.relic);
      const label = `🏆 Relic gained: ${relic.glyph} ${relic.name} — ${relic.text}`;
      ctx.font = 'bold 16px Georgia, serif';
      const rw = ctx.measureText(label).width + 40;
      pill(ctx, 640 - rw / 2, 622, label, { size: 16, color: PALETTE.gold, edge: PALETTE.gold });
    }
  }

  function drawRest(game) {
    const run = game.run;
    drawTopBar(game);
    displayText(ctx, '🔥 CAMPFIRE — rest a while', 640, 104, 32, PALETTE.emberBright);
    const heal = Math.floor(run.maxHp * REST_HEAL_FRACTION);
    if (!game.restUpgrading) {
      text(ctx, 'The fire is warm and the ash keeps its distance. For now.', 640, 144, 16, PALETTE.inkDim, 'center');
      button(356, 230, 252, 104, `Rest — Heal ${heal} HP`, 'rest-heal', null, { size: 19, accent: PALETTE.good });
      button(672, 230, 252, 104, 'Smith — Upgrade a card', 'rest-upgrade', null, { size: 19, accent: PALETTE.ember });
      text(ctx, 'Choose one. The road waits for no keeper.', 640, 392, 15, PALETTE.inkFaint, 'center');
    } else {
      text(ctx, 'Choose a card to upgrade — it grows stronger for the rest of the run.',
        640, 142, 16, PALETTE.inkDim, 'center');
      drawDeckGrid(game, 'upgrade-pick');
      button(556, 636, 168, 46, '← Back', 'rest-back', null, { size: 16 });
    }
  }

  function drawDeckGrid(game, action) {
    const run = game.run;
    // Every deck card is shown and clickable, however large the deck:
    // cards shrink to fit the grid area instead of falling off-screen
    // (the old fixed 7x2 grid hid every card past the 14th).
    const n = Math.max(1, run.deck.length);
    const areaW = 1080;
    const areaH = 452; // y 176..628, above the Back button
    const perRow = Math.min(9, Math.max(4, Math.ceil(Math.sqrt(n * 1.9))));
    const rows = Math.ceil(n / perRow);
    const gap = 10;
    let w = Math.min(140, (areaW - (perRow - 1) * gap) / perRow);
    let h = w * 181 / 140;
    if (rows * h + (rows - 1) * gap > areaH) {
      const k = areaH / (rows * h + (rows - 1) * gap);
      w *= k;
      h *= k;
    }
    const totalW = perRow * (w + gap) - gap;
    const startX = 640 - totalW / 2;
    run.deck.forEach((inst, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const x = startX + col * (w + gap);
      const y = 176 + row * (h + gap);
      const hovered = game.hoverZone && game.hoverZone.action === action && game.hoverZone.data === i;
      const rect = drawCard(x, y, inst, { w, h, hovered });
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action, data: i });
    });
  }

  function drawEvent(game) {
    const ev = game.event;
    drawTopBar(game);
    displayText(ctx, ev.title, 640, 122, 34, PALETTE.emberBright);
    ctx.fillStyle = 'rgba(14,9,6,0.72)';
    rr(ctx, 310, 162, 660, 150, 14);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    rr(ctx, 310, 162, 660, 150, 14);
    ctx.stroke();
    wrapText(ctx, ev.story, 348, 196, 584, 17.5, PALETTE.ink, 27);
    if (!ev.outcome) {
      ev.options.forEach((opt, i) => {
        const y = 356 + i * 92;
        button(370, y, 540, 66, opt.label, 'event-option', i, { size: 18 });
        text(ctx, opt.hint, 640, y + 52, 13, PALETTE.inkFaint, 'center');
      });
    } else {
      wrapText(ctx, ev.outcome, 348, 368, 584, 17.5, PALETTE.good, 27);
      button(552, 492, 176, 52, 'Continue  →', 'event-continue', null, { size: 18, accent: PALETTE.ember });
    }
  }

  function drawEnd(game, victory) {
    const run = game.run;
    const s = run.stats;
    displayText(ctx, victory ? '👑 THE ASHEN KING FALLS' : '💀 THE EMBER DIES',
      victory ? 720 : 640, 140, 46, victory ? PALETTE.gold : PALETTE.danger);
    text(ctx, victory
      ? 'The waste cools. Dawn breaks over Emberfall at last.'
      : 'The ash closes over another keeper. The waste keeps its king.',
    victory ? 720 : 640, 192, 17, PALETTE.inkDim, 'center');
    const rows = [
      ['Rooms cleared', `${s.roomsCleared}`],
      ['Foes slain', `${s.kills}`],
      ['Cards played', `${s.cardsPlayed}`],
      ['Reactions triggered', `${s.reactions || 0}`],
      ['Damage taken', `${s.damageTaken}`],
      ['Relics gathered', `${run.relics.length} / ${RELIC_LIST.length}`],
      ['Deck size', `${run.deck.length} cards`],
      ['Seed', `${run.seed}`],
    ];
    const px = victory ? 500 : 440;
    ctx.fillStyle = 'rgba(20,13,9,0.88)';
    rr(ctx, px, 238, 440, rows.length * 36 + 28, 14);
    ctx.fill();
    ctx.strokeStyle = victory ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = 2;
    rr(ctx, px, 238, 440, rows.length * 36 + 28, 14);
    ctx.stroke();
    rows.forEach(([label, value], i) => {
      text(ctx, label, px + 34, 268 + i * 36, 16.5, PALETTE.inkDim, 'left');
      text(ctx, value, px + 406, 268 + i * 36, 16.5, PALETTE.ink, 'right', 'bold');
    });
    button((victory ? 720 : 640) - 130, 552, 260, 56, '↻  Play Again', 'again', null,
      { size: 20, accent: victory ? PALETTE.gold : PALETTE.ember });
  }

  // ---- scene composition -----------------------------------------------------

  function drawScene(game, t) {
    const run = game.run;
    drawPixelBackground(t, run.act || 1);
    if (game.screen === SCREEN_TITLE) {
      // Flanking sprites stay below the cheat-line/badges band (y <= 381)
      // so no sprite pixels sit behind title text.
      drawKeeperPixel(t, { x: 150, feetY: 668, h: 72 });
      drawSprite('ashen_king', 1100 / 4, 500 / 4, 56, t, {});
      // Ember sprites drift beside the keeper and the King, tinted by
      // the aura each was born carrying.
      drawSprite('ember_sprite_wet', 272 / 4, 548 / 4, 22, t,
        { frames: 2, fps: 6, bobAmp: 1.9, shadow: false });
      drawSprite('ember_sprite_burn', 318 / 4, 642 / 4, 19, t,
        { frames: 2, fps: 6, bobAmp: 1.9, shadow: false });
      drawSprite('ember_sprite_shock', 982 / 4, 608 / 4, 22, t,
        { frames: 2, fps: 6, bobAmp: 1.9, shadow: false });
    } else if (game.screen === SCREEN_COMBAT && game.combat) {
      for (const e of game.combat.enemies) {
        if (e.alive) drawEnemyPixel(e, t);
      }
      drawKeeperPixel(t, {});
    } else if (game.screen === SCREEN_VICTORY) {
      drawKeeperPixel(t, { x: 300, feetY: 620, h: 80 });
    } else if (game.screen === SCREEN_REST) {
      drawKeeperPixel(t, { x: 240, feetY: 560, h: 66 });
    } else if (game.screen === SCREEN_BOON || game.screen === SCREEN_REWARD
      || game.screen === SCREEN_SIGIL || game.screen === SCREEN_EVENT) {
      drawKeeperPixel(t, { x: 150, feetY: 660, h: 54 });
    }
    fx.draw(pctx);
    drawPixelfx();
  }

  function draw(game, t) {
    zones.length = 0;
    // Pixel scene first.
    pctx.clearRect(0, 0, PIXEL_W, PIXEL_H);
    drawScene(game, t);
    ctx.setTransform(viewScale, 0, 0, viewScale, 0, 0);
    ctx.fillStyle = '#0d0906';
    ctx.fillRect(0, 0, W, H);
    const combat = game.combat;
    const shake = combat && combat.shake > 0 ? combat.shake : 0;
    const sx = shake ? Math.sin(t * 47) * shake : 0;
    const sy = shake ? Math.cos(t * 39) * shake : 0;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(pixelCanvas, sx, sy, W, H);
    if (screenFlash && screenFlash.life > 0) {
      const a = screenFlash.strength * (screenFlash.life / screenFlash.maxLife);
      ctx.fillStyle = `rgba(${screenFlash.rgb},${a.toFixed(3)})`;
      ctx.fillRect(0, 0, W, H);
    }
    // Crisp UI on top.
    switch (game.screen) {
      case SCREEN_TITLE: drawTitle(game, t); break;
      case SCREEN_BOON: drawBoon(game); break;
      case SCREEN_MAP: drawMap(game, t); break;
      case SCREEN_COMBAT: drawCombat(game, t); break;
      case SCREEN_REWARD: drawReward(game); break;
      case SCREEN_SIGIL: drawSigil(game); break;
      case SCREEN_REST: drawRest(game); break;
      case SCREEN_EVENT: drawEvent(game); break;
      case SCREEN_VICTORY: drawEnd(game, true); break;
      case SCREEN_DEFEAT: drawEnd(game, false); break;
      default: drawTitle(game, t); break;
    }
    return zones;
  }

  /** Advance effects and animation state. Skipped during hit-stop. */
  function update(dt, game) {
    fx.ambient(dt, { rate: game.screen === SCREEN_TITLE ? 11 : 6 });
    if (game.screen === SCREEN_COMBAT && game.combat) {
      const combat = game.combat;
      for (const e of combat.enemies) {
        if (e.alive && e.burn > 0) fx.burnAura(e.x, e.y, e.burn, dt);
        if (e.alive && e.wet > 0) fx.wetAura(e.x, e.y, e.wet, dt);
        if (e.alive && e.shock > 0) fx.shockAura(e.x, e.y, e.shock, dt);
        if (e.flash > 0) e.flash = Math.max(0, e.flash - dt * 5);
        if (e.kx) e.kx *= Math.max(0, 1 - dt * 9);
        if (e.lunge > 0) e.lunge = Math.max(0, e.lunge - dt * 3.2);
      }
      if (combat.shake > 0) combat.shake = Math.max(0, combat.shake - dt * 26);
      for (const f of combat.floats) f.life -= dt * (f.decay ?? 1.15);
      combat.floats = combat.floats.filter((f) => f.life > 0);
    }
    for (let i = cardFlights.length - 1; i >= 0; i -= 1) {
      cardFlights[i].t += dt;
      if (cardFlights[i].t >= cardFlights[i].dur) cardFlights.splice(i, 1);
    }
    fx.update(dt);
    updatePixelfx(dt);
    if (screenFlash) {
      screenFlash.life -= dt;
      if (screenFlash.life <= 0) screenFlash = null;
    }
  }

  /** Turn engine effect requests into particle spawns. */
  function drainFx(combat) {
    if (!combat) return;
    const queue = combat.fxQueue.splice(0);
    for (const item of queue) {
      try {
      switch (item.kind) {
        case 'explosion':
          fx.explosion(item.x, item.y, { power: item.power || 1, ramp: item.ramp || 'ember' });
          break;
        case 'burst':
          fx.burst(item.x, item.y, { ramp: item.ramp, count: item.count, speed: item.speed });
          break;
        case 'slash':
          fx.slash(item.x, item.y, { ramp: item.ramp, radius: item.radius });
          break;
        case 'projectile':
          fx.projectile(item.fromX, item.fromY, item.x, item.y, { ramp: item.ramp });
          break;
        case 'shield':
          fx.shield(item.x, item.y, { ramp: item.ramp });
          break;
        case 'heal':
          fx.motes(item.x, item.y, { ramp: 'heal', count: 26 });
          break;
        case 'motes':
          fx.motes(item.x, item.y, { ramp: item.ramp, count: item.count });
          break;
        case 'ring':
          fx.ring(item.x, item.y, { ramp: item.ramp, flat: item.flat });
          break;
        case 'death':
          fx.dissolve(item.x, item.y, { colors: spriteColors(item.defId) });
          break;
        case 'steam':
          fx.steam(item.x, item.y, item.scale || 1);
          break;
        case 'flash':
          flashScreen(item.strength || 0.4, item.rgb);
          break;
        case 'crystal':
          fx.crystal(item.x, item.y, { ramp: item.ramp });
          break;
        case 'pixelfx':
          spawnPixelfx(item);
          break;
        case 'emberfly':
          // Kill embers arc to the Lv badge in the top bar.
          for (let i = 0; i < 3; i += 1) {
            fx.projectile(item.x, item.y, 330, 30,
              { ramp: 'gold', dur: 0.55 + i * 0.12, arc: 60 });
          }
          break;
        default:
          break;
      }
      } catch {
        // One broken effect request is dropped; the rest still spawn.
      }
    }
  }

  return {
    draw, update, drainFx, cardPlayed, zones, fx, spawnPixelfx, flashScreen,
    get handRects() { return lastHandRects; },
  };
}
