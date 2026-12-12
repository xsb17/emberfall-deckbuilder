// The combat engine: turns, energy, card resolution, intents, elemental
// auras and reactions, powers, relics, summons and the boss enrage. Pure
// rules — no drawing here. The engine pushes sound names into
// combat.events, floating numbers into combat.floats, and effect requests
// into combat.fxQueue for the renderer (explosions, slashes, shields,
// dissolves, pixelfx reaction effects) with logical coordinates.
//
// Elemental reactions (Genshin-style): enemies carry auras — Burn (fire),
// Wet (water), Shock (lightning). Applying a second aura element consumes
// min(applied, aura) stacks and triggers:
//   Fire + Shock  OVERLOAD       AoE blast, staggers charging foes
//   Fire + Wet    VAPORIZE       huge single-target hit
//   Shock + Wet   ELECTRO-CHARGED chain hit to every Wet foe, consumes Shock
// Gale attacks SWIRL: consume up to 3 aura stacks, spread them (plus one)
// to every other foe. Stone attacks CRYSTALLIZE: consume up to 3 aura
// stacks into Block. Burn detonation (Burnout) remains the Ember core.
import { ENERGY_PER_TURN, DRAW_PER_TURN, HAND_CAP, ENEMY_Y, HERO_X, HERO_Y } from './config.js';
import { cardStats } from './cards.js';
import { makeEnemy, rollEncounter, enemyIntent, enemyMoves } from './enemies.js';
import { createPiles, drawCards, playCardFromHand, discardHand } from './deck.js';
import { hasSigil } from './sigils.js';

// Lasting powers (from power cards). They live for the whole combat.
export const POWERS = {
  emberheart: { name: 'Emberheart', text: 'Burn you apply +1.' },
  pyre: { name: 'Pyre', text: 'End of turn: 2 Burn to all foes.' },
  kindling: { name: 'Kindling', text: 'Turn start: 3 Burn to all foes.' },
  momentum: { name: 'Momentum', text: 'Attacks grow as you chain them.' },
  stoneskin: { name: 'Stoneskin', text: 'Turn start: gain 4 Block.' },
  ironbloom: { name: 'Iron Bloom', text: 'Turn start: gain 2 Thorns.' },
};

function hasRelic(run, id) {
  return run.relics.includes(id);
}

export function aliveEnemies(combat) {
  return combat.enemies.filter((e) => e.alive);
}

export function combatOver(combat) {
  return combat.result !== null;
}

/** Lay living enemies out across the field; the renderer uses these coords. */
function layoutEnemies(combat) {
  const alive = aliveEnemies(combat);
  const spots = alive.length === 1 ? [880]
    : alive.length === 2 ? [700, 1020]
      : alive.length === 3 ? [560, 840, 1120]
        : alive.length === 4 ? [500, 695, 890, 1085]
          : [465, 640, 815, 990, 1155];
  alive.forEach((e, i) => {
    e.x = spots[i] ?? 880;
    e.y = ENEMY_Y;
  });
}

export function startCombat(run, tier, depth = 0) {
  const rng = run.rng;
  const enemies = rollEncounter(rng, tier, depth);
  const combat = {
    tier, depth,
    enemies,
    piles: createPiles(run.deck, rng),
    energy: ENERGY_PER_TURN,
    energyMax: ENERGY_PER_TURN,
    block: 0,
    thorns: 0,
    strength: run.strengthBonus || 0, // Kindled Sigil stacks
    vuln: 0, // vulnerable turns left on the player
    powers: {},
    turn: 0,
    attacksThisTurn: 0,
    result: null,
    selected: -1, // hand index awaiting a target, -1 = none
    floats: [],
    events: [],
    fxQueue: [],
    log: [],
    burnBonus: hasRelic(run, 'ember_lens') ? 1 : 0,
    chain: 0, // reactions + detonations this turn (juice counter)
    killEnergyUsed: 0, // Harvest Sigil refunds spent this turn
    overflowUsed: 0, // kill-overflow triggers spent this turn (cap 4)
    appendEvents: 0, // splash/overflow appends this turn (cap 12, anti-loop)
    shake: 0,
    hitStop: 0,
  };
  layoutEnemies(combat);
  if (enemies.some((e) => e.defId === 'ember_sprite')) {
    combat.log.push('Ember sprites drift in, already kindled — set them off!');
  }
  if (hasRelic(run, 'ember_charm')) {
    for (const e of enemies) e.burn += 3;
    combat.log.push('Ember Charm kindles every enemy.');
  }
  if (hasRelic(run, 'thorn_crown')) {
    combat.thorns += 3;
    combat.log.push('Thorn Crown bristles: +3 Thorns.');
  }
  if (hasSigil(run, 'aegis')) {
    combat.thorns += 2;
    combat.log.push('Aegis Sigil bristles: +2 Thorns.');
  }
  startTurn(run, combat);
  if (hasRelic(run, 'stone_heart')) {
    combat.block += 8;
    combat.log.push('Stone Heart grants 8 Block.');
    combat.fxQueue.push({ kind: 'shield', x: HERO_X, y: HERO_Y, ramp: 'stone' });
  }
  return combat;
}

export function startTurn(run, combat) {
  combat.turn += 1;
  combat.block = 0;
  combat.energy = combat.energyMax;
  combat.selected = -1;
  combat.attacksThisTurn = 0;
  combat.chain = 0;
  combat.killEnergyUsed = 0;
  combat.overflowUsed = 0;
  combat.appendEvents = 0;
  const draw = DRAW_PER_TURN + (combat.turn === 1 && hasRelic(run, 'gale_boots') ? 1 : 0);
  drawCards(combat.piles, run.rng, draw, HAND_CAP);
  if (combat.powers.stoneskin) {
    addBlock(run, combat, 4);
    combat.log.push('Stoneskin grants 4 Block.');
  }
  if (combat.powers.ironbloom) {
    combat.thorns += 2;
    combat.log.push('Iron Bloom grows: +2 Thorns.');
  }
  if (combat.powers.kindling) {
    for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, 3);
    combat.log.push('Kindling applies 3 Burn to all enemies.');
  }
  if (combat.vuln > 0) combat.vuln -= 1;
}

function floatText(combat, x, y, text, color, size, opts = {}) {
  combat.floats.push({
    x: x + (combat.floats.length % 3 - 1) * 14, y, text, color,
    life: 1, size: size || 20, born: 0,
    // Presentation knobs: decay = life lost per second (lower = lingers),
    // pop = extra scale at birth that settles, rise = px drifted upward.
    decay: opts.decay ?? 1.15, pop: opts.pop ?? 0.4, rise: opts.rise ?? 46,
  });
}

/** Gain block; the Ember Aegis relic kindles every enemy as you raise your guard. */
function addBlock(run, combat, amount, quiet = false) {
  if (amount <= 0) return;
  combat.block += amount;
  if (!quiet) combat.fxQueue.push({ kind: 'shield', x: HERO_X, y: HERO_Y, ramp: 'frost' });
  if (hasRelic(run, 'ember_aegis')) {
    for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, 1);
  }
}

function burnAmount(run, combat, base) {
  let amount = base;
  if (combat.powers.emberheart) amount += 1;
  return amount;
}

// ---- elemental auras & reactions -------------------------------------------

export const AURA_OF_ELEMENT = { ember: 'burn', tide: 'wet', volt: 'shock' };
export const ELEMENT_OF_AURA = { burn: 'ember', wet: 'tide', shock: 'volt' };
const AURA_RAMP = { burn: 'ember', wet: 'tide', shock: 'volt' };
const AURA_CAP = 12;

/** The foreign aura on an enemy (not `ownAura`), strongest first. */
function foreignAura(enemy, ownAura) {
  for (const aura of ['burn', 'wet', 'shock']) {
    if (aura !== ownAura && enemy[aura] > 0) return aura;
  }
  return null;
}

/** Any aura on an enemy, strongest first (for Swirl / Crystallize). */
function anyAura(enemy) {
  for (const aura of ['burn', 'wet', 'shock']) {
    if (enemy[aura] > 0) return aura;
  }
  return null;
}

function reactionPopup(combat, enemy, text, color, big = false) {
  // Reaction names punch in and linger ~1s+ so the trigger reads clearly;
  // Overload (big) is the loudest thing on screen.
  if (big) {
    // Anchored below the intent bubble (bubble bottom is enemy.y - 111),
    // over the foe's head, so OVERLOAD! never covers the intent bubble
    // or clips the top bar.
    floatText(combat, enemy.x, enemy.y - 88, text, color, 42,
      { decay: 0.62, pop: 0.55, rise: 8 });
  } else {
    floatText(combat, enemy.x, enemy.y - 132, text, color, 34,
      { decay: 0.85, pop: 0.5, rise: 38 });
  }
}

/**
 * Count a reaction and return its chain-bonus multiplier: every reaction
 * already chained this turn makes the next one +40% (cap +200%), so the
 * CHAIN counter is a real payoff, not just juice.
 */
function countReaction(run, combat) {
  const bonus = 1 + Math.min(2, 0.4 * (combat.chain || 0));
  combat.reactions = (combat.reactions || 0) + 1;
  run.stats.reactions = (run.stats.reactions || 0) + 1;
  countChain(run, combat);
  return bonus;
}

/** Chain-bonus multiplier the NEXT reaction would get (for previews). */
export function chainBonus(combat) {
  return 1 + Math.min(2, 0.4 * (combat.chain || 0));
}

/** Chain juice: reactions and detonations this turn, celebrated at x3/x5/x10. */
function countChain(run, combat) {
  combat.chain = (combat.chain || 0) + 1;
  if ([3, 5, 8, 10].includes(combat.chain)) {
    // Upper-left clear zone: right of the battle log (ends x=348),
    // below the intent bubbles (bottom y=127), above the foe damage
    // floats — never over the log's lines, an intent, or OVERLOAD!.
    floatText(combat, 448, 148, `🔥 CHAIN x${combat.chain}!`, '#ffb347', 27,
      { decay: 0.7, pop: 0.7, rise: 24 });
    combat.events.push(`chain${combat.chain}`);
    combat.shake = Math.max(combat.shake, 8);
  }
}

/** Resonance Sigil: a reaction leaves +1 aura stack on every other foe. */
function resonanceSpread(run, combat, source, aura) {
  if (!hasSigil(run, 'resonance') || combat.result) return;
  for (const e of aliveEnemies(combat)) {
    if (e !== source) e[aura] = Math.min(AURA_CAP, e[aura] + 1);
  }
  combat.log.push('Resonance Sigil spreads the aura further.');
}

/** Stagger a charging foe out of its telegraphed blow. */
function stagger(run, combat, enemy) {
  if (!enemy.alive) return;
  if (intentLabel(enemy).kind !== 'big') return;
  if (enemy.telegraph) enemy.telegraph = null;
  else enemy.moveIndex += 1;
  floatText(combat, enemy.x, enemy.y - 92, 'STAGGERED!', '#ffd23c', 30,
    { decay: 0.8, pop: 0.6, rise: 34 });
  combat.log.push(`${enemy.name} is staggered out of its charge!`);
}

/**
 * Apply `amount` stacks of an aura element ('ember'|'tide'|'volt') to an
 * enemy. If it carries a different aura, min(amount, aura) stacks of each
 * are consumed in a reaction and any leftover sticks as the new aura.
 */
function applyAura(run, combat, enemy, element, amount) {
  if (!enemy.alive || amount <= 0) return;
  const aura = AURA_OF_ELEMENT[element];
  let stacks = element === 'ember' ? burnAmount(run, combat, amount) : amount;
  const foreign = foreignAura(enemy, aura);
  if (foreign && (combat.reactionDepth || 0) < 3) {
    const n = Math.min(stacks, enemy[foreign]);
    enemy[foreign] -= n;
    stacks -= n;
    combat.reactionDepth = (combat.reactionDepth || 0) + 1;
    triggerReaction(run, combat, enemy, element, foreign, n);
    combat.reactionDepth -= 1;
    if (!enemy.alive) return;
  }
  if (stacks > 0) {
    enemy[aura] = Math.min(AURA_CAP, enemy[aura] + stacks);
    combat.fxQueue.push({
      kind: 'burst', x: enemy.x, y: enemy.y + 30,
      ramp: AURA_RAMP[aura], count: 7, speed: 15,
    });
  }
}

function applyBurn(run, combat, enemy, amount) {
  applyAura(run, combat, enemy, 'ember', amount);
}

/** Fire/Water/Lightning meets a foreign aura: the reaction itself. */
function triggerReaction(run, combat, enemy, element, foreign, n) {
  const pair = [AURA_OF_ELEMENT[element], foreign].sort().join('+');
  const chainMult = countReaction(run, combat);
  if (pair === 'burn+shock') {
    // OVERLOAD: the pack goes up. The loudest reaction by design — layered
    // pixelfx blasts, house particles, a full-screen flash, long hit-stop.
    const dmg = Math.round((7 + 5 * n + (hasRelic(run, 'powder_keg') ? 10 : 0)) * chainMult);
    reactionPopup(combat, enemy, '💥 OVERLOAD!', '#ffe14d', true);
    combat.log.push(`OVERLOAD! ${enemy.name} explodes for ${dmg} damage to all enemies.`);
    const blast = 0.95 + Math.min(0.45, n * 0.07);
    combat.fxQueue.push(
      { kind: 'flash', strength: 0.42, rgb: '255,196,96' },
      {
        kind: 'pixelfx', effect: 'explosion', x: enemy.x, y: enemy.y + 78,
        size: blast, light: 1.15,
      },
      {
        kind: 'pixelfx', effect: 'explosion', x: enemy.x - 88, y: enemy.y + 48,
        size: blast * 0.55, light: 1.0, delay: 0.09,
      },
      {
        kind: 'pixelfx', effect: 'explosion', x: enemy.x + 92, y: enemy.y + 56,
        size: blast * 0.45, light: 1.0, delay: 0.16,
      },
      { kind: 'explosion', x: enemy.x, y: enemy.y, power: 1.55 },
      { kind: 'burst', x: enemy.x, y: enemy.y, ramp: 'volt', count: 30, speed: 54 },
    );
    combat.events.push('overload');
    combat.hitStop = Math.max(combat.hitStop, 0.22);
    combat.shake = Math.max(combat.shake, 18);
    for (const e of aliveEnemies(combat)) {
      e.kx = Math.min(38, 14 + n * 4);
      dealDamageToEnemy(run, combat, e, dmg, {
        cause: 'overload', noStrength: true, ramp: 'ember', bigFloat: true,
      });
      stagger(run, combat, e);
      if (combat.result) break;
    }
  } else if (pair === 'burn+wet') {
    // VAPORIZE: steam burst, one huge hit.
    const raw = Math.round((15 + 12 * n) * (hasRelic(run, 'steam_engine') ? 1.5 : 1) * chainMult);
    const dmg = cappedDamage(enemy, raw, true);
    reactionPopup(combat, enemy, '♨ VAPORIZE!', '#d8f4ff');
    combat.log.push(`VAPORIZE! ${enemy.name} takes ${dmg} steam damage.`);
    combat.fxQueue.push(
      { kind: 'flash', strength: 0.18, rgb: '190,230,255' },
      { kind: 'steam', x: enemy.x, y: enemy.y, scale: 1.5 },
    );
    combat.events.push('vaporize');
    combat.hitStop = Math.max(combat.hitStop, 0.14);
    combat.shake = Math.max(combat.shake, 12);
    dealDamageToEnemy(run, combat, enemy, raw, {
      cause: 'vaporize', noStrength: true, ramp: 'tide', eliteCap: true,
      bigFloat: true, floatColor: '#d8f4ff',
    });
  } else if (pair === 'shock+wet') {
    // ELECTRO-CHARGED: the current chains through every Wet foe. The
    // Shock stacks are consumed like every other reaction (applyAura
    // already deducted them; any unspent applied stacks stick).
    const dmg = Math.round((5 + 4 * n) * chainMult);
    reactionPopup(combat, enemy, '⚡ ELECTRO-CHARGED!', '#e8c85a');
    combat.log.push(`ELECTRO-CHARGED! ${dmg} damage chains through the Wet foes.`);
    combat.fxQueue.push({ kind: 'pixelfx', effect: 'chain', x: HERO_X - 8, y: 468 });
    combat.events.push('zap');
    combat.hitStop = Math.max(combat.hitStop, 0.08);
    combat.shake = Math.max(combat.shake, 9);
    const chained = aliveEnemies(combat).filter((e) => e === enemy || e.wet > 0);
    for (const e of chained) {
      if (e !== enemy) e.wet = Math.max(0, e.wet - 1);
      combat.fxQueue.push({
        kind: 'burst', x: e.x, y: e.y, ramp: 'volt', count: 22, speed: 40,
      });
      dealDamageToEnemy(run, combat, e, dmg, { cause: 'electro', noStrength: true, ramp: 'volt' });
      if (combat.result) break;
    }
  }
  resonanceSpread(run, combat, enemy, foreign);
}

/** Gale attack connects with an aura: spread it to the whole pack. */
function swirl(run, combat, enemy) {
  const aura = anyAura(enemy);
  if (!aura || !enemy.alive) return;
  const n = Math.min(3, enemy[aura]);
  enemy[aura] -= n;
  const spread = n + 1 + (hasRelic(run, 'cyclone_charm') ? 2 : 0) + (hasSigil(run, 'resonance') ? 1 : 0);
  const chainMult = countReaction(run, combat);
  reactionPopup(combat, enemy, '🌀 SWIRL!', '#8fe3d8');
  combat.log.push(`SWIRL! ${aura} spreads to the whole pack (+${spread} stacks).`);
  combat.fxQueue.push({
    kind: 'pixelfx', effect: 'tornado', x: enemy.x, y: enemy.y + 78, aura,
  });
  combat.events.push('swirl');
  combat.hitStop = Math.max(combat.hitStop, 0.06);
  combat.shake = Math.max(combat.shake, 9);
  dealDamageToEnemy(run, combat, enemy, Math.round((10 + 5 * n) * chainMult),
    { cause: 'swirl', noStrength: true, ramp: 'gale' });
  combat.reactionDepth = (combat.reactionDepth || 0) + 1;
  for (const e of aliveEnemies(combat)) {
    if (e !== enemy) applyAura(run, combat, e, ELEMENT_OF_AURA[aura], spread);
    if (combat.result) break;
  }
  combat.reactionDepth -= 1;
  // The tornado itself batters the whole pack.
  if (!combat.result) {
    for (const e of aliveEnemies(combat)) {
      dealDamageToEnemy(run, combat, e, 6,
        { cause: 'swirl', noStrength: true, ramp: 'gale' });
      if (combat.result) break;
    }
  }
}

/** Stone attack connects with an aura: shards of it become your Block. */
function crystallize(run, combat, enemy) {
  const aura = anyAura(enemy);
  if (!aura || !enemy.alive) return;
  const n = Math.min(3, enemy[aura]);
  enemy[aura] -= n;
  const chainMult = countReaction(run, combat);
  const block = Math.round((8 + 7 * n) * chainMult);
  reactionPopup(combat, enemy, '💎 CRYSTALLIZE!', '#d8cbb2');
  combat.log.push(`CRYSTALLIZE! ${aura} shards grant ${block} Block.`);
  combat.fxQueue.push(
    { kind: 'crystal', x: enemy.x, y: enemy.y, ramp: AURA_RAMP[aura] },
    { kind: 'shield', x: HERO_X, y: HERO_Y, ramp: AURA_RAMP[aura] },
  );
  combat.events.push('crystal');
  combat.shake = Math.max(combat.shake, 4);
  addBlock(run, combat, block);
  floatText(combat, HERO_X, HERO_Y - 96, `+${block} Block`, '#7fa8c9', 20);
  resonanceSpread(run, combat, enemy, aura);
}

/**
 * Damage after Vulnerable, with the elite/Boss single-hit cap applied
 * AFTER the multiplier (cap-then-multiply reached ~105% of max HP).
 * Shared by settlement and previews so the numbers always agree.
 */
function cappedDamage(enemy, base, eliteCap) {
  let amount = base;
  if (enemy.vuln > 0) amount = Math.floor(amount * 1.5);
  if (eliteCap && (enemy.elite || enemy.boss)) {
    amount = Math.min(amount, Math.floor(enemy.maxHp * 0.7));
  }
  return Math.max(0, amount);
}

function killEnemy(run, combat, enemy, cause) {
  if (!enemy.alive) return; // no double-kill, no double Harvest refund
  enemy.hp = 0;
  enemy.alive = false;
  combat.log.push(`${enemy.name} falls.`);
  run.stats.kills += 1;
  combat.fxQueue.push({
    kind: 'death', x: enemy.x, y: enemy.y,
    // Sprites dissolve in their element's colours, not the burn default.
    defId: enemy.defId === 'ember_sprite'
      ? `ember_sprite_${enemy.spriteAura || 'burn'}` : enemy.defId,
  });
  // Embers fly from the fallen foe to the keeper's level badge.
  combat.fxQueue.push({ kind: 'emberfly', x: enemy.x, y: enemy.y });
  if (hasSigil(run, 'harvest') && (combat.killEnergyUsed || 0) < 2 && !combat.result) {
    combat.killEnergyUsed = (combat.killEnergyUsed || 0) + 1;
    combat.energy = Math.min(9, combat.energy + 1);
    floatText(combat, HERO_X, HERO_Y - 120, '+1 Energy ⚡', '#e8b13c', 20);
    combat.log.push('Harvest Sigil refunds 1 Energy.');
  }
  combat.hitStop = Math.max(combat.hitStop, 0.07);
  combat.shake = Math.max(combat.shake, 6);
  if (enemy.boss) combat.log.push('The Ashen King is unmade!');
  if (cause === 'detonate' && hasRelic(run, 'phoenix_heart')) {
    run.hp = Math.min(run.maxHp, run.hp + 3);
    floatText(combat, HERO_X, HERO_Y - 60, '+3 Phoenix', '#7fc97f', 19);
    combat.fxQueue.push({ kind: 'heal', x: HERO_X, y: HERO_Y });
    combat.log.push('Phoenix Heart mends you for 3.');
  }
  layoutEnemies(combat);
  checkEnd(run, combat);
}

function dealDamageToEnemy(run, combat, enemy, base, opts = {}) {
  if (!enemy.alive) return 0;
  const withStrength = base + (opts.noStrength ? 0 : combat.strength);
  const amount = cappedDamage(enemy, withStrength, !!opts.eliteCap);
  let remaining = amount;
  if (enemy.block > 0) {
    const absorbed = Math.min(enemy.block, remaining);
    enemy.block -= absorbed;
    remaining -= absorbed;
    if (absorbed > 0 && remaining === 0) {
      combat.fxQueue.push({ kind: 'shield', x: enemy.x, y: enemy.y, ramp: 'stone' });
      combat.events.push('block');
    }
  }
  const overkill = remaining - enemy.hp;
  enemy.hp -= remaining;
  if (overkill >= 2) {
    floatText(combat, enemy.x, enemy.y - 118, `溢出 OVERKILL +${overkill}`,
      overkill >= 60 ? '#ffe14d' : '#e8c85a', overkill >= 30 ? 32 : 24,
      { decay: 0.8, pop: 0.6, rise: 36 });
  }
  enemy.flash = 1;
  enemy.kx = Math.max(enemy.kx || 0, Math.min(26, 6 + amount * 0.7));
  if (amount >= 60) {
    // Huge hits go gold and shake the screen.
    floatText(combat, enemy.x, enemy.y - 72, `-${amount}`, '#ffe14d', 44,
      { decay: 0.7, pop: 0.8, rise: 44 });
    combat.shake = Math.max(combat.shake, 12);
  } else if (opts.bigFloat || amount >= 30) {
    // Reaction damage reads hot and large on every foe it touches.
    floatText(combat, enemy.x, enemy.y - 72, `-${amount}`,
      opts.floatColor || '#ffd23c', 36, { decay: 0.75, pop: 0.7, rise: 40 });
  } else {
    floatText(combat, enemy.x, enemy.y - 78, `-${amount}`, amount >= 14 ? '#ff9a3c' : '#ffb347',
      amount >= 14 ? 30 : amount >= 8 ? 24 : 20);
  }
  combat.shake = Math.max(combat.shake, Math.min(11, 3 + amount * 0.35));
  combat.events.push('hit');
  if (!opts.noFx) {
    combat.fxQueue.push({
      kind: opts.fx || 'burst', x: enemy.x, y: enemy.y,
      ramp: opts.ramp || 'ember', count: 10 + Math.min(22, amount), speed: 22 + amount,
    });
  }
  // Attacking a thorny enemy hurts the attacker.
  if (remaining > 0 && enemy.thorns > 0 && enemy.alive) {
    run.hp -= enemy.thorns;
    floatText(combat, HERO_X, HERO_Y - 70, `-${enemy.thorns} thorns`, '#7fc97f', 18);
    run.stats.damageTaken += enemy.thorns;
  }
  if (enemy.hp <= 0) {
    killEnemy(run, combat, enemy, opts.cause);
    // Kill overflow: 75% of the overkill slams every other foe. Capped
    // (4/turn, 12 appends/turn) and overflow kills never re-trigger it.
    if (overkill > 0 && opts.cause !== 'overflow' && !combat.result
      && (combat.overflowUsed || 0) < 4 && (combat.appendEvents || 0) < 12) {
      const spill = Math.ceil(overkill * 0.75);
      const others = aliveEnemies(combat);
      if (spill > 0 && others.length > 0) {
        combat.overflowUsed = (combat.overflowUsed || 0) + 1;
        combat.appendEvents = (combat.appendEvents || 0) + 1;
        combat.log.push(`Overflow! ${spill} damage slams the pack.`);
        floatText(combat, enemy.x, enemy.y - 148, `💥 OVERFLOW ${spill}`, '#ffb347', 28,
          { decay: 0.8, pop: 0.6, rise: 30 });
        for (const e of others) {
          dealDamageToEnemy(run, combat, e, spill,
            { cause: 'overflow', noStrength: true, ramp: 'ember' });
          if (combat.result) break;
        }
      }
    }
  } else checkEnd(run, combat);
  return amount;
}

function dealDamageToPlayer(run, combat, amount, attacker) {
  if (combat.vuln > 0) amount = Math.floor(amount * 1.5);
  let remaining = amount;
  if (combat.block > 0) {
    const absorbed = Math.min(combat.block, remaining);
    combat.block -= absorbed;
    remaining -= absorbed;
    combat.events.push('block');
    combat.fxQueue.push({ kind: 'shield', x: HERO_X, y: HERO_Y, ramp: 'frost' });
  }
  run.hp -= remaining;
  floatText(combat, HERO_X, HERO_Y - 80, remaining > 0 ? `-${remaining}` : 'Blocked',
    remaining > 0 ? '#e5484d' : '#7fa8c9', remaining >= 12 ? 30 : 22);
  combat.shake = Math.max(combat.shake, remaining > 0 ? 7 : 3);
  if (remaining > 0) {
    combat.fxQueue.push({ kind: 'burst', x: HERO_X, y: HERO_Y, ramp: 'blood', count: 16, speed: 26 });
    combat.events.push('hurt');
  }
  run.stats.damageTaken += remaining;
  if (attacker && combat.thorns > 0 && attacker.alive) {
    attacker.hp -= combat.thorns;
    attacker.flash = 1;
    floatText(combat, attacker.x, attacker.y - 78, `-${combat.thorns} thorns`, '#7fc97f', 18);
    combat.fxQueue.push({ kind: 'burst', x: attacker.x, y: attacker.y, ramp: 'heal', count: 10, speed: 18 });
    if (hasRelic(run, 'thorn_crown')) applyBurn(run, combat, attacker, 1);
    if (attacker.hp <= 0) killEnemy(run, combat, attacker, 'thorns');
  }
  checkEnd(run, combat);
  return remaining;
}

function checkEnd(run, combat) {
  if (combat.result) return;
  // Mutual kill is a loss: check the keeper first.
  if (run.hp <= 0) {
    run.hp = 0;
    combat.result = 'lose';
    combat.events.push('lose');
  } else if (aliveEnemies(combat).length === 0) {
    combat.result = 'win';
    combat.events.push('win');
    run.stats.battlesWon += 1;
  }
}

/** Detonate one foe's Burn: the payoff clears it and staggers a charge. */
function detonate(run, combat, enemy, multiple) {
  // Zero-stack payoff is a no-op: no chain, stagger, or energy refund.
  if (!enemy.alive || enemy.burn <= 0) return 0;
  countChain(run, combat);
  const burn = enemy.burn;
  // Uncapped vs normal foes (one blast clears the pack); elites and the
  // King cap a single detonation at 70% of max HP (after Vulnerable)
  // so they cannot be one-shot from full.
  const raw = burn * multiple;
  const dmg = cappedDamage(enemy, raw, true);
  combat.fxQueue.push({
    kind: 'explosion', x: enemy.x, y: enemy.y,
    power: 0.75 + Math.min(1.15, burn / 9),
  });
  combat.events.push('detonate');
  combat.hitStop = Math.max(combat.hitStop, burn >= 6 ? 0.13 : 0.08);
  dealDamageToEnemy(run, combat, enemy, raw, { cause: 'detonate', noFx: true, noStrength: true, eliteCap: true });
  if (enemy.alive) {
    stagger(run, combat, enemy);
    enemy.burn = 0;
  }
  floatText(combat, enemy.x, enemy.y - 86, `DETONATE -${dmg}`, '#ff7a1a', 29);
  combat.shake = Math.max(combat.shake, 10);
  combat.log.push(`Detonated ${burn} Burn on ${enemy.name} for ${dmg} damage.`);
  if (hasRelic(run, 'cinder_refund')) {
    combat.energy = Math.min(9, combat.energy + 1);
    combat.log.push('Cinder Refund returns 1 Energy.');
  }
  return dmg;
}

/** Maelstrom / Tempest: cash in a Wet or Shock aura like Burnout does Burn. */
function payoffAura(run, combat, enemy, aura, multiple) {
  // Zero-stack payoff is a no-op: no chain or stagger.
  if (!enemy.alive || enemy[aura] <= 0) return 0;
  countChain(run, combat);
  const stacks = enemy[aura];
  const raw = stacks * multiple;
  const dmg = cappedDamage(enemy, raw, true);
  const label = aura === 'wet' ? 'MAELSTROM' : 'TEMPEST';
  reactionPopup(combat, enemy, `${aura === 'wet' ? '🌊' : '🌩'} ${label}!`,
    aura === 'wet' ? '#7fc4e0' : '#e8c85a');
  if (aura === 'wet') {
    combat.fxQueue.push({ kind: 'steam', x: enemy.x, y: enemy.y });
    combat.fxQueue.push({ kind: 'burst', x: enemy.x, y: enemy.y, ramp: 'tide', count: 34, speed: 34 });
    combat.events.push('vaporize');
  } else {
    combat.fxQueue.push({ kind: 'pixelfx', effect: 'chain', x: HERO_X - 8, y: 468 });
    combat.events.push('zap');
  }
  combat.hitStop = Math.max(combat.hitStop, stacks >= 5 ? 0.12 : 0.08);
  combat.shake = Math.max(combat.shake, 9);
  dealDamageToEnemy(run, combat, enemy, raw,
    { cause: label.toLowerCase(), noStrength: true, ramp: AURA_RAMP[aura], eliteCap: true });
  if (enemy.alive) {
    stagger(run, combat, enemy);
    enemy[aura] = 0;
  }
  combat.log.push(`${label}! ${stacks} ${aura} on ${enemy.name} becomes ${dmg} damage.`);
  return dmg;
}

/** Play the hand card at `handIndex`, targeting `targetIndex` (or null). */
export function playCard(run, combat, handIndex, targetIndex) {
  if (combat.result) return { ok: false, reason: 'combat over' };
  const inst = combat.piles.hand[handIndex];
  if (!inst) return { ok: false, reason: 'no card' };
  const card = cardStats(inst);
  if (card.cost > combat.energy) return { ok: false, reason: 'not enough energy' };
  const needsTarget = card.type === 'attack' || card.burn || card.wet || card.shock || card.vuln;
  let target = null;
  if (needsTarget && !card.all) {
    const alive = aliveEnemies(combat);
    target = alive[targetIndex ?? 0] || alive[0];
    if (!target) return { ok: false, reason: 'no target' };
  }
  combat.energy -= card.cost;
  playCardFromHand(combat.piles, handIndex, !!card.exhaust);
  combat.selected = -1;
  run.stats.cardsPlayed += 1;
  combat.events.push('play');
  const killsBefore = run.stats.kills;

  const targets = card.all ? aliveEnemies(combat) : (target ? [target] : []);
  const familyRamp = { gale: 'gale', stone: 'stone', tide: 'tide', volt: 'volt' }[card.family] || 'ember';

  if (card.dmgPerBurnAll) {
    // Backdraft: every foe's Burn goes up at once.
    for (const e of aliveEnemies(combat)) {
      if (e.alive && e.burn > 0) detonate(run, combat, e, card.dmgPerBurnAll);
      if (combat.result) break;
    }
  } else if (card.dmgPerBurn && target) {
    detonate(run, combat, target, card.dmgPerBurn);
  } else if (card.dmgPerWet && target) {
    payoffAura(run, combat, target, 'wet', card.dmgPerWet);
  } else if (card.dmgPerShock && target) {
    payoffAura(run, combat, target, 'shock', card.dmgPerShock);
  } else if (card.dmgEqBlock) {
    const amount = combat.block * (card.dmgEqBlockMult || 1);
    combat.fxQueue.push({ kind: 'ring', x: HERO_X, y: HERO_Y + 60, ramp: 'stone', flat: true });
    for (const e of targets) {
      dealDamageToEnemy(run, combat, e, amount, { ramp: 'stone', fx: 'burst' });
      if (combat.result) break;
    }
    if (card.consumeBlock) combat.block = 0;
    if (!combat.result) {
      for (const e of targets) {
        if (e.alive && anyAura(e)) crystallize(run, combat, e);
        if (combat.result) break;
      }
    }
  } else if (card.dmg) {
    const hits = card.hits || 1;
    let perHit = card.dmg + (card.dmgEqThorns ? combat.thorns * card.dmgEqThorns : 0);
    if (hits > 1 && hasRelic(run, 'storm_quiver')) perHit += 1;
    if (combat.powers.momentum) perHit += Math.min(3, combat.attacksThisTurn);
    // Every attack can crit (15%, +50% damage, 40% splash); the Blast
    // Sigil raises it to 35% crits splashing the full hit.
    const blast = hasSigil(run, 'crit_splash');
    const crit = card.type === 'attack' && run.rng.next() < (blast ? 0.35 : 0.15);
    if (crit) {
      perHit = Math.ceil(perHit * 1.5);
      if (targets[0]) {
        floatText(combat, targets[0].x, targets[0].y - 122, '💥 CRIT!', '#ffe14d', 34,
          { decay: 0.75, pop: 0.7, rise: 30 });
      }
      combat.events.push('crit');
      combat.shake = Math.max(combat.shake, 10);
      combat.log.push(blast ? 'CRIT! The Blast Sigil flares.' : 'CRIT!');
    }
    for (let h = 0; h < hits; h += 1) {
      for (const e of targets) {
        combat.fxQueue.push({
          kind: card.family === 'gale' ? 'slash' : 'projectile',
          fromX: HERO_X + 60, fromY: HERO_Y - 40, x: e.x, y: e.y, ramp: familyRamp,
        });
        dealDamageToEnemy(run, combat, e, perHit, { ramp: familyRamp });
        if (card.burnOnHit && e.alive) applyBurn(run, combat, e, card.burnOnHit);
        if (card.shockOnHit && e.alive) applyAura(run, combat, e, 'volt', card.shockOnHit);
        if (combat.result) break;
      }
      if (combat.result) break;
    }
    // Splash: heavy cards splash 65% to other foes; a crit splashes 40%
    // (100% with Blast). The larger fraction wins — never both. Splash
    // damage triggers no reactions and cannot crit.
    const splashFrac = Math.max(card.splash || 0, crit ? (blast ? 1 : 0.4) : 0);
    if (splashFrac > 0 && targets.length === 1 && !combat.result
      && (combat.appendEvents || 0) < 12) {
      const splash = Math.ceil(perHit * hits * splashFrac);
      const others = aliveEnemies(combat).filter((e) => e !== targets[0]);
      if (splash > 0 && others.length > 0) {
        combat.appendEvents = (combat.appendEvents || 0) + 1;
        for (const e of others) {
          dealDamageToEnemy(run, combat, e, splash,
            { cause: 'splash', noStrength: true, ramp: 'ember' });
          if (combat.result) break;
        }
      }
    }
    // Wind spreads auras; stone shards them into Block. Once per target
    // per card, after the hits land (so Cinder Gale swirls its own Burn).
    if (!combat.result && card.family === 'gale') {
      for (const e of targets) {
        if (e.alive && anyAura(e)) swirl(run, combat, e);
        if (combat.result) break;
      }
    } else if (!combat.result && card.family === 'stone') {
      for (const e of targets) {
        if (e.alive && anyAura(e)) crystallize(run, combat, e);
        if (combat.result) break;
      }
    }
  }
  if (card.type === 'attack') combat.attacksThisTurn += 1;

  // Post-damage steps stop once combat is decided: no auras, refunds,
  // or self effects resolve after a win/loss.
  if (!combat.result) {
    // Kill refunds (Finisher).
    if ((card.killEnergy || card.killDraw) && run.stats.kills > killsBefore) {
      if (card.killEnergy) combat.energy = Math.min(9, combat.energy + card.killEnergy);
      if (card.killDraw) drawCards(combat.piles, run.rng, card.killDraw, HAND_CAP);
      floatText(combat, HERO_X, HERO_Y - 96, 'FINISHER!', '#8fe3d8', 22);
      combat.log.push('Finisher! Energy and a card refunded.');
    }

    // Auras (reactions trigger inside applyAura) and vulnerable.
    if (card.burn && target && !card.all) applyBurn(run, combat, target, card.burn);
    if (card.burnAll) for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, card.burnAll);
    if (card.burn && card.all) for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, card.burn);
    if (card.wet && target && !card.all) applyAura(run, combat, target, 'tide', card.wet);
    if (card.wetAll) for (const e of aliveEnemies(combat)) applyAura(run, combat, e, 'tide', card.wetAll);
    if (card.wet && card.all) for (const e of aliveEnemies(combat)) applyAura(run, combat, e, 'tide', card.wet);
    if (card.shock && target && !card.all) applyAura(run, combat, target, 'volt', card.shock);
    if (card.shockAll) for (const e of aliveEnemies(combat)) applyAura(run, combat, e, 'volt', card.shockAll);
    if (card.shock && card.all) for (const e of aliveEnemies(combat)) applyAura(run, combat, e, 'volt', card.shock);
    if (card.vuln && target) {
      target.vuln += card.vuln;
      floatText(combat, target.x, target.y - 100, 'VULNERABLE', '#c98ae8', 18);
    }
    // Block and self effects.
    if (card.blockEqBurn) {
      const total = combat.enemies.reduce((s, e) => s + (e.alive ? e.burn : 0), 0);
      addBlock(run, combat, total);
      floatText(combat, HERO_X, HERO_Y - 96, `+${total} Block`, '#7fa8c9', 20);
    }
    if (card.block) {
      addBlock(run, combat, card.block);
      floatText(combat, HERO_X, HERO_Y - 96, `+${card.block} Block`, '#7fa8c9', 20);
    }
    if (card.thorns) {
      combat.thorns += card.thorns;
      combat.fxQueue.push({ kind: 'motes', x: HERO_X, y: HERO_Y, ramp: 'heal', count: 14 });
      floatText(combat, HERO_X, HERO_Y - 96, `+${card.thorns} Thorns`, '#7fc97f', 20);
    }
    if (card.strength) {
      combat.strength += card.strength;
      floatText(combat, HERO_X, HERO_Y - 96, `+${card.strength} Strength`, '#e8b13c', 20);
    }
    if (card.heal) {
      run.hp = Math.min(run.maxHp, run.hp + card.heal);
      floatText(combat, HERO_X, HERO_Y - 96, `+${card.heal}`, '#7fc97f', 22);
      combat.fxQueue.push({ kind: 'heal', x: HERO_X, y: HERO_Y });
    }
    if (card.power) {
      combat.powers[card.power] = true;
      combat.log.push(`Power gained: ${POWERS[card.power].name}.`);
      combat.fxQueue.push({ kind: 'ring', x: HERO_X, y: HERO_Y + 70, ramp: familyRamp, flat: true });
      combat.fxQueue.push({ kind: 'motes', x: HERO_X, y: HERO_Y, ramp: familyRamp, count: 26 });
      floatText(combat, HERO_X, HERO_Y - 110, POWERS[card.power].name.toUpperCase(), '#e8c85a', 21);
    }
    if (card.draw) drawCards(combat.piles, run.rng, card.draw, HAND_CAP);
    if (card.energy) combat.energy = Math.min(9, combat.energy + card.energy);
  }
  return { ok: true };
}

/** End the player's turn: pyre kindles, enemies burn, then act, then a new turn. */
export function endTurn(run, combat) {
  if (combat.result) return;
  // Aegis Sigil: leftover Block strikes the pack before it fades.
  if (hasSigil(run, 'aegis') && combat.block > 0) {
    const dmg = Math.ceil(combat.block / 2);
    combat.block = 0;
    floatText(combat, HERO_X, HERO_Y - 110, `🛡 AEGIS -${dmg}`, '#d8cbb2', 26);
    combat.log.push(`Aegis Sigil: leftover Block strikes all foes for ${dmg}.`);
    for (const e of aliveEnemies(combat)) {
      dealDamageToEnemy(run, combat, e, dmg,
        { cause: 'aegis', noStrength: true, ramp: 'stone' });
      if (combat.result) break;
    }
    if (combat.result) return;
  }
  discardHand(combat.piles);
  combat.selected = -1;
  if (combat.powers.pyre) {
    for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, 2);
    combat.log.push('Pyre kindles every foe.');
  }
  // Burn ticks at the start of the enemies' turn.
  for (const e of aliveEnemies(combat)) {
    if (e.burn > 0) {
      const tick = e.burn + combat.burnBonus;
      e.hp -= tick;
      e.flash = 1;
      floatText(combat, e.x, e.y - 78, `-${tick} burn`, '#e86a2c', 20);
      combat.fxQueue.push({ kind: 'burst', x: e.x, y: e.y, ramp: 'ember', count: 12, speed: 18 });
      if (e.hp <= 0) killEnemy(run, combat, e, 'burn');
    }
  }
  checkEnd(run, combat);
  if (combat.result) return;
  // Each living enemy performs its intent (snapshot: summons join next turn).
  for (const e of aliveEnemies(combat)) {
    if (!e.alive) continue;
    // Affixed variants: shielded re-raises its wall; enraged frenzies
    // below half health (once).
    if (e.variant === 'shielded') {
      e.block += 6;
      floatText(combat, e.x, e.y - 78, '+6 block', '#7fa8c9', 18);
    } else if (e.variant === 'enraged' && !e.enraged && e.hp <= e.maxHp / 2) {
      e.enraged = true;
      e.strength += 3;
      floatText(combat, e.x, e.y - 112, 'ENRAGED!', '#e5484d', 28);
      combat.log.push(`${e.name} flies into a frenzy! +3 Strength.`);
      combat.fxQueue.push({ kind: 'burst', x: e.x, y: e.y, ramp: 'blood', count: 24, speed: 30 });
    }
    enemyAct(run, combat, e);
    if (combat.result) return;
    if (e.vuln > 0) e.vuln -= 1;
    // The King enrages at half health.
    if (e.boss && !e.enraged && e.hp <= e.maxHp / 2) {
      e.enraged = true;
      e.strength += 4;
      combat.log.push('The Ashen King ENRAGES! +4 Strength.');
      floatText(combat, e.x, e.y - 112, 'ENRAGED!', '#e8b13c', 28);
      combat.fxQueue.push({ kind: 'explosion', x: e.x, y: e.y, power: 0.8, ramp: 'gold' });
      combat.shake = Math.max(combat.shake, 9);
    }
  }
  if (combat.result) return;
  layoutEnemies(combat);
  startTurn(run, combat);
}

function enemyAct(run, combat, enemy) {
  if (!enemy.alive || combat.result) return;
  enemy.lunge = 1;
  // A telegraphed big attack lands now.
  if (enemy.telegraph) {
    const move = enemy.telegraph;
    enemy.telegraph = null;
    combat.fxQueue.push({ kind: 'slash', x: HERO_X, y: HERO_Y, ramp: 'blood', radius: 17 });
    dealDamageToPlayer(run, combat, move.dmg + enemy.strength + (enemy.dmgBonus || 0), enemy);
    advanceMove(enemy);
    return;
  }
  const moves = enemyMoves(enemy);
  const move = moves[enemy.moveIndex % moves.length];
  switch (move.kind) {
    case 'attack': {
      for (let h = 0; h < (move.hits || 1); h += 1) {
        // Thorns may have killed the attacker mid-flurry: dead foes stop.
        if (!enemy.alive || combat.result) return;
        combat.fxQueue.push({ kind: 'slash', x: HERO_X, y: HERO_Y, ramp: 'blood' });
        dealDamageToPlayer(run, combat, move.dmg + enemy.strength + (enemy.dmgBonus || 0), enemy);
        if (combat.result) return;
      }
      break;
    }
    case 'big': {
      // Telegraph: big foes announce the blow a turn early.
      enemy.telegraph = move;
      combat.log.push(`${enemy.name} raises its weapon...`);
      floatText(combat, enemy.x, enemy.y - 112, 'CHARGING!', '#e5484d', 22);
      break;
    }
    case 'block':
      enemy.block += move.block;
      floatText(combat, enemy.x, enemy.y - 78, `+${move.block} block`, '#7fa8c9', 19);
      combat.fxQueue.push({ kind: 'shield', x: enemy.x, y: enemy.y, ramp: 'stone' });
      break;
    case 'buff': {
      enemy.strength += move.strength;
      floatText(combat, enemy.x, enemy.y - 78, `+${move.strength} str`, '#e8b13c', 19);
      combat.fxQueue.push({ kind: 'motes', x: enemy.x, y: enemy.y, ramp: 'gold', count: 16 });
      // The witch's buff whips her imps up too.
      if (enemy.defId === 'pyre_witch') {
        for (const e of aliveEnemies(combat)) {
          if (e !== enemy) e.strength += 1;
        }
      }
      break;
    }
    case 'debuff':
      combat.vuln += move.vuln;
      floatText(combat, HERO_X, HERO_Y - 96, 'Vulnerable!', '#c98ae8', 20);
      combat.fxQueue.push({ kind: 'motes', x: HERO_X, y: HERO_Y, ramp: 'arcane', count: 18 });
      break;
    case 'heal':
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + move.amount);
      floatText(combat, enemy.x, enemy.y - 78, `+${move.amount}`, '#7fc97f', 20);
      combat.fxQueue.push({ kind: 'heal', x: enemy.x, y: enemy.y });
      break;
    case 'thorns':
      enemy.thorns += move.amount;
      floatText(combat, enemy.x, enemy.y - 78, `+${move.amount} thorns`, '#7fc97f', 19);
      combat.fxQueue.push({ kind: 'motes', x: enemy.x, y: enemy.y, ramp: 'heal', count: 14 });
      break;
    case 'kindle': {
      // Ember sprite: feed +1 of its own element to a random ally
      // (itself when alone) — more fuse for the keeper's next reaction.
      const aura = enemy.spriteAura || 'burn';
      const allies = aliveEnemies(combat).filter((e) => e !== enemy);
      const target = allies.length > 0 ? run.rng.pick(allies) : enemy;
      target[aura] = Math.min(AURA_CAP, target[aura] + 1);
      const glyph = { burn: '🔥', wet: '💧', shock: '⚡' }[aura];
      floatText(combat, target.x, target.y - 78, `+1 ${glyph}`,
        { burn: '#ffb347', wet: '#7fc4e0', shock: '#e8c85a' }[aura], 19);
      combat.fxQueue.push({
        kind: 'burst', x: target.x, y: target.y + 30,
        ramp: AURA_RAMP[aura], count: 10, speed: 16,
      });
      combat.log.push(`${enemy.name} kindles ${target.name}: +1 ${aura}.`);
      break;
    }
    case 'summon': {
      if (aliveEnemies(combat).length < 3) {
        const minion = makeEnemy(move.id, run.rng, { tier: 'normal', depth: combat.depth });
        combat.enemies.push(minion);
        layoutEnemies(combat);
        combat.log.push(`${enemy.name} summons a ${minion.name}!`);
        floatText(combat, minion.x, minion.y - 90, 'SUMMONED!', '#c98ae8', 20);
        combat.fxQueue.push({ kind: 'ring', x: minion.x, y: minion.y + 60, ramp: 'arcane', flat: true });
        combat.fxQueue.push({ kind: 'burst', x: minion.x, y: minion.y, ramp: 'arcane', count: 26, speed: 24 });
        combat.events.push('summon');
      } else {
        // Field is full: she lashes out instead.
        dealDamageToPlayer(run, combat, 7 + enemy.strength + (enemy.dmgBonus || 0), enemy);
      }
      break;
    }
    default:
      break;
  }
  advanceMove(enemy);
}

function advanceMove(enemy) {
  enemy.moveIndex += 1;
}

/** Intent text for the renderer: what the enemy will do, as the player sees it. */
export function intentLabel(enemy) {
  const bonus = (enemy.dmgBonus || 0) + enemy.strength;
  if (enemy.telegraph) return { icon: '⚠', text: `${enemy.telegraph.dmg + bonus}`, kind: 'big', telegraphed: true };
  const move = enemyIntent(enemy);
  switch (move.kind) {
    case 'attack': return { icon: '⚔', text: `${move.dmg + bonus}${(move.hits || 1) > 1 ? 'x' + move.hits : ''}`, kind: 'attack' };
    case 'big': return { icon: '⚠', text: `${move.dmg + bonus}`, kind: 'big' };
    case 'block': return { icon: '🛡', text: `+${move.block}`, kind: 'block' };
    case 'buff': return { icon: '▲', text: `+${move.strength} STR`, kind: 'buff' };
    case 'debuff': return { icon: '☠', text: 'Vuln', kind: 'debuff' };
    case 'heal': return { icon: '✚', text: `+${move.amount}`, kind: 'heal' };
    case 'thorns': return { icon: '🌵', text: `+${move.amount}`, kind: 'thorns' };
    case 'summon': return { icon: '✦', text: 'Summon', kind: 'summon' };
    case 'kindle': {
      const glyph = { burn: '🔥', wet: '💧', shock: '⚡' }[enemy.spriteAura || 'burn'];
      return { icon: glyph, text: '+1 ally', kind: 'kindle' };
    }
    default: return { icon: '?', text: '?', kind: 'unknown' };
  }
}

/** Incoming damage next enemy turn, for the autopilot and hint logic. */
export function incomingDamage(combat) {
  let total = 0;
  for (const e of aliveEnemies(combat)) {
    const intent = intentLabel(e);
    if (intent.kind === 'attack' || intent.kind === 'big') {
      const move = e.telegraph || enemyIntent(e);
      total += ((move.dmg || 0) + e.strength + (e.dmgBonus || 0)) * (move.hits || 1);
    }
  }
  return total;
}

/** Predicted detonation for a card with dmgPerBurn against `target`. */
export function detonatePreview(combat, card, target) {
  if (!card.dmgPerBurn || !target) return null;
  const dmg = cappedDamage(target, target.burn * card.dmgPerBurn, true);
  return {
    target,
    burn: target.burn,
    dmg,
    hpDmg: Math.max(0, dmg - (target.block || 0)),
    block: target.block || 0,
    stagger: target.burn > 0 && intentLabel(target).kind === 'big',
  };
}

/**
 * What playing `card` on `target` would trigger, for the hint bar:
 * a reaction, a Swirl/Crystallize, or an aura payoff. Null when plain.
 */
export function reactionPreview(run, combat, card, target) {
  if (!target || !target.alive) return null;
  if (card.dmgPerWet) {
    const dmg = cappedDamage(target, target.wet * card.dmgPerWet, true);
    const past = target.block > 0 ? ` (${Math.max(0, dmg - target.block)} past Block)` : '';
    return { name: 'MAELSTROM', text: `🌊 Maelstrom: ${target.wet} Wet → ${dmg} damage${past}, clears Wet${target.wet > 0 && intentLabel(target).kind === 'big' ? ' — and STAGGERS its charging attack!' : ''}. Click an enemy.` };
  }
  if (card.dmgPerShock) {
    const dmg = cappedDamage(target, target.shock * card.dmgPerShock, true);
    const past = target.block > 0 ? ` (${Math.max(0, dmg - target.block)} past Block)` : '';
    return { name: 'TEMPEST', text: `🌩 Tempest: ${target.shock} Shock → ${dmg} damage${past}, clears Shock${target.shock > 0 && intentLabel(target).kind === 'big' ? ' — and STAGGERS its charging attack!' : ''}. Click an enemy.` };
  }
  const applied = card.burn || card.burnOnHit ? ['ember', card.burn || card.burnOnHit]
    : card.wet ? ['tide', card.wet]
      : card.shock || card.shockOnHit ? ['volt', card.shock || card.shockOnHit]
        : null;
  if (applied) {
    const [element, amount] = applied;
    const foreign = foreignAura(target, AURA_OF_ELEMENT[element]);
    if (foreign) {
      const n = Math.min(amount, target[foreign]);
      const pair = [AURA_OF_ELEMENT[element], foreign].sort().join('+');
      if (pair === 'burn+shock') {
        const dmg = Math.round((7 + 5 * n + (hasRelic(run, 'powder_keg') ? 10 : 0)) * chainBonus(combat));
        return { name: 'OVERLOAD', text: `💥 OVERLOAD! Explodes for ${dmg} damage to ALL enemies and staggers charging foes. Click an enemy.` };
      }
      if (pair === 'burn+wet') {
        const raw = Math.round((15 + 12 * n) * (hasRelic(run, 'steam_engine') ? 1.5 : 1) * chainBonus(combat));
        const dmg = cappedDamage(target, raw, true);
        const past = target.block > 0 ? ` (${Math.max(0, dmg - target.block)} past Block)` : '';
        return { name: 'VAPORIZE', text: `♨ VAPORIZE! ${dmg} steam damage${past} to ${target.name}. Click an enemy.` };
      }
      return { name: 'ELECTRO-CHARGED', text: `⚡ ELECTRO-CHARGED! ${Math.round((5 + 4 * n) * chainBonus(combat))} damage chains through every Wet foe. Click an enemy.` };
    }
  }
  if (card.type === 'attack' && card.family === 'gale' && anyAura(target)) {
    const aura = anyAura(target);
    const spread = Math.min(3, target[aura]) + 1 + (hasRelic(run, 'cyclone_charm') ? 2 : 0) + (hasSigil(run, 'resonance') ? 1 : 0);
    return { name: 'SWIRL', text: `🌀 SWIRL! Spreads +${spread} ${aura} to every other foe and batters ALL foes for 6. Click an enemy.` };
  }
  if (card.type === 'attack' && card.family === 'stone' && anyAura(target)) {
    const aura = anyAura(target);
    return { name: 'CRYSTALLIZE', text: `💎 CRYSTALLIZE! ${aura} shards grant ${Math.round((8 + 7 * Math.min(3, target[aura])) * chainBonus(combat))} Block. Click an enemy.` };
  }
  return null;
}
