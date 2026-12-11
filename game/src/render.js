// All canvas drawing for Emberfall Expedition. The renderer paints one screen at
// a time and registers the clickable zones for that frame; main.js dispatches
// clicks by zone action. Logical field is 1280x720, scaled by CSS.
import {
  W, H, PALETTE, FAMILY, CARD_W, CARD_H, HAND_Y, HAND_SPACING,
  ENEMY_R, MAP_LEFT, MAP_RIGHT,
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
  }
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, h / 2);
  ctx.stroke();
}

const FAMILY_GLYPH = { ember: '🔥', gale: '🍃', stone: '🗿' };

// ---- the renderer ----------------------------------------------------------

export function createRenderer(canvas) {
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  const zones = [];
  // Fixed drifting embers for the background (seeded once, so shots are stable).
  let seed = 1234567;
  const embers = [];
  for (let i = 0; i < 40; i += 1) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    embers.push({ x: (seed % 1280), y: (seed >> 7) % 720, r: 1 + (seed % 3), s: 0.2 + (seed % 10) / 25 });
  }

  function drawBackground(t) {
    const g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, '#241a12');
    g.addColorStop(0.6, PALETTE.bg);
    g.addColorStop(1, PALETTE.bgDeep);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
    for (const e of embers) {
      const y = ((e.y - t * e.s * 12) % H + H) % H;
      ctx.globalAlpha = 0.25 + 0.2 * Math.sin(t + e.x);
      ctx.fillStyle = '#e86a2c';
      ctx.beginPath();
      ctx.arc(e.x, y, e.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  function button(x, y, w, h, label, action, data, opts = {}) {
    const hover = opts.hover;
    ctx.fillStyle = opts.disabled ? '#3a2f26' : (hover ? '#5a3d22' : '#3d2c1c');
    rr(ctx, x, y, w, h, 8);
    ctx.fill();
    ctx.strokeStyle = opts.accent || PALETTE.panelEdge;
    ctx.lineWidth = 2;
    rr(ctx, x, y, w, h, 8);
    ctx.stroke();
    text(ctx, label, x + w / 2, y + h / 2 + 1, opts.size || 18, opts.disabled ? PALETTE.inkFaint : PALETTE.ink, 'center', 'bold');
    zones.push({ x, y, w, h, action, data });
    return { x, y, w, h };
  }

  function drawTopBar(game) {
    const run = game.run;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, W, 56);
    // HP.
    text(ctx, '❤', 22, 30, 20, PALETTE.hp);
    bar(ctx, 48, 18, 220, 22, run.hp / run.maxHp, PALETTE.hp, PALETTE.hpBg);
    text(ctx, `${run.hp} / ${run.maxHp}`, 158, 30, 15, PALETTE.ink, 'center', 'bold');
    // Floor / progress.
    const prog = mapProgress(run.map);
    text(ctx, `Floor ${run.floor}  •  Rooms ${prog.done}/${prog.total}  •  Foes slain ${run.stats.kills}`, 320, 30, 15, PALETTE.inkDim, 'left');
    // Relics.
    let rx = 700;
    for (const id of run.relics) {
      const relic = relicDef(id);
      ctx.fillStyle = '#2a2019';
      rr(ctx, rx, 12, 32, 32, 6);
      ctx.fill();
      ctx.strokeStyle = PALETTE.panelEdge;
      rr(ctx, rx, 12, 32, 32, 6);
      ctx.stroke();
      text(ctx, relic.glyph, rx + 16, 29, 18, PALETTE.ink, 'center');
      rx += 38;
    }
    text(ctx, `Deck ${run.deck.length}`, 1080, 30, 15, PALETTE.inkDim, 'right');
    button(1120, 10, 140, 36, isMuted() ? '🔇 Muted' : '🔊 Sound', 'mute', null, { size: 14 });
  }

  function drawCard(x, y, inst, opts = {}) {
    const card = cardStats(inst);
    const fam = FAMILY[card.family];
    const w = opts.w || CARD_W;
    const h = opts.h || CARD_H;
    const hovered = opts.hovered;
    const selected = opts.selected;
    const dim = opts.dim;
    const cy = hovered ? y - 24 : y;
    ctx.save();
    if (dim) ctx.globalAlpha = 0.45;
    // Body.
    const grad = ctx.createLinearGradient(x, cy, x, cy + h);
    grad.addColorStop(0, fam.deep);
    grad.addColorStop(0.45, PALETTE.cardBack);
    grad.addColorStop(1, '#1a130e');
    ctx.fillStyle = grad;
    rr(ctx, x, cy, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = selected ? PALETTE.energy : (hovered ? fam.bright : fam.color);
    ctx.lineWidth = selected || hovered ? 3 : 2;
    rr(ctx, x, cy, w, h, 10);
    ctx.stroke();
    // Cost orb.
    ctx.fillStyle = PALETTE.energy;
    ctx.beginPath();
    ctx.arc(x + 20, cy + 20, 15, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#7a5a10';
    ctx.lineWidth = 2;
    ctx.stroke();
    text(ctx, String(card.cost), x + 20, cy + 21, 17, '#241a08', 'center', 'bold');
    // Name.
    text(ctx, card.name, x + w / 2, cy + 52, 15, PALETTE.ink, 'center', 'bold');
    text(ctx, `${fam.label} • ${card.type}`, x + w / 2, cy + 72, 11, fam.bright, 'center');
    // Art glyph.
    text(ctx, FAMILY_GLYPH[card.family], x + w / 2, cy + 108, 34, PALETTE.ink, 'center');
    // Text (a detonate preview replaces the printed text while the card is selected).
    wrapText(ctx, opts.textOverride || card.text, x + 12, cy + 146, w - 24, 12.5, opts.textOverride ? PALETTE.emberBright : PALETTE.inkDim, 15);
    if (inst.upgraded) text(ctx, '★', x + w - 16, cy + 20, 16, PALETTE.gold, 'center');
    ctx.restore();
    return { x, y: cy, w, h };
  }

  function drawEnemy(e, hovered) {
    const intent = intentLabel(e);
    // Intent bubble — big, so the number reads at a glance in a screenshot.
    const ix = e.x;
    const iy = e.y - ENEMY_R - 42;
    ctx.fillStyle = intent.kind === 'big' ? '#5a1a1a' : '#2a2019';
    rr(ctx, ix - 44, iy - 20, 88, 40, 9);
    ctx.fill();
    ctx.strokeStyle = intent.kind === 'big' ? PALETTE.danger : PALETTE.panelEdge;
    ctx.lineWidth = intent.kind === 'big' ? 3 : 2;
    rr(ctx, ix - 44, iy - 20, 88, 40, 9);
    ctx.stroke();
    text(ctx, `${intent.icon} ${intent.text}`, ix, iy + 1, 19, intent.kind === 'big' ? '#ffb3b3' : PALETTE.ink, 'center', 'bold');
    // The warning sits below the bubble, clear of the top bar.
    if (intent.kind === 'big') text(ctx, intent.telegraphed ? 'INCOMING!' : 'CHARGING', ix, iy + 32, 12, PALETTE.danger, 'center', 'bold');
    // Body circle. A burning foe wears an ember ring.
    if (e.burn > 0) {
      ctx.strokeStyle = PALETTE.emberBright;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(e.x, e.y, ENEMY_R + 4, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = e.color;
    ctx.beginPath();
    ctx.arc(e.x, e.y, ENEMY_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = hovered ? PALETTE.energy : 'rgba(0,0,0,0.55)';
    ctx.lineWidth = hovered ? 4 : 3;
    ctx.stroke();
    if (e.elite) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(e.x, e.y, ENEMY_R + 7, 0, Math.PI * 2);
      ctx.stroke();
    }
    text(ctx, e.glyph, e.x, e.y + 2, 40, '#ffffff', 'center');
    // Name + HP.
    text(ctx, e.name + (e.elite ? ' (Elite)' : ''), e.x, e.y + ENEMY_R + 18, 15, PALETTE.ink, 'center', 'bold');
    bar(ctx, e.x - 52, e.y + ENEMY_R + 30, 104, 12, e.hp / e.maxHp, PALETTE.hp, PALETTE.hpBg);
    text(ctx, `${e.hp}/${e.maxHp}`, e.x, e.y + ENEMY_R + 37, 10, PALETTE.ink, 'center', 'bold');
    // Status line: block / vulnerable / strength / thorns (burn gets its own badge).
    const bits = [];
    if (e.block > 0) bits.push(`🛡${e.block}`);
    if (e.vuln > 0) bits.push(`💔${e.vuln}`);
    if (e.strength > 0) bits.push(`▲${e.strength}`);
    if (e.thorns > 0) bits.push(`🌵${e.thorns}`);
    if (bits.length > 0) text(ctx, bits.join('  '), e.x, e.y + ENEMY_R + 56, 13, PALETTE.inkDim, 'center');
    // Burn badge: big flame number, impossible to miss.
    if (e.burn > 0) {
      const by = e.y + ENEMY_R + 78;
      ctx.fillStyle = '#8a3413';
      rr(ctx, e.x - 42, by - 15, 84, 30, 9);
      ctx.fill();
      ctx.strokeStyle = PALETTE.emberBright;
      ctx.lineWidth = 2;
      rr(ctx, e.x - 42, by - 15, 84, 30, 9);
      ctx.stroke();
      text(ctx, `🔥 ${e.burn}`, e.x, by + 1, 18, '#ffd9a8', 'center', 'bold');
    }
  }

  function drawPlayerFigure(game) {
    const combat = game.combat;
    const px = 270;
    const py = 380;
    // Cloak.
    ctx.fillStyle = '#3a2a4a';
    ctx.beginPath();
    ctx.moveTo(px, py - 62);
    ctx.quadraticCurveTo(px + 34, py - 20, px + 30, py + 34);
    ctx.lineTo(px - 30, py + 34);
    ctx.quadraticCurveTo(px - 34, py - 20, px, py - 62);
    ctx.fill();
    ctx.strokeStyle = '#6a4a8a';
    ctx.lineWidth = 2;
    ctx.stroke();
    // Hood + face.
    ctx.fillStyle = '#2a1a3a';
    ctx.beginPath();
    ctx.arc(px, py - 48, 22, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(px - 7, py - 50, 3.5, 0, Math.PI * 2);
    ctx.arc(px + 7, py - 50, 3.5, 0, Math.PI * 2);
    ctx.fill();
    // Ember staff flame.
    ctx.fillStyle = '#e86a2c';
    ctx.beginPath();
    ctx.arc(px + 44, py - 70, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.arc(px + 44, py - 70, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#6b543a';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(px + 44, py - 62);
    ctx.lineTo(px + 44, py + 20);
    ctx.stroke();
    text(ctx, 'The Ember-Keeper', px, py + 56, 15, PALETTE.ink, 'center', 'bold');
    // Block / powers / vulnerable.
    const bits = [];
    if (combat) {
      if (combat.block > 0) bits.push(`🛡 Block ${combat.block}`);
      if (combat.thorns > 0) bits.push(`🌵 Thorns ${combat.thorns}`);
      if (combat.strength > 0) bits.push(`▲ Str ${combat.strength}`);
      if (combat.vuln > 0) bits.push(`💔 Vulnerable`);
      const powers = Object.keys(combat.powers);
      if (powers.length > 0) bits.push(`✦ ${powers.map((p) => p === 'emberheart' ? 'Emberheart' : p === 'stoneskin' ? 'Stoneskin' : 'Kindling').join(' · ')}`);
    }
    if (bits.length > 0) text(ctx, bits.join('   '), px, py + 78, 13, PALETTE.inkDim, 'center');
  }

  function drawCombat(game, t) {
    const run = game.run;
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
    const sx = shake ? (Math.sin(t * 47) * shake) : 0;
    const sy = shake ? (Math.cos(t * 39) * shake) : 0;
    ctx.save();
    ctx.translate(sx, sy);
    drawTopBar(game);
    // Room banner.
    text(ctx, combat.tier === 'boss' ? '👑 BOSS — The Ashen King' : combat.tier === 'elite' ? '💀 ELITE BATTLE' : '⚔ BATTLE', 640, 84, 20, combat.tier === 'boss' ? PALETTE.gold : PALETTE.inkDim, 'center', 'bold');
    text(ctx, `Turn ${combat.turn}`, 640, 108, 14, PALETTE.inkFaint, 'center');
    // Enemies.
    for (const e of combat.enemies) {
      if (!e.alive) continue;
      const hovered = game.hoverZone && game.hoverZone.action === 'enemy' && game.hoverZone.data === combat.enemies.indexOf(e);
      drawEnemy(e, hovered);
      zones.push({ x: e.x - ENEMY_R, y: e.y - ENEMY_R - 50, w: ENEMY_R * 2, h: ENEMY_R * 2 + 160, action: 'enemy', data: combat.enemies.indexOf(e) });
    }
    drawPlayerFigure(game);
    // Combat log (last 3 lines).
    const logs = combat.log.slice(-3);
    logs.forEach((line, i) => text(ctx, line, 20, 92 + i * 18, 13, PALETTE.inkFaint, 'left'));
    // Energy orb.
    ctx.fillStyle = '#3d2c1c';
    ctx.beginPath();
    ctx.arc(96, 610, 36, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = PALETTE.energy;
    ctx.lineWidth = 3;
    ctx.stroke();
    text(ctx, `${combat.energy}`, 96, 600, 26, PALETTE.energy, 'center', 'bold');
    text(ctx, `/${combat.energyMax} ENERGY`, 96, 630, 10, PALETTE.inkDim, 'center');
    // Piles.
    drawPile(30, 500, combat.piles.draw.length, 'DRAW', 'pile-draw');
    drawPile(1190, 500, combat.piles.discard.length, 'DISCARD', 'pile-discard');
    text(ctx, `Exhaust ${combat.piles.exhaust.length}`, 1220, 600, 12, PALETTE.inkFaint, 'center');
    // End Turn.
    const endDisabled = !!combat.result;
    button(1090, 640, 160, 44, 'End Turn  [E]', 'end-turn', null, { disabled: endDisabled, accent: PALETTE.ember });
    // Hand. Wide hands compress so every card stays on screen.
    const hand = combat.piles.hand;
    const spacing = hand.length > 1
      ? Math.min(HAND_SPACING, (1180 - CARD_W) / (hand.length - 1))
      : HAND_SPACING;
    const totalW = hand.length * spacing - (spacing - CARD_W);
    const startX = 640 - totalW / 2 + 4;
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
      const rect = drawCard(x, HAND_Y, inst, { hovered, selected, dim: stats.cost > combat.energy && !selected, textOverride });
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: 'play-card', data: i });
      text(ctx, `[${i + 1}]`, x + CARD_W / 2, HAND_Y + CARD_H + 14, 11, PALETTE.inkFaint, 'center');
    });
    if (combat.selected >= 0) {
      const sel = cardStats(hand[combat.selected]);
      if (sel && sel.dmgPerBurn) {
        const preview = detonatePreviewFor(sel);
        if (preview) {
          text(ctx, `Burnout will detonate ${preview.target.name}: ${preview.burn} Burn → ${preview.dmg} damage, clears Burn${preview.stagger ? ' — and STAGGERS its charging attack!' : ''}. Click an enemy to detonate.`, 640, 486, 14, PALETTE.emberBright, 'center', 'bold');
        } else {
          text(ctx, 'Choose a target — click an enemy, or click the card again to play it on yourself.', 640, 486, 14, PALETTE.energy, 'center', 'bold');
        }
      } else {
        text(ctx, 'Choose a target — click an enemy, or click the card again to play it on yourself.', 640, 486, 14, PALETTE.energy, 'center', 'bold');
      }
    } else {
      text(ctx, 'Click a card to play it  •  Number keys play cards  •  E ends your turn', 640, 486, 13, PALETTE.inkFaint, 'center');
    }
    // Floating damage numbers.
    for (const f of combat.floats) {
      ctx.globalAlpha = Math.max(0, f.life);
      text(ctx, f.text, f.x, f.y - (1 - f.life) * 34, f.size || 20, f.color, 'center', 'bold');
      ctx.globalAlpha = 1;
    }
    ctx.restore();
  }

  function drawPile(x, y, count, label, action) {
    ctx.fillStyle = '#2a2019';
    rr(ctx, x, y, 60, 84, 6);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    rr(ctx, x, y, 60, 84, 6);
    ctx.stroke();
    text(ctx, String(count), x + 30, y + 36, 20, PALETTE.ink, 'center', 'bold');
    text(ctx, label, x + 30, y + 64, 10, PALETTE.inkDim, 'center');
    zones.push({ x, y, w: 60, h: 84, action, data: null });
  }

  function drawMap(game) {
    const run = game.run;
    drawTopBar(game);
    text(ctx, 'THE ASH-WASTE — choose your next room', 640, 92, 24, PALETTE.ink, 'center', 'bold');
    text(ctx, 'Click a glowing room to travel there. The road ends at the Ashen King.', 640, 120, 14, PALETTE.inkDim, 'center');
    const map = run.map;
    const avail = availableNodes(map).map((n) => n.id);
    // Roads.
    ctx.strokeStyle = PALETTE.mapRoad;
    ctx.lineWidth = 3;
    for (const col of map.columns) {
      for (const node of col) {
        for (const linkId of node.links) {
          const target = map.columns.flat().find((n) => n.id === linkId);
          if (!target) continue;
          ctx.beginPath();
          ctx.moveTo(node.x, node.y);
          ctx.lineTo(target.x, target.y);
          ctx.stroke();
        }
      }
    }
    // Nodes.
    for (const col of map.columns) {
      for (const node of col) {
        const isAvail = avail.includes(node.id);
        const isCurrent = map.currentId === node.id;
        const isDone = node.cleared;
        const r = node.type === 'boss' ? 34 : 26;
        ctx.fillStyle = isDone ? '#3a2f1a' : isAvail ? '#5a3d22' : '#241c15';
        ctx.beginPath();
        ctx.arc(node.x, node.y, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isCurrent ? PALETTE.energy : isAvail ? PALETTE.emberBright : PALETTE.panelEdge;
        ctx.lineWidth = isAvail || isCurrent ? 3 : 2;
        ctx.stroke();
        text(ctx, NODE_GLYPHS[node.type], node.x, node.y + 1, node.type === 'boss' ? 30 : 22, isDone ? PALETTE.inkFaint : PALETTE.ink, 'center');
        text(ctx, NODE_LABELS[node.type], node.x, node.y + r + 16, 13, isAvail ? PALETTE.ink : PALETTE.inkFaint, 'center', isAvail ? 'bold' : 'normal');
        if (isCurrent) text(ctx, '▼ YOU', node.x, node.y - r - 14, 12, PALETTE.energy, 'center', 'bold');
        if (isAvail) zones.push({ x: node.x - r, y: node.y - r, w: r * 2, h: r * 2, action: 'map-node', data: node.id });
      }
    }
    // Legend.
    const legend = '⚔ Battle   💀 Elite (drops a relic)   🔥 Rest (heal or upgrade)   💎 Treasure (relic)   ? Event   👑 Boss';
    text(ctx, legend, 640, 668, 14, PALETTE.inkDim, 'center');
  }

  function drawTitle(game) {
    const run = game.run;
    // Big ember sun.
    const g = ctx.createRadialGradient(640, 250, 10, 640, 250, 190);
    g.addColorStop(0, 'rgba(232,106,44,0.55)');
    g.addColorStop(1, 'rgba(232,106,44,0)');
    ctx.fillStyle = g;
    ctx.fillRect(380, 40, 520, 420);
    text(ctx, '🔥', 640, 210, 64, PALETTE.ink, 'center');
    text(ctx, 'EMBERFALL', 640, 320, 72, PALETTE.emberBright, 'center', 'bold');
    text(ctx, 'E X P E D I T I O N', 640, 372, 30, PALETTE.ink, 'center', 'bold');
    text(ctx, 'A lone ember-keeper crosses the cursed ash-waste.', 640, 412, 17, PALETTE.inkDim, 'center');
    text(ctx, 'Build your deck. Burn your foes. Dethrone the Ashen King.', 640, 438, 17, PALETTE.inkDim, 'center');
    button(520, 480, 240, 52, '▶  Begin Expedition', 'begin', null, { size: 20, accent: PALETTE.ember });
    text(ctx, 'Mouse + keyboard  •  Click a card, then an enemy  •  1–9 play cards, E ends turn', 640, 560, 13, PALETTE.inkFaint, 'center');
    text(ctx, `Seed ${run.seed}  •  3 energy a turn  •  5 cards drawn  •  Burn them before they burn you`, 640, 584, 13, PALETTE.inkFaint, 'center');
    button(1120, 10, 140, 36, isMuted() ? '🔇 Muted' : '🔊 Sound', 'mute', null, { size: 14 });
  }

  function drawReward(game) {
    const run = game.run;
    drawTopBar(game);
    text(ctx, game.reward.treasure ? 'TREASURE — choose a card' : 'BATTLE WON — choose a card', 640, 100, 28, PALETTE.good, 'center', 'bold');
    text(ctx, 'Add one card to your deck, or skip. Elites and treasure also grant a relic.', 640, 132, 15, PALETTE.inkDim, 'center');
    const cards = game.reward.cards;
    const totalW = cards.length * (CARD_W + 24);
    const startX = 640 - totalW / 2;
    cards.forEach((inst, i) => {
      const x = startX + i * (CARD_W + 24);
      const hovered = game.hoverZone && game.hoverZone.action === 'reward-card' && game.hoverZone.data === i;
      const rect = drawCard(x, 220, inst, { hovered });
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action: 'reward-card', data: i });
      text(ctx, `[${i + 1}]`, x + CARD_W / 2, 430, 12, PALETTE.inkFaint, 'center');
    });
    button(560, 480, 160, 46, 'Skip  [S]', 'reward-skip', null, { size: 17 });
    if (game.reward.relic) {
      const relic = relicDef(game.reward.relic);
      text(ctx, `🏆 Relic gained: ${relic.name} — ${relic.text}`, 640, 556, 16, PALETTE.gold, 'center', 'bold');
    }
  }

  function drawRest(game) {
    const run = game.run;
    drawTopBar(game);
    text(ctx, '🔥 CAMPFIRE — rest a while', 640, 100, 28, PALETTE.emberBright, 'center', 'bold');
    const heal = Math.floor(run.maxHp * 0.3);
    if (!game.restUpgrading) {
      text(ctx, 'The fire is warm and the ash keeps its distance. For now.', 640, 136, 15, PALETTE.inkDim, 'center');
      button(380, 220, 220, 90, `Rest — Heal ${heal} HP`, 'rest-heal', null, { size: 18, accent: PALETTE.good });
      button(680, 220, 220, 90, 'Smith — Upgrade a card', 'rest-upgrade', null, { size: 18, accent: PALETTE.ember });
      text(ctx, 'Choose one. The road waits for no keeper.', 640, 360, 14, PALETTE.inkFaint, 'center');
    } else {
      text(ctx, 'Choose a card to upgrade — it grows stronger for the rest of the run.', 640, 136, 15, PALETTE.inkDim, 'center');
      drawDeckGrid(game, 'upgrade-pick');
      button(560, 640, 160, 44, '← Back', 'rest-back', null, { size: 16 });
    }
  }

  function drawDeckGrid(game, action) {
    const run = game.run;
    const perRow = 7;
    const w = 130;
    const h = 170;
    const gap = 14;
    const totalW = perRow * (w + gap) - gap;
    const startX = 640 - totalW / 2;
    run.deck.forEach((inst, i) => {
      const row = Math.floor(i / perRow);
      const col = i % perRow;
      const x = startX + col * (w + gap);
      const y = 180 + row * (h + gap);
      const hovered = game.hoverZone && game.hoverZone.action === action && game.hoverZone.data === i;
      const rect = drawCard(x, y, inst, { w, h, hovered });
      zones.push({ x: rect.x, y: rect.y, w: rect.w, h: rect.h, action, data: i });
    });
  }

  function drawEvent(game) {
    const run = game.run;
    const ev = game.event;
    drawTopBar(game);
    text(ctx, ev.title, 640, 120, 30, PALETTE.emberBright, 'center', 'bold');
    wrapText(ctx, ev.story, 340, 190, 600, 17, PALETTE.ink, 26);
    if (!ev.outcome) {
      ev.options.forEach((opt, i) => {
        const y = 360 + i * 84;
        button(390, y, 500, 64, opt.label, 'event-option', i, { size: 17 });
        text(ctx, opt.hint, 640, y + 48, 12, PALETTE.inkFaint, 'center');
      });
    } else {
      wrapText(ctx, ev.outcome, 340, 360, 600, 17, PALETTE.good, 26);
      button(560, 480, 160, 48, 'Continue  →', 'event-continue', null, { size: 17, accent: PALETTE.ember });
    }
  }

  function drawEnd(game, victory) {
    const run = game.run;
    const s = run.stats;
    text(ctx, victory ? '👑 THE ASHEN KING FALLS' : '💀 THE EMBER DIES', 640, 150, 44, victory ? PALETTE.gold : PALETTE.danger, 'center', 'bold');
    text(ctx, victory
      ? 'The waste cools. Dawn breaks over Emberfall at last.'
      : 'The ash closes over another keeper. The waste keeps its king.', 640, 200, 17, PALETTE.inkDim, 'center');
    const rows = [
      ['Rooms cleared', `${s.roomsCleared}`],
      ['Foes slain', `${s.kills}`],
      ['Cards played', `${s.cardsPlayed}`],
      ['Damage taken', `${s.damageTaken}`],
      ['Relics gathered', `${run.relics.length}`],
      ['Deck size', `${run.deck.length}`],
      ['Seed', `${run.seed}`],
    ];
    ctx.fillStyle = PALETTE.panel;
    rr(ctx, 440, 250, 400, rows.length * 34 + 24, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    rr(ctx, 440, 250, 400, rows.length * 34 + 24, 12);
    ctx.stroke();
    rows.forEach(([label, value], i) => {
      text(ctx, label, 470, 276 + i * 34, 16, PALETTE.inkDim, 'left');
      text(ctx, value, 810, 276 + i * 34, 16, PALETTE.ink, 'right', 'bold');
    });
    button(520, 560, 240, 52, '↻  Play Again', 'again', null, { size: 19, accent: victory ? PALETTE.gold : PALETTE.ember });
  }

  function draw(game, t) {
    zones.length = 0;
    ctx.clearRect(0, 0, W, H);
    drawBackground(t);
    switch (game.screen) {
      case SCREEN_TITLE: drawTitle(game); break;
      case SCREEN_MAP: drawMap(game); break;
      case SCREEN_COMBAT: drawCombat(game, t); break;
      case SCREEN_REWARD: drawReward(game); break;
      case SCREEN_REST: drawRest(game); break;
      case SCREEN_EVENT: drawEvent(game); break;
      case SCREEN_VICTORY: drawEnd(game, true); break;
      case SCREEN_DEFEAT: drawEnd(game, false); break;
      default: drawTitle(game); break;
    }
    return zones;
  }

  return { draw, zones };
}
