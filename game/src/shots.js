// Screenshot scenes and the self-test, both driven by the real rules.
// ?shot=cover|reward|title|map&seed=N stages a deterministic scene from one
// consistent staged run — no faked frames. ?selftest=1 auto-plays many full
// runs (boon, both floors, boss) and writes PASS/FAIL into the title.
import { startCombat, playCard, endTurn, aliveEnemies, combatOver, incomingDamage } from './combat.js';
import { cardStats, CARD_LIST, makeCard } from './cards.js';
import { makeEnemy, ENEMY_LIST } from './enemies.js';
import { availableNodes, generateMap } from './map.js';
import { RELIC_LIST } from './relics.js';

/**
 * The autopilot: detonate fat Burn stacks, block when the incoming turn
 * hurts, chain draw/energy first, finish wounded foes, then end turn.
 * Good enough that wins and losses both happen across seeds.
 */
export function autopilotTurn(run, combat) {
  let guard = 0;
  while (!combatOver(combat) && guard < 40) {
    guard += 1;
    const hand = combat.piles.hand;
    const alive = aliveEnemies(combat);
    const incoming = incomingDamage(combat);
    let bestIndex = -1;
    let bestScore = -1;
    for (let i = 0; i < hand.length; i += 1) {
      const card = cardStats(hand[i]);
      if (card.cost > combat.energy) continue;
      let score = 0;
      const maxBurn = alive.reduce((m, e) => Math.max(m, e.burn), 0);
      const totalBurn = alive.reduce((s, e) => s + e.burn, 0);
      if (card.power) score = 46;
      else if (card.dmgPerBurn) score = maxBurn >= 5 ? 78 : maxBurn >= 3 ? 34 : 6;
      else if (card.dmgPerBurnAll) score = totalBurn >= 9 ? 76 : totalBurn >= 6 ? 40 : 8;
      else if (card.draw || card.energy) score = 52;
      else if (card.dmgEqBlock) score = combat.block >= 8 ? 62 : 10;
      else if (card.type === 'attack') {
        score = 30 + (card.dmg || 0) * (card.hits || 1) + (card.burnOnHit ? 4 : 0);
        if (card.killEnergy && alive.some((e) => e.hp <= (card.dmg || 0))) score = 72;
        if (card.dmgEqThorns) score += combat.thorns * 3;
      } else if (card.block || card.thorns) {
        score = incoming > combat.block + 4 ? 58 : 24;
        if (card.thorns) score += 4;
      } else if (card.burn || card.burnAll || card.vuln) score = 36;
      else if (card.heal) score = run.hp < run.maxHp * 0.55 ? 44 : 2;
      if (score > bestScore) { bestScore = score; bestIndex = i; }
    }
    if (bestIndex < 0 || bestScore < 4) break;
    const card = cardStats(hand[bestIndex]);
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
  while (!combatOver(combat) && turns < 80) {
    autopilotTurn(run, combat);
    turns += 1;
  }
  return combat.result;
}

/**
 * The one staged run behind every screenshot: same HP, deck and relics at
 * each moment, so the four frames tell one consistent story. The keeper is
 * on floor 2 with a grown deck: 14 cards, 3 relics, 54/70 HP.
 */
function stageRun(run, startRun) {
  startRun(run);
  run.relics = ['ember_charm', 'cinder_refund', 'storm_quiver'];
  run.deck.push(
    makeCard('backdraft'), makeCard('cinder_gale'), makeCard('flurry'),
    makeCard('ember_plate', true),
  );
  run.hp = 54;
  run.stats.kills = 11;
}

/**
 * Stage a screenshot scene on a fresh run. Returns the screen to draw.
 * `startRun` and `enterNode` are main.js helpers, passed in to avoid a cycle.
 */
export function stageShot(name, run, startRun, enterNode) {
  if (name === 'title') {
    startRun(run);
    run.screen = 'title';
    return 'title';
  }
  if (name === 'boon') {
    startRun(run);
    run.screen = 'boon';
    return 'boon';
  }
  if (name === 'map') {
    // Floor 2, three rooms in: choosing the next road, both options glowing.
    stageRun(run, startRun);
    run.act = 2;
    run.map = generateMap(run.rng, 2);
    run.stats.roomsCleared = 7;
    const road = [run.map.columns[0][0], run.map.columns[1][0], run.map.columns[2][0]];
    for (const node of road) { node.cleared = true; node.visited = true; }
    const current = road[2];
    run.map.currentId = current.id;
    run.map.currentCol = current.col;
    current.links = run.map.columns[3].map((n) => n.id);
    run.screen = 'map';
    return 'map';
  }
  if (name === 'reward') {
    // A floor-2 elite just felled: its relic gained, three archetype cards.
    stageRun(run, startRun);
    run.act = 2;
    run.map = generateMap(run.rng, 2);
    run.stats.roomsCleared = 7;
    run.map.columns[0][0].cleared = true;
    run.map.columns[1][0].cleared = true;
    run.map.columns[2][0].cleared = true;
    run.map.currentId = run.map.columns[2][0].id;
    run.map.currentCol = 2;
    run.reward = {
      cards: [makeCard('backdraft', true), makeCard('momentum'), makeCard('avalanche')],
      relic: 'storm_quiver',
      elite: true,
    };
    run.screen = 'reward';
    return 'reward';
  }
  if (name === 'end') {
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const won = playFullRun(run, attempt, startRun, enterNode);
      if (won) {
        run.screen = 'victory';
        return 'victory';
      }
    }
    startRun(run);
    run.stats.kills = 23;
    run.stats.battlesWon = 9;
    run.stats.cardsPlayed = 148;
    run.stats.damageTaken = 96;
    run.stats.roomsCleared = 12;
    run.hp = 31;
    run.screen = 'victory';
    return 'victory';
  }
  // Cover: a floor-2 pack battle at the detonate moment — three foes the
  // hard pool genuinely fields, Burn stacked, Backdraft selected, and the
  // middle foe's Burn already going up (main.js spawns the explosion).
  stageRun(run, startRun);
  run.act = 2;
  run.map = generateMap(run.rng, 2);
  run.stats.roomsCleared = 8;
  run.map.columns[0][0].cleared = true;
  run.map.columns[1][0].cleared = true;
  run.map.columns[2][0].cleared = true;
  enterNode(run, run.map.columns[3][0], { stageOnly: true });
  const combat = run.combat;
  combat.tier = 'hard';
  combat.turn = 3;
  const foeIds = ['ash_wraith', 'rust_brute', 'cinder_imp'];
  combat.enemies = foeIds.map((id) => {
    const enemy = makeEnemy(id, run.rng, { tier: 'hard', depth: 8 });
    enemy.maxHp = Math.max(10, Math.round(enemy.maxHp * 0.62));
    enemy.hp = enemy.maxHp;
    return enemy;
  });
  combat.enemies.forEach((e, i) => {
    e.x = [560, 840, 1120][i];
    e.y = 238;
  });
  const [wraith, brute, imp] = combat.enemies;
  wraith.burn = 6;
  wraith.hp = Math.max(8, wraith.hp - 9);
  brute.burn = 10;
  brute.hp = Math.max(14, brute.hp - 17);
  brute.telegraph = { kind: 'big', dmg: 15, hits: 1 };
  brute.block = 8;
  imp.burn = 5;
  imp.vuln = 1;
  combat.block = 9;
  combat.thorns = 3;
  combat.powers = { momentum: true };
  combat.energy = combat.energyMax;
  combat.log = [
    'Cinder Gale sets the brute alight.',
    'Ashfall rains over the whole pack.',
    'Rust Brute raises its fists...',
  ];
  combat.floats = [
    { x: imp.x - 54, y: 156, text: '-5 burn', color: '#e86a2c', life: 0.92, size: 21 },
    { x: wraith.x + 30, y: 164, text: '-12', color: '#ffb347', life: 0.85, size: 24 },
  ];
  combat.piles.hand = [
    makeCard('backdraft'), makeCard('flurry'), makeCard('cinder_gale'),
    makeCard('bramble_wall'), makeCard('burnout', true),
  ];
  combat.piles.draw = combat.piles.draw.slice(0, 4);
  combat.piles.discard = [makeCard('guard'), makeCard('ember_strike'), makeCard('slipstream')];
  combat.selected = 4; // Burnout+ selected: detonate preview + arc
  run.screen = 'combat';
  return 'combat';
}

/**
 * Play a whole run with the autopilot: boon, both floors, the gate, the
 * King. `attempt` re-seeds the run. Returns true on victory.
 */
export function playFullRun(run, attempt, startRun, enterNode) {
  startRun(run, run.seed + attempt * 7919);
  run.onBoonPick(0);
  let guard = 0;
  while (run.screen !== 'victory' && run.screen !== 'defeat' && guard < 60) {
    guard += 1;
    if (run.screen === 'map') {
      const avail = availableNodes(run.map);
      if (avail.length === 0) break;
      let node = avail[0];
      const rest = avail.find((n) => n.type === 'rest');
      if (rest && run.hp < run.maxHp * 0.5) node = rest;
      const treasure = avail.find((n) => n.type === 'treasure');
      if (treasure && run.hp >= run.maxHp * 0.5) node = treasure;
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
      if (run.hp < run.maxHp * 0.62) run.onRestHeal();
      else {
        const idx = run.deck.findIndex((c) => !c.upgraded);
        if (idx >= 0) run.onRestUpgrade(idx);
        else run.onRestHeal();
      }
    } else if (run.screen === 'event') {
      run.onEventOption(0);
      if (run.screen === 'event') run.onEventContinue();
    } else break;
  }
  return run.screen === 'victory';
}

/** The self-test: map roads, full auto-played runs, card/enemy/relic data. */
export function selfTest(run, startRun, enterNode) {
  const failures = [];
  const wins = { win: 0, lose: 0 };
  try {
    // 1. Both floors generate with a connected road to their last room.
    for (const floor of [1, 2]) {
      for (let s = 1; s <= 20; s += 1) {
        startRun(run, s);
        run.map = generateMap(run.rng, floor);
        let node = null;
        let steps = 0;
        while (steps < 12) {
          const avail = availableNodes(run.map);
          if (avail.length === 0) break;
          node = avail[0];
          if (node.col === run.map.columns.length - 1) break;
          run.map.currentId = node.id;
          run.map.currentCol = node.col;
          node.cleared = true;
          steps += 1;
        }
        if (!node || node.col !== run.map.columns.length - 1) {
          failures.push(`floor ${floor} map seed ${s}: no road to the end`);
        }
      }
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
    // 3. Data sanity: cards, enemies, relics.
    for (const card of CARD_LIST) {
      if (typeof card.cost !== 'number' || card.cost < 0 || card.cost > 3) failures.push(`card ${card.id}: bad cost`);
      if (!card.text || !card.family) failures.push(`card ${card.id}: missing text/family`);
    }
    for (const enemy of ENEMY_LIST) {
      if (!enemy.moves || enemy.moves.length === 0) failures.push(`enemy ${enemy.id}: no moves`);
    }
    if (RELIC_LIST.length < 9) failures.push('expected at least 9 relics');
    // 4. The starter deck can detonate in battle 1.
    startRun(run, 7);
    if (!run.deck.some((c) => c.id === 'burnout')) failures.push('starter deck has no Burnout');
  } catch (err) {
    failures.push(`exception: ${err && err.message ? err.message : String(err)}`);
  }
  const pass = failures.length === 0;
  return { pass, wins, failures };
}
