// Enemy definitions for Emberfall Expedition. Every enemy is an original creature
// of the ash-waste. A move is one entry of `moves`: the engine cycles through
// them, and the current move is shown as an intent before the enemy acts.
//
// Move fields: kind 'attack' (dmg, hits), 'block' (block), 'buff' (strength),
// 'debuff' (vuln: vulnerable applied to the player), 'heal' (amount),
// 'thorns' (amount), 'big' (a telegraphed attack, announced a turn early).
export const ENEMIES = {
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
  cinder_imp: {
    id: 'cinder_imp', name: 'Cinder Imp', glyph: '😈', color: '#e86a2c',
    hp: [18, 24],
    moves: [
      { kind: 'attack', dmg: 4 },
      { kind: 'attack', dmg: 5 },
      { kind: 'buff', strength: 3 },
    ],
    text: 'A spiteful spark that loves to watch things burn.',
  },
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
  hollow_wisp: {
    id: 'hollow_wisp', name: 'Hollow Wisp', glyph: '👻', color: '#9fc9d8',
    hp: [20, 26],
    moves: [
      { kind: 'attack', dmg: 5 },
      { kind: 'debuff', vuln: 2 },
      { kind: 'heal', amount: 6 },
    ],
    text: 'The pale ghost of a fire long dead, still hungry.',
  },
  dust_serpent: {
    id: 'dust_serpent', name: 'Dust Serpent', glyph: '🐍', color: '#c9a86a',
    hp: [26, 32],
    moves: [
      { kind: 'attack', dmg: 5, hits: 2 },
      { kind: 'buff', strength: 4 },
      { kind: 'attack', dmg: 9 },
    ],
    text: 'It coils in the dunes and strikes twice before you blink.',
  },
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
  ashen_cultist: {
    id: 'ashen_cultist', name: 'Ashen Cultist', glyph: '🧙', color: '#8a6ab0',
    hp: [28, 34],
    moves: [
      { kind: 'attack', dmg: 6 },
      { kind: 'debuff', vuln: 2 },
      { kind: 'block', block: 6 },
      { kind: 'buff', strength: 2 },
    ],
    text: 'It chants to the King and curses all who pass.',
  },
  cinder_wolf: {
    id: 'cinder_wolf', name: 'Cinder Wolf', glyph: '🐺', color: '#c9713c',
    hp: [30, 36],
    moves: [
      { kind: 'attack', dmg: 4, hits: 2 },
      { kind: 'attack', dmg: 7 },
      { kind: 'buff', strength: 3 },
    ],
    text: 'Larger than a hound, and it hunts in pairs.',
  },
  thorn_golem: {
    id: 'thorn_golem', name: 'Thorn Golem', glyph: '🗿', color: '#7d9a6a',
    hp: [40, 48],
    moves: [
      { kind: 'thorns', amount: 3 },
      { kind: 'attack', dmg: 7 },
      { kind: 'block', block: 10 },
      { kind: 'attack', dmg: 10 },
    ],
    text: 'Stone and bramble, grown spiteful over centuries.',
  },
  grave_knight: {
    id: 'grave_knight', name: 'Grave Knight', glyph: '⚔️', color: '#b8b0a0',
    hp: [44, 52],
    moves: [
      { kind: 'attack', dmg: 10 },
      { kind: 'block', block: 12 },
      { kind: 'big', dmg: 14 },
      { kind: 'attack', dmg: 9 },
    ],
    text: 'A fallen knight who still guards the road to the King.',
  },
  ashen_king: {
    id: 'ashen_king', name: 'The Ashen King', glyph: '👑', color: '#e8b13c',
    hp: [88, 92], boss: true,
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

/** Enemy pools by fight tier. Elites use the same defs with more HP and damage. */
export const POOLS = {
  easy: ['ash_hound', 'cinder_imp', 'ember_bat', 'hollow_wisp'],
  normal: ['dust_serpent', 'rust_brute', 'ashen_cultist', 'cinder_wolf', 'hollow_wisp'],
  hard: ['thorn_golem', 'grave_knight', 'ashen_cultist', 'rust_brute'],
  elite: ['grave_knight', 'thorn_golem'],
  boss: ['ashen_king'],
};

/** Build a live enemy instance from a def id, rolling HP with the run RNG. */
export function makeEnemy(id, rng, elite = false) {
  const def = ENEMIES[id];
  let hp = rng.int(def.hp[0], def.hp[1]);
  if (elite) hp = Math.round(hp * 1.45);
  return {
    defId: id, name: def.name, glyph: def.glyph, color: def.color, boss: !!def.boss,
    hp, maxHp: hp, block: 0, burn: 0, vuln: 0, strength: 0, thorns: 0,
    moveIndex: rng.int(0, def.moves.length - 1),
    elite, enraged: false, alive: true,
    // `big` moves are announced a turn early: this holds the telegraphed move.
    telegraph: null,
  };
}

/** The enemy's current move list (the King's changes when it enrages). */
export function enemyMoves(enemy) {
  const def = ENEMIES[enemy.defId];
  return enemy.enraged && def.enrageMoves ? def.enrageMoves : def.moves;
}

/** The move the enemy will perform next, as an intent for the player to read. */
export function enemyIntent(enemy) {
  if (enemy.telegraph) return { kind: 'big', dmg: enemy.telegraph.dmg, hits: 1, telegraphed: true };
  const moves = enemyMoves(enemy);
  return moves[enemy.moveIndex % moves.length];
}

/** Roll an encounter: 1-2 enemies from the pool for the tier and floor. */
export function rollEncounter(rng, tier, floor) {
  const pool = POOLS[tier] || POOLS.normal;
  const count = tier === 'boss' ? 1 : (floor >= 4 && rng.next() < 0.45 ? 2 : (rng.next() < 0.3 ? 2 : 1));
  const ids = rng.shuffle(pool).slice(0, count);
  if (tier === 'boss') return [makeEnemy('ashen_king', rng)];
  return ids.map((id) => makeEnemy(id, rng, tier === 'elite'));
}
