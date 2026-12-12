// Ember Sigils （烬印）: the in-run progression system. Felling an elite
// (or a trial-room variant) and clearing a floor each offer a pick of
// three sigils; every sigil taken raises the keeper's level by one and
// bends the build in a visible way — crits that splash, reactions that
// resonate, kills that feed energy, a star-forged core card. Sigils are
// run-scoped (no save file): the growth happens inside one expedition,
// where the player can feel it every few rooms.
import { cardStats } from './cards.js';

export const SIGILS = {
  crit_splash: {
    id: 'crit_splash', name: 'Blast Sigil', glyph: '💥', family: 'ember',
    text: 'Crit chance 15% → 35%: crits deal +50% damage and splash the FULL hit to every other foe (baseline crits splash 40%).',
  },
  resonance: {
    id: 'resonance', name: 'Resonance Sigil', glyph: '🌀', family: 'gale',
    text: 'Every elemental reaction also spreads +1 aura stack to every other foe.',
  },
  harvest: {
    id: 'harvest', name: 'Harvest Sigil', glyph: '⚡', family: 'volt',
    text: 'Killing a foe refunds 1 Energy (max 2 per turn).',
  },
  aegis: {
    id: 'aegis', name: 'Aegis Sigil', glyph: '🛡', family: 'stone',
    text: 'Start each combat with +2 Thorns. Block left at turn end strikes ALL foes for half of it.',
  },
  starforge: {
    id: 'starforge', name: 'Starforge Sigil', glyph: '★', family: 'ember',
    text: 'Your highest-cost card is star-forged: its damage is doubled, forever, gold-rimmed.',
  },
  kindled: {
    id: 'kindled', name: 'Kindled Sigil', glyph: '✦', family: 'tide',
    text: '+1 Strength in every combat, +10 max HP, and heal 10 HP now. Repeatable.',
  },
};

export const SIGIL_LIST = Object.values(SIGILS);

export function sigilDef(id) {
  return SIGILS[id];
}

export function hasSigil(run, id) {
  return (run.sigils || []).includes(id);
}

/**
 * What Starforge would gain on a card: flat damage, or a payoff
 * multiplier (Burnout/Maelstrom/Tempest/Shatter double theirs too).
 * Zero means starring it would do nothing — never pick those.
 */
function starforgeGain(inst) {
  const c = cardStats(inst);
  return (c.dmg || 0) + (c.dmgPerBurn || 0) + (c.dmgPerBurnAll || 0)
    + (c.dmgPerWet || 0) + (c.dmgPerShock || 0)
    + (c.dmgEqBlock ? (c.dmgEqBlockMult || 1) : 0);
}

/** Keeper level: starts at 1, +1 per sigil taken. */
export function keeperLevel(run) {
  return 1 + (run.sigils ? run.sigils.length : 0);
}

/**
 * Three sigils on offer. Owned sigils leave the pool (the Kindled Sigil
 * stacks, so it can return when the pool runs dry); Starforge leaves
 * once every card in the deck is already starred.
 */
export function rollSigils(rng, run) {
  const owned = run.sigils || [];
  let pool = SIGIL_LIST.filter((s) => !owned.includes(s.id));
  if (!run.deck.some((c) => !c.star && starforgeGain(c) > 0)) {
    pool = pool.filter((s) => s.id !== 'starforge');
  }
  const picks = rng.shuffle(pool.slice()).slice(0, 3);
  while (picks.length < 3) picks.push(SIGILS.kindled);
  return picks.map((s) => s.id);
}

/**
 * Apply a chosen sigil to the run. Returns a one-line description of
 * what happened (for the announce line / log).
 */
export function applySigil(run, id) {
  if (!run.sigils) run.sigils = [];
  run.sigils.push(id);
  if (id === 'kindled') {
    run.strengthBonus = (run.strengthBonus || 0) + 1;
    run.maxHp += 10;
    run.hp = Math.min(run.maxHp, run.hp + 10);
    return 'Kindled Sigil: +1 Strength every combat, +10 max HP.';
  }
  if (id === 'starforge') {
    const plain = run.deck.filter((c) => !c.star && starforgeGain(c) > 0);
    if (plain.length === 0) return 'Starforge Sigil: every card already shines.';
    // Highest cost first; ties go to the hardest hitter.
    const card = plain.slice().sort((a, b) => {
      const sa = cardStats(a);
      const sb = cardStats(b);
      return (sb.cost - sa.cost) || (starforgeGain(b) - starforgeGain(a));
    })[0];
    card.star = true;
    return `Starforge Sigil: ${cardStats(card).name} is star-forged — damage doubled!`;
  }
  const def = SIGILS[id];
  return def ? `${def.name} bound. ${def.text}` : 'A sigil is bound.';
}
