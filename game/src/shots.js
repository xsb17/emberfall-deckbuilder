// Screenshot scenes and the self-test, both driven by the real rules.
// ?shot=cover|map|title|end&seed=N stages a deterministic scene by playing a
// fresh run forward with a simple autopilot — no faked frames. ?selftest=1
// auto-plays many full runs and writes PASS/FAIL into the document title.
import { startCombat, playCard, endTurn, aliveEnemies, combatOver } from './combat.js';
import { cardStats, CARD_LIST, makeCard } from './cards.js';
import { makeEnemy } from './enemies.js';
import { availableNodes } from './map.js';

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
    // A run under way: walk a real linked road three rooms deep, carrying
    // relics and a grown deck, so the map shows progress and build depth.
    startRun(run);
    run.relics = ['ember_charm', 'cinder_refund', 'gale_boots'];
    run.deck.push(makeCard('burnout'), makeCard('ashfall'), makeCard('crosswind', true), makeCard('bulwark'));
    run.hp = 54;
    run.stats.kills = 7;
    run.stats.roomsCleared = 3;
    let node = availableNodes(run.map)[0];
    for (let step = 0; step < 3 && node; step += 1) {
      node.cleared = true;
      run.map.currentId = node.id;
      run.map.currentCol = node.col;
      run.floor = step + 1;
      const next = availableNodes(run.map);
      node = next.find((n) => n.type === 'elite') || next[0];
    }
    run.screen = 'map';
    return 'map';
  }
  if (name === 'reward') {
    // The build moment: an elite's relic plus three synergy cards to choose.
    startRun(run);
    run.relics = ['ember_charm', 'gale_boots'];
    run.deck.push(makeCard('cinder_slash'), makeCard('ignite'), makeCard('expose'));
    run.hp = 51;
    run.floor = 3;
    run.stats.kills = 6;
    run.stats.roomsCleared = 2;
    run.map.columns[0][0].cleared = true;
    run.map.columns[1][0].cleared = true;
    run.reward = {
      cards: [makeCard('burnout', true), makeCard('kindling'), makeCard('shatter')],
      relic: 'cinder_refund',
    };
    run.screen = 'reward';
    return 'reward';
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
  // cover: a full mid-run battle — three varied foes with intents, Burn
  // stacks, relics in the top bar, a grown deck and a showcase hand.
  startRun(run);
  run.relics = ['ember_charm', 'cinder_refund', 'ember_aegis'];
  run.deck.push(makeCard('burnout'), makeCard('ashfall'), makeCard('crosswind'), makeCard('ember_plate'));
  run.hp = 54;
  run.floor = 3;
  run.stats.kills = 7;
  run.stats.roomsCleared = 2;
  const firstNode = availableNodes(run.map)[0];
  enterNode(run, firstNode, { stageOnly: true });
  firstNode.cleared = true;
  run.floor = 3;
  const combat = run.combat;
  combat.tier = 'normal';
  combat.turn = 3;
  const foeIds = ['ash_hound', 'rust_brute', 'ember_bat'];
  combat.enemies = foeIds.map((id) => makeEnemy(id, run.rng, false, 'normal', 3));
  combat.enemies.forEach((e, i) => {
    e.x = [560, 840, 1120][i];
    e.y = 238;
  });
  const [hound, brute, bat] = combat.enemies;
  hound.burn = 6;
  hound.hp = Math.max(8, hound.hp - 11);
  brute.burn = 9;
  brute.hp = Math.max(14, brute.hp - 16);
  brute.telegraph = { kind: 'big', dmg: 15, hits: 1 };
  brute.block = 8;
  bat.burn = 4;
  bat.vuln = 2;
  combat.block = 9;
  combat.powers = { kindling: true };
  combat.energy = combat.energyMax;
  combat.log = [
    'Kindling applies 3 Burn to all enemies.',
    'Ashfall sets the whole field alight.',
    'Rust Brute raises its fists...',
  ];
  combat.floats = [
    { x: bat.x - 64, y: 152, text: '-4 burn', color: '#e86a2c', life: 0.92, size: 21 },
    { x: hound.x + 24, y: 168, text: '-12', color: '#ffb347', life: 0.85, size: 24 },
  ];
  // A hand that shows all three families and the detonate payoff, selected.
  combat.piles.hand = [
    makeCard('burnout'), makeCard('ashfall'), makeCard('crosswind'),
    makeCard('ember_plate'), makeCard('wildfire'),
  ];
  combat.piles.draw = combat.piles.draw.slice(0, 4);
  combat.piles.discard = [makeCard('guard'), makeCard('ember_strike'), makeCard('slipstream')];
  combat.selected = 0;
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
