// Relics: passive treasures earned from elites, treasure rooms and the
// opening boon. Each one is a small, visible rule change; the combat engine
// and run logic read them. Nine relics, three leaning to each archetype,
// several bridging two (block kindles burn, thorns kindle burn, detonation
// kills heal).
export const RELICS = {
  ember_charm: {
    id: 'ember_charm', name: 'Ember Charm', glyph: '🔥', family: 'ember',
    text: 'At the start of combat, apply 3 Burn to all enemies.',
  },
  ember_lens: {
    id: 'ember_lens', name: 'Ember Lens', glyph: '🔍', family: 'ember',
    text: 'Your Burn deals +1 damage each tick.',
  },
  cinder_refund: {
    id: 'cinder_refund', name: 'Cinder Refund', glyph: '💥', family: 'ember',
    text: 'Detonating Burn refunds 1 Energy.',
  },
  phoenix_heart: {
    id: 'phoenix_heart', name: 'Phoenix Heart', glyph: '🫀', family: 'ember',
    text: 'When a detonation kills a foe, heal 3 HP.',
  },
  ember_aegis: {
    id: 'ember_aegis', name: 'Ember Aegis', glyph: '🛡', family: 'stone',
    text: 'Gaining Block also applies 1 Burn to all enemies.',
  },
  stone_heart: {
    id: 'stone_heart', name: 'Stone Heart', glyph: '💎', family: 'stone',
    text: 'Start each combat with 8 Block.',
  },
  thorn_crown: {
    id: 'thorn_crown', name: 'Thorn Crown', glyph: '👑', family: 'stone',
    text: 'Start each combat with 3 Thorns. Thorns damage also applies 1 Burn.',
  },
  gale_boots: {
    id: 'gale_boots', name: 'Gale Boots', glyph: '🍃', family: 'gale',
    text: 'Draw 1 extra card on the first turn of each combat.',
  },
  storm_quiver: {
    id: 'storm_quiver', name: 'Storm Quiver', glyph: '🏹', family: 'gale',
    text: 'Attacks that hit multiple times deal +1 damage per hit.',
  },
};

export const RELIC_LIST = Object.values(RELICS);

export function relicDef(id) {
  return RELICS[id];
}

/** A random relic the run does not own yet (null when all are owned). */
export function rollRelic(rng, owned) {
  const left = RELIC_LIST.filter((r) => !owned.includes(r.id));
  if (left.length === 0) return null;
  return rng.pick(left);
}
