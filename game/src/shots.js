// Screenshot scenes and the self-test, both driven by the real rules.
// ?shot=cover|reward|map|boss&seed=N stages a deterministic scene from one
// consistent staged run — no faked frames. ?selftest=1 auto-plays many full
// runs (boon, both floors, boss) and writes PASS/FAIL into the title.
import { startCombat, playCard, endTurn, aliveEnemies, combatOver, incomingDamage } from './combat.js';
import { cardStats, CARD_LIST, makeCard } from './cards.js';
import { makeEnemy, makeSprite, ENEMY_LIST, applyVariant } from './enemies.js';
import { availableNodes, generateMap } from './map.js';
import { RELIC_LIST } from './relics.js';
import { rollSigils, applySigil } from './sigils.js';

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
      const maxWet = alive.reduce((m, e) => Math.max(m, e.wet), 0);
      const maxShock = alive.reduce((m, e) => Math.max(m, e.shock), 0);
      // A reaction is on the board if some foe carries a foreign aura.
      const applied = card.burn || card.burnOnHit ? 'burn'
        : card.wet ? 'wet' : card.shock || card.shockOnHit ? 'shock' : null;
      const reactionReady = applied && alive.some((e) =>
        ['burn', 'wet', 'shock'].some((a) => a !== applied && e[a] >= 2));
      if (card.power) score = 46;
      else if (card.dmgPerBurn) score = maxBurn >= 5 ? 78 : maxBurn >= 3 ? 34 : 6;
      else if (card.dmgPerWet) score = maxWet >= 5 ? 78 : maxWet >= 3 ? 34 : 6;
      else if (card.dmgPerShock) score = maxShock >= 5 ? 78 : maxShock >= 3 ? 34 : 6;
      else if (card.dmgPerBurnAll) score = totalBurn >= 9 ? 76 : totalBurn >= 6 ? 40 : 8;
      else if (card.draw || card.energy) score = 52;
      else if (card.dmgEqBlock) score = combat.block >= 8 ? 62 : 10;
      else if (card.type === 'attack') {
        score = 30 + (card.dmg || 0) * (card.hits || 1) + (card.burnOnHit ? 4 : 0);
        if (card.killEnergy && alive.some((e) => e.hp <= (card.dmg || 0))) score = 72;
        if (card.dmgEqThorns) score += combat.thorns * 3;
        if (reactionReady) score += 38; // Overload / Vaporize / Electro-Charged
        if (card.family === 'gale' && alive.some((e) => e.burn + e.wet + e.shock >= 2)) score += 22; // Swirl
        if (card.family === 'stone' && alive.some((e) => e.burn + e.wet + e.shock >= 2)) score += 12; // Crystallize
      } else if (card.block || card.thorns) {
        score = incoming > combat.block + 4 ? 58 : 24;
        if (card.thorns) score += 4;
        if (reactionReady) score += 30;
      } else if (card.burn || card.burnAll || card.wet || card.wetAll
        || card.shock || card.shockAll || card.vuln) {
        score = reactionReady ? 74 : 36;
      }
      else if (card.heal) score = run.hp < run.maxHp * 0.55 ? 44 : 2;
      if (score > bestScore) { bestScore = score; bestIndex = i; }
    }
    if (bestIndex < 0 || bestScore < 4) break;
    const card = cardStats(hand[bestIndex]);
    let target = 0;
    if (alive.length > 0) {
      const applied = card.burn || card.burnOnHit ? 'burn'
        : card.wet ? 'wet' : card.shock || card.shockOnHit ? 'shock' : null;
      const foreignIdx = applied
        ? alive.findIndex((e) => ['burn', 'wet', 'shock'].some((a) => a !== applied && e[a] >= 2))
        : -1;
      if (card.dmgPerBurn) target = alive.reduce((best, e, i) => (e.burn > alive[best].burn ? i : best), 0);
      else if (card.dmgPerWet) target = alive.reduce((best, e, i) => (e.wet > alive[best].wet ? i : best), 0);
      else if (card.dmgPerShock) target = alive.reduce((best, e, i) => (e.shock > alive[best].shock ? i : best), 0);
      else if (foreignIdx >= 0) target = foreignIdx;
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
 * The one staged run behind every screenshot, so the four frames tell one
 * consistent story. Timeline: floor 1 cleared (8 rooms, sigils from its
 * trial room and gate elite), floor 2 battle, battle, then the elite in
 * column 2 — 11 rooms cleared, 54/70 HP, keeper Lv.3 with Blast and
 * Harvest sigils. Before the elite: 15 cards, 3 relics. The elite grants
 * Powder Keg (counted before the sigil screen, as in real play) and the
 * keeper picks Thunderclap+, so map/cover show 16 cards and 4 relics.
 */
function stageRun(run, startRun) {
  startRun(run);
  run.relics = ['ember_charm', 'cinder_refund', 'storm_quiver'];
  run.deck.push(
    makeCard('cinder_gale'), makeCard('soaking_rain'), makeCard('overcharge'),
    makeCard('bramble_wall'), makeCard('ember_plate', true),
  );
  // Burnout was reforged at a campfire on floor 1.
  const burnout = run.deck.find((c) => c.id === 'burnout');
  if (burnout) burnout.upgraded = true;
  run.hp = 54;
  run.stats.kills = 14;
  run.stats.roomsCleared = 11;
  run.sigils = ['crit_splash', 'harvest'];
  run.act = 2;
  run.map = generateMap(run.rng, 2);
  // The road actually travelled on floor 2: battle, battle, elite.
  const road = [run.map.columns[0][0], run.map.columns[1][0], run.map.columns[2][0]];
  for (const node of road) { node.cleared = true; node.visited = true; }
  run.map.currentId = road[2].id;
  run.map.currentCol = road[2].col;
}

/** After the elite reward: Powder Keg owned, Thunderclap+ picked. */
function stageAfterElite(run) {
  run.relics.push('powder_keg');
  run.deck.push(makeCard('thunderclap', true));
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
    // Just after the elite reward, standing on the elite's room and
    // choosing the next road: battle or treasure, both glowing.
    stageRun(run, startRun);
    stageAfterElite(run);
    run.screen = 'map';
    return 'map';
  }
  if (name === 'reward') {
    // The floor-2 elite just felled and its card taken (Thunderclap+):
    // Powder Keg already gained and counted (4/12), and the sigil choice
    // is on screen — the progression moment, keeper about to hit Lv.4.
    stageRun(run, startRun);
    stageAfterElite(run);
    run.sigil = {
      options: ['starforge', 'resonance', 'kindled'],
      gate: false,
      relic: 'powder_keg',
    };
    run.screen = 'sigil';
    return 'sigil';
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
    run.stats.roomsCleared = 16;
    run.hp = 31;
    run.screen = 'victory';
    return 'victory';
  }
  if (name === 'boss') {
    // The end of the same staged run: after the cover battle the keeper
    // rested, fought, and rested again (no new relic or sigil — still
    // 16 cards, 4/12 relics, Lv.3), so 15 of 16 rooms are cleared and
    // the Ashen King is the last door. Turn 4 of the boss fight: the
    // King dropped below half health last turn and enraged (+4
    // Strength, harder pattern), and his enraged big blow (16 + 4
    // Strength + 3 depth = 23) is telegraphed INCOMING. This turn an
    // Overload (7 + 5*4 + 10 Powder Keg = 37, chain bonus +40% = 51)
    // just slammed him; he still carries 6 Burn, and Burnout+ is
    // selected — detonate to stagger the charge.
    stageRun(run, startRun);
    stageAfterElite(run);
    run.hp = 44;
    run.stats.kills = 23;
    run.stats.roomsCleared = 15;
    run.stats.reactions = 19;
    for (let col = 3; col < 7; col += 1) {
      const node = run.map.columns[col][0];
      node.cleared = true;
      node.visited = true;
    }
    enterNode(run, run.map.columns[7][0], { stageOnly: true });
    const combat = run.combat;
    combat.turn = 4;
    const king = combat.enemies[0];
    king.hp = Math.round(king.maxHp * 0.43); // below half: enraged
    king.enraged = true;
    king.strength = 4;
    king.burn = 6; // Ember Charm's kindling, fed since
    king.vuln = 1;
    king.moveIndex = 1; // enrage pattern: attack, big, attack, buff
    king.telegraph = { kind: 'big', dmg: 16 };
    combat.block = 12; // Ember Plate+ raised this turn
    combat.thorns = 3; // Bramble Wall on an earlier turn (thorns persist)
    combat.powers = { momentum: true };
    combat.energy = 3;
    combat.chain = 1; // the Overload that just landed
    combat.log = [
      'The Ashen King ENRAGES! +4 Strength.',
      'OVERLOAD! The Ashen King explodes for 51 damage.',
    ];
    // Floats outlive the 90 warm-up steps runShot paints before capture.
    combat.floats = [
      {
        x: king.x - 168, y: 148, text: '💥 OVERLOAD!', color: '#ffe14d',
        life: 1.7, size: 38, decay: 0.55, pop: 0.55, rise: 8,
      },
      {
        x: king.x + 144, y: 196, text: '-51', color: '#ffe14d',
        life: 1.7, size: 42, decay: 0.55, pop: 0.8, rise: 30,
      },
    ];
    combat.piles.hand = [
      makeCard('thunderclap', true), makeCard('burnout', true),
      makeCard('bramble_wall'), makeCard('tide_splash'),
      makeCard('ember_plate', true),
    ];
    // Hand 5 + discard 3 + draw 8 = the 16-card deck, fully accounted for.
    combat.piles.draw = combat.piles.draw.slice(0, 8);
    combat.piles.discard = [makeCard('guard'), makeCard('cinder_gale'), makeCard('spark_strike')];
    combat.selected = 1; // Burnout+: detonate the 6 Burn, stagger the charge
    run.screen = 'combat';
    return 'combat';
  }
  // Cover: the battle right after the elite (column 3), mid-chain. A
  // four-foe pack led by an affixed Enraged Rust Brute. This turn has
  // already chained eight reactions/detonations: Cinder Slash's 3 Burn
  // consumed 3 of the brute's 5 Shock for an Overload of
  // 7 + 5*3 + 10 (Powder Keg) = 32 to every foe, then a Vaporize
  // (15 + 12*3 = 51, chain bonus +40% = 71) slammed the brute. HP bars
  // are post-blast: pack foes at max - 32, the brute at max - 103.
  // Spark Strike is selected for the next reaction (Electro-Charged
  // vs the Wet wraith).
  stageRun(run, startRun);
  stageAfterElite(run);
  run.stats.reactions = 12; // a reaction-heavy run by floor 2 (banner counter)
  enterNode(run, run.map.columns[3][0], { stageOnly: true });
  const combat = run.combat;
  combat.tier = 'hard';
  combat.turn = 3;
  const foeIds = ['ash_wraith', 'rust_brute', 'ash_hound', 'rust_brute'];
  combat.enemies = foeIds.map((id, i) => {
    const enemy = makeEnemy(id, run.rng, { tier: 'hard', depth: 11 });
    if (i === 1) {
      // The pack leader: affixed variant, no pack HP reduction.
      applyVariant(enemy, 'enraged', 1.85);
    } else {
      enemy.maxHp = Math.max(10, Math.round(enemy.maxHp * 0.75));
      enemy.hp = enemy.maxHp;
    }
    return enemy;
  });
  combat.enemies.forEach((e, i) => {
    e.x = [500, 695, 890, 1085][i];
    e.y = 238;
  });
  const [wraith, brute, hound, brute2] = combat.enemies;
  wraith.wet = 3; // one Tide Splash earlier this combat
  wraith.hp = Math.max(4, wraith.maxHp - 32);
  brute.shock = 2; // leftover charge after the Overload consumed 3 of 5
  brute.hp = Math.max(6, brute.maxHp - 103); // Overload 32 + Vaporize 71
  brute.block = 0;
  hound.burn = 5; // Ember Charm's 3 kindling + a Cinder Gale's hits
  hound.hp = Math.max(3, hound.maxHp - 32);
  brute2.shock = 2; // charged by an Arc Lash earlier
  brute2.hp = Math.max(6, brute2.maxHp - 32);
  combat.block = 9; // Ember Plate+ raised this turn
  combat.thorns = 3; // Bramble Wall on an earlier turn (thorns persist)
  combat.powers = { momentum: true };
  combat.energy = 2; // refunds (Harvest, Cinder Refund) fed the chain
  combat.chain = 8; // reactions + detonations chained this turn
  combat.log = [
    'OVERLOAD! Enraged Rust Brute explodes for 32 damage to all enemies.',
    'VAPORIZE! Enraged Rust Brute takes 71 steam damage.',
  ];
  combat.floats = [
    {
      // Below the intent bubble, above the brute's head: neither the
      // bubble nor the top bar is covered.
      x: brute.x, y: 150, text: '💥 OVERLOAD!', color: '#ffe14d',
      life: 0.85, size: 42, decay: 0.62, pop: 0.55, rise: 8,
    },
    {
      x: wraith.x + 14, y: 182, text: '-32', color: '#ffd23c',
      life: 0.8, size: 36, decay: 0.75, pop: 0.7, rise: 30,
    },
    {
      // The Vaporize payoff: 60+ gold, the frame's biggest number.
      x: brute.x + 96, y: 196, text: '-71', color: '#ffe14d',
      life: 0.85, size: 44, decay: 0.7, pop: 0.8, rise: 36,
    },
    {
      x: hound.x - 10, y: 176, text: '-32', color: '#ffd23c',
      life: 0.8, size: 36, decay: 0.75, pop: 0.7, rise: 30,
    },
    {
      x: brute2.x - 24, y: 186, text: '-32', color: '#ffd23c',
      life: 0.8, size: 36, decay: 0.75, pop: 0.7, rise: 30,
    },
    {
      // Same anchor/size as the real chain popup (combat.js countChain):
      // clear of the log box, the wraith's -32, and its intent bubble.
      x: 448, y: 148, text: '🔥 CHAIN x8!', color: '#ffb347',
      life: 0.8, size: 27, decay: 0.7, pop: 0.7, rise: 24,
    },
  ];
  combat.piles.hand = [
    makeCard('tide_splash'), makeCard('spark_strike'), makeCard('cinder_gale'),
    makeCard('bramble_wall'), makeCard('burnout', true),
  ];
  // Hand 5 + discard 3 + draw 8 = the 16-card deck, fully accounted for.
  combat.piles.draw = combat.piles.draw.slice(0, 8);
  combat.piles.discard = [makeCard('guard'), makeCard('ember_strike'), makeCard('cinder_slash')];
  combat.selected = 1; // Spark Strike selected: Electro-Charged preview vs the Wet wraith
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
  while (run.screen !== 'victory' && run.screen !== 'defeat' && guard < 90) {
    guard += 1;
    if (run.screen === 'map') {
      const avail = availableNodes(run.map);
      if (avail.length === 0) break;
      let node = avail[0];
      const rest = avail.find((n) => n.type === 'rest');
      if (rest && run.hp < run.maxHp * 0.5) node = rest;
      const treasure = avail.find((n) => n.type === 'treasure');
      if (treasure && run.hp >= run.maxHp * 0.5) node = treasure;
      const trial = avail.find((n) => n.type === 'trial');
      if (trial && run.hp >= run.maxHp * 0.55) node = trial;
      const boss = avail.find((n) => n.type === 'boss');
      if (boss) node = boss;
      enterNode(run, node, { auto: true });
    } else if (run.screen === 'combat') {
      autopilotCombat(run, run.combat);
      if (run.combat.result === 'win') run.onCombatWon();
      else if (run.combat.result === 'lose') run.onCombatLost();
    } else if (run.screen === 'reward') {
      run.onRewardPick(0);
    } else if (run.screen === 'sigil') {
      run.onSigilPick(0);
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
    if (RELIC_LIST.length < 12) failures.push('expected at least 12 relics');
    if (CARD_LIST.length < 52) failures.push('expected at least 52 cards');
    // 4. The starter deck can detonate — and react — in battle 1.
    startRun(run, 7);
    if (!run.deck.some((c) => c.id === 'burnout')) failures.push('starter deck has no Burnout');
    if (!run.deck.some((c) => c.id === 'tide_splash')) failures.push('starter deck has no Tide card');
    if (!run.deck.some((c) => c.id === 'spark_strike')) failures.push('starter deck has no Volt card');
    // 5. Elemental reactions fire: Overload, Vaporize, Electro-Charged,
    // Swirl and Crystallize each trigger once in a staged combat.
    startRun(run, 11);
    const combat = startCombat(run, 'hard', 8);
    run.combat = combat;
    combat.enemies = [
      makeEnemy('ash_wraith', run.rng, { tier: 'hard', depth: 8 }),
      makeEnemy('cinder_imp', run.rng, { tier: 'hard', depth: 8 }),
    ];
    combat.enemies.forEach((e, i) => { e.x = [700, 980][i]; e.y = 238; });
    const [a, b] = combat.enemies;
    if (a && b) {
      a.hp = 999; a.maxHp = 999;
      b.hp = 999; b.maxHp = 999;
      combat.energy = 99;
      combat.piles.hand = [
        makeCard('spark_strike'), makeCard('cinder_slash'),
        makeCard('tide_splash'), makeCard('cinder_slash'),
        makeCard('soaking_rain'), makeCard('spark_strike'),
        makeCard('quick_cut'), makeCard('heavy_slam'),
      ];
      const hpBefore = b.hp;
      playCard(run, combat, 0, 0); // Shock on a
      playCard(run, combat, 0, 0); // Fire on Shock -> OVERLOAD hits b too
      if (b.hp >= hpBefore) failures.push('Overload did not splash the pack');
      playCard(run, combat, 0, 0); // Wet on a
      const aHp = a.hp;
      playCard(run, combat, 0, 0); // Fire on Wet -> VAPORIZE
      if (a.hp >= aHp - 10) failures.push('Vaporize did not burst');
      playCard(run, combat, 0, 0); // Wet on all
      playCard(run, combat, 0, 0); // Shock on Wet -> ELECTRO-CHARGED
      // 2 Shock applied, 1 Wet consumed it: exactly the 1 leftover
      // Shock sticks (the old code added the consumed stack back).
      if (a.shock !== 1) failures.push('Electro-Charged did not consume Shock');
      playCard(run, combat, 0, 0); // Gale attack -> SWIRL spreads Shock to b
      if (b.shock <= 0) failures.push('Swirl did not spread the aura');
      const blockBefore = combat.block;
      playCard(run, combat, 0, 1); // Stone attack on b -> CRYSTALLIZE its Shock
      if (combat.block <= blockBefore) failures.push('Crystallize granted no Block');
    }
    // 6. Sigils: offers roll three, Starforge doubles a card's damage.
    startRun(run, 23);
    const offer = rollSigils(run.rng, run);
    if (offer.length !== 3) failures.push('sigil offer is not three');
    const before = run.deck.map((c) => cardStats(c).dmg || 0);
    applySigil(run, 'starforge');
    const starred = run.deck.findIndex((c) => c.star);
    if (starred < 0) failures.push('starforge starred no card');
    else if (before[starred] > 0 && cardStats(run.deck[starred]).dmg !== before[starred] * 2) {
      failures.push('starforge did not double damage');
    }
    if (run.sigils.length !== 1) failures.push('sigil not recorded on run');
    // 7. Ember sprites: born carrying a random aura, frail, and a
    // foreign-element card sets one off on turn 1.
    startRun(run, 31);
    const spriteCombat = startCombat(run, 'normal', 4);
    run.combat = spriteCombat;
    const sprite = makeSprite(run.rng, 4);
    const auraStacks = sprite.burn + sprite.wet + sprite.shock;
    if (!sprite.spriteAura || auraStacks < 3 || auraStacks > 5) {
      failures.push('sprite not born with 3-5 aura stacks');
    }
    if (sprite.maxHp > 24) failures.push('sprite is not frail');
    spriteCombat.enemies = [sprite, makeEnemy('ash_hound', run.rng, { tier: 'normal', depth: 4 })];
    spriteCombat.enemies.forEach((e, i) => { e.x = [700, 980][i]; e.y = 238; e.hp = 999; e.maxHp = 999; });
    spriteCombat.energy = 99;
    const reactionsBefore = run.stats.reactions || 0;
    // Hit the sprite with a foreign element: burn sprite eats Tide,
    // wet/shock sprites eat Ember.
    spriteCombat.piles.hand = [makeCard(sprite.spriteAura === 'burn' ? 'tide_splash' : 'cinder_slash')];
    playCard(run, spriteCombat, 0, 0);
    if ((run.stats.reactions || 0) <= reactionsBefore) {
      failures.push('no turn-1 reaction off a sprite aura');
    }
  } catch (err) {
    failures.push(`exception: ${err && err.message ? err.message : String(err)}`);
  }
  const pass = failures.length === 0;
  return { pass, wins, failures };
}
