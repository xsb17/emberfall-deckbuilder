// The combat engine: turns, energy, card resolution, intents, burn, powers,
// relics, summons and the boss enrage. Pure rules — no drawing here. The
// engine pushes sound names into combat.events, floating numbers into
// combat.floats, and effect requests into combat.fxQueue for the renderer
// (explosions, slashes, shields, dissolves) with logical coordinates.
import { ENERGY_PER_TURN, DRAW_PER_TURN, HAND_CAP, ENEMY_Y, HERO_X, HERO_Y } from './config.js';
import { cardStats } from './cards.js';
import { makeEnemy, rollEncounter, enemyIntent, enemyMoves } from './enemies.js';
import { createPiles, drawCards, playCardFromHand, discardHand } from './deck.js';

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
      : [560, 840, 1120];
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
    strength: 0,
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
    shake: 0,
    hitStop: 0,
  };
  layoutEnemies(combat);
  if (hasRelic(run, 'ember_charm')) {
    for (const e of enemies) e.burn += 3;
    combat.log.push('Ember Charm kindles every enemy.');
  }
  if (hasRelic(run, 'thorn_crown')) {
    combat.thorns += 3;
    combat.log.push('Thorn Crown bristles: +3 Thorns.');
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

function floatText(combat, x, y, text, color, size) {
  combat.floats.push({
    x: x + (combat.floats.length % 3 - 1) * 14, y, text, color,
    life: 1, size: size || 20, born: 0,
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

function applyBurn(run, combat, enemy, amount) {
  if (!enemy.alive || amount <= 0) return;
  enemy.burn += burnAmount(run, combat, amount);
  combat.fxQueue.push({ kind: 'burst', x: enemy.x, y: enemy.y + 30, ramp: 'ember', count: 7, speed: 15 });
}

function killEnemy(run, combat, enemy, cause) {
  enemy.hp = 0;
  enemy.alive = false;
  combat.log.push(`${enemy.name} falls.`);
  run.stats.kills += 1;
  combat.fxQueue.push({ kind: 'death', x: enemy.x, y: enemy.y, defId: enemy.defId });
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
  let amount = base + (opts.noStrength ? 0 : combat.strength);
  if (enemy.vuln > 0) amount = Math.floor(amount * 1.5);
  amount = Math.max(0, amount);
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
  enemy.hp -= remaining;
  enemy.flash = 1;
  enemy.kx = Math.min(26, 6 + amount * 0.7);
  floatText(combat, enemy.x, enemy.y - 78, `-${amount}`, amount >= 14 ? '#ff9a3c' : '#ffb347',
    amount >= 14 ? 30 : amount >= 8 ? 24 : 20);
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
  if (enemy.hp <= 0) killEnemy(run, combat, enemy, opts.cause);
  else checkEnd(run, combat);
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
  if (aliveEnemies(combat).length === 0) {
    combat.result = 'win';
    combat.events.push('win');
    run.stats.battlesWon += 1;
  } else if (run.hp <= 0) {
    run.hp = 0;
    combat.result = 'lose';
    combat.events.push('lose');
  }
}

/** Detonate one foe's Burn: the payoff clears it and staggers a charge. */
function detonate(run, combat, enemy, multiple) {
  const burn = enemy.burn;
  const dmg = burn * multiple;
  combat.fxQueue.push({
    kind: 'explosion', x: enemy.x, y: enemy.y,
    power: 0.75 + Math.min(1.15, burn / 9),
  });
  combat.events.push('detonate');
  combat.hitStop = Math.max(combat.hitStop, burn >= 6 ? 0.13 : 0.08);
  dealDamageToEnemy(run, combat, enemy, dmg, { cause: 'detonate', noFx: true, noStrength: true });
  if (enemy.alive) {
    const charging = intentLabel(enemy).kind === 'big';
    if (charging) {
      if (enemy.telegraph) enemy.telegraph = null;
      else enemy.moveIndex += 1; // skip the big move it was about to wind up
      floatText(combat, enemy.x, enemy.y - 112, 'STAGGERED!', '#ffb347', 27);
      combat.log.push(`${enemy.name} is staggered out of its charge!`);
    }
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

/** Play the hand card at `handIndex`, targeting `targetIndex` (or null). */
export function playCard(run, combat, handIndex, targetIndex) {
  const inst = combat.piles.hand[handIndex];
  if (!inst) return { ok: false, reason: 'no card' };
  const card = cardStats(inst);
  if (card.cost > combat.energy) return { ok: false, reason: 'not enough energy' };
  const needsTarget = card.type === 'attack' || card.burn || card.vuln;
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
  const familyRamp = card.family === 'gale' ? 'gale' : card.family === 'stone' ? 'stone' : 'ember';

  if (card.dmgPerBurnAll) {
    // Backdraft: every foe's Burn goes up at once.
    for (const e of aliveEnemies(combat)) {
      if (e.burn > 0) detonate(run, combat, e, card.dmgPerBurnAll);
      if (combat.result) break;
    }
  } else if (card.dmgPerBurn && target) {
    detonate(run, combat, target, card.dmgPerBurn);
  } else if (card.dmgEqBlock) {
    const amount = combat.block;
    combat.fxQueue.push({ kind: 'ring', x: HERO_X, y: HERO_Y + 60, ramp: 'stone', flat: true });
    for (const e of targets) {
      dealDamageToEnemy(run, combat, e, amount, { ramp: 'stone', fx: 'burst' });
      if (combat.result) break;
    }
    if (card.consumeBlock) combat.block = 0;
  } else if (card.dmg) {
    const hits = card.hits || 1;
    let perHit = card.dmg + (card.dmgEqThorns ? combat.thorns * card.dmgEqThorns : 0);
    if (hits > 1 && hasRelic(run, 'storm_quiver')) perHit += 1;
    if (combat.powers.momentum) perHit += Math.min(3, combat.attacksThisTurn);
    for (let h = 0; h < hits; h += 1) {
      for (const e of targets) {
        combat.fxQueue.push({
          kind: card.family === 'gale' ? 'slash' : 'projectile',
          fromX: HERO_X + 60, fromY: HERO_Y - 40, x: e.x, y: e.y, ramp: familyRamp,
        });
        dealDamageToEnemy(run, combat, e, perHit, { ramp: familyRamp });
        if (card.burnOnHit && e.alive) applyBurn(run, combat, e, card.burnOnHit);
        if (combat.result) break;
      }
      if (combat.result) break;
    }
  }
  if (card.type === 'attack') combat.attacksThisTurn += 1;

  // Kill refunds (Finisher).
  if ((card.killEnergy || card.killDraw) && run.stats.kills > killsBefore) {
    if (card.killEnergy) combat.energy = Math.min(9, combat.energy + card.killEnergy);
    if (card.killDraw) drawCards(combat.piles, run.rng, card.killDraw, HAND_CAP);
    floatText(combat, HERO_X, HERO_Y - 96, 'FINISHER!', '#8fe3d8', 22);
    combat.log.push('Finisher! Energy and a card refunded.');
  }

  // Burn / vulnerable.
  if (card.burn && target) applyBurn(run, combat, target, card.burn);
  if (card.burnAll) for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, card.burnAll);
  if (card.burn && card.all) for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, card.burn);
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
  return { ok: true };
}

/** End the player's turn: pyre kindles, enemies burn, then act, then a new turn. */
export function endTurn(run, combat) {
  if (combat.result) return;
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
  return {
    target,
    burn: target.burn,
    dmg: target.burn * card.dmgPerBurn,
    stagger: intentLabel(target).kind === 'big',
  };
}
