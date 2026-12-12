// The combat engine: turns, energy, card resolution, intents, burn, powers,
// relics and the boss enrage. Pure rules — no drawing here. The engine pushes
// short event names into combat.events (play / hit / block / win / lose) and
// floating damage numbers into combat.floats for the renderer to show.
import { ENERGY_PER_TURN, DRAW_PER_TURN, HAND_CAP, ENEMY_Y } from './config.js';
import { cardStats } from './cards.js';
import { makeEnemy, rollEncounter, enemyIntent, enemyMoves } from './enemies.js';
import { createPiles, drawCards, playCardFromHand, discardHand } from './deck.js';

// Lasting powers (from power cards). They live for the whole combat.
export const POWERS = {
  emberheart: { name: 'Emberheart', text: 'Burn you apply +1.' },
  stoneskin: { name: 'Stoneskin', text: 'At turn start, gain 4 Block.' },
  kindling: { name: 'Kindling', text: 'At turn start, apply 3 Burn to all enemies.' },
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

export function startCombat(run, tier, floor) {
  const rng = run.rng;
  const enemies = rollEncounter(rng, tier, floor);
  // Lay enemies out across the field; the renderer uses these coordinates.
  const spots = enemies.length === 1 ? [880] : enemies.length === 2 ? [700, 1020] : [560, 840, 1120];
  enemies.forEach((e, i) => {
    e.x = spots[i] ?? 880;
    e.y = ENEMY_Y;
  });
  const combat = {
    tier, floor,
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
    result: null,
    selected: -1, // hand index awaiting a target, -1 = none
    floats: [],
    events: [],
    log: [],
    burnBonus: hasRelic(run, 'ember_lens') ? 1 : 0,
    shake: 0,
  };
  if (hasRelic(run, 'ember_charm')) {
    for (const e of enemies) e.burn += 3;
    combat.log.push('Ember Charm kindles every enemy.');
  }
  startTurn(run, combat);
  if (hasRelic(run, 'stone_heart')) {
    combat.block += 8;
    combat.log.push('Stone Heart grants 8 Block.');
  }
  return combat;
}

export function startTurn(run, combat) {
  combat.turn += 1;
  combat.block = 0;
  combat.energy = combat.energyMax;
  combat.selected = -1;
  const draw = DRAW_PER_TURN + (combat.turn === 1 && hasRelic(run, 'gale_boots') ? 1 : 0);
  drawCards(combat.piles, run.rng, draw, HAND_CAP);
  if (combat.powers.stoneskin) {
    addBlock(run, combat, 4);
    combat.log.push('Stoneskin grants 4 Block.');
  }
  if (combat.powers.kindling) {
    for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, 3);
  }
  if (combat.vuln > 0) combat.vuln -= 1;
}

function floatText(combat, x, y, text, color, size) {
  combat.floats.push({ x, y, text, color, life: 1, size: size || 20 });
}

/** Gain block; the Ember Aegis relic kindles every enemy as you raise your guard. */
function addBlock(run, combat, amount) {
  combat.block += amount;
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
  enemy.burn += burnAmount(run, combat, amount);
}

function dealDamageToEnemy(run, combat, enemy, base, opts = {}) {
  if (!enemy.alive) return 0;
  let amount = base + combat.strength;
  if (enemy.vuln > 0) amount = Math.floor(amount * 1.5);
  amount = Math.max(0, amount);
  let remaining = amount;
  if (enemy.block > 0) {
    const absorbed = Math.min(enemy.block, remaining);
    enemy.block -= absorbed;
    remaining -= absorbed;
  }
  enemy.hp -= remaining;
  floatText(combat, enemy.x, enemy.y - 70, `-${amount}`, amount > 0 ? '#ffb347' : '#c9b49a');
  combat.shake = Math.max(combat.shake, 4);
  combat.events.push('hit');
  // Attacking a thorny enemy hurts the attacker.
  if (remaining > 0 && enemy.thorns > 0 && enemy.alive) {
    run.hp -= enemy.thorns;
    floatText(combat, 250, 300, `-${enemy.thorns} thorns`, '#7fc97f');
    run.stats.damageTaken += enemy.thorns;
  }
  if (enemy.hp <= 0) {
    enemy.hp = 0;
    enemy.alive = false;
    combat.log.push(`${enemy.name} falls.`);
    run.stats.kills += 1;
    if (enemy.boss) combat.log.push('The Ashen King is unmade!');
  }
  checkEnd(run, combat);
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
  }
  run.hp -= remaining;
  floatText(combat, 250, 300, remaining > 0 ? `-${remaining}` : 'Blocked', remaining > 0 ? '#e5484d' : '#7fa8c9');
  combat.shake = Math.max(combat.shake, 5);
  run.stats.damageTaken += remaining;
  if (attacker && combat.thorns > 0 && attacker.alive) {
    attacker.hp -= combat.thorns;
    floatText(combat, attacker.x, attacker.y - 70, `-${combat.thorns} thorns`, '#7fc97f');
    if (attacker.hp <= 0) {
      attacker.hp = 0; attacker.alive = false;
      combat.log.push(`${attacker.name} dies on your thorns.`);
      run.stats.kills += 1;
    }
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

/** Play the hand card at `handIndex`, targeting `targetIndex` (or null). */
export function playCard(run, combat, handIndex, targetIndex) {
  const inst = combat.piles.hand[handIndex];
  if (!inst) return { ok: false, reason: 'no card' };
  const card = cardStats(inst);
  if (card.cost > combat.energy) return { ok: false, reason: 'not enough energy' };
  const needsTarget = card.type === 'attack' || card.burn || card.vuln;
  let target = null;
  if (needsTarget) {
    if (card.all) target = null;
    else {
      const alive = aliveEnemies(combat);
      target = alive[targetIndex ?? 0] || alive[0];
      if (!target) return { ok: false, reason: 'no target' };
    }
  }
  combat.energy -= card.cost;
  playCardFromHand(combat.piles, handIndex, !!card.exhaust);
  combat.selected = -1;
  run.stats.cardsPlayed += 1;
  combat.events.push('play');

  const targets = card.all ? aliveEnemies(combat) : (target ? [target] : []);
  // Attacks.
  if (card.dmgPerBurn && target) {
    const burn = target.burn;
    const dmg = burn * card.dmgPerBurn;
    dealDamageToEnemy(run, combat, target, dmg);
    // Detonation: the payoff clears the target's Burn, and a foe caught
    // charging a big attack is staggered out of it.
    if (target.alive) {
      const charging = intentLabel(target).kind === 'big';
      if (charging) {
        if (target.telegraph) target.telegraph = null;
        else target.moveIndex += 1; // skip the big move it was about to wind up
        floatText(combat, target.x, target.y - 100, 'STAGGERED!', '#ffb347', 26);
        combat.log.push(`${target.name} is staggered out of its charge!`);
      }
      target.burn = 0;
      floatText(combat, target.x, target.y - 70, `🔥 DETONATE -${dmg}`, '#ff7a1a', 30);
      combat.shake = Math.max(combat.shake, 8);
      combat.log.push(`Burnout detonates ${burn} Burn for ${dmg} damage.`);
      if (hasRelic(run, 'cinder_refund')) {
        combat.energy = Math.min(9, combat.energy + 1);
        combat.log.push('Cinder Refund returns 1 Energy.');
      }
    }
  } else if (card.dmgEqBlock) {
    for (const e of targets) dealDamageToEnemy(run, combat, e, combat.block);
  } else if (card.dmg) {
    for (let h = 0; h < (card.hits || 1); h += 1) {
      for (const e of targets) {
        dealDamageToEnemy(run, combat, e, card.dmg);
        if (combat.result) break;
      }
      if (combat.result) break;
    }
  }
  // Burn / vulnerable.
  if (card.burn && target) applyBurn(run, combat, target, card.burn);
  if (card.burnAll) for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, card.burnAll);
  if (card.burn && card.all) for (const e of aliveEnemies(combat)) applyBurn(run, combat, e, card.burn);
  if (card.vuln && target) target.vuln += card.vuln;
  // Block and self effects.
  if (card.blockEqBurn) {
    const total = combat.enemies.reduce((s, e) => s + (e.alive ? e.burn : 0), 0);
    addBlock(run, combat, total);
  }
  if (card.block) addBlock(run, combat, card.block);
  if (card.thorns) combat.thorns += card.thorns;
  if (card.strength) combat.strength += card.strength;
  if (card.heal) {
    run.hp = Math.min(run.maxHp, run.hp + card.heal);
    floatText(combat, 250, 300, `+${card.heal}`, '#7fc97f');
  }
  if (card.power) {
    combat.powers[card.power] = true;
    combat.log.push(`Power gained: ${POWERS[card.power].name}.`);
  }
  if (card.draw) drawCards(combat.piles, run.rng, card.draw, HAND_CAP);
  if (card.energy) combat.energy = Math.min(9, combat.energy + card.energy);
  return { ok: true };
}

/** End the player's turn: enemies burn, then act, then a new turn starts. */
export function endTurn(run, combat) {
  if (combat.result) return;
  discardHand(combat.piles);
  combat.selected = -1;
  // Burn ticks at the start of the enemies' turn.
  for (const e of aliveEnemies(combat)) {
    if (e.burn > 0) {
      const tick = e.burn + combat.burnBonus;
      e.hp -= tick;
      floatText(combat, e.x, e.y - 70, `-${tick} burn`, '#e86a2c');
      if (e.hp <= 0) {
        e.hp = 0; e.alive = false;
        combat.log.push(`${e.name} burns out.`);
        run.stats.kills += 1;
      }
    }
  }
  checkEnd(run, combat);
  if (combat.result) return;
  // Each living enemy performs its intent.
  for (const e of aliveEnemies(combat)) {
    enemyAct(run, combat, e);
    if (combat.result) return;
    if (e.vuln > 0) e.vuln -= 1;
    // The King enrages at half health.
    if (e.boss && !e.enraged && e.hp <= e.maxHp / 2) {
      e.enraged = true;
      e.strength += 4;
      combat.log.push('The Ashen King ENRAGES! +4 Strength.');
      floatText(combat, e.x, e.y - 100, 'ENRAGED!', '#e8b13c');
    }
  }
  if (combat.result) return;
  startTurn(run, combat);
}

function enemyAct(run, combat, enemy) {
  // A telegraphed big attack lands now.
  if (enemy.telegraph) {
    const move = enemy.telegraph;
    enemy.telegraph = null;
    dealDamageToPlayer(run, combat, move.dmg + enemy.strength + (enemy.dmgBonus || 0), enemy);
    advanceMove(enemy);
    return;
  }
  const moves = enemyMoves(enemy);
  const move = moves[enemy.moveIndex % moves.length];
  switch (move.kind) {
    case 'attack': {
      for (let h = 0; h < (move.hits || 1); h += 1) {
        dealDamageToPlayer(run, combat, move.dmg + enemy.strength + (enemy.dmgBonus || 0), enemy);
        if (combat.result) return;
      }
      break;
    }
    case 'big': {
      // Telegraph: the King and knights announce the blow a turn early.
      enemy.telegraph = move;
      combat.log.push(`${enemy.name} raises its weapon...`);
      break;
    }
    case 'block':
      enemy.block += move.block;
      floatText(combat, enemy.x, enemy.y - 70, `+${move.block} block`, '#7fa8c9');
      break;
    case 'buff':
      enemy.strength += move.strength;
      floatText(combat, enemy.x, enemy.y - 70, `+${move.strength} str`, '#e8b13c');
      break;
    case 'debuff':
      combat.vuln += move.vuln;
      floatText(combat, 250, 300, 'Vulnerable!', '#c98ae8');
      break;
    case 'heal':
      enemy.hp = Math.min(enemy.maxHp, enemy.hp + move.amount);
      floatText(combat, enemy.x, enemy.y - 70, `+${move.amount}`, '#7fc97f');
      break;
    case 'thorns':
      enemy.thorns += move.amount;
      floatText(combat, enemy.x, enemy.y - 70, `+${move.amount} thorns`, '#7fc97f');
      break;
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
    default: return { icon: '?', text: '?', kind: 'unknown' };
  }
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
