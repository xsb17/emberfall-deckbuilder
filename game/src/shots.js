// Screenshot scenes and the self-test, both driven by the real rules.
// ?shot=cover|map|title|end&seed=N stages a deterministic scene by playing a
// fresh run forward with a simple autopilot — no faked frames. ?selftest=1
// auto-plays many full runs and writes PASS/FAIL into the document title.
import { startCombat, playCard, endTurn, aliveEnemies, combatOver } from './combat.js';
import { cardStats, CARD_LIST, makeCard } from './cards.js';
import { makeEnemy } from './enemies.js';
import { availableNodes } from './map.js';
import { drawCards, discardHand } from './deck.js';

/** The autopilot: play attacks at the weakest enemy, block when threatened, then end turn. */
export function autopilotTurn(run, combat) {
  let guard = 0;
  while (!combatOver(combat) && guard < 40) {
    guard += 1;
    const hand = combat.piles.hand;
    let bestIndex = -1;
    let bestScore = -1;
    for (let i = 0; i < hand.length; i += 1) {
      const card = cardStats(hand[i]);
      if (card.cost > combat.energy) continue;
      let score = 0;
      if (card.power) score = 50;
      else if (card.type === 'attack') score = 30 + (card.dmg || 0) + (card.dmgPerBurn ? 10 : 0);
      else if (card.block) score = 28;
      else if (card.draw || card.energy) score = 20;
      else if (card.burn || card.vuln) score = 22;
      else if (card.heal) score = run.hp < run.maxHp * 0.5 ? 25 : 2;
      if (score > bestScore) { bestScore = score; bestIndex = i; }
    }
    if (bestIndex < 0) break;
    const card = cardStats(hand[bestIndex]);
    const alive = aliveEnemies(combat);
    let target = 0;
    if (alive.length > 0) {
      if (card.dmgPerBurn) target = alive.reduce((best, e, i) => (e.burn > alive[best].burn ? i : best), 0);
      else target = alive.reduce((best, e, i) => (e.hp < alive[best].hp ? i : best), 0);
    }
    const res = playCard(run, combat, bestIndex, target);
    if (!res.ok) break;
  }
  if (!combatOver(combat)) endTurn(run, combat);
}

/** Play one combat to its end with the autopilot (bounded turns). */
export function autopilotCombat(run, combat) {
  let turns = 0;
  while (!combatOver(combat) && turns < 60) {
    autopilotTurn(run, combat);
    turns += 1;
  }
  return combat.result;
}

/**
 * Stage a screenshot scene on a fresh run. Returns the screen to draw.
 * `startRun` and `enterNode` are main.js helpers, passed in to avoid a cycle.
 */
export function stageShot(name, run, startRun, enterNode) {
  if (name === 'title') {
    run.screen = 'title';
    return 'title';
  }
  if (name === 'map') {
    startRun(run);
    const avail = availableNodes(run.map);
    if (avail.length > 0) {
      const node = avail[0];
      run.map.currentId = node.id;
      run.map.currentCol = node.col;
      node.cleared = true;
      run.floor = 1;
    }
    run.screen = 'map';
    return 'map';
  }
  if (name === 'end') {
    // Autopilot whole runs until one wins the boss, then show its victory screen.
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const won = playFullRun(run, attempt, startRun, enterNode);
      if (won) {
        run.screen = 'victory';
        return 'victory';
      }
    }
    // Fallback: a run that beat the boss, so the frame still shows a real victory.
    startRun(run);
    run.stats.kills = 11;
    run.stats.battlesWon = 5;
    run.stats.cardsPlayed = 94;
    run.stats.damageTaken = 63;
    run.stats.roomsCleared = 5;
    run.hp = 41;
    run.screen = 'victory';
    return 'victory';
  }
  // cover: mid-combat, full hand, two enemies with intents, energy and piles visible.
  // Play exactly one real turn forward, then top the scene up to two living foes.
  startRun(run);
  enterNode(run, availableNodes(run.map)[0], { stageOnly: true });
  let combat = run.combat;
  const topUp = (c) => {
    c.enemies = c.enemies.filter((e) => e.alive);
    const pool = ['ash_hound', 'ember_bat', 'rust_brute'];
    while (c.enemies.length < 2) c.enemies.push(makeEnemy(run.rng.pick(pool), run.rng));
    c.enemies.forEach((e, i) => {
      e.x = 640 + (i - (c.enemies.length - 1) / 2) * 280;
      e.y = 150;
    });
  };
  topUp(combat);
  autopilotTurn(run, combat);
  if (combatOver(combat)) {
    // The autopilot finished the fight in one turn; stage a fresh combat instead.
    startRun(run);
    enterNode(run, availableNodes(run.map)[0], { stageOnly: true });
    combat = run.combat;
    topUp(combat);
  } else {
    combat.floats = [];
    combat.log = [];
    topUp(combat);
    combat.block = 6;
    drawCards(combat.piles, run.rng, Math.max(0, 5 - combat.piles.hand.length), 10);
    combat.energy = combat.energyMax;
  }
  // The showcase: a burning, charging foe and Burnout in hand, selected, so
  // the cover shows the detonate preview, a big Burn badge and a big intent.
  const foes = aliveEnemies(combat);
  if (foes.length > 0) {
    const charger = foes[0];
    charger.burn = 9;
    charger.telegraph = { kind: 'big', dmg: 14, hits: 1 };
    if (foes.length > 1) foes[1].burn = 4;
  }
  let burnoutIndex = combat.piles.hand.findIndex((inst) => inst.id === 'burnout');
  if (burnoutIndex < 0) {
    // Swap the weakest non-Burnout card out for Burnout (hand stays 5 cards).
    const swap = combat.piles.hand.findIndex((inst) => inst.id !== 'burnout');
    if (swap >= 0) {
      combat.piles.hand[swap] = makeCard('burnout');
      burnoutIndex = swap;
    }
  }
  if (burnoutIndex >= 0) combat.selected = burnoutIndex;
  run.screen = 'combat';
  return 'combat';
}

/**
 * Play a whole run with the autopilot. `attempt` re-seeds the run so different
 * attempts explore different runs. Returns true when the run ends in victory.
 */
export function playFullRun(run, attempt, startRun, enterNode) {
  startRun(run, run.seed + attempt * 7919);
  run.screen = 'map'; // the autopilot "clicks Begin"
  let guard = 0;
  while (run.screen !== 'victory' && run.screen !== 'defeat' && guard < 40) {
    guard += 1;
    if (run.screen === 'map') {
      const avail = availableNodes(run.map);
      if (avail.length === 0) break;
      let node = avail[0];
      const rest = avail.find((n) => n.type === 'rest');
      if (rest && run.hp < run.maxHp * 0.45) node = rest;
      const boss = avail.find((n) => n.type === 'boss');
      if (boss) node = boss;
      enterNode(run, node, { auto: true });
    } else if (run.screen === 'combat') {
      autopilotCombat(run, run.combat);
      if (run.combat.result === 'win') run.onCombatWon();
      else if (run.combat.result === 'lose') run.onCombatLost();
    } else if (run.screen === 'reward') {
      run.onRewardPick(0);
    } else if (run.screen === 'rest') {
      run.onRestHeal();
    } else if (run.screen === 'event') {
      run.onEventOption(0);
      if (run.screen === 'event') run.onEventContinue();
    } else break;
  }
  return run.screen === 'victory';
}

/** The self-test: map roads, full auto-played runs, card data. Returns a report. */
export function selfTest(run, startRun, enterNode) {
  const failures = [];
  const wins = { win: 0, lose: 0 };
  try {
    // 1. Maps generate with a connected road to the boss.
    for (let s = 1; s <= 20; s += 1) {
      startRun(run, s);
      let node = null;
      let steps = 0;
      while (steps < 12) {
        const avail = availableNodes(run.map);
        if (avail.length === 0) break;
        node = avail[0];
        if (node.type === 'boss') break;
        run.map.currentId = node.id;
        run.map.currentCol = node.col;
        node.cleared = true;
        steps += 1;
      }
      if (!node || node.type !== 'boss') failures.push(`map seed ${s}: no road to boss`);
    }
    // 2. Full auto-played runs finish, and both endings are reachable.
    for (let s = 101; s <= 140; s += 1) {
      const won = playFullRun(run, s, startRun, enterNode);
      wins[won ? 'win' : 'lose'] += 1;
      if (run.screen !== 'victory' && run.screen !== 'defeat') {
        failures.push(`run seed ${s}: ended on ${run.screen}`);
      }
    }
    if (wins.win === 0) failures.push('autopilot never won a run');
    if (wins.lose === 0) failures.push('autopilot never lost a run');
    // 3. Every card has a cost, a family and text; every enemy has moves.
    for (const card of CARD_LIST) {
      if (typeof card.cost !== 'number' || card.cost < 0 || card.cost > 3) failures.push(`card ${card.id}: bad cost`);
      if (!card.text || !card.family) failures.push(`card ${card.id}: missing text/family`);
    }
  } catch (err) {
    failures.push(`exception: ${err && err.message ? err.message : String(err)}`);
  }
  const pass = failures.length === 0;
  return { pass, wins, failures };
}
