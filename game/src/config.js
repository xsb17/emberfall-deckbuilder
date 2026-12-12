// Tuning constants and the palette for Emberfall Expedition.
// One place for every number a designer would want to tweak.
export const W = 1280;
export const H = 720;

export const PLAYER_MAX_HP = 70;
export const ENERGY_PER_TURN = 3;
export const DRAW_PER_TURN = 5;
export const HAND_CAP = 10;
export const REST_HEAL_FRACTION = 0.35;

export const PALETTE = {
  bg: '#171310',
  bgDeep: '#100d0b',
  panel: '#221a15',
  panelEdge: '#4a3626',
  ink: '#f2e7d5',
  inkDim: '#c9b49a',
  inkFaint: '#8d7a64',
  ember: '#e86a2c',
  emberBright: '#ffb347',
  emberDeep: '#8a3413',
  gale: '#4fb3a9',
  galeBright: '#8fe3d8',
  galeDeep: '#1f5f58',
  stone: '#9a8f7d',
  stoneBright: '#d8cbb2',
  stoneDeep: '#5c5344',
  tide: '#3d8ab0',
  tideBright: '#7fc4e0',
  tideDeep: '#1d4257',
  volt: '#9a6ac9',
  voltBright: '#e8c85a',
  voltDeep: '#3d2a5c',
  hp: '#d94f3d',
  hpBg: '#3a1d18',
  block: '#7fa8c9',
  energy: '#e8b13c',
  gold: '#e8c85a',
  danger: '#e5484d',
  good: '#7fc97f',
  mapRoad: '#6b543a',
  mapRoadDone: '#a97e4f',
  cardBack: '#2a2019',
};

export const FAMILY = {
  ember: { color: PALETTE.ember, bright: PALETTE.emberBright, deep: PALETTE.emberDeep, label: 'Ember' },
  gale: { color: PALETTE.gale, bright: PALETTE.galeBright, deep: PALETTE.galeDeep, label: 'Gale' },
  stone: { color: PALETTE.stone, bright: PALETTE.stoneBright, deep: PALETTE.stoneDeep, label: 'Stone' },
  tide: { color: PALETTE.tide, bright: PALETTE.tideBright, deep: PALETTE.tideDeep, label: 'Tide' },
  volt: { color: PALETTE.volt, bright: PALETTE.voltBright, deep: PALETTE.voltDeep, label: 'Volt' },
};

// Elemental auras an enemy can carry, and the reaction each pair triggers
// (see combat.js). Fire = Burn, water = Wet, lightning = Shock; Gale
// swirls an aura to the whole pack, Stone crystallizes it into Block.
export const AURAS = {
  burn: { label: 'BURN', glyph: '🔥', color: '#ffd9a8', bg: '#8a3413', edge: '#ffb347' },
  wet: { label: 'WET', glyph: '💧', color: '#d8f4ff', bg: '#1d4257', edge: '#7fc4e0' },
  shock: { label: 'SHOCK', glyph: '⚡', color: '#ffe9a8', bg: '#3d2a5c', edge: '#e8c85a' },
};

// Card and hand layout (logical pixels on the 1280x720 field).
export const CARD_W = 156;
export const CARD_H = 202;
export const HAND_Y = 496;
export const HAND_SPACING = 170;

// Enemy layout in combat.
export const ENEMY_Y = 238;
export const ENEMY_R = 76;

// The keeper's anchor: feet on the ground line, centre for effects.
export const HERO_X = 252;
export const HERO_FEET_Y = 468;
export const HERO_Y = 352;

// Map layout.
export const MAP_LEFT = 150;
export const MAP_RIGHT = 1130;
export const MAP_TOP = 228;
export const MAP_BOTTOM = 488;

// Intent kinds.
export const INTENT_ATTACK = 'attack';
export const INTENT_BLOCK = 'block';
export const INTENT_BUFF = 'buff';
export const INTENT_DEBUFF = 'debuff';
export const INTENT_SLEEP = 'sleep'; // telegraphed big attack, shown a turn early
export const INTENT_UNKNOWN = 'unknown';
