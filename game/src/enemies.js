// Enemy definitions for Emberfall Expedition. Every enemy is an original
// creature of the ash-waste. A move is one entry of `moves`: the engine
// cycles through them, and the current move is shown as an intent before
// the enemy acts.
//
// Nine kinds: four normal foes (the imp and wraith join on floor 2), the
// ember sprite (a frail mote born carrying a random elemental aura, so a
// reaction can fire on turn 1), three elites with distinct mechanics —
// the Grave Knight's telegraphed blow, the Slag Golem's shield-and-thorns
// turtle, the Pyre Witch who summons imps — and the Ashen King, who
// enrages at half health.
//
// Move fields: kind 'attack' (dmg, hits), 'block' (block), 'buff' (strength),
// 'debuff' (vuln: vulnerable applied to the player), 'heal' (amount),
// 'thorns' (amount), 'summon' (id: call a minion), 'big' (a telegraphed
// attack, announced a turn early).
export const ENEMIES = {
  // The attacker: steady hits, then it works itself up.
  ash_hound: {
    id: 'ash_hound', name: 'Ash Hound', glyph: '🐺', color: '#b08954',
    hp: [24, 30],
    moves: [
      { kind: 'attack', dmg: 6 },
      { kind: 'attack', dmg: 8 },
      { kind: 'buff', strength: 2 },
    ],
    text: 'A hound of cinders that hunts in the drifting ash.',
  },
  // The harrier: double hits and a screech that leaves you exposed.
  ember_bat: {
    id: 'ember_bat', name: 'Ember Bat', glyph: '🦇', color: '#7a6a9a',
    hp: [16, 20],
    moves: [
      { kind: 'attack', dmg: 3, hits: 2 },
      { kind: 'debuff', vuln: 1 },
      { kind: 'attack', dmg: 5 },
    ],
    text: 'Its screech leaves travellers shaken and exposed.',
  },
  // The tank: heavy blows, and it can turtle behind a wall of rust.
  rust_brute: {
    id: 'rust_brute', name: 'Rust Brute', glyph: '🦍', color: '#a05a3c',
    hp: [34, 42],
    moves: [
      { kind: 'attack', dmg: 9 },
      { kind: 'block', block: 8 },
      { kind: 'attack', dmg: 11 },
    ],
    text: 'A slab of rusted iron that learned to hate.',
  },
  // Floor 2: a quick little arsonist, also the Pyre Witch's minion.
  cinder_imp: {
    id: 'cinder_imp', name: 'Cinder Imp', glyph: '👺', color: '#c24e14',
    hp: [13, 17],
    moves: [
      { kind: 'attack', dmg: 4, hits: 2 },
      { kind: 'attack', dmg: 6 },
      { kind: 'buff', strength: 1 },
    ],
    text: 'It giggles while everything burns, including itself.',
  },
  // Floor 2: drains warmth to mend itself and leaves you exposed.
  ash_wraith: {
    id: 'ash_wraith', name: 'Ash Wraith', glyph: '👻', color: '#7a6a9a',
    hp: [26, 32],
    moves: [
      { kind: 'attack', dmg: 7 },
      { kind: 'debuff', vuln: 2 },
      { kind: 'heal', amount: 7 },
      { kind: 'attack', dmg: 9 },
    ],
    text: 'What is left of a keeper who turned back too late.',
  },
  // Ember sprite: a frail mote of living element. It drifts into some
  // battles already carrying 3-5 stacks of a random aura (rolled in
  // makeSprite, tinted to match), so the keeper's first card can trigger
  // a reaction instead of spending a turn laying the fuse. It pokes
  // weakly and kindles a random ally with +1 of its own element.
  ember_sprite: {
    id: 'ember_sprite', name: 'Ember Sprite', glyph: '✨', color: '#ffb347',
    hp: [8, 11],
    moves: [
      { kind: 'attack', dmg: 2 },
      { kind: 'kindle' },
      { kind: 'attack', dmg: 3 },
    ],
    text: 'A mote of living element, begging to be set off.',
  },
  // Elite: a knight whose big blow is telegraphed a turn early — the foe a
  // detonation is meant to stagger.
  grave_knight: {
    id: 'grave_knight', name: 'Grave Knight', glyph: '⚔️', color: '#b8b0a0', elite: true,
    hp: [46, 54],
    moves: [
      { kind: 'attack', dmg: 10 },
      { kind: 'block', block: 12 },
      { kind: 'big', dmg: 15 },
      { kind: 'attack', dmg: 9 },
    ],
    text: 'A fallen knight who still guards the road to the King.',
  },
  // Elite: shielded and thorny — plain attacks bounce off; burn and
  // detonation do not care about its plates.
  slag_golem: {
    id: 'slag_golem', name: 'Slag Golem', glyph: '🗿', color: '#57463a', elite: true,
    hp: [52, 60],
    moves: [
      { kind: 'block', block: 14 },
      { kind: 'thorns', amount: 3 },
      { kind: 'attack', dmg: 12 },
      { kind: 'big', dmg: 17 },
    ],
    text: 'A slag heap that cooled around a grudge.',
  },
  // Elite: summons cinder imps and whips them into a frenzy.
  pyre_witch: {
    id: 'pyre_witch', name: 'Pyre Witch', glyph: '🧙', color: '#8a3040', elite: true,
    hp: [42, 50],
    moves: [
      { kind: 'summon', id: 'cinder_imp' },
      { kind: 'attack', dmg: 8 },
      { kind: 'buff', strength: 2 },
      { kind: 'summon', id: 'cinder_imp' },
      { kind: 'debuff', vuln: 1 },
    ],
    text: 'She tends the pyres and feeds them little helpers.',
  },
  ashen_king: {
    id: 'ashen_king', name: 'The Ashen King', glyph: '👑', color: '#e8b13c',
    hp: [96, 104], boss: true,
    moves: [
      { kind: 'attack', dmg: 8 },
      { kind: 'attack', dmg: 12 },
      { kind: 'block', block: 10 },
      { kind: 'big', dmg: 18 },
    ],
    // At half health the King enrages: +4 strength and a harder pattern.
    enrageMoves: [
      { kind: 'attack', dmg: 10 },
      { kind: 'big', dmg: 16 },
      { kind: 'attack', dmg: 14 },
      { kind: 'buff', strength: 3 },
    ],
    text: 'The crowned ember that set the whole waste alight.',
  },
};

export const ENEMY_LIST = Object.values(ENEMIES);
export const ELITE_IDS = ['grave_knight', 'slag_golem', 'pyre_witch'];

/** Enemy pools by fight tier and act: floor 2 adds the imp and the wraith. */
export const POOLS = {
  easy: ['ash_hound', 'ember_bat', 'rust_brute'],
  normal: ['ash_hound', 'ember_bat', 'rust_brute'],
  hard: ['ash_hound', 'ember_bat', 'rust_brute', 'cinder_imp', 'ash_wraith'],
  elite: ELITE_IDS,
  boss: ['ashen_king'],
};

/** HP multiplier and flat damage bonus per tier. */
const TIER_SCALE = {
  easy: { hp: 1.0, dmg: 0 },
  normal: { hp: 1.12, dmg: 1 },
  hard: { hp: 1.22, dmg: 2 },
  elite: { hp: 1.0, dmg: 1 },
  trial: { hp: 1.0, dmg: 2 },
  boss: { hp: 1.0, dmg: 0 },
};

/**
 * Build a live enemy instance from a def id, rolling HP with the run RNG.
 * `depth` is rooms cleared so far; later rooms hit a little harder.
 */
export function makeEnemy(id, rng, opts = {}) {
  const def = ENEMIES[id];
  const tier = opts.tier || 'normal';
  const scale = TIER_SCALE[tier] || TIER_SCALE.normal;
  const depth = opts.depth || 0;
  // Rev10: player damage roughly doubled, so foes are sturdier —
  // normals +10%; elites and the King far sturdier (x2.6) so the
  // bigger numbers still have targets, on top of depth scaling.
  const hpMult = scale.hp * (def.elite || def.boss ? 2.6 : 1.1) * (1 + 0.028 * depth);
  const hp = Math.round(rng.int(def.hp[0], def.hp[1]) * hpMult);
  const dmgBonus = scale.dmg + Math.floor(depth / 5);
  return {
    defId: id, name: def.name, glyph: def.glyph, color: def.color, boss: !!def.boss,
    hp, maxHp: hp, block: 0, burn: 0, wet: 0, shock: 0, vuln: 0, strength: 0, thorns: 0,
    dmgBonus,
    // Each encounter shuffles the template's move order, so the same creature
    // telegraphs a different sequence next time. The King keeps his pattern,
    // and the witch always opens by summoning.
    moves: def.boss ? def.moves.slice()
      : id === 'pyre_witch' ? def.moves.slice()
        : rng.shuffle(def.moves.slice()),
    moveIndex: (def.boss || id === 'pyre_witch') ? 0 : rng.int(0, def.moves.length - 1),
    elite: !!def.elite, enraged: false, alive: true, variant: null,
    // `big` moves are announced a turn early: this holds the telegraphed move.
    telegraph: null,
    // Render-only animation state, decayed by the main loop.
    flash: 0, kx: 0, lunge: 0, x: 880, y: 238,
  };
}

/**
 * Elite variants: an existing foe scaled up and tinted with an affix.
 * Shielded starts behind a wall of Block and re-raises it each turn;
 * Enraged hits harder and, below half health, flies into a frenzy.
 * Used by trial rooms (a normal foe made monstrous) and floor elites.
 */
export const AFFIXES = ['shielded', 'enraged'];

export function applyVariant(enemy, affix, hpMult = 1.15) {
  enemy.variant = affix;
  enemy.elite = true;
  enemy.name = `${affix === 'shielded' ? 'Shielded' : 'Enraged'} ${enemy.name}`;
  enemy.maxHp = Math.round(enemy.maxHp * hpMult);
  enemy.hp = enemy.maxHp;
  if (affix === 'shielded') enemy.block = 12;
  if (affix === 'enraged') enemy.dmgBonus += 1;
  return enemy;
}

const SPRITE_NAMES = { burn: 'Ember Sprite', wet: 'Tide Sprite', shock: 'Volt Sprite' };
const SPRITE_COLORS = { burn: '#ffb347', wet: '#7fc4e0', shock: '#e8c85a' };

/**
 * An ember sprite: frail, and born carrying 3-5 stacks of a random aura
 * (seeded like everything else). Its name, colour and pixel sprite are
 * tinted by that element, so the fuse it offers reads at a glance.
 */
export function makeSprite(rng, depth = 0) {
  const enemy = makeEnemy('ember_sprite', rng, { tier: 'normal', depth });
  const aura = rng.pick(['burn', 'wet', 'shock']);
  enemy.spriteAura = aura;
  enemy[aura] = rng.int(3, 5);
  enemy.name = SPRITE_NAMES[aura];
  enemy.color = SPRITE_COLORS[aura];
  return enemy;
}

/** The enemy's current move list (the King's changes when it enrages). */
export function enemyMoves(enemy) {
  const def = ENEMIES[enemy.defId];
  if (enemy.enraged && def.enrageMoves) return def.enrageMoves;
  return enemy.moves || def.moves;
}

/** The move the enemy will perform next, as an intent for the player to read. */
export function enemyIntent(enemy) {
  if (enemy.telegraph) return { kind: 'big', dmg: enemy.telegraph.dmg, hits: 1, telegraphed: true };
  const moves = enemyMoves(enemy);
  return moves[enemy.moveIndex % moves.length];
}

/**
 * Roll an encounter from the pool for the tier. Early rooms hold 1-2 foes;
 * deeper in, a normal battle can field three at once — a pack, each at
 * reduced HP so the fight stays fair. Elites come alone (the witch brings
 * her own company); the boss is the King.
 */
export function rollEncounter(rng, tier, depth = 0) {
  if (tier === 'boss') return [makeEnemy('ashen_king', rng, { tier, depth })];
  if (tier === 'elite') {
    const foe = makeEnemy(rng.pick(ELITE_IDS), rng, { tier, depth });
    const pack = [applyVariant(foe, rng.pick(AFFIXES), 1.15)];
    // Sometimes a sprite drifts in beside the elite — a fuse beside a wall.
    if (rng.next() < 0.4) pack.push(makeSprite(rng, depth));
    return pack;
  }
  if (tier === 'trial') {
    // One familiar foe, doubled and affixed: the trial guarding a sigil.
    const pool = depth >= 8 ? POOLS.hard : POOLS.normal;
    const foe = makeEnemy(rng.pick(pool), rng, { tier, depth });
    return [applyVariant(foe, rng.pick(AFFIXES), 1.85)];
  }
  const pool = POOLS[tier] || POOLS.normal;
  let count = 1;
  const roll = rng.next();
  // Late rooms field four-foe packs — more targets for splash, reactions
  // and overflow to chew through.
  if (depth >= 8 && roll < 0.34) count = 4;
  else if (depth >= 3 && roll < 0.42) count = 3;
  else if (depth >= 1 ? roll < 0.72 : roll < 0.3) count = 2;
  const ids = [];
  const shuffled = rng.shuffle(pool.slice());
  for (let i = 0; i < count; i += 1) ids.push(shuffled[i % shuffled.length]);
  const packMult = count === 4 ? 0.75 : count === 3 ? 0.62 : 1;
  const pack = ids.map((id, i) => {
    const enemy = makeEnemy(id, rng, { tier, depth });
    if (packMult < 1) {
      enemy.maxHp = Math.max(10, Math.round(enemy.maxHp * packMult));
      enemy.hp = enemy.maxHp;
    }
    // Deep packs are led by an affixed variant: a beefy anchor that
    // survives the first blast and begs for a detonation.
    if (depth >= 8 && count >= 3 && i === 0) applyVariant(enemy, rng.pick(AFFIXES), 1.85);
    return enemy;
  });
  // About half of battle rooms drift with ember sprites: 2-3 frail motes
  // born carrying a random aura, so reactions, splash and kill-overflow
  // have fuel from turn 1. The field caps at five foes.
  if (rng.next() < 0.5) {
    const sprites = Math.min(rng.int(2, 3), 5 - pack.length);
    for (let i = 0; i < sprites; i += 1) pack.push(makeSprite(rng, depth));
  }
  return pack;
}
