// Boot and the screen state machine for Emberfall Expedition.
// Screens: title → map → combat → reward/rest/event → … → victory / defeat.
// ?seed=N fixes the run. ?shot=cover|map|title|end stages a screenshot scene
// and paints it twice, setting window.__shotReady. ?selftest=1 auto-plays many
// runs and writes PASS/FAIL into the document title.
import { PLAYER_MAX_HP, REST_HEAL_FRACTION } from './config.js';
import { createRandom } from './random.js';
import { starterDeck, rollRewardCards, makeCard } from './cards.js';
import { startCombat, playCard, endTurn, combatOver } from './combat.js';
import { generateMap, availableNodes, findNode, mapProgress } from './map.js';
import { rollRelic } from './relics.js';
import { createRenderer, SCREEN_TITLE, SCREEN_MAP, SCREEN_COMBAT, SCREEN_REWARD, SCREEN_REST, SCREEN_EVENT, SCREEN_VICTORY, SCREEN_DEFEAT } from './render.js';
import { createInput, zoneAt } from './input.js';
import { playSound, toggleMute } from './audio.js';
import { stageShot, selfTest, autopilotCombat } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const selftest = params.get('selftest') === '1';
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const renderer = createRenderer(canvas);

// ---- events: short two-option encounters on the road ------------------------

const EVENTS = [
  {
    id: 'trader',
    title: '🚶 The Wandering Trader',
    story: 'A trader wrapped in ash-grey cloth offers you a charm that hums with trapped embers. "Cheap," she rasps. "Only a little of your blood."',
    options: [
      { label: 'Trade 6 HP for a relic', hint: 'Blood for power.', apply: (run) => {
        run.hp = Math.max(1, run.hp - 6);
        const relic = rollRelic(run.rng, run.relics);
        if (relic) run.relics.push(relic.id);
        return relic ? `You pay in blood. The ${relic.name} is yours now.` : 'She shrugs — you already own everything she carries.';
      } },
      { label: 'Walk on', hint: 'Keep your blood.', apply: () => 'You walk on. Her laughter follows you a little too long.' },
    ],
  },
  {
    id: 'shrine',
    title: '⛩ The Ash Shrine',
    story: 'A small shrine smoulders in a hollow. The ember inside pulses like a slow heart. Kneel, and it may share its warmth — or its hunger.',
    options: [
      { label: 'Kneel and take its warmth (+8 max HP, −5 HP)', hint: 'Power with a price.', apply: (run) => {
        run.maxHp += 8;
        run.hp = Math.max(1, run.hp - 5);
        return 'Warmth floods you, and your heart beats a little larger. (+8 max HP, −5 HP)';
      } },
      { label: 'Leave an offering (heal 8 HP)', hint: 'A quiet prayer.', apply: (run) => {
        run.hp = Math.min(run.maxHp, run.hp + 8);
        return 'The ember dims, content. You feel steadier. (+8 HP)';
      } },
    ],
  },
  {
    id: 'cache',
    title: '📦 A Buried Cache',
    story: 'Under a drift of grey ash you find a scorched supply cache: bandages, a whetstone, and a single unburned card, still warm.',
    options: [
      { label: 'Take the card', hint: 'A new card joins your deck.', apply: (run) => {
        const cards = rollRewardCards(run.rng);
        run.deck.push(cards[0]);
        return `You pocket the card: ${cards[0].id.replace(/_/g, ' ')}. It hums faintly.`;
      } },
      { label: 'Take the bandages (heal 10 HP)', hint: 'Patch yourself up.', apply: (run) => {
        run.hp = Math.min(run.maxHp, run.hp + 10);
        return 'Clean bandages, miraculously unburned. (+10 HP)';
      } },
    ],
  },
];

// ---- run state ---------------------------------------------------------------

function createRun(seedValue) {
  const run = {
    seed: seedValue,
    rng: createRandom(seedValue),
    hp: PLAYER_MAX_HP,
    maxHp: PLAYER_MAX_HP,
    deck: starterDeck(),
    relics: [],
    map: null,
    floor: 0,
    screen: SCREEN_TITLE,
    combat: null,
    reward: null,
    event: null,
    restUpgrading: false,
    stats: { kills: 0, battlesWon: 0, cardsPlayed: 0, damageTaken: 0, roomsCleared: 0 },
    // Screen-transition helpers, used by the human UI, the autopilot and shots.
    onCombatWon() {
      const tier = this.combat.tier;
      const node = findNode(this.map, this.map.currentId);
      if (node) node.cleared = true;
      if (tier === 'boss') {
        this.screen = SCREEN_VICTORY;
        return;
      }
      this.stats.roomsCleared += 1;
      const relic = (tier === 'elite') ? rollRelic(this.rng, this.relics) : null;
      if (relic) this.relics.push(relic.id);
      if (this.relics.includes('cinder_flask')) this.hp = Math.min(this.maxHp, this.hp + 2);
      this.reward = { cards: rollRewardCards(this.rng), relic: relic ? relic.id : null };
      this.combat = null;
      this.screen = SCREEN_REWARD;
    },
    onCombatLost() {
      this.combat = null;
      this.screen = SCREEN_DEFEAT;
    },
    onRewardPick(index) {
      if (index >= 0 && this.reward.cards[index]) this.deck.push(this.reward.cards[index]);
      this.reward = null;
      this.screen = SCREEN_MAP;
    },
    onRestHeal() {
      const heal = Math.floor(this.maxHp * REST_HEAL_FRACTION) + (this.relics.includes('kindled_heart') ? 10 : 0);
      this.hp = Math.min(this.maxHp, this.hp + heal);
      this.stats.roomsCleared += 1;
      this.screen = SCREEN_MAP;
    },
    onRestUpgrade(cardIndex) {
      const card = this.deck[cardIndex];
      if (card && !card.upgraded) card.upgraded = true;
      this.stats.roomsCleared += 1;
      this.screen = SCREEN_MAP;
    },
    onEventOption(index) {
      const ev = this.event;
      if (!ev || !ev.options[index]) return;
      ev.outcome = ev.options[index].apply(this);
    },
    onEventContinue() {
      this.stats.roomsCleared += 1;
      this.event = null;
      this.screen = SCREEN_MAP;
    },
  };
  return run;
}

/** (Re)start a run from a seed, generating a fresh map. */
function startRun(run, seedValue) {
  const fresh = createRun(seedValue ?? run.seed);
  // Keep the same object identity so the renderer and shots keep working.
  for (const key of Object.keys(fresh)) run[key] = fresh[key];
  run.map = generateMap(run.rng);
  run.screen = SCREEN_TITLE;
}

/** Travel to a map node and open its room. */
function enterNode(run, node, opts = {}) {
  const map = run.map;
  map.currentId = node.id;
  map.currentCol = node.col;
  node.visited = true;
  run.floor += 1;
  playSound('click');
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'boss') {
    const tier = node.type === 'boss' ? 'boss' : node.type === 'elite' ? 'elite' : (run.floor >= 4 ? 'normal' : 'easy');
    run.combat = startCombat(run, tier, run.floor);
    run.screen = SCREEN_COMBAT;
    if (opts.stageOnly) return;
    if (opts.auto) {
      autopilotCombat(run, run.combat);
      if (run.combat.result === 'win') run.onCombatWon();
      else if (run.combat.result === 'lose') run.onCombatLost();
    }
  } else if (node.type === 'rest') {
    node.cleared = true;
    run.restUpgrading = false;
    run.screen = SCREEN_REST;
  } else if (node.type === 'treasure') {
    node.cleared = true;
    const relic = rollRelic(run.rng, run.relics);
    if (relic) run.relics.push(relic.id);
    run.stats.roomsCleared += 1;
    run.reward = { cards: rollRewardCards(run.rng), relic: relic ? relic.id : null, treasure: true };
    run.screen = SCREEN_REWARD;
  } else if (node.type === 'event') {
    node.cleared = true;
    const ev = run.rng.pick(EVENTS);
    run.event = { title: ev.title, story: ev.story, options: ev.options, outcome: null };
    run.screen = SCREEN_EVENT;
  }
  if (node.type !== 'battle' && node.type !== 'elite' && node.type !== 'boss') node.cleared = true;
}

// ---- the game object the renderer reads --------------------------------------

const run = createRun(seed);
run.map = generateMap(run.rng);

const game = {
  run,
  get screen() { return run.screen; },
  get combat() { return run.combat; },
  get reward() { return run.reward; },
  get event() { return run.event; },
  get restUpgrading() { return run.restUpgrading; },
  hoverZone: null,
};

function announce(message) {
  status.textContent = message;
}

function drainSounds() {
  if (!run.combat) return;
  const events = run.combat.events.splice(0);
  for (const e of events) playSound(e);
}

// ---- input dispatch ----------------------------------------------------------

function handleZone(zone) {
  if (!zone) return;
  const action = zone.action;
  if (action === 'mute') { toggleMute(); return; }
  if (action === 'begin') {
    startRun(run);
    run.screen = SCREEN_MAP;
    announce('The expedition begins. Choose your first room.');
    playSound('click');
    return;
  }
  if (action === 'again') {
    startRun(run, Math.floor(Math.random() * 4294967296));
    run.screen = SCREEN_MAP;
    announce('A new expedition begins.');
    return;
  }
  if (action === 'map-node') {
    const node = findNode(run.map, zone.data);
    if (node && availableNodes(run.map).includes(node)) enterNode(run, node);
    return;
  }
  if (run.screen === SCREEN_COMBAT && run.combat) {
    const combat = run.combat;
    if (action === 'play-card') {
      const i = zone.data;
      const card = combat.piles.hand[i];
      if (!card) return;
      if (combat.selected === i) {
        // Clicked the selected card again: play it on self / no target.
        const res = playCard(run, combat, i, 0);
        if (!res.ok) announce(res.reason);
        afterCombatAction();
        return;
      }
      const stats = cardStats(card);
      const needsTarget = stats.type === 'attack' || stats.burn || stats.vuln;
      if (needsTarget && !stats.all) {
        combat.selected = i;
        announce(`${stats.name}: choose a target.`);
      } else {
        const res = playCard(run, combat, i, 0);
        if (!res.ok) announce(res.reason);
        afterCombatAction();
      }
      return;
    }
    if (action === 'enemy') {
      if (combat.selected >= 0) {
        const res = playCard(run, combat, combat.selected, zone.data);
        if (!res.ok) announce(res.reason);
        afterCombatAction();
      }
      return;
    }
    if (action === 'end-turn') {
      if (!combatOver(combat)) {
        endTurn(run, combat);
        afterCombatAction();
      }
      return;
    }
  }
  if (run.screen === SCREEN_REWARD && run.reward) {
    if (action === 'reward-card') {
      playSound('reward');
      run.onRewardPick(zone.data);
      return;
    }
    if (action === 'reward-skip') {
      run.onRewardPick(-1);
      return;
    }
  }
  if (run.screen === SCREEN_REST) {
    if (action === 'rest-heal') {
      playSound('reward');
      run.onRestHeal();
      return;
    }
    if (action === 'rest-upgrade') {
      run.restUpgrading = true;
      return;
    }
    if (action === 'rest-back') {
      run.restUpgrading = false;
      return;
    }
    if (action === 'upgrade-pick') {
      playSound('reward');
      run.onRestUpgrade(zone.data);
      run.restUpgrading = false;
      return;
    }
  }
  if (run.screen === SCREEN_EVENT && run.event) {
    if (action === 'event-option') {
      playSound('click');
      run.onEventOption(zone.data);
      return;
    }
    if (action === 'event-continue') {
      run.onEventContinue();
      return;
    }
  }
}

function afterCombatAction() {
  drainSounds();
  const combat = run.combat;
  if (!combat) return;
  if (combat.result === 'win') {
    playSound('win');
    run.onCombatWon();
  } else if (combat.result === 'lose') {
    playSound('lose');
    run.onCombatLost();
  }
}

function handleKey(key) {
  if (key === 'm') { toggleMute(); return; }
  if (run.screen === SCREEN_COMBAT && run.combat) {
    const combat = run.combat;
    if (key === 'e') {
      if (!combatOver(combat)) {
        endTurn(run, combat);
        afterCombatAction();
      }
      return;
    }
    const n = Number.parseInt(key, 10);
    if (n >= 1 && n <= 9) {
      const i = n - 1;
      const card = combat.piles.hand[i];
      if (!card) return;
      const stats = cardStats(card);
      const needsTarget = stats.type === 'attack' || stats.burn || stats.vuln;
      if (needsTarget && !stats.all) {
        // Keyboard plays at the first living enemy.
        const res = playCard(run, combat, i, 0);
        if (!res.ok) announce(res.reason);
        afterCombatAction();
      } else {
        const res = playCard(run, combat, i, 0);
        if (!res.ok) announce(res.reason);
        afterCombatAction();
      }
    }
  } else if (run.screen === SCREEN_REWARD && run.reward) {
    const n = Number.parseInt(key, 10);
    if (n >= 1 && n <= 3) run.onRewardPick(n - 1);
    if (key === 's') run.onRewardPick(-1);
  } else if (run.screen === SCREEN_TITLE && (key === 'enter' || key === ' ')) {
    startRun(run);
    run.screen = SCREEN_MAP;
  }
}

// ---- shot / self-test modes ---------------------------------------------------

function runShot(name) {
  const screen = stageShot(name, run, startRun, enterNode);
  let painted = 0;
  function paint() {
    renderer.draw(game, 1.234);
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else {
      document.title = `shot:${name}`;
      window.__shotReady = true;
    }
  }
  requestAnimationFrame(paint);
}

function runSelfTest() {
  const report = selfTest(run, startRun, enterNode);
  const title = report.pass
    ? `SELFTEST PASS wins=${report.wins.win} losses=${report.wins.lose}`
    : `SELFTEST FAIL: ${report.failures.slice(0, 3).join(' | ')}`;
  document.title = title;
  window.__selftest = report;
  window.__shotReady = true;
  renderer.draw(game, 1.234);
}

// ---- main loop ----------------------------------------------------------------

function runGame() {
  const input = createInput(canvas, {
    onClick(x, y) {
      const zone = zoneAt(renderer.zones, x, y);
      handleZone(zone);
      if (!zone && run.screen === SCREEN_COMBAT && run.combat) run.combat.selected = -1;
    },
    onHover(x, y) {
      game.hoverZone = zoneAt(renderer.zones, x, y);
      canvas.style.cursor = game.hoverZone ? 'pointer' : 'default';
    },
    onKey: handleKey,
  });
  void input;
  let last = performance.now();
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (run.combat) {
      // Age floating numbers and decay the shake.
      for (const f of run.combat.floats) f.life -= dt * 1.4;
      run.combat.floats = run.combat.floats.filter((f) => f.life > 0);
      if (run.combat.shake > 0) run.combat.shake = Math.max(0, run.combat.shake - dt * 22);
    }
    renderer.draw(game, t);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}

if (selftest) runSelfTest();
else if (shot) runShot(shot);
else runGame();
