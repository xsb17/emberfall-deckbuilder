// Relics: passive treasures earned from elites and treasure rooms. Each one is
// a small, visible rule change; the combat engine and run logic read them.
// Four relics only: two change a rule (detonate refunds energy; block kindles
// burn), two sharpen the Ember core.
export const RELICS = {
  ember_charm: {
    id: 'ember_charm', name: 'Ember Charm', glyph: '🔥',
    text: 'At the start of combat, apply 3 Burn to all enemies.',
  },
  ember_lens: {
    id: 'ember_lens', name: 'Ember Lens', glyph: '🔍',
    text: 'Your Burn deals +1 damage each tick.',
  },
  cinder_refund: {
    id: 'cinder_refund', name: 'Cinder Refund', glyph: '💥',
    text: 'Detonating Burn refunds 1 Energy.',
  },
  ember_aegis: {
    id: 'ember_aegis', name: 'Ember Aegis', glyph: '🛡',
    text: 'Gaining Block also applies 1 Burn to all enemies.',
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
