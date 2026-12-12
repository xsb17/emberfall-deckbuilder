// Boot and the screen state machine for Emberfall Expedition.
// Screens: title → boon → map → combat → reward/rest/event → … → victory /
// defeat, across two floors. ?seed=N fixes the run. ?shot=cover|reward|
// title|map stages a screenshot scene and paints it twice, setting
// window.__shotReady. ?selftest=1 auto-plays many runs and writes PASS/FAIL
// into the document title.
import { PLAYER_MAX_HP, REST_HEAL_FRACTION } from './config.js';
import { createRandom } from './random.js';
import { starterDeck, rollRewardCards, rollBoonCard, makeCard, cardStats } from './cards.js';
import { startCombat, playCard, endTurn, combatOver, aliveEnemies } from './combat.js';
import { generateMap, availableNodes, findNode, isGateNode } from './map.js';
import { rollRelic } from './relics.js';
import { rollSigils, applySigil } from './sigils.js';
import {
  createRenderer, SCREEN_TITLE, SCREEN_BOON, SCREEN_MAP, SCREEN_COMBAT,
  SCREEN_REWARD, SCREEN_SIGIL, SCREEN_REST, SCREEN_EVENT, SCREEN_VICTORY, SCREEN_DEFEAT,
} from './render.js';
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

// ---- events: two-option encounters on the road -------------------------------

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
  {
    id: 'smith',
    title: '⚒ The Ember Smith',
    story: 'A smith with slag for skin works a forge that never cools. "One card, reforged," he grunts. "Or two, if you can stand the heat."',
    options: [
      { label: 'Reforge one card (upgrade it free)', hint: 'A stronger deck, no cost.', apply: (run) => {
        const plain = run.deck.filter((c) => !c.upgraded);
        if (plain.length === 0) return 'He inspects your deck and shakes his head. "Already perfect."';
        const card = run.rng.pick(plain);
        card.upgraded = true;
        return `Sparks fly. ${cardStats(card).name} comes off the anvil glowing.`;
      } },
      { label: 'Stand in the heat (upgrade two cards, −7 HP)', hint: 'Pain is temporary. Upgrades are forever.', apply: (run) => {
        run.hp = Math.max(1, run.hp - 7);
        const plain = run.rng.shuffle(run.deck.filter((c) => !c.upgraded));
        const done = plain.slice(0, 2);
        done.forEach((c) => { c.upgraded = true; });
        return done.length
          ? `You hold the bellows and bite down. ${done.map((c) => cardStats(c).name).join(' and ')} reforged.`
          : 'The heat takes its toll, but there was nothing left to reforge.';
      } },
    ],
  },
  {
    id: 'oracle',
    title: '🔮 The Ash Oracle',
    story: 'A blind oracle reads fortunes in falling ash. "I see a gift in your future," she says, "and a wound. Choose which arrives first."',
    options: [
      { label: 'Take the gift (a strong upgraded card)', hint: 'Fate, gift-wrapped.', apply: (run) => {
        const card = rollBoonCard(run.rng);
        run.deck.push(card);
        return `The ash settles into a shape: ${cardStats(card).name} joins your deck.`;
      } },
      { label: 'Take the wound first (−5 HP, gain a relic)', hint: 'Suffer now, shine later.', apply: (run) => {
        run.hp = Math.max(1, run.hp - 5);
        const relic = rollRelic(run.rng, run.relics);
        if (relic) run.relics.push(relic.id);
        return relic ? `The wound is small. The ${relic.name} is not.` : 'The wound arrives. The gift, apparently, already had.';
      } },
    ],
  },
  {
    id: 'slagpool',
    title: '🌋 The Slag Pool',
    story: 'A pool of cooling slag bubbles beside the road, crusted with black glass thorns. Something glints at the bottom.',
    options: [
      { label: 'Reach in (gain Bramble Wall+, −4 HP)', hint: 'Thorns for thorns.', apply: (run) => {
        run.hp = Math.max(1, run.hp - 4);
        run.deck.push(makeCard('bramble_wall', true));
        return 'You fish out a shield of black glass. Bramble Wall+ joins your deck.';
      } },
      { label: 'Rest by the warmth (heal 12 HP)', hint: 'Warmth without the wounds.', apply: (run) => {
        run.hp = Math.min(run.maxHp, run.hp + 12);
        return 'The slag ticks as it cools. You sleep better than you have in days. (+12 HP)';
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
    sigils: [],
    strengthBonus: 0,
    sigil: null,
    map: null,
    act: 1,
    screen: SCREEN_TITLE,
    boon: null,
    combat: null,
    reward: null,
    event: null,
    seenEvents: [],
    restUpgrading: false,
    stats: { kills: 0, battlesWon: 0, cardsPlayed: 0, damageTaken: 0, roomsCleared: 0, reactions: 0 },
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
      const eliteLike = tier === 'elite' || tier === 'trial';
      const relic = eliteLike ? rollRelic(this.rng, this.relics) : null;
      if (relic) this.relics.push(relic.id);
      this.reward = {
        cards: rollRewardCards(this.rng),
        relic: relic ? relic.id : null,
        elite: eliteLike,
        trial: tier === 'trial',
        gate: !!(node && isGateNode(this.map, node)),
        // Elites, trial guards and the floor gate each grant a sigil pick.
        sigil: eliteLike ? rollSigils(this.rng, this) : null,
      };
      this.combat = null;
      this.screen = SCREEN_REWARD;
    },
    onCombatLost() {
      this.combat = null;
      this.screen = SCREEN_DEFEAT;
    },
    onRewardPick(index) {
      if (index >= 0 && this.reward.cards[index]) this.deck.push(this.reward.cards[index]);
      const gate = this.reward.gate;
      const sigilOffer = this.reward.sigil;
      const relic = this.reward.relic;
      this.reward = null;
      if (sigilOffer) {
        // The sigil choice comes before the road (and before descending).
        this.sigil = { options: sigilOffer, gate, relic };
        this.screen = SCREEN_SIGIL;
        return;
      }
      this.finishReward(gate);
    },
    onSigilPick(index) {
      const offer = this.sigil;
      if (!offer) return;
      const id = offer.options[index];
      if (id) announce(applySigil(this, id));
      const gate = offer.gate;
      this.sigil = null;
      this.finishReward(gate);
    },
    finishReward(gate) {
      if (gate && this.act === 1) {
        // Down to floor 2: fresh map, a breather heal, hotter waste.
        this.act = 2;
        this.map = generateMap(this.rng, 2);
        const heal = Math.floor(this.maxHp * 0.3);
        this.hp = Math.min(this.maxHp, this.hp + heal);
        announce(`The gate falls. You descend to floor 2 and recover ${heal} HP.`);
      }
      this.screen = SCREEN_MAP;
    },
    onRestHeal() {
      const heal = Math.floor(this.maxHp * REST_HEAL_FRACTION);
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
      // Outcome guard: a double-click must not settle the event twice.
      if (!ev || ev.outcome || !ev.options[index]) return;
      ev.outcome = ev.options[index].apply(this);
    },
    onEventContinue() {
      if (!this.event || !this.event.outcome) return;
      this.stats.roomsCleared += 1;
      this.event = null;
      this.screen = SCREEN_MAP;
    },
    onBoonPick(index) {
      const opt = this.boon && this.boon.options[index];
      if (opt) {
        if (opt.kind === 'relic') this.relics.push(opt.id);
        else if (opt.kind === 'card') this.deck.push(opt.card);
        else if (opt.kind === 'vitality') {
          this.maxHp += 12;
          this.hp = Math.min(this.maxHp, this.hp + 12);
        }
      }
      this.boon = null;
      this.screen = SCREEN_MAP;
    },
  };
  return run;
}

/** (Re)start a run from a seed, generating floor 1 and the opening boon. */
function startRun(run, seedValue) {
  const fresh = createRun(seedValue ?? run.seed);
  // Keep the same object identity so the renderer and shots keep working.
  for (const key of Object.keys(fresh)) run[key] = fresh[key];
  run.map = generateMap(run.rng, 1);
  // Opening boon: a relic, an upgraded payoff card, and a third gift that
  // varies — so no two runs open the same way.
  const relic = rollRelic(run.rng, run.relics);
  const options = [
    { kind: 'relic', id: relic ? relic.id : 'ember_charm' },
    { kind: 'card', card: rollBoonCard(run.rng) },
  ];
  const third = run.rng.next();
  if (third < 0.4) {
    const relic2 = rollRelic(run.rng, [...run.relics, options[0].id]);
    options.push(relic2 ? { kind: 'relic', id: relic2.id } : { kind: 'vitality' });
  } else if (third < 0.75) {
    options.push({ kind: 'card', card: rollBoonCard(run.rng) });
  } else {
    options.push({ kind: 'vitality' });
  }
  run.boon = { options: run.rng.shuffle(options) };
  run.screen = SCREEN_TITLE;
}

/** Travel to a map node and open its room. */
function enterNode(run, node, opts = {}) {
  const map = run.map;
  map.currentId = node.id;
  map.currentCol = node.col;
  node.visited = true;
  playSound('click');
  const depth = run.stats.roomsCleared;
  if (node.type === 'battle' || node.type === 'elite' || node.type === 'trial' || node.type === 'boss') {
    const tier = node.type === 'boss' ? 'boss'
      : node.type === 'trial' ? 'trial'
        : node.type === 'elite' ? 'elite'
        : run.act === 2 ? 'hard'
          : depth >= 2 ? 'normal' : 'easy';
    run.combat = startCombat(run, tier, depth);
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
    const fresh = EVENTS.filter((e) => !run.seenEvents.includes(e.id));
    const ev = run.rng.pick(fresh.length > 0 ? fresh : EVENTS);
    run.seenEvents.push(ev.id);
    run.event = { title: ev.title, story: ev.story, options: ev.options, outcome: null };
    run.screen = SCREEN_EVENT;
  }
  if (!['battle', 'elite', 'trial', 'boss'].includes(node.type)) node.cleared = true;
}

// ---- the game object the renderer reads --------------------------------------

const run = createRun(seed);
run.map = generateMap(run.rng, 1);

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

function playFromHand(handIndex, targetIndex) {
  const combat = run.combat;
  const inst = combat.piles.hand[handIndex];
  if (!inst) return;
  const alive = aliveEnemies(combat);
  const target = alive[targetIndex ?? 0] || alive[0] || null;
  const res = playCard(run, combat, handIndex, targetIndex);
  if (!res.ok) {
    announce(res.reason);
    return;
  }
  renderer.cardPlayed(inst, handIndex, target);
  afterCombatAction();
}

function handleZone(zone) {
  if (!zone) return;
  const action = zone.action;
  if (action === 'mute') { toggleMute(); return; }
  if (action === 'begin') {
    startRun(run);
    run.screen = SCREEN_BOON;
    announce('The ember offers a boon. Choose one gift.');
    playSound('click');
    return;
  }
  if (action === 'again') {
    startRun(run, Math.floor(Math.random() * 4294967296));
    run.screen = SCREEN_BOON;
    announce('A new expedition begins. Choose a boon.');
    return;
  }
  if (action === 'boon-pick' && run.screen === SCREEN_BOON) {
    playSound('reward');
    run.onBoonPick(zone.data);
    announce('The road opens. Choose your first room.');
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
        // Clicked the selected card again: play it on the first foe / self.
        playFromHand(i, 0);
        return;
      }
      const stats = cardStats(card);
      const needsTarget = stats.type === 'attack' || stats.burn || stats.wet || stats.shock || stats.vuln;
      if (needsTarget && !stats.all && !stats.dmgPerBurnAll) {
        combat.selected = i;
        announce(`${stats.name}: choose a target.`);
      } else {
        playFromHand(i, 0);
      }
      return;
    }
    if (action === 'enemy') {
      if (combat.selected >= 0) {
        // Zone data is the enemy's index in combat.enemies; playCard wants
        // the index among living enemies.
        const alive = aliveEnemies(combat);
        const targetIndex = alive.indexOf(combat.enemies[zone.data]);
        playFromHand(combat.selected, Math.max(0, targetIndex));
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
  if (action === 'sigil-pick' && run.screen === SCREEN_SIGIL) {
    playSound('reward');
    run.onSigilPick(zone.data);
    return;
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
  renderer.drainFx(run.combat);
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
  if (run.screen === SCREEN_BOON) {
    const n = Number.parseInt(key, 10);
    if (n >= 1 && n <= 3) {
      playSound('reward');
      run.onBoonPick(n - 1);
    }
    return;
  }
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
      playFromHand(n - 1, 0);
    }
  } else if (run.screen === SCREEN_SIGIL && run.sigil) {
    const n = Number.parseInt(key, 10);
    if (n >= 1 && n <= 3) run.onSigilPick(n - 1);
  } else if (run.screen === SCREEN_REWARD && run.reward) {
    const n = Number.parseInt(key, 10);
    if (n >= 1 && n <= 3) run.onRewardPick(n - 1);
    if (key === 's') run.onRewardPick(-1);
  } else if (run.screen === SCREEN_TITLE && (key === 'enter' || key === ' ')) {
    startRun(run);
    run.screen = SCREEN_BOON;
  }
}

// ---- shot / self-test modes ---------------------------------------------------

function runShot(name) {
  // Screenshots carry no mouse pointer; real play keeps its cursor.
  canvas.style.cursor = 'none';
  if (document.body) document.body.style.cursor = 'none';
  stageShot(name, run, startRun, enterNode);
  // Stage living effects for the cover: a detonation mid-explosion, burn
  // auras and ambient embers, advanced in fixed steps so the frame is
  // reproducible.
  if (name === 'cover' && run.combat) {
    renderer.drainFx(run.combat);
    const brute = run.combat.enemies[1] || run.combat.enemies[0];
    if (brute) {
      // The Overload moment, at in-game scale: layered vendored pixelfx
      // blasts over the brute, house particles, and the impact flash.
      renderer.flashScreen(0.42, '255,196,96');
      renderer.spawnPixelfx({
        effect: 'explosion', x: brute.x, y: brute.y + 78, size: 1.05, light: 1.15,
      });
      renderer.spawnPixelfx({
        effect: 'explosion', x: brute.x - 88, y: brute.y + 48,
        size: 0.58, light: 1.0, delay: 0.09,
      });
      renderer.spawnPixelfx({
        effect: 'explosion', x: brute.x + 92, y: brute.y + 56,
        size: 0.47, light: 1.0, delay: 0.16,
      });
      renderer.fx.explosion(brute.x, brute.y, { power: 1.55 });
      renderer.fx.burst(brute.x, brute.y, { ramp: 'volt', count: 30, speed: 54 });
    }
    // A few steps later than the first bloom: the flash has decayed and
    // the brute's body and intent bubble read through the blast.
    for (let i = 0; i < 14; i += 1) renderer.update(1 / 60, game);
  } else {
    for (let i = 0; i < 90; i += 1) renderer.update(1 / 60, game);
  }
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
  // Debug/testing handle: lets automated checks drive the real input path.
  window.__emberfall = { run, game, renderer, handleZone, handleKey, startRun, enterNode };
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
    // Anti-freeze: schedule the next frame FIRST, and never let one
    // throwing effect or draw kill the loop (a pixelfx palette throw
    // once froze the game mid-targeting).
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    try {
      // Hit-stop: freeze effects and animation for a beat on big impacts,
      // while still painting every frame.
      const combat = run.combat;
      if (combat && combat.hitStop > 0) {
        combat.hitStop -= dt;
      } else {
        renderer.update(dt, game);
      }
      renderer.drainFx(run.combat);
      renderer.draw(game, t);
    } catch {
      // A broken frame is dropped; the next one paints clean.
    }
  }
  requestAnimationFrame(frame);
}

if (selftest) runSelfTest();
else if (shot) runShot(shot);
else runGame();
