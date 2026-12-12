// Enemy definitions for Emberfall Expedition. Every enemy is an original creature
// of the ash-waste. A move is one entry of `moves`: the engine cycles through
// them, and the current move is shown as an intent before the enemy acts.
//
// Three normal behaviour templates, varied per encounter by tier, floor and a
// shuffled move order — plus one elite template and the boss. Encounters differ
// in numbers and intent sequences, not in bespoke enemies.
//
// Move fields: kind 'attack' (dmg, hits), 'block' (block), 'buff' (strength),
// 'debuff' (vuln: vulnerable applied to the player), 'heal' (amount),
// 'thorns' (amount), 'big' (a telegraphed attack, announced a turn early).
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
  // The elite template: a knight whose big blow is telegraphed a turn early —
  // the foe a detonation is meant to stagger.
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

/** Enemy pools by fight tier: the three templates everywhere, the knight for elites. */
export const POOLS = {
  easy: ['ash_hound', 'ember_bat', 'rust_brute'],
  normal: ['ash_hound', 'ember_bat', 'rust_brute'],
  hard: ['ash_hound', 'ember_bat', 'rust_brute'],
  elite: ['grave_knight'],
  boss: ['ashen_king'],
};

/** HP multiplier and flat damage bonus per tier. */
const TIER_SCALE = {
  easy: { hp: 1.0, dmg: 0 },
  normal: { hp: 1.15, dmg: 1 },
  hard: { hp: 1.3, dmg: 2 },
  elite: { hp: 1.45, dmg: 2 },
  boss: { hp: 1.0, dmg: 0 },
};

/** Build a live enemy instance from a def id, rolling HP with the run RNG. */
export function makeEnemy(id, rng, elite = false, tier = 'normal', floor = 1) {
  const def = ENEMIES[id];
  const scale = TIER_SCALE[tier] || TIER_SCALE.normal;
  // Later floors hit a little harder; elites keep their own multiplier.
  const hpMult = elite ? 1.45 : scale.hp * (1 + 0.05 * Math.max(0, floor - 1));
  let hp = Math.round(rng.int(def.hp[0], def.hp[1]) * hpMult);
  const dmgBonus = elite ? 2 : scale.dmg + Math.floor(Math.max(0, floor - 1) / 2);
  return {
    defId: id, name: def.name, glyph: def.glyph, color: def.color, boss: !!def.boss,
    hp, maxHp: hp, block: 0, burn: 0, vuln: 0, strength: 0, thorns: 0,
    dmgBonus,
    // Each encounter shuffles the template's move order, so the same creature
    // telegraphs a different sequence next time. The King keeps his pattern.
    moves: def.boss ? def.moves.slice() : rng.shuffle(def.moves.slice()),
    moveIndex: rng.int(0, def.moves.length - 1),
    elite, enraged: false, alive: true,
    // `big` moves are announced a turn early: this holds the telegraphed move.
    telegraph: null,
  };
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
 * Roll an encounter from the pool for the tier and floor. Early rooms hold
 * 1-2 foes; from the third room on, a normal battle can field all three
 * archetypes at once — a pack, each at reduced HP so the fight stays fair.
 */
export function rollEncounter(rng, tier, floor) {
  const pool = POOLS[tier] || POOLS.normal;
  if (tier === 'boss') return [makeEnemy('ashen_king', rng, false, 'boss', floor)];
  if (tier === 'elite') return [makeEnemy('grave_knight', rng, true, tier, floor)];
  let count = 1;
  const roll = rng.next();
  if (floor >= 3 && roll < 0.4) count = 3;
  else if (floor >= 3 ? roll < 0.75 : roll < 0.3) count = 2;
  const ids = rng.shuffle(pool.slice()).slice(0, count);
  const pack = count === 3;
  return ids.map((id) => {
    const enemy = makeEnemy(id, rng, false, tier, floor);
    if (pack) {
      enemy.maxHp = Math.max(10, Math.round(enemy.maxHp * 0.62));
      enemy.hp = enemy.maxHp;
    }
    return enemy;
  });
}
