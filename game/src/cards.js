// Card definitions for Emberfall Expedition. Each card is pure data: the combat
// engine in combat.js reads these fields. `up` is what an upgrade changes.
// Families: ember (burn), gale (draw / energy / vulnerable), stone (block).
//
// Fields:
//   dmg / hits / all      attack damage, number of hits, hits all enemies
//   block                 block gained
//   burn / burnAll        burn applied to target / all enemies
//   vuln                  vulnerable applied to target
//   draw / energy         cards drawn / energy gained
//   thorns / strength     thorns or strength gained this combat
//   heal                  HP restored
//   power                 a lasting power gained (see combat.js POWERS)
//   dmgPerBurn            damage equals target's burn times this
//   clearBurn             the payoff clears the target's Burn after hitting
//                         (a detonation: also staggers a charging foe — see combat.js)
//   dmgEqBlock            damage equals your current block
//   blockEqBurn           block equals total burn on all enemies
//   exhaust               the card exhausts instead of going to discard
export const CARDS = {
  // ---- Ember: burn ----
  ember_strike: { id: 'ember_strike', name: 'Ember Strike', cost: 1, type: 'attack', family: 'ember', dmg: 6, text: 'Deal 6 damage.', up: { dmg: 3 } },
  cinder_slash: { id: 'cinder_slash', name: 'Cinder Slash', cost: 1, type: 'attack', family: 'ember', dmg: 4, burn: 3, text: 'Deal 4 damage. Apply 3 Burn.', up: { dmg: 2, burn: 2 } },
  ignite: { id: 'ignite', name: 'Ignite', cost: 1, type: 'skill', family: 'ember', burn: 6, text: 'Apply 6 Burn.', up: { burn: 3 } },
  flare_up: { id: 'flare_up', name: 'Flare Up', cost: 0, type: 'skill', family: 'ember', burn: 2, text: 'Apply 2 Burn.', up: { burn: 2 } },
  wildfire: { id: 'wildfire', name: 'Wildfire', cost: 2, type: 'attack', family: 'ember', dmg: 8, burn: 4, all: true, text: 'Deal 8 damage and apply 4 Burn to ALL enemies.', up: { dmg: 3, burn: 2 } },
  burnout: { id: 'burnout', name: 'Burnout', cost: 1, type: 'attack', family: 'ember', dmgPerBurn: 2, clearBurn: true, text: 'Detonate: deal 2× the target\'s Burn. Clear its Burn. Staggers a charging foe.', up: { dmgPerBurn: 1 } },
  ashen_ward: { id: 'ashen_ward', name: 'Ashen Ward', cost: 1, type: 'skill', family: 'ember', blockEqBurn: true, text: 'Gain Block equal to total Burn on all enemies.', up: { cost: 0 } },
  emberheart: { id: 'emberheart', name: 'Emberheart', cost: 2, type: 'power', family: 'ember', power: 'emberheart', text: 'Power: Burn you apply is increased by 1.', up: { cost: 1 } },
  ashfall: { id: 'ashfall', name: 'Ashfall', cost: 1, type: 'skill', family: 'ember', burnAll: 3, text: 'Apply 3 Burn to ALL enemies.', up: { burnAll: 2 } },
  ember_plate: { id: 'ember_plate', name: 'Ember Plate', cost: 1, type: 'skill', family: 'ember', block: 6, burnAll: 2, text: 'Gain 6 Block. Apply 2 Burn to ALL enemies.', up: { block: 3, burnAll: 1 } },

  // ---- Gale: draw, energy, vulnerable ----
  quick_cut: { id: 'quick_cut', name: 'Quick Cut', cost: 0, type: 'attack', family: 'gale', dmg: 3, text: 'Deal 3 damage.', up: { dmg: 2 } },
  gust: { id: 'gust', name: 'Gust', cost: 1, type: 'attack', family: 'gale', dmg: 5, draw: 1, text: 'Deal 5 damage. Draw 1 card.', up: { dmg: 3 } },
  tailwind: { id: 'tailwind', name: 'Tailwind', cost: 1, type: 'skill', family: 'gale', energy: 2, text: 'Gain 2 Energy.', up: { energy: 1 } },
  twin_gale: { id: 'twin_gale', name: 'Twin Gale', cost: 1, type: 'attack', family: 'gale', dmg: 3, hits: 2, text: 'Deal 3 damage twice.', up: { dmg: 1 } },
  expose: { id: 'expose', name: 'Expose', cost: 1, type: 'skill', family: 'gale', vuln: 2, text: 'Apply 2 Vulnerable.', up: { vuln: 1 } },
  slipstream: { id: 'slipstream', name: 'Slipstream', cost: 0, type: 'skill', family: 'gale', draw: 2, text: 'Draw 2 cards.', up: { draw: 1 } },
  galeforce: { id: 'galeforce', name: 'Galeforce', cost: 2, type: 'attack', family: 'gale', dmg: 9, text: 'Deal 9 damage.', up: { dmg: 4 } },
  storm_surge: { id: 'storm_surge', name: 'Storm Surge', cost: 3, type: 'attack', family: 'gale', dmg: 14, all: true, text: 'Deal 14 damage to ALL enemies.', up: { dmg: 5 } },
  kindling: { id: 'kindling', name: 'Kindling', cost: 1, type: 'power', family: 'gale', power: 'kindling', text: 'Power: At the start of your turn, apply 3 Burn to all enemies.', up: { cost: 0 } },
  crosswind: { id: 'crosswind', name: 'Crosswind', cost: 1, type: 'attack', family: 'gale', dmg: 4, draw: 1, vuln: 1, text: 'Deal 4 damage. Apply 1 Vulnerable. Draw 1 card.', up: { dmg: 2, vuln: 1 } },

  // ---- Stone: block and retaliation ----
  guard: { id: 'guard', name: 'Guard', cost: 1, type: 'skill', family: 'stone', block: 6, text: 'Gain 6 Block.', up: { block: 3 } },
  stonewall: { id: 'stonewall', name: 'Stonewall', cost: 2, type: 'skill', family: 'stone', block: 11, text: 'Gain 11 Block.', up: { block: 4 } },
  fortify: { id: 'fortify', name: 'Fortify', cost: 1, type: 'skill', family: 'stone', block: 8, text: 'Gain 8 Block.', up: { block: 3 } },
  spiked_guard: { id: 'spiked_guard', name: 'Spiked Guard', cost: 1, type: 'skill', family: 'stone', block: 5, thorns: 2, text: 'Gain 5 Block and 2 Thorns.', up: { block: 3, thorns: 1 } },
  shatter: { id: 'shatter', name: 'Shatter', cost: 2, type: 'attack', family: 'stone', dmgEqBlock: true, text: 'Deal damage equal to your Block.', up: { cost: 1 } },
  heavy_slam: { id: 'heavy_slam', name: 'Heavy Slam', cost: 2, type: 'attack', family: 'stone', dmg: 11, text: 'Deal 11 damage.', up: { dmg: 4 } },
  stoneskin: { id: 'stoneskin', name: 'Stoneskin', cost: 2, type: 'power', family: 'stone', power: 'stoneskin', text: 'Power: At the start of your turn, gain 4 Block.', up: { cost: 1 } },
  bulwark: { id: 'bulwark', name: 'Bulwark', cost: 2, type: 'skill', family: 'stone', block: 7, strength: 1, text: 'Gain 7 Block. Gain 1 Strength.', up: { block: 4 } },

  // ---- Utility ----
  second_wind: { id: 'second_wind', name: 'Second Wind', cost: 1, type: 'skill', family: 'gale', heal: 6, text: 'Heal 6 HP.', up: { heal: 3 } },
};

export const CARD_LIST = Object.values(CARDS);

export function cardDef(id) {
  return CARDS[id];
}

/** A card instance in a deck: its definition id plus whether it is upgraded. */
export function makeCard(id, upgraded = false) {
  return { id, upgraded };
}

/** Effective stats of a card instance, with its upgrade applied. */
export function cardStats(inst) {
  const def = CARDS[inst.id];
  const out = { ...def };
  if (inst.upgraded && def.up) {
    for (const key of Object.keys(def.up)) {
      // `cost` in `up` is the new cost; every other number is added.
      out[key] = key === 'cost' ? def.up[key] : (def[key] || 0) + def.up[key];
    }
  }
  out.name = def.name + (inst.upgraded ? '+' : '');
  return out;
}

/** The 10-card starter deck. */
export function starterDeck() {
  return [
    makeCard('ember_strike'), makeCard('ember_strike'), makeCard('ember_strike'), makeCard('ember_strike'),
    makeCard('guard'), makeCard('guard'), makeCard('guard'), makeCard('guard'),
    makeCard('cinder_slash'),
    makeCard('slipstream'),
  ];
}

/** Three random distinct reward cards, weighted so every family can appear. */
export function rollRewardCards(rng) {
  const pool = rng.shuffle(CARD_LIST.filter((c) => c.id !== 'ember_strike' && c.id !== 'guard'));
  return pool.slice(0, 3).map((c) => makeCard(c.id));
}
