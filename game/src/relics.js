// Relics: passive treasures earned from elites and treasure rooms. Each one is
// a small, visible rule change; the combat engine and run logic read them.
export const RELICS = {
  ember_charm: {
    id: 'ember_charm', name: 'Ember Charm', glyph: '🔥',
    text: 'At the start of combat, apply 3 Burn to all enemies.',
  },
  gale_feather: {
    id: 'gale_feather', name: 'Gale Feather', glyph: '🪶',
    text: 'Your first attack each turn deals +3 damage.',
  },
  stone_idol: {
    id: 'stone_idol', name: 'Stone Idol', glyph: '🗿',
    text: 'Start each combat with 8 Block.',
  },
  kindled_heart: {
    id: 'kindled_heart', name: 'Kindled Heart', glyph: '❤️',
    text: 'Rest sites heal 10 more HP.',
  },
  swift_boots: {
    id: 'swift_boots', name: 'Swift Boots', glyph: '🥾',
    text: 'Every 3rd turn, draw 1 extra card.',
  },
  thornmail: {
    id: 'thornmail', name: 'Thornmail', glyph: '🌵',
    text: 'Start each combat with 3 Thorns.',
  },
  cinder_flask: {
    id: 'cinder_flask', name: 'Cinder Flask', glyph: '🧪',
    text: 'Heal 2 HP after each battle.',
  },
  ember_lens: {
    id: 'ember_lens', name: 'Ember Lens', glyph: '🔍',
    text: 'Your Burn deals +1 damage each tick.',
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
