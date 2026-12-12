// Card definitions for Emberfall Expedition. Each card is pure data: the combat
// engine in combat.js reads these fields. `up` is what an upgrade changes.
// Five elemental families. Enemies carry auras — Burn (fire), Wet (water),
// Shock (lightning) — and applying a second element triggers a reaction:
//   Ember  — stack Burn, then detonate it (Burnout, Backdraft)
//   Gale   — flurry chains; its attacks Swirl auras to the whole pack
//   Stone  — block and thorns; its attacks Crystallize auras into Block
//   Tide   — soak foes Wet, then cash in (Maelstrom) or Vaporize them
//   Volt   — charge foes with Shock, then Overload or Electro-Charge them
// Reactions: Fire+Shock Overload (AoE blast), Fire+Wet Vaporize (huge
// single hit), Shock+Wet Electro-Charged (chain), Gale Swirl (spread),
// Stone Crystallize (Block). See combat.js for exact numbers.
//
// Fields:
//   dmg / hits / all      attack damage, number of hits, hits all enemies
//   splash                fraction of total damage splashed to other foes
//   block                 block gained
//   burn / burnAll        burn applied to target / all enemies
//   wet / wetAll          wet applied to target / all enemies
//   shock / shockAll      shock applied to target / all enemies
//   burnOnHit             burn applied to the target with every hit
//   shockOnHit            shock applied to the target with every hit
//   vuln                  vulnerable applied to target
//   draw / energy         cards drawn / energy gained
//   thorns / strength     thorns or strength gained this combat
//   heal                  HP restored
//   power                 a lasting power gained (see combat.js POWERS)
//   dmgPerBurn            damage equals target's burn times this (detonate)
//   dmgPerBurnAll         detonate every enemy at this multiple of its Burn
//   clearBurn             the payoff clears the target's Burn after hitting
//                         (a detonation: also staggers a charging foe)
//   dmgPerWet/clearWet    Maelstrom: damage per Wet stack, then clear Wet
//   dmgPerShock/clearShock Tempest: damage per Shock stack, then clear Shock
//   dmgEqBlock            damage equals your current block
//   consumeBlock          with dmgEqBlock: spend all your block on the hit
//   dmgEqThorns           damage equals your thorns times this, plus dmg
//   blockEqBurn           block equals total burn on all enemies
//   killEnergy/killDraw   refunded when this card's damage kills a foe
//   exhaust               the card exhausts instead of going to discard
export const CARDS = {
  // ---- Ember: burn, then detonate ----
  ember_strike: { id: 'ember_strike', name: 'Ember Strike', cost: 1, type: 'attack', family: 'ember', dmg: 13, splash: 0.65, text: 'Deal 13 damage. Splash 65%.', up: { dmg: 6 } },
  cinder_slash: { id: 'cinder_slash', name: 'Cinder Slash', cost: 1, type: 'attack', family: 'ember', dmg: 8, splash: 0.65, burn: 3, text: 'Deal 8 damage. Apply 3 Burn. Splash 65%.', up: { dmg: 4, burn: 2 } },
  ignite: { id: 'ignite', name: 'Ignite', cost: 1, type: 'skill', family: 'ember', burn: 6, text: 'Apply 6 Burn.', up: { burn: 3 } },
  flare_up: { id: 'flare_up', name: 'Flare Up', cost: 0, type: 'skill', family: 'ember', burn: 2, text: 'Apply 2 Burn.', up: { burn: 2 } },
  wildfire: { id: 'wildfire', name: 'Wildfire', cost: 2, type: 'attack', family: 'ember', dmg: 22, burn: 4, all: true, text: 'Deal 22 damage and apply 4 Burn to ALL enemies.', up: { dmg: 8, burn: 2 } },
  burnout: { id: 'burnout', name: 'Burnout', cost: 1, type: 'attack', family: 'ember', dmgPerBurn: 4, clearBurn: true, text: 'Detonate: deal 4x the target\'s Burn. Clear its Burn. Staggers a charging foe.', up: { dmgPerBurn: 2 } },
  backdraft: { id: 'backdraft', name: 'Backdraft', cost: 2, type: 'attack', family: 'ember', dmgPerBurnAll: 3, clearBurn: true, all: true, text: 'Detonate ALL enemies: each takes 3x its Burn. Clear all Burn.', up: { dmgPerBurnAll: 2 } },
  ashen_ward: { id: 'ashen_ward', name: 'Ashen Ward', cost: 1, type: 'skill', family: 'ember', blockEqBurn: true, text: 'Gain Block equal to total Burn on all enemies.', up: { cost: 0 } },
  emberheart: { id: 'emberheart', name: 'Emberheart', cost: 2, type: 'power', family: 'ember', power: 'emberheart', text: 'Power: Burn you apply is increased by 1.', up: { cost: 1 } },
  pyre: { id: 'pyre', name: 'Pyre', cost: 2, type: 'power', family: 'ember', power: 'pyre', text: 'Power: At the end of your turn, apply 2 Burn to ALL enemies.', up: { cost: 1 } },
  ashfall: { id: 'ashfall', name: 'Ashfall', cost: 1, type: 'skill', family: 'ember', burnAll: 3, text: 'Apply 3 Burn to ALL enemies.', up: { burnAll: 2 } },
  ember_plate: { id: 'ember_plate', name: 'Ember Plate', cost: 1, type: 'skill', family: 'ember', block: 6, burnAll: 2, text: 'Gain 6 Block. Apply 2 Burn to ALL enemies.', up: { block: 3, burnAll: 1 } },

  // ---- Gale: flurry, draw, energy chains ----
  quick_cut: { id: 'quick_cut', name: 'Quick Cut', cost: 0, type: 'attack', family: 'gale', dmg: 6, text: 'Deal 6 damage.', up: { dmg: 4 } },
  gust: { id: 'gust', name: 'Gust', cost: 1, type: 'attack', family: 'gale', dmg: 11, splash: 0.65, draw: 1, text: 'Deal 11 damage. Draw 1 card. Splash 65%.', up: { dmg: 6 } },
  tailwind: { id: 'tailwind', name: 'Tailwind', cost: 1, type: 'skill', family: 'gale', energy: 2, exhaust: true, text: 'Gain 2 Energy. Exhaust.', up: { energy: 1 } },
  twin_gale: { id: 'twin_gale', name: 'Twin Gale', cost: 1, type: 'attack', family: 'gale', dmg: 6, hits: 3, text: 'Deal 6 damage 3 times.', up: { dmg: 2 } },
  flurry: { id: 'flurry', name: 'Flurry', cost: 1, type: 'attack', family: 'gale', dmg: 4, hits: 4, text: 'Deal 4 damage 4 times.', up: { dmg: 2 } },
  cinder_gale: { id: 'cinder_gale', name: 'Cinder Gale', cost: 1, type: 'attack', family: 'gale', dmg: 6, hits: 3, burnOnHit: 1, text: 'Deal 6 damage 3 times. Each hit applies 1 Burn.', up: { dmg: 2, burnOnHit: 1 } },
  expose: { id: 'expose', name: 'Expose', cost: 1, type: 'skill', family: 'gale', vuln: 2, text: 'Apply 2 Vulnerable.', up: { vuln: 1 } },
  slipstream: { id: 'slipstream', name: 'Slipstream', cost: 0, type: 'skill', family: 'gale', draw: 2, exhaust: true, text: 'Draw 2 cards. Exhaust.', up: { draw: 1 } },
  galeforce: { id: 'galeforce', name: 'Galeforce', cost: 2, type: 'attack', family: 'gale', dmg: 19, splash: 0.65, text: 'Deal 19 damage. Splash 65%.', up: { dmg: 8 } },
  razor_wind: { id: 'razor_wind', name: 'Razor Wind', cost: 2, type: 'attack', family: 'gale', dmg: 8, hits: 3, vuln: 1, text: 'Deal 8 damage 3 times. Apply 1 Vulnerable.', up: { dmg: 4 } },
  finisher: { id: 'finisher', name: 'Finisher', cost: 1, type: 'attack', family: 'gale', dmg: 15, splash: 0.65, killEnergy: 2, killDraw: 1, text: 'Deal 15 damage. If it kills, gain 2 Energy and draw 1 card. Splash 65%.', up: { dmg: 6 } },
  storm_surge: { id: 'storm_surge', name: 'Storm Surge', cost: 3, type: 'attack', family: 'gale', dmg: 38, all: true, text: 'Deal 38 damage to ALL enemies.', up: { dmg: 14 } },
  momentum: { id: 'momentum', name: 'Momentum', cost: 1, type: 'power', family: 'gale', power: 'momentum', text: 'Power: Your attacks deal +1 damage for each other attack played this turn (max +3).', up: { cost: 0 } },
  kindling: { id: 'kindling', name: 'Kindling', cost: 1, type: 'power', family: 'gale', power: 'kindling', text: 'Power: At the start of your turn, apply 3 Burn to all enemies.', up: { cost: 0 } },
  crosswind: { id: 'crosswind', name: 'Crosswind', cost: 1, type: 'attack', family: 'gale', dmg: 8, draw: 1, vuln: 1, text: 'Deal 8 damage. Apply 1 Vulnerable. Draw 1 card.', up: { dmg: 4, vuln: 1 } },

  // ---- Stone: block and thorns that bite back ----
  guard: { id: 'guard', name: 'Guard', cost: 1, type: 'skill', family: 'stone', block: 6, text: 'Gain 6 Block.', up: { block: 3 } },
  stonewall: { id: 'stonewall', name: 'Stonewall', cost: 2, type: 'skill', family: 'stone', block: 11, text: 'Gain 11 Block.', up: { block: 4 } },
  fortify: { id: 'fortify', name: 'Fortify', cost: 1, type: 'skill', family: 'stone', block: 8, text: 'Gain 8 Block.', up: { block: 3 } },
  spiked_guard: { id: 'spiked_guard', name: 'Spiked Guard', cost: 1, type: 'skill', family: 'stone', block: 5, thorns: 2, text: 'Gain 5 Block and 2 Thorns.', up: { block: 3, thorns: 1 } },
  bramble_wall: { id: 'bramble_wall', name: 'Bramble Wall', cost: 1, type: 'skill', family: 'stone', block: 4, thorns: 3, text: 'Gain 4 Block and 3 Thorns.', up: { block: 2, thorns: 2 } },
  shatter: { id: 'shatter', name: 'Shatter', cost: 2, type: 'attack', family: 'stone', dmgEqBlock: true, dmgEqBlockMult: 2, consumeBlock: true, text: 'Deal damage equal to 2x your Block. Lose all Block.', up: { cost: 1 } },
  avalanche: { id: 'avalanche', name: 'Avalanche', cost: 2, type: 'attack', family: 'stone', dmgEqBlock: true, dmgEqBlockMult: 2, consumeBlock: true, all: true, text: 'Deal damage equal to 2x your Block to ALL enemies. Lose all Block.', up: { cost: 1 } },
  retaliate: { id: 'retaliate', name: 'Retaliate', cost: 1, type: 'attack', family: 'stone', dmg: 8, dmgEqThorns: 3, text: 'Deal 8 damage plus 3x your Thorns.', up: { dmg: 4, dmgEqThorns: 1 } },
  heavy_slam: { id: 'heavy_slam', name: 'Heavy Slam', cost: 2, type: 'attack', family: 'stone', dmg: 23, splash: 0.65, text: 'Deal 23 damage. Splash 65%.', up: { dmg: 8 } },
  stoneskin: { id: 'stoneskin', name: 'Stoneskin', cost: 2, type: 'power', family: 'stone', power: 'stoneskin', text: 'Power: At the start of your turn, gain 4 Block.', up: { cost: 1 } },
  iron_bloom: { id: 'iron_bloom', name: 'Iron Bloom', cost: 2, type: 'power', family: 'stone', power: 'ironbloom', text: 'Power: At the start of your turn, gain 2 Thorns.', up: { cost: 1 } },
  bulwark: { id: 'bulwark', name: 'Bulwark', cost: 2, type: 'skill', family: 'stone', block: 7, strength: 1, text: 'Gain 7 Block. Gain 1 Strength.', up: { block: 4 } },

  // ---- Utility ----
  second_wind: { id: 'second_wind', name: 'Second Wind', cost: 1, type: 'skill', family: 'gale', heal: 6, text: 'Heal 6 HP.', up: { heal: 3 } },

  // ---- Tide: soak them Wet, then Vaporize or Maelstrom ----
  tide_splash: { id: 'tide_splash', name: 'Tide Splash', cost: 1, type: 'attack', family: 'tide', dmg: 8, splash: 0.65, wet: 3, text: 'Deal 8 damage. Apply 3 Wet. Wet + Fire = Vaporize! Splash 65%.', up: { dmg: 4, wet: 2 } },
  soaking_rain: { id: 'soaking_rain', name: 'Soaking Rain', cost: 1, type: 'skill', family: 'tide', wetAll: 2, text: 'Apply 2 Wet to ALL enemies.', up: { wetAll: 2 } },
  riptide: { id: 'riptide', name: 'Riptide', cost: 1, type: 'attack', family: 'tide', dmg: 15, splash: 0.65, wet: 2, text: 'Deal 15 damage. Apply 2 Wet. Splash 65%.', up: { dmg: 6, wet: 1 } },
  mist_veil: { id: 'mist_veil', name: 'Mist Veil', cost: 1, type: 'skill', family: 'tide', block: 7, wet: 2, text: 'Gain 7 Block. Apply 2 Wet to an enemy.', up: { block: 3, wet: 1 } },
  tidal_wave: { id: 'tidal_wave', name: 'Tidal Wave', cost: 2, type: 'attack', family: 'tide', dmg: 25, wet: 2, all: true, text: 'Deal 25 damage and apply 2 Wet to ALL enemies.', up: { dmg: 11, wet: 1 } },
  maelstrom: { id: 'maelstrom', name: 'Maelstrom', cost: 1, type: 'attack', family: 'tide', dmgPerWet: 7, clearWet: true, text: 'Deal 7x the target\'s Wet. Clear its Wet. Staggers a charging foe.', up: { dmgPerWet: 2 } },

  // ---- Volt: charge them with Shock, then Overload the pack ----
  spark_strike: { id: 'spark_strike', name: 'Spark Strike', cost: 1, type: 'attack', family: 'volt', dmg: 11, splash: 0.65, shock: 2, text: 'Deal 11 damage. Apply 2 Shock. Shock + Fire = Overload! Splash 65%.', up: { dmg: 4, shock: 2 } },
  static_field: { id: 'static_field', name: 'Static Field', cost: 1, type: 'skill', family: 'volt', shockAll: 2, text: 'Apply 2 Shock to ALL enemies.', up: { shockAll: 2 } },
  arc_lash: { id: 'arc_lash', name: 'Arc Lash', cost: 1, type: 'attack', family: 'volt', dmg: 6, hits: 3, shockOnHit: 1, text: 'Deal 6 damage 3 times. Each hit applies 1 Shock.', up: { dmg: 2, shockOnHit: 1 } },
  overcharge: { id: 'overcharge', name: 'Overcharge', cost: 0, type: 'skill', family: 'volt', shock: 3, draw: 1, exhaust: true, text: 'Apply 3 Shock. Draw 1 card. Exhaust.', up: { shock: 2 } },
  thunderclap: { id: 'thunderclap', name: 'Thunderclap', cost: 2, type: 'attack', family: 'volt', dmg: 21, splash: 0.65, shock: 3, text: 'Deal 21 damage. Apply 3 Shock. Splash 65%.', up: { dmg: 8, shock: 1 } },
  tempest: { id: 'tempest', name: 'Tempest', cost: 1, type: 'attack', family: 'volt', dmgPerShock: 7, clearShock: true, text: 'Deal 7x the target\'s Shock. Clear its Shock. Staggers a charging foe.', up: { dmgPerShock: 2 } },
};

export const CARD_LIST = Object.values(CARDS);

// Archetype-defining cards: powers and payoffs that steer a build.
export const PAYOFF_IDS = [
  'burnout', 'backdraft', 'emberheart', 'pyre', 'momentum', 'kindling',
  'stoneskin', 'iron_bloom', 'shatter', 'avalanche', 'finisher', 'wildfire',
  'maelstrom', 'tempest', 'tidal_wave', 'thunderclap',
];

export function cardDef(id) {
  return CARDS[id];
}

/** A card instance in a deck: its definition id plus whether it is upgraded. */
export function makeCard(id, upgraded = false, star = false) {
  return { id, upgraded, star };
}

/**
 * Card text generated from effective stats, so upgraded/starred cards
 * always show the numbers they actually deal (Burnout+ reads 6x, not 4x).
 */
function cardText(c) {
  const parts = [];
  if (c.dmgPerBurn) parts.push(`Detonate: deal ${c.dmgPerBurn}x the target's Burn. Clear its Burn. Staggers a charging foe.`);
  else if (c.dmgPerBurnAll) parts.push(`Detonate ALL enemies: each takes ${c.dmgPerBurnAll}x its Burn. Clear all Burn.`);
  else if (c.dmgPerWet) parts.push(`Deal ${c.dmgPerWet}x the target's Wet. Clear its Wet. Staggers a charging foe.`);
  else if (c.dmgPerShock) parts.push(`Deal ${c.dmgPerShock}x the target's Shock. Clear its Shock. Staggers a charging foe.`);
  else if (c.dmgEqBlock) {
    parts.push(`Deal damage equal to ${c.dmgEqBlockMult || 1}x your Block${c.all ? ' to ALL enemies' : ''}.`);
    if (c.consumeBlock) parts.push('Lose all Block.');
  } else if (c.dmg) {
    let line = `Deal ${c.dmg} damage`;
    if (c.dmgEqThorns) line += ` plus ${c.dmgEqThorns}x your Thorns`;
    if ((c.hits || 1) > 1) line += ` ${c.hits} times`;
    if (c.all) line += ' to ALL enemies';
    parts.push(`${line}.`);
  }
  if (c.burnOnHit) parts.push(`Each hit applies ${c.burnOnHit} Burn.`);
  if (c.shockOnHit) parts.push(`Each hit applies ${c.shockOnHit} Shock.`);
  if (c.burn) parts.push(`Apply ${c.burn} Burn${c.all ? ' to ALL enemies' : ''}.`);
  if (c.burnAll) parts.push(`Apply ${c.burnAll} Burn to ALL enemies.`);
  if (c.wet) parts.push(`Apply ${c.wet} Wet${c.all ? ' to ALL enemies' : ''}.`);
  if (c.wetAll) parts.push(`Apply ${c.wetAll} Wet to ALL enemies.`);
  if (c.shock) parts.push(`Apply ${c.shock} Shock${c.all ? ' to ALL enemies' : ''}.`);
  if (c.shockAll) parts.push(`Apply ${c.shockAll} Shock to ALL enemies.`);
  if (c.vuln) parts.push(`Apply ${c.vuln} Vulnerable.`);
  if (c.blockEqBurn) parts.push('Gain Block equal to total Burn on all enemies.');
  if (c.block) parts.push(`Gain ${c.block} Block.`);
  if (c.thorns) parts.push(`Gain ${c.thorns} Thorns.`);
  if (c.strength) parts.push(`Gain ${c.strength} Strength.`);
  if (c.heal) parts.push(`Heal ${c.heal} HP.`);
  if (c.killEnergy || c.killDraw) {
    const bits = [];
    if (c.killEnergy) bits.push(`gain ${c.killEnergy} Energy`);
    if (c.killDraw) bits.push(`draw ${c.killDraw} card`);
    parts.push(`If it kills, ${bits.join(' and ')}.`);
  }
  if (c.draw) parts.push(`Draw ${c.draw} card${c.draw > 1 ? 's' : ''}.`);
  if (c.energy) parts.push(`Gain ${c.energy} Energy.`);
  if (c.splash) parts.push(`Splash ${Math.round(c.splash * 100)}%.`);
  if (c.exhaust) parts.push('Exhaust.');
  return parts.join(' ');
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
  // Starforge Sigil: a starred card's damage is doubled, gold-rimmed.
  // Payoff multipliers double too, so starring Burnout/Maelstrom is
  // never a zero-gain pick.
  if (inst.star) {
    if (out.dmg) out.dmg *= 2;
    if (out.dmgPerBurn) out.dmgPerBurn *= 2;
    if (out.dmgPerBurnAll) out.dmgPerBurnAll *= 2;
    if (out.dmgPerWet) out.dmgPerWet *= 2;
    if (out.dmgPerShock) out.dmgPerShock *= 2;
    if (out.dmgEqBlock) out.dmgEqBlockMult = (out.dmgEqBlockMult || 1) * 2;
  }
  if (inst.upgraded || inst.star) {
    // Powers keep their authored text (only cost changes on upgrade).
    out.text = def.power ? def.text : cardText(out);
    if (inst.star) out.text = `${out.text} ★ Star-forged.`;
  }
  out.name = def.name + (inst.upgraded ? '+' : '') + (inst.star ? '★' : '');
  return out;
}

/**
 * The 10-card starter deck. Burnout is in from the first battle so the
 * stack-and-detonate payoff shows itself immediately, and one Tide and one
 * Volt card ride along so a reaction can fire in battle 1.
 */
export function starterDeck() {
  return [
    makeCard('ember_strike'), makeCard('ember_strike'),
    makeCard('guard'), makeCard('guard'), makeCard('guard'),
    makeCard('cinder_slash'), makeCard('burnout'),
    makeCard('quick_cut'), makeCard('tide_splash'), makeCard('spark_strike'),
  ];
}

/**
 * Three reward cards from three different families, so every reward is a
 * real build choice — and Tide/Volt show up often enough that reaction
 * builds come together. About a third of rewards swap one slot for an
 * archetype-defining payoff card.
 */
export function rollRewardCards(rng) {
  const pool = CARD_LIST.filter((c) => c.id !== 'ember_strike' && c.id !== 'guard');
  const picks = [];
  const families = rng.shuffle(['ember', 'gale', 'stone', 'tide', 'volt']);
  for (const fam of families) {
    const options = pool.filter((c) => c.family === fam && !picks.includes(c.id));
    if (options.length > 0) picks.push(rng.pick(options).id);
  }
  while (picks.length < 3) {
    const rest = pool.filter((c) => !picks.includes(c.id));
    picks.push(rng.pick(rest).id);
  }
  if (rng.next() < 0.38) {
    const payoffs = PAYOFF_IDS.filter((id) => !picks.includes(id));
    if (payoffs.length > 0) picks[Math.floor(rng.next() * 3)] = rng.pick(payoffs);
  }
  return picks.slice(0, 3).map((id) => makeCard(id));
}

/** A strong opening-boon card, already upgraded. */
export function rollBoonCard(rng) {
  return makeCard(rng.pick(PAYOFF_IDS), true);
}
