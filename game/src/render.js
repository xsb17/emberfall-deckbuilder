// All canvas drawing for Emberfall Expedition. The renderer paints one screen at
// a time and registers the clickable zones for that frame; main.js dispatches
// clicks by zone action. Logical field is 1280x720, scaled by CSS.
// The look: a layered ash-waste — ember sun, ruined towers, two mountain
// ridges, a cracked glowing ground — with big readable creature silhouettes
// for the keeper and every foe, so a screenshot reads at a glance.
import {
  W, H, PALETTE, FAMILY, CARD_W, CARD_H, HAND_Y, HAND_SPACING, ENEMY_R,
} from './config.js';
import { cardStats } from './cards.js';
import { relicDef } from './relics.js';
import { intentLabel, aliveEnemies, detonatePreview } from './combat.js';
import { NODE_LABELS, NODE_GLYPHS, availableNodes, mapProgress } from './map.js';
import { isMuted } from './audio.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_MAP = 'map';
export const SCREEN_COMBAT = 'combat';
export const SCREEN_REWARD = 'reward';
export const SCREEN_REST = 'rest';
export const SCREEN_EVENT = 'event';
export const SCREEN_VICTORY = 'victory';
export const SCREEN_DEFEAT = 'defeat';

// ---- small drawing helpers -------------------------------------------------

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

/** Display text with a dark outline so it stays legible over the scene. */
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

/** A labelled pill (status, legend, feature strip). Returns its width. */
function pill(ctx, x, y, label, opts = {}) {
  const size = opts.size || 14;
  ctx.font = `bold ${size}px Georgia, 'Times New Roman', serif`;
  const w = ctx.measureText(label).width + 26;
  ctx.fillStyle = opts.bg || 'rgba(20,13,9,0.78)';
  rr(ctx, x, y, w, size + 16, (size + 16) / 2);
  ctx.fill();
  ctx.strokeStyle = opts.edge || PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  rr(ctx, x, y, w, size + 16, (size + 16) / 2);
  ctx.stroke();
  text(ctx, label, x + w / 2, y + (size + 16) / 2 + 1, size, opts.color || PALETTE.ink, 'center', 'bold');
  return w;
}

const FAMILY_GLYPH = { ember: '🔥', gale: '🍃', stone: '🗿' };
// One art glyph per card, so a hand reads as distinct cards at a glance.
const CARD_GLYPH = {
  ember_strike: '🔥', cinder_slash: '🗡', ignite: '✨', flare_up: '🌋',
  wildfire: '☄', burnout: '💥', ashen_ward: '🛡', emberheart: '❤',
  ashfall: '🌧', ember_plate: '🔶', quick_cut: '✂', gust: '💨',
  tailwind: '🌀', twin_gale: '⚔', expose: '🎯', slipstream: '🍃',
  galeforce: '🌪', storm_surge: '⛈', kindling: '🪵', crosswind: '🧭',
  guard: '🛡', stonewall: '🧱', fortify: '🏰', spiked_guard: '🌵',
  shatter: '💎', heavy_slam: '🔨', stoneskin: '🗿', bulwark: '♜',
  second_wind: '🌿',
};

// ---- the renderer ----------------------------------------------------------

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const zones = [];

  // Seeded scenery, fixed once so screenshots are stable frame to frame.
  let seed = 987654321;
  const rnd = () => {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    return seed / 0x7fffffff;
  };
  const embers = Array.from({ length: 110 }, () => ({
    x: rnd() * W, y: rnd() * H, r: 0.8 + rnd() * 2.6, s: 0.25 + rnd() * 0.9, p: rnd() * 6.28,
  }));
  const ridgeFar = Array.from({ length: 17 }, (_, i) => ({ x: (W / 16) * i, y: 300 + rnd() * 90 }));
  const ridgeNear = Array.from({ length: 15 }, (_, i) => ({ x: (W / 14) * i, y: 385 + rnd() * 70 }));
  const cracks = Array.from({ length: 26 }, () => ({
    x: rnd() * W, y: 470 + rnd() * 230, len: 30 + rnd() * 90, a: (rnd() - 0.5) * 0.7,
  }));
  const rocks = Array.from({ length: 22 }, () => ({
    x: rnd() * W, y: 455 + rnd() * 40, w: 14 + rnd() * 42, h: 8 + rnd() * 20,
  }));

  function ridge(points, baseY, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(-20, baseY);
    for (const p of points) ctx.lineTo(p.x, p.y);
    ctx.lineTo(W + 20, baseY);
    ctx.closePath();
    ctx.fill();
  }

  function tower(x, baseY, w, h, color) {
    ctx.fillStyle = color;
    ctx.fillRect(x, baseY - h, w, h);
    // Broken battlements and one lit window.
    ctx.fillRect(x - 4, baseY - h - 10, 12, 12);
    ctx.fillRect(x + w - 8, baseY - h - 14, 12, 16);
    ctx.fillRect(x + w / 2 - 5, baseY - h - 6, 10, 8);
    ctx.fillStyle = 'rgba(255,179,71,0.85)';
    ctx.fillRect(x + w / 2 - 3, baseY - h + 26, 6, 9);
    ctx.fillRect(x + w / 2 - 3, baseY - h + 58, 6, 9);
  }

  /** Layered ash-waste: ember sun, towers, ridges, cracked ground, embers. */
  function drawBackground(t) {
    const sky = ctx.createLinearGradient(0, 0, 0, H);
    sky.addColorStop(0, '#1d1424');
    sky.addColorStop(0.42, '#33201a');
    sky.addColorStop(0.68, '#4a2a18');
    sky.addColorStop(1, PALETTE.bgDeep);
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, W, H);
    // The ember sun, low over the waste.
    const sun = ctx.createRadialGradient(880, 315, 10, 880, 315, 330);
    sun.addColorStop(0, 'rgba(255,170,80,0.75)');
    sun.addColorStop(0.28, 'rgba(232,106,44,0.38)');
    sun.addColorStop(1, 'rgba(232,106,44,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(500, 0, 780, 660);
    ctx.fillStyle = '#f5a54a';
    ctx.beginPath();
    ctx.arc(880, 315, 62, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,214,150,0.9)';
    ctx.beginPath();
    ctx.arc(880, 315, 46, 0, Math.PI * 2);
    ctx.fill();
    // Far ridge and ruined towers, then the near ridge.
    ridge(ridgeFar, 470, '#2b1d20');
    tower(105, 452, 44, 150, '#241a1e');
    tower(1150, 458, 52, 185, '#241a1e');
    tower(1015, 450, 30, 105, '#2b1d20');
    ridge(ridgeNear, 500, '#1f1512');
    // Ground: dark ash plane with glowing cracks and scattered rocks.
    const ground = ctx.createLinearGradient(0, 450, 0, H);
    ground.addColorStop(0, '#2a1c13');
    ground.addColorStop(0.25, '#1d130d');
    ground.addColorStop(1, '#0d0906');
    ctx.fillStyle = ground;
    ctx.fillRect(0, 452, W, H - 452);
    ctx.strokeStyle = 'rgba(255,150,70,0.16)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 452);
    ctx.lineTo(W, 452);
    ctx.stroke();
    for (const c of cracks) {
      ctx.strokeStyle = 'rgba(232,106,44,0.35)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(c.x, c.y);
      ctx.lineTo(c.x + Math.cos(c.a) * c.len * 0.5, c.y + Math.sin(c.a) * c.len * 0.22);
      ctx.lineTo(c.x + Math.cos(c.a) * c.len, c.y + Math.sin(c.a) * c.len * 0.3);
      ctx.stroke();
    }
    ctx.fillStyle = '#150e0a';
    for (const r of rocks) {
      ctx.beginPath();
      ctx.moveTo(r.x, r.y + r.h);
      ctx.lineTo(r.x + r.w * 0.35, r.y);
      ctx.lineTo(r.x + r.w, r.y + r.h);
      ctx.closePath();
      ctx.fill();
    }
    // Drifting embers.
    for (const e of embers) {
      const y = ((e.y - t * e.s * 16) % H + H) % H;
      const x = e.x + Math.sin(t * 0.7 + e.p) * 9;
      ctx.globalAlpha = 0.3 + 0.35 * (0.5 + 0.5 * Math.sin(t * 2 + e.p));
      ctx.fillStyle = e.r > 2.4 ? '#ffb347' : '#e86a2c';
      ctx.beginPath();
      ctx.arc(x, y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    // Vignette.
    const vig = ctx.createRadialGradient(640, 350, 380, 640, 360, 860);
    vig.addColorStop(0, 'rgba(0,0,0,0)');
    vig.addColorStop(1, 'rgba(0,0,0,0.42)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, W, H);
  }

  function button(x, y, w, h, label, action, data, opts = {}) {
    const hover = opts.hover;
    const grad = ctx.createLinearGradient(x, y, x, y + h);
    grad.addColorStop(0, opts.disabled ? '#3a2f26' : (hover ? '#6b4626' : '#4a3220'));
    grad.addColorStop(1, opts.disabled ? '#2a211a' : '#33220f');
    ctx.fillStyle = grad;
    rr(ctx, x, y, w, h, 9);
    ctx.fill();
    ctx.strokeStyle = opts.accent || PALETTE.panelEdge;
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 9);
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 18, opts.disabled ? PALETTE.inkFaint : PALETTE.ink, 'center', 'bold');
    zones.push({ x, y, w, h, action, data });
    return { x, y, w, h };
  }

  function drawTopBar(game) {
    const run = game.run;
    const grad = ctx.createLinearGradient(0, 0, 0, 60);
    grad.addColorStop(0, 'rgba(16,10,7,0.92)');
    grad.addColorStop(1, 'rgba(16,10,7,0.72)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, 60);
    ctx.fillStyle = 'rgba(232,106,44,0.5)';
    ctx.fillRect(0, 59, W, 1.5);
    // HP.
    text(ctx, '❤', 24, 31, 22, PALETTE.hp);
    bar(ctx, 50, 18, 225, 24, run.hp / run.maxHp, PALETTE.hp, PALETTE.hpBg);
    displayText(ctx, `${run.hp} / ${run.maxHp}`, 162, 31, 16, PALETTE.ink);
    // Floor / progress.
    const prog = mapProgress(run.map);
    text(ctx, `Floor ${run.floor}  •  Rooms ${prog.done}/${prog.total}`, 300, 31, 15.5, PALETTE.inkDim, 'left', 'bold');
    // Relics, named by count so the build's depth shows in every screenshot.
    text(ctx, `RELICS ${run.relics.length}/6`, 648, 31, 13, PALETTE.gold, 'right', 'bold');
    let rx = 660;
    for (const id of run.relics) {
      const relic = relicDef(id);
      ctx.fillStyle = '#2a2019';
      rr(ctx, rx, 11, 38, 38, 8);
      ctx.fill();
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.6;
      rr(ctx, rx, 11, 38, 38, 8);
      ctx.stroke();
      text(ctx, relic.glyph, rx + 19, 31, 20, PALETTE.ink, 'center');
      rx += 44;
    }
    pill(ctx, 946, 13, `🂡 Deck ${run.deck.length} cards`, { size: 14, color: PALETTE.ink });
    button(1120, 11, 140, 38, isMuted() ? '🔇 Muted' : '🔊 Sound', 'mute', null, { size: 14 });
  }

  function drawCard(x, y, inst, opts = {}) {
    const card = cardStats(inst);
    const fam = FAMILY[card.family];
    const w = opts.w || CARD_W;
    const h = opts.h || CARD_H;
    const s = w / CARD_W; // art scales with the card
    const hovered = opts.hovered;
    const selected = opts.selected;
    const cy = selected ? y - 18 : hovered ? y - 22 : y;
    ctx.save();
    if (opts.dim) ctx.globalAlpha = 0.5;
    if (selected || hovered) {
      ctx.shadowColor = selected ? 'rgba(232,177,60,0.85)' : 'rgba(255,179,71,0.55)';
      ctx.shadowBlur = 22;
    }
    // Body with a double frame.
    const grad = ctx.createLinearGradient(x, cy, x, cy + h);
    grad.addColorStop(0, fam.deep);
    grad.addColorStop(0.4, PALETTE.cardBack);
    grad.addColorStop(1, '#191008');
    ctx.fillStyle = grad;
    rr(ctx, x, cy, w, h, 12 * s);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = selected ? PALETTE.energy : (hovered ? fam.bright : fam.color);
    ctx.lineWidth = selected || hovered ? 3.5 : 2.5;
    rr(ctx, x, cy, w, h, 12 * s);
    ctx.stroke();
    ctx.strokeStyle = inst.upgraded ? 'rgba(232,200,90,0.75)' : 'rgba(242,231,213,0.16)';
    ctx.lineWidth = 1.2;
    rr(ctx, x + 5 * s, cy + 5 * s, w - 10 * s, h - 10 * s, 9 * s);
    ctx.stroke();
    // Name plate.
    text(ctx, card.name, x + w / 2 + 8 * s, cy + 24 * s, 16.5 * s, PALETTE.ink, 'center', 'bold');
    text(ctx, `${fam.label} • ${card.type}`, x + w / 2 + 8 * s, cy + 43 * s, 11.5 * s, fam.bright, 'center', 'bold');
    // Art window: family sky, ridge silhouette, the card's own glyph large.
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
    ctx.fillStyle = 'rgba(10,6,4,0.75)';
    ctx.beginPath();
    ctx.moveTo(ax, ay + ah);
    ctx.lineTo(ax + aw * 0.3, ay + ah * 0.62);
    ctx.lineTo(ax + aw * 0.55, ay + ah * 0.85);
    ctx.lineTo(ax + aw * 0.78, ay + ah * 0.58);
    ctx.lineTo(ax + aw, ay + ah);
    ctx.closePath();
    ctx.fill();
    text(ctx, CARD_GLYPH[card.id] || FAMILY_GLYPH[card.family], x + w / 2, ay + ah / 2 - 2 * s, 40 * s, PALETTE.ink, 'center');
    ctx.restore();
    ctx.strokeStyle = 'rgba(242,231,213,0.25)';
    ctx.lineWidth = 1;
    rr(ctx, ax, ay, aw, ah, 7 * s);
    ctx.stroke();
    // Rules text on a dark plate.
    ctx.fillStyle = 'rgba(12,8,5,0.55)';
    rr(ctx, x + 9 * s, cy + 122 * s, w - 18 * s, h - 132 * s, 7 * s);
    ctx.fill();
    wrapText(ctx, opts.textOverride || card.text, x + 15 * s, cy + 138 * s, w - 30 * s,
      13 * s, opts.textOverride ? PALETTE.emberBright : PALETTE.ink, 16.5 * s);
    // Cost orb, glowing.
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
    if (inst.upgraded) text(ctx, '★', x + w - 17 * s, cy + 21 * s, 17 * s, PALETTE.gold, 'center');
    ctx.restore();
    return { x, y: cy, w, h };
  }

  // ---- creatures -----------------------------------------------------------
  // Each foe is a big silhouette with its own shape, rim light and eyes;
  // burning foes wear animated flame tongues. `r` is the body radius.

  function ellipse(x, y, rx, ry, color, rot = 0) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.ellipse(x, y, rx, ry, rot, 0, Math.PI * 2);
    ctx.fill();
  }

  function poly(points, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(points[0][0], points[0][1]);
    for (let i = 1; i < points.length; i += 1) ctx.lineTo(points[i][0], points[i][1]);
    ctx.closePath();
    ctx.fill();
  }

  function eyes(x, y, gap, r, color = '#ffd9a8') {
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 9;
    ellipse(x - gap, y, r, r * 1.25, color);
    ellipse(x + gap, y, r, r * 1.25, color);
    ctx.restore();
  }

  function drawCreature(e, t) {
    const scale = e.boss ? 1.32 : e.elite ? 1.16 : 1;
    const r = ENEMY_R * scale;
    const x = e.x;
    const y = e.y;
    const bob = Math.sin(t * 2.1 + x * 0.01) * 4;
    // Ground shadow.
    ellipse(x, y + r * 1.02, r * 0.95, r * 0.2, 'rgba(0,0,0,0.5)');
    // Aura behind elite / boss / charging foes.
    if (e.elite || e.boss || e.telegraph) {
      const aura = ctx.createRadialGradient(x, y, r * 0.3, x, y, r * 1.7);
      aura.addColorStop(0, e.telegraph ? 'rgba(229,72,77,0.4)' : 'rgba(232,200,90,0.32)');
      aura.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = aura;
      ctx.fillRect(x - r * 1.7, y - r * 1.7, r * 3.4, r * 3.4);
    }
    ctx.save();
    ctx.translate(x, y + bob);
    if (e.defId === 'ember_bat') {
      const flap = Math.sin(t * 6 + x) * 0.22;
      for (const dir of [-1, 1]) {
        ctx.save();
        ctx.scale(dir, 1);
        ctx.rotate(-flap);
        poly([[r * 0.25, -r * 0.25], [r * 1.55, -r * 0.95], [r * 1.3, -r * 0.1],
          [r * 1.5, r * 0.3], [r * 0.95, r * 0.28], [r * 0.8, r * 0.62], [r * 0.3, r * 0.4]], '#4a3a63');
        poly([[r * 0.3, -r * 0.18], [r * 1.3, -r * 0.75], [r * 1.1, -r * 0.05], [r * 0.45, r * 0.25]], '#5d4a7d');
        ctx.restore();
      }
      ellipse(0, 0, r * 0.52, r * 0.66, '#6a568c');
      ellipse(0, r * 0.18, r * 0.34, r * 0.42, '#8671a8');
      poly([[-r * 0.34, -r * 0.55], [-r * 0.18, -r * 1.0], [-r * 0.05, -r * 0.6]], '#4a3a63');
      poly([[r * 0.34, -r * 0.55], [r * 0.18, -r * 1.0], [r * 0.05, -r * 0.6]], '#4a3a63');
      eyes(0, -r * 0.22, r * 0.18, r * 0.07, '#ffb347');
      poly([[-r * 0.14, r * 0.08], [-r * 0.06, r * 0.08], [-r * 0.1, r * 0.24]], '#f2e7d5');
      poly([[r * 0.14, r * 0.08], [r * 0.06, r * 0.08], [r * 0.1, r * 0.24]], '#f2e7d5');
    } else if (e.defId === 'ash_hound') {
      // Tail flame.
      ellipse(r * 0.95, -r * 0.55, r * 0.2, r * 0.34, '#e86a2c', 0.5);
      ellipse(r * 0.95, -r * 0.55, r * 0.11, r * 0.2, '#ffb347', 0.5);
      poly([[r * 0.55, -r * 0.2], [r * 1.0, -r * 0.75], [r * 0.85, -r * 0.1]], '#7a5a38');
      // Legs and body.
      for (const lx of [-0.62, -0.3, 0.42, 0.72]) {
        ctx.fillStyle = '#6e5133';
        ctx.fillRect(r * lx - r * 0.09, r * 0.35, r * 0.18, r * 0.62);
      }
      ellipse(r * 0.1, 0, r * 0.88, r * 0.52, '#8a6a42');
      ellipse(r * 0.1, -r * 0.18, r * 0.8, r * 0.38, '#a37c4e');
      // Cinder cracks along the back.
      ctx.strokeStyle = 'rgba(255,150,70,0.8)';
      ctx.lineWidth = 2.4;
      for (let i = 0; i < 4; i += 1) {
        ctx.beginPath();
        ctx.moveTo(r * (-0.45 + i * 0.32), -r * 0.42);
        ctx.lineTo(r * (-0.32 + i * 0.32), -r * 0.12);
        ctx.stroke();
      }
      // Head, snout, ear, jaw.
      ellipse(-r * 0.82, -r * 0.38, r * 0.42, r * 0.38, '#96754a');
      poly([[-r * 1.35, -r * 0.28], [-r * 0.85, -r * 0.5], [-r * 0.8, -r * 0.12], [-r * 1.3, -r * 0.02]], '#7a5a38');
      poly([[-r * 0.95, -r * 0.68], [-r * 0.72, -r * 1.05], [-r * 0.55, -r * 0.62]], '#5d4429');
      eyes(-r * 0.88, -r * 0.45, r * 0.001, r * 0.075, '#ffb347');
      ellipse(-r * 1.32, -r * 0.2, r * 0.07, r * 0.06, '#241a12');
      poly([[-r * 1.22, -r * 0.05], [-r * 1.12, -r * 0.05], [-r * 1.17, r * 0.12]], '#f2e7d5');
    } else if (e.defId === 'rust_brute') {
      // Hulking torso, long arms, small head.
      for (const dir of [-1, 1]) {
        poly([[dir * r * 0.55, -r * 0.45], [dir * r * 1.05, r * 0.35], [dir * r * 0.82, r * 0.95],
          [dir * r * 0.5, r * 0.6], [dir * r * 0.38, -r * 0.1]], '#7d4526');
        ellipse(dir * r * 0.88, r * 0.92, r * 0.3, r * 0.26, '#93552f');
      }
      poly([[-r * 0.62, r * 0.95], [-r * 0.72, -r * 0.55], [-r * 0.3, -r * 0.82],
        [r * 0.3, -r * 0.82], [r * 0.72, -r * 0.55], [r * 0.62, r * 0.95]], '#a05a3c');
      poly([[-r * 0.45, r * 0.8], [-r * 0.5, -r * 0.4], [0, -r * 0.62], [r * 0.5, -r * 0.4], [r * 0.45, r * 0.8]], '#b06a44');
      // Glowing rust cracks on the chest.
      ctx.strokeStyle = 'rgba(255,170,80,0.9)';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.3, -r * 0.2);
      ctx.lineTo(-r * 0.05, r * 0.15);
      ctx.lineTo(-r * 0.22, r * 0.55);
      ctx.moveTo(r * 0.28, -r * 0.3);
      ctx.lineTo(r * 0.08, r * 0.05);
      ctx.lineTo(r * 0.3, r * 0.45);
      ctx.stroke();
      ellipse(0, -r * 0.78, r * 0.34, r * 0.3, '#8a4f30');
      poly([[-r * 0.34, -r * 0.95], [r * 0.34, -r * 0.95], [r * 0.26, -r * 0.78], [-r * 0.26, -r * 0.78]], '#5d3a22');
      eyes(0, -r * 0.8, r * 0.15, r * 0.06, '#ffcf8a');
      ctx.fillStyle = '#3a2415';
      ctx.fillRect(-r * 0.16, -r * 0.62, r * 0.32, r * 0.07);
    } else if (e.defId === 'grave_knight') {
      // Cape, armor, shield and raised sword.
      poly([[-r * 0.55, -r * 0.6], [r * 0.55, -r * 0.6], [r * 0.85, r * 1.0], [-r * 0.85, r * 1.0]], '#4a2430');
      poly([[-r * 0.48, r * 0.95], [-r * 0.55, -r * 0.35], [-r * 0.25, -r * 0.62],
        [r * 0.25, -r * 0.62], [r * 0.55, -r * 0.35], [r * 0.48, r * 0.95]], '#9d968a');
      poly([[-r * 0.34, r * 0.8], [-r * 0.38, -r * 0.3], [0, -r * 0.5], [r * 0.38, -r * 0.3], [r * 0.34, r * 0.8]], '#b8b0a0');
      ctx.strokeStyle = 'rgba(70,60,50,0.8)';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(0, -r * 0.5);
      ctx.lineTo(0, r * 0.8);
      ctx.moveTo(-r * 0.38, r * 0.1);
      ctx.lineTo(r * 0.38, r * 0.1);
      ctx.stroke();
      ellipse(0, r * 0.28, r * 0.13, r * 0.17, '#e86a2c');
      // Shield (left) with ember crest.
      poly([[-r * 1.05, -r * 0.35], [-r * 0.55, -r * 0.5], [-r * 0.55, r * 0.45],
        [-r * 0.8, r * 0.85], [-r * 1.05, r * 0.45]], '#6e675c');
      poly([[-r * 0.95, -r * 0.25], [-r * 0.65, -r * 0.36], [-r * 0.65, r * 0.38],
        [-r * 0.8, r * 0.66], [-r * 0.95, r * 0.38]], '#8a8274');
      text(ctx, '🔥', -r * 0.8, r * 0.05, r * 0.42, '#ffb347', 'center');
      // Sword arm raised (right).
      ctx.strokeStyle = '#8a8274';
      ctx.lineWidth = r * 0.2;
      ctx.beginPath();
      ctx.moveTo(r * 0.5, -r * 0.35);
      ctx.lineTo(r * 0.92, -r * 0.85);
      ctx.stroke();
      ctx.strokeStyle = '#d8d2c4';
      ctx.lineWidth = r * 0.09;
      ctx.beginPath();
      ctx.moveTo(r * 0.92, -r * 0.85);
      ctx.lineTo(r * 1.28, -r * 1.55);
      ctx.stroke();
      ctx.strokeStyle = '#e8c85a';
      ctx.lineWidth = r * 0.07;
      ctx.beginPath();
      ctx.moveTo(r * 0.78, -r * 0.72);
      ctx.lineTo(r * 1.06, -r * 0.98);
      ctx.stroke();
      // Helmet, plume, visor eyes.
      ellipse(0, -r * 0.82, r * 0.36, r * 0.4, '#a89f8f');
      poly([[-r * 0.1, -r * 1.18], [r * 0.34, -r * 1.42], [r * 0.42, -r * 1.05], [r * 0.08, -r * 1.05]], '#b03a3a');
      ctx.fillStyle = '#241c18';
      ctx.fillRect(-r * 0.26, -r * 0.92, r * 0.52, r * 0.14);
      eyes(0, -r * 0.85, r * 0.14, r * 0.05, '#ffb347');
    } else if (e.defId === 'ashen_king') {
      // Robe, cape, crown, beard and scepter.
      poly([[-r * 0.6, -r * 0.55], [r * 0.6, -r * 0.55], [r * 1.0, r * 1.02], [-r * 1.0, r * 1.02]], '#3a1f16');
      poly([[-r * 0.52, r * 1.0], [-r * 0.42, -r * 0.45], [0, -r * 0.66],
        [r * 0.42, -r * 0.45], [r * 0.52, r * 1.0]], '#6e3a1e');
      poly([[-r * 0.3, r * 1.0], [-r * 0.22, -r * 0.4], [0, -r * 0.55], [r * 0.22, -r * 0.4], [r * 0.3, r * 1.0]], '#8a4a24');
      ctx.strokeStyle = '#e8c85a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-r * 0.42, -r * 0.42);
      ctx.lineTo(0, -r * 0.1);
      ctx.lineTo(r * 0.42, -r * 0.42);
      ctx.stroke();
      ellipse(0, r * 0.12, r * 0.15, r * 0.19, '#ffb347');
      // Scepter with a burning orb.
      ctx.strokeStyle = '#8a6a30';
      ctx.lineWidth = r * 0.08;
      ctx.beginPath();
      ctx.moveTo(r * 0.72, r * 0.75);
      ctx.lineTo(r * 0.95, -r * 0.85);
      ctx.stroke();
      ctx.save();
      ctx.shadowColor = 'rgba(255,150,60,0.95)';
      ctx.shadowBlur = 26;
      ellipse(r * 0.97, -r * 1.0, r * 0.21, r * 0.21, '#ffb347');
      ctx.restore();
      ellipse(r * 0.97, -r * 1.0, r * 0.12, r * 0.12, '#ffe2ae');
      // Head, ash beard, crown.
      ellipse(0, -r * 0.82, r * 0.34, r * 0.38, '#c9a582');
      poly([[-r * 0.3, -r * 0.72], [r * 0.3, -r * 0.72], [r * 0.16, -r * 0.18], [0, -r * 0.34], [-r * 0.16, -r * 0.18]], '#d8d2c8');
      eyes(0, -r * 0.88, r * 0.14, r * 0.055, '#ff9a3c');
      poly([[-r * 0.38, -r * 1.08], [-r * 0.38, -r * 1.38], [-r * 0.19, -r * 1.16],
        [0, -r * 1.48], [r * 0.19, -r * 1.16], [r * 0.38, -r * 1.38], [r * 0.38, -r * 1.08]], '#e8c85a');
      ellipse(0, -r * 1.18, r * 0.07, r * 0.07, '#e5484d');
    } else {
      ellipse(0, 0, r * 0.85, r * 0.85, e.color);
      text(ctx, e.glyph, 0, 2, r * 0.85, '#ffffff', 'center');
    }
    ctx.restore();
    // Flame tongues while burning — more Burn, taller fire.
    if (e.burn > 0) {
      const tongues = Math.min(11, 4 + e.burn);
      for (let i = 0; i < tongues; i += 1) {
        const a = (i / tongues) * Math.PI * 2 + 0.4;
        const fx = x + Math.cos(a) * r * 0.82;
        const fy = y + bob + Math.sin(a) * r * 0.72 + r * 0.25;
        const fh = r * (0.32 + 0.14 * Math.sin(t * 7 + i * 1.7)) * (0.7 + Math.min(1, e.burn / 9) * 0.6);
        poly([[fx - r * 0.11, fy], [fx, fy - fh], [fx + r * 0.11, fy]], 'rgba(232,106,44,0.88)');
        poly([[fx - r * 0.055, fy], [fx, fy - fh * 0.62], [fx + r * 0.055, fy]], 'rgba(255,190,90,0.95)');
      }
    }
    return r;
  }

  function drawEnemy(e, hovered, t) {
    const scale = e.boss ? 1.32 : e.elite ? 1.16 : 1;
    const r = ENEMY_R * scale;
    // Intent bubble — big, so the number reads at a glance in a screenshot.
    const ix = e.x;
    const iy = e.y - r - 58;
    ctx.save();
    if (intentLabel(e).kind === 'big') {
      ctx.shadowColor = 'rgba(229,72,77,0.8)';
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = intentLabel(e).kind === 'big' ? '#6e1d1d' : 'rgba(24,16,11,0.92)';
    rr(ctx, ix - 54, iy - 23, 108, 46, 11);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = intentLabel(e).kind === 'big' ? PALETTE.danger : PALETTE.panelEdge;
    ctx.lineWidth = intentLabel(e).kind === 'big' ? 3 : 2;
    rr(ctx, ix - 54, iy - 23, 108, 46, 11);
    ctx.stroke();
    const intent = intentLabel(e);
    text(ctx, `${intent.icon} ${intent.text}`, ix, iy + 1, 23, intent.kind === 'big' ? '#ffd2d2' : PALETTE.ink, 'center', 'bold');
    if (intent.kind === 'big') {
      displayText(ctx, intent.telegraphed ? '⚠ INCOMING!' : '⚠ CHARGING', ix, iy + 38, 15, PALETTE.danger);
    }
    drawCreature(e, t);
    if (hovered) {
      ctx.strokeStyle = PALETTE.energy;
      ctx.lineWidth = 3.5;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.arc(e.x, e.y, r * 1.12, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    // Name plate + HP.
    const nameY = e.y + r + 26;
    ctx.font = 'bold 17px Georgia, serif';
    const nameW = ctx.measureText(e.name + (e.elite ? ' (Elite)' : '')).width + 30;
    ctx.fillStyle = 'rgba(16,10,7,0.78)';
    rr(ctx, e.x - nameW / 2, nameY - 14, nameW, 28, 14);
    ctx.fill();
    ctx.strokeStyle = e.elite || e.boss ? PALETTE.gold : PALETTE.panelEdge;
    ctx.lineWidth = 1.4;
    rr(ctx, e.x - nameW / 2, nameY - 14, nameW, 28, 14);
    ctx.stroke();
    text(ctx, e.name + (e.elite ? ' (Elite)' : ''), e.x, nameY + 1, 17, PALETTE.ink, 'center', 'bold');
    bar(ctx, e.x - 72, nameY + 20, 144, 17, e.hp / e.maxHp, PALETTE.hp, PALETTE.hpBg);
    displayText(ctx, `${e.hp}/${e.maxHp}`, e.x, nameY + 29, 12.5, PALETTE.ink);
    // Status pills: block / vulnerable / strength / thorns.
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
    // Burn badge: big flame number, impossible to miss.
    if (e.burn > 0) {
      const by = nameY + (bits.length > 0 ? 86 : 62);
      ctx.save();
      ctx.shadowColor = 'rgba(232,106,44,0.85)';
      ctx.shadowBlur = 15;
      ctx.fillStyle = '#8a3413';
      rr(ctx, e.x - 50, by - 18, 100, 36, 11);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = PALETTE.emberBright;
      ctx.lineWidth = 2.2;
      rr(ctx, e.x - 50, by - 18, 100, 36, 11);
      ctx.stroke();
      text(ctx, `🔥 BURN ${e.burn}`, e.x, by + 1, 18, '#ffd9a8', 'center', 'bold');
    }
  }

  /** The keeper: hooded cloak, glowing eyes, ember staff. feetY = ground line. */
  function drawKeeper(px, feetY, scale, t) {
    const s = scale;
    const bob = Math.sin(t * 1.8) * 3 * s;
    ellipse(px, feetY + 4 * s, 74 * s, 15 * s, 'rgba(0,0,0,0.55)');
    ctx.save();
    ctx.translate(px, feetY + bob);
    ctx.scale(s, s);
    // Cloak with a warm rim light on the staff side.
    const cloak = ctx.createLinearGradient(-58, 0, 58, 0);
    cloak.addColorStop(0, '#2c1e42');
    cloak.addColorStop(0.62, '#463064');
    cloak.addColorStop(1, '#6a4a7d');
    ctx.fillStyle = cloak;
    ctx.beginPath();
    ctx.moveTo(0, -218);
    ctx.quadraticCurveTo(52, -170, 56, -60);
    ctx.quadraticCurveTo(58, -18, 50, 0);
    ctx.lineTo(-50, 0);
    ctx.quadraticCurveTo(-58, -18, -56, -60);
    ctx.quadraticCurveTo(-52, -170, 0, -218);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,179,71,0.55)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(8, -212);
    ctx.quadraticCurveTo(54, -165, 56, -60);
    ctx.stroke();
    // Cloak folds and hem trim.
    ctx.strokeStyle = 'rgba(16,9,26,0.65)';
    ctx.lineWidth = 3;
    for (const fx of [-30, -8, 18]) {
      ctx.beginPath();
      ctx.moveTo(fx, -130);
      ctx.quadraticCurveTo(fx + 4, -60, fx + 7, -4);
      ctx.stroke();
    }
    ctx.strokeStyle = '#e86a2c';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(-50, -7);
    ctx.quadraticCurveTo(0, 3, 50, -7);
    ctx.stroke();
    // Belt, pouch and lantern.
    ctx.fillStyle = '#241610';
    ctx.fillRect(-38, -96, 76, 13);
    ctx.fillStyle = '#e8c85a';
    ctx.fillRect(-8, -95, 16, 11);
    ctx.fillStyle = '#5d4429';
    rr(ctx, -52, -84, 24, 28, 5);
    ctx.fill();
    ctx.save();
    ctx.shadowColor = 'rgba(255,170,80,0.9)';
    ctx.shadowBlur = 18;
    ctx.fillStyle = '#ffb347';
    rr(ctx, 34, -88, 17, 24, 4);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = '#3a2a18';
    ctx.lineWidth = 2.5;
    rr(ctx, 34, -88, 17, 24, 4);
    ctx.stroke();
    // Scarf and hood.
    poly([[-30, -168], [34, -168], [22, -128], [-4, -142], [-26, -126]], '#b3542e');
    ellipse(0, -196, 37, 42, '#33224e');
    ellipse(0, -190, 27, 32, '#170f24');
    eyes(0, -196, 11, 4.6, '#ffb347');
    poly([[-37, -210], [0, -252], [30, -214], [8, -226], [-18, -224]], '#463064');
    // Arm to the staff.
    ctx.strokeStyle = '#463064';
    ctx.lineWidth = 17;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(34, -140);
    ctx.quadraticCurveTo(66, -118, 76, -88);
    ctx.stroke();
    ctx.lineCap = 'butt';
    // Ember staff: shaft, claw prongs and a big living flame.
    ctx.strokeStyle = '#6b543a';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.moveTo(78, 2);
    ctx.lineTo(78, -196);
    ctx.stroke();
    ctx.strokeStyle = '#8a6a42';
    ctx.lineWidth = 4;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(78, -188);
      ctx.quadraticCurveTo(78 + dir * 22, -206, 78 + dir * 15, -232);
      ctx.stroke();
    }
    const flick = 1 + Math.sin(t * 6.3) * 0.09;
    ctx.save();
    ctx.shadowColor = 'rgba(255,150,60,0.95)';
    ctx.shadowBlur = 34;
    ellipse(78, -224, 21 * flick, 30 * flick, '#e86a2c');
    ctx.restore();
    ellipse(78, -218, 12 * flick, 19 * flick, '#ffb347');
    ellipse(78, -210, 6, 10, '#ffe2ae');
    ctx.restore();
  }

  function drawPlayerFigure(game, t) {
    const combat = game.combat;
    const px = 252;
    const feetY = 468;
    drawKeeper(px, feetY, 1.06, t);
    // Block / powers / vulnerable as one readable pill under the name.
    const bits = [];
    if (combat) {
      if (combat.block > 0) bits.push(`🛡 Block ${combat.block}`);
      if (combat.thorns > 0) bits.push(`🌵 Thorns ${combat.thorns}`);
      if (combat.strength > 0) bits.push(`▲ Str ${combat.strength}`);
      if (combat.vuln > 0) bits.push('💔 Vulnerable');
      const powers = Object.keys(combat.powers);
      if (powers.length > 0) {
        bits.push(`✦ ${powers.map((p) => (p === 'emberheart' ? 'Emberheart' : p === 'stoneskin' ? 'Stoneskin' : 'Kindling')).join(' · ')}`);
      }
    }
    if (bits.length > 0) {
      const joined = bits.join('   ');
      ctx.font = 'bold 14px Georgia, serif';
      const bw = ctx.measureText(joined).width + 28;
      pill(ctx, px - bw / 2, feetY - 268, joined,
        { size: 14, color: PALETTE.ink, edge: PALETTE.ember });
    }
  }

  function drawCombat(game, t) {
    const combat = game.combat;
    // Detonate preview target: the hovered enemy, else the most-burning foe.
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
    const shake = combat.shake > 0 ? combat.shake : 0;
    const sx = shake ? Math.sin(t * 47) * shake : 0;
    const sy = shake ? Math.cos(t * 39) * shake : 0;
    ctx.save();
    ctx.translate(sx, sy);
    drawTopBar(game);
    // Room banner, top-left so the foes own the centre.
    const banner = combat.tier === 'boss' ? '👑 BOSS — The Ashen King'
      : combat.tier === 'elite' ? '💀 ELITE BATTLE' : '⚔ BATTLE';
    pill(ctx, 18, 72, `${banner}   •   Turn ${combat.turn}`,
      { size: 17, color: combat.tier === 'boss' ? PALETTE.gold : PALETTE.ink, edge: PALETTE.ember });
    // Combat log panel under the banner.
    const logs = combat.log.slice(-3);
    if (logs.length > 0) {
      ctx.fillStyle = 'rgba(14,9,6,0.62)';
      rr(ctx, 18, 116, 318, 22 + logs.length * 19, 9);
      ctx.fill();
      ctx.strokeStyle = 'rgba(74,54,38,0.8)';
      ctx.lineWidth = 1.2;
      rr(ctx, 18, 116, 318, 22 + logs.length * 19, 9);
      ctx.stroke();
      logs.forEach((line, i) => text(ctx, line, 30, 134 + i * 19, 13, PALETTE.inkDim, 'left'));
    }
    // Enemies.
    for (const e of combat.enemies) {
      if (!e.alive) continue;
      const hovered = game.hoverZone && game.hoverZone.action === 'enemy'
        && game.hoverZone.data === combat.enemies.indexOf(e);
      drawEnemy(e, hovered, t);
      const r = ENEMY_R * (e.boss ? 1.32 : e.elite ? 1.16 : 1);
      zones.push({
        x: e.x - r - 14, y: e.y - r - 84, w: (r + 14) * 2, h: r * 2 + 190,
        action: 'enemy', data: combat.enemies.indexOf(e),
      });
    }
    drawPlayerFigure(game, t);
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
    displayText(ctx, `${combat.energy}`, 92, 608, 32, PALETTE.energy);
    text(ctx, `/${combat.energyMax} ENERGY`, 92, 640, 11, PALETTE.inkDim, 'center', 'bold');
    // Piles.
    drawPile(24, 482, combat.piles.draw.length, 'DRAW', 'pile-draw');
    drawPile(1190, 482, combat.piles.discard.length, 'DISCARD', 'pile-discard');
    text(ctx, `Exhaust ${combat.piles.exhaust.length}`, 1223, 592, 12, PALETTE.inkFaint, 'center', 'bold');
    // End Turn.
    const endDisabled = !!combat.result;
    button(1082, 632, 174, 52, 'End Turn  [E]', 'end-turn', null,
      { disabled: endDisabled, accent: PALETTE.ember, size: 19 });
    // Hand. Wide hands compress so every card stays on screen.
    const hand = combat.piles.hand;
    const spacing = hand.length > 1
      ? Math.min(HAND_SPACING, (1120 - CARD_W) / (hand.length - 1))
      : HAND_SPACING;
    const totalW = hand.length * spacing - (spacing - CARD_W);
    const startX = 652 - totalW / 2;
    let selectedRect = null;
    hand.forEach((inst, i) => {
      const x = startX + i * spacing;
      const hovered = game.hoverZone && game.hoverZone.action === 'play-card' && game.hoverZone.data === i;
      const selected = combat.selected === i;
      const stats = cardStats(inst);
      // A selected detonate card shows its predicted payoff on the card itself.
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
      if (selected) selectedRect = rect;
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: 'play-card', data: i });
      text(ctx, `[${i + 1}]`, x + CARD_W / 2, HAND_Y + CARD_H + 13, 11, PALETTE.inkFaint, 'center');
    });
    // Targeting arc from the selected card to its likely target.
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
    // Hint bar above the hand.
    let hint = 'Click a card to play it  •  Number keys play cards  •  E ends your turn';
    let hintColor = PALETTE.inkDim;
    if (combat.selected >= 0 && hand[combat.selected]) {
      const sel = cardStats(hand[combat.selected]);
      if (sel.dmgPerBurn) {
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
    pill(ctx, 652 - hintW / 2, 462, hint, { size: 14.5, color: hintColor, edge: PALETTE.ember });
    // Floating damage numbers, outlined so they land.
    for (const f of combat.floats) {
      ctx.globalAlpha = Math.max(0, Math.min(1, f.life));
      displayText(ctx, f.text, f.x, f.y - (1 - f.life) * 40, (f.size || 20) + 5, f.color);
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawPile(x, y, count, label, action) {
    // A little stacked-deck look: two offset card backs.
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

  function drawMap(game, t) {
    const run = game.run;
    drawTopBar(game);
    displayText(ctx, 'THE ASH-WASTE — choose your next room', 640, 94, 27, PALETTE.ink);
    text(ctx, 'Click a glowing room to travel there. Elites and treasure grant relics; the road ends at the Ashen King.',
      640, 124, 15, PALETTE.inkDim, 'center');
    const map = run.map;
    const avail = availableNodes(map).map((n) => n.id);
    // Map panel: a filled parchment of the waste, not an empty box.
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
    // Ember sun glow behind the boss end of the road.
    const sun = ctx.createRadialGradient(1105, 353, 20, 1105, 353, 340);
    sun.addColorStop(0, 'rgba(232,106,44,0.30)');
    sun.addColorStop(1, 'rgba(232,106,44,0)');
    ctx.fillStyle = sun;
    ctx.fillRect(64, 140, 1152, 462);
    // Ruined skyline along the panel floor.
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
    // Ash drifts: deterministic speckles so the panel reads as terrain.
    for (let i = 0; i < 260; i += 1) {
      const ax = 80 + ((i * 173) % 1120);
      const ay = 156 + ((i * 97) % 430);
      ctx.fillStyle = i % 5 === 0 ? 'rgba(255,179,71,0.35)' : 'rgba(201,180,154,0.16)';
      ctx.beginPath();
      ctx.arc(ax, ay, i % 5 === 0 ? 2.2 : 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    // Faint column guides under each room column.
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
    // Roads: glow underlay, travelled roads brighter.
    for (const col of map.columns) {
      for (const node of col) {
        for (const linkId of node.links) {
          const target = map.columns.flat().find((n) => n.id === linkId);
          if (!target) continue;
          const travelled = node.cleared && (target.cleared || map.currentId === target.id);
          const toAvail = map.currentId === node.id && avail.includes(target.id);
          ctx.strokeStyle = toAvail ? 'rgba(255,179,71,0.45)' : travelled ? 'rgba(255,179,71,0.28)' : 'rgba(107,84,58,0.3)';
          ctx.lineWidth = 9;
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.strokeStyle = toAvail ? PALETTE.emberBright : travelled ? PALETTE.mapRoadDone : PALETTE.mapRoad;
          ctx.lineWidth = 3.5;
          ctx.setLineDash(travelled || toAvail ? [] : [7, 6]);
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }
      }
    }
    // Nodes.
    for (const col of map.columns) {
      for (const node of col) {
        const isAvail = avail.includes(node.id);
        const isCurrent = map.currentId === node.id;
        const isDone = node.cleared;
        const r = node.type === 'boss' ? 56 : node.type === 'elite' ? 46 : 42;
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
        const nodeGrad = ctx.createRadialGradient(node.x - r * 0.3, node.y - r * 0.35, 4, node.x, node.y, r);
        nodeGrad.addColorStop(0, isDone ? '#54432a' : isAvail ? '#7d5327' : '#37291b');
        nodeGrad.addColorStop(1, isDone ? '#33270f' : isAvail ? '#4a3220' : '#1d140d');
        ctx.fillStyle = nodeGrad;
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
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
          isDone ? PALETTE.inkFaint : PALETTE.ink, 'center');
        if (isDone) text(ctx, '✓', node.x + r * 0.72, node.y - r * 0.72, 17, PALETTE.good, 'center', 'bold');
        // Label pill under the node.
        const label = NODE_LABELS[node.type] + (node.type === 'boss' ? ' — Ashen King' : node.type === 'treasure' ? ' — relic' : node.type === 'elite' ? ' — relic' : '');
        ctx.font = 'bold 13.5px Georgia, serif';
        const lw = ctx.measureText(label).width + 22;
        pill(ctx, node.x - lw / 2, node.y + r + 8, label,
          { size: 13.5, color: isAvail ? PALETTE.ink : PALETTE.inkFaint, edge: node.type === 'treasure' ? PALETTE.gold : isAvail ? PALETTE.ember : PALETTE.panelEdge });
        if (isCurrent) displayText(ctx, '▼ YOU ARE HERE', node.x, node.y - r - 18, 14, PALETTE.energy);
        if (isAvail) zones.push({ x: node.x - r, y: node.y - r, w: r * 2, h: r * 2, action: 'map-node', data: node.id });
      }
    }
    // Run summary + legend, so the build's depth shows on the map too.
    const relicNames = run.relics.map((id) => relicDef(id).name).join(', ') || 'none yet';
    const summary = `Deck ${run.deck.length} cards  •  Relics: ${relicNames}  •  HP ${run.hp}/${run.maxHp}`;
    ctx.font = 'bold 15px Georgia, serif';
    const sw = ctx.measureText(summary).width + 34;
    pill(ctx, 640 - sw / 2, 612, summary, { size: 15, color: PALETTE.gold, edge: PALETTE.gold });
    const legend = '⚔ Battle    💀 Elite (relic)    🔥 Rest (heal / upgrade)    💎 Treasure (relic)    ? Event    👑 Boss';
    ctx.font = 'bold 15px Georgia, serif';
    const lw2 = ctx.measureText(legend).width + 34;
    pill(ctx, 640 - lw2 / 2, 654, legend, { size: 15, color: PALETTE.inkDim });
  }

  function drawTitle(game, t) {
    const run = game.run;
    // Keeper left, the King looming right — the whole story in one frame.
    drawKeeper(196, 648, 1.55, t);
    const king = {
      defId: 'ashen_king', x: 1086, y: 392, boss: true, elite: false,
      burn: 0, telegraph: null, color: '#e8b13c', glyph: '👑',
    };
    ctx.save();
    ctx.globalAlpha = 0.92;
    drawCreature(king, t);
    ctx.restore();
    displayText(ctx, 'EMBERFALL', 640, 150, 88, PALETTE.emberBright);
    displayText(ctx, 'E X P E D I T I O N', 640, 216, 34, PALETTE.ink);
    text(ctx, 'A lone ember-keeper crosses the cursed ash-waste to dethrone the Ashen King.',
      640, 262, 18, PALETTE.ink, 'center', 'bold');
    displayText(ctx, 'Stack Burn  →  DETONATE  →  stagger their biggest attack', 640, 300, 21, PALETTE.emberBright);
    // Feature strip: the game's depth, readable at a glance.
    const features = ['🂡 29 CARDS', '⚔ 3 FOES + ELITE + BOSS', '🏆 6 RELICS', '🗺 BRANCHING MAP', '🔥 3 CARD FAMILIES'];
    ctx.font = 'bold 15px Georgia, serif';
    const widths = features.map((f) => ctx.measureText(f).width + 28);
    let fx = 640 - (widths.reduce((a, b) => a + b, 0) + (features.length - 1) * 12) / 2;
    features.forEach((f, i) => {
      pill(ctx, fx, 338, f, { size: 15, color: PALETTE.ink, edge: PALETTE.ember });
      fx += widths[i] + 12;
    });
    button(500, 408, 280, 58, '▶  Begin Expedition', 'begin', null, { size: 22, accent: PALETTE.ember });
    text(ctx, 'Mouse + keyboard  •  Click a card, then an enemy  •  1–9 play cards, E ends turn',
      640, 502, 14, PALETTE.inkDim, 'center');
    text(ctx, `Seed ${run.seed}  •  3 energy a turn  •  5 cards drawn  •  Every enemy shows its intent`,
      640, 528, 14, PALETTE.inkFaint, 'center');
    button(1120, 11, 140, 38, isMuted() ? '🔇 Muted' : '🔊 Sound', 'mute', null, { size: 14 });
  }

  function drawReward(game) {
    const run = game.run;
    drawTopBar(game);
    displayText(ctx, game.reward.treasure ? '💎 TREASURE — choose a card' : game.reward.elite ? '💀 ELITE FELLED — choose a card' : '🏆 BATTLE WON — choose a card',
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
    // Your deck so far, as mini card backs — the build you are adding to.
    text(ctx, `YOUR DECK (${run.deck.length}) — 29 cards across Ember, Gale and Stone; build around Burn, then detonate it.`,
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
      text(ctx, CARD_GLYPH[stats.id] || FAMILY_GLYPH[stats.family], mx + miniW / 2, 652, 21, PALETTE.ink, 'center');
      text(ctx, String(stats.cost), mx + miniW / 2, 680, 12, PALETTE.energy, 'center', 'bold');
    });
  }

  function drawRest(game) {
    const run = game.run;
    drawTopBar(game);
    displayText(ctx, '🔥 CAMPFIRE — rest a while', 640, 104, 32, PALETTE.emberBright);
    const heal = Math.floor(run.maxHp * 0.3);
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
    const perRow = 7;
    const w = 140;
    const h = 181;
    const gap = 14;
    const totalW = perRow * (w + gap) - gap;
    const startX = 640 - totalW / 2;
    run.deck.forEach((inst, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const x = startX + col * (w + gap);
      const y = 176 + row * (h + gap);
      if (y + h > 628) return; // very large decks: the first rows stay clickable
      const hovered = game.hoverZone && game.hoverZone.action === action && game.hoverZone.data === i;
      const rect = drawCard(x, y, inst, { w, h, hovered });
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action, data: i });
    });
  }

  function drawEvent(game) {
    const ev = game.event;
    drawTopBar(game);
    displayText(ctx, ev.title, 640, 122, 34, PALETTE.emberBright);
    ctx.fillStyle = 'rgba(14,9,6,0.62)';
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

  function drawEnd(game, victory, t) {
    const run = game.run;
    const s = run.stats;
    if (victory) drawKeeper(300, 620, 1.35, t);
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
      ['Damage taken', `${s.damageTaken}`],
      ['Relics gathered', `${run.relics.length} / 6`],
      ['Deck size', `${run.deck.length} cards`],
      ['Seed', `${run.seed}`],
    ];
    const px = victory ? 500 : 440;
    ctx.fillStyle = 'rgba(20,13,9,0.85)';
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

  function draw(game, t) {
    zones.length = 0;
    ctx.clearRect(0, 0, W, H);
    drawBackground(t);
    switch (game.screen) {
      case SCREEN_TITLE: drawTitle(game, t); break;
      case SCREEN_MAP: drawMap(game, t); break;
      case SCREEN_COMBAT: drawCombat(game, t); break;
      case SCREEN_REWARD: drawReward(game); break;
      case SCREEN_REST: drawRest(game); break;
      case SCREEN_EVENT: drawEvent(game); break;
      case SCREEN_VICTORY: drawEnd(game, true, t); break;
      case SCREEN_DEFEAT: drawEnd(game, false, t); break;
      default: drawTitle(game, t); break;
    }
    return zones;
  }

  return { draw, zones };
}
