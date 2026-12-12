// Code-drawn pixel sprites for Emberfall Expedition. Each creature is a
// string map: one character per pixel, '.' is transparent, every other
// character names a colour in the sprite's palette. Sprites are baked once
// into offscreen canvases (plus a white-flash twin for hit feedback) and
// drawn into the 320x180 pixel frame with smoothing off. No image assets.

// The ember-keeper: violet hood and cloak, ember scarf, staff held right.
const KEEPER = {
  palette: {
    K: '#241735', H: '#33224e', C: '#463064', c: '#5d4080', R: '#8a6aa8',
    F: '#170f24', E: '#ffb347', S: '#b3542e', s: '#e86a2c', B: '#241610',
    G: '#e8c85a', L: '#ffb347', W: '#6b543a', P: '#5d4429',
  },
  rows: [
    '..........KKKKKK..........',
    '........KKHHHHHHKK........',
    '.......KHHHHHHHHHHK.......',
    '......KHHHHHHHHHHHHK......',
    '......KHHFFFFFFFFHHK......',
    '.....KHHFFFFFFFFFFHHK.....',
    '.....KHFFFFFFFFFFFHHK.....',
    '.....KHFFEEFFFFEEFFHK.....',
    '.....KHFFEEFFFFEEFFHK.....',
    '.....KHHFFFFFFFFFFHHK.....',
    '......KHHFFFFFFFFHHK......',
    '....SSSSSSSSSSSSSSSS......',
    '...SSSSsSSSSSSSSsSSS......',
    '...KCCCCCCCCCCCCCCCK......',
    '..KCCCCCCCCCCCCCCCCK..W...',
    '..KCCCCCCCCCCCCCCCCK..W...',
    '..KCCcCCCCCCCCCCCcCK..W...',
    '..KCCCCCCCCCCCCCCCCK..W...',
    '..KCCCCCCCCCCCCCCCCK..W...',
    '.KCCCCCCCCCCCCCCCCCCK.W...',
    '.KCCcCCCCCCCCCCCCcCCK.W...',
    '.KCCCCCCCCCCCCCCCCCCCKW...',
    '.KCCCCCCCCCCCCCCCCCCCKW...',
    '.KCCCCCCCCCCCCCCCCCCCKW...',
    '.KBBBBBBBBBBBBBBBBBBBK....',
    '.KBBBBBBGGGGGBBBBBBBBK....',
    '.KPPPPCCCCCCCCCCLLLCK.....',
    '.KPPPPCCCCCCCCCCLLLCK.....',
    '.KPPPPCCCCCCCCCCLLLCK.....',
    '..KCCCCCCCCCCCCCCCCK......',
    '..KCCcCCCCCCCCCCCcCK......',
    '..KCCCCCCCCCCCCCCCCK......',
    '..KCCCCCCCCCCCCCCCCK......',
    '.KCCCCCCCCCCCCCCCCCCK.....',
    '.KCCcCCCCCCCCCCCCcCCK.....',
    '.KCCCCCCCCCCCCCCCCCCK.....',
    '.KCCCCCCCCCCCCCCCCCCK.....',
    'KCCCCCCCCCCCCCCCCCCCCK....',
    'KCCcCCCCCCCCCCCCCCcCCK....',
    'KCCCCCCCCCCCCCCCCCCCCK....',
    'KCCCCCCCCCCCCCCCCCCCCK....',
    'KssssssssssssssssssssK....',
    '.KKKKKKKKKKKKKKKKKKKK.....',
  ],
};

// Ember Bat: wings up (frame A) and wings down (frame B).
const BAT_A = {
  palette: { W: '#4a3a63', w: '#5d4a7d', B: '#6a568c', b: '#8671a8', E: '#ffb347', T: '#f2e7d5', D: '#33254a' },
  rows: [
    'WW................................WW',
    'WWW..............................WWW',
    'WWWW............DD..DD..........WWWW',
    'WWwWW..........DBBBBBBD........WWwWW',
    'WWwwWW........DBBBBBBBBD......WWwwWW',
    '.WWwwWW......DBBBbBBbBBBD....WWwwWW.',
    '.WWwwwWW....DBBBBBBBBBBBBD..WWwwwWW.',
    '..WWwwwWW...DBBEEBBBEEBBBD.WWwwwWW..',
    '..WWwwwwWW..DBBEEBBBEEBBBDWWwwwwWW..',
    '...WWwwwwW..DBBBBBBBBBBBBDWwwwwWW...',
    '....WWwwwW...DBBbBBBBbBBBDWwwwWW....',
    '.....WWwwW....DBBBBBBBBD.WWwwWW.....',
    '......WWwW.....DBBTTBBD..WWwWW......',
    '.......WWW......DBBBBD....WWW.......',
    '.................DBBD...............',
    '..................DD................',
  ],
};
const BAT_B = {
  palette: BAT_A.palette,
  rows: [
    '................DD..DD..............',
    '...............DBBBBBBD.............',
    '..............DBBBBBBBBD............',
    '.............DBBBbBBbBBBD...........',
    'WW..........DBBBBBBBBBBBBD........WW',
    'WWW........DBBEEBBBEEBBBD.......WWW',
    'WWwWW......DBBEEBBBEEBBBD.....WWwWW',
    '.WWwwWW....DBBBBBBBBBBBBD....WWwwWW.',
    '.WWwwwWW....DBBbBBBBbBBBD...WWwwwWW.',
    '..WWwwwWW....DBBBBBBBBD....WWwwwWW..',
    '...WWwwwWW....DBBTTBBD....WWwwwWW...',
    '....WWwwWW.....DBBBBD....WWwwWW.....',
    '.....WWwWW......DBBD....WWwWW.......',
    '......WWW........DD......WWW........',
  ],
};

// Ash Hound: side profile facing left, cinder cracks, flame tail.
const HOUND = {
  palette: {
    D: '#4a351f', B: '#8a6a42', b: '#a37c4e', L: '#6e5133', E: '#ffb347',
    N: '#241a12', T: '#f2e7d5', F: '#e86a2c', f: '#ffb347', C: '#ff9a3c',
  },
  rows: [
    '..................................Ff....',
    '.................................FFff...',
    '....DD..........................FFfF....',
    '...DBBD.........................Ff......',
    '..DBBBBD..........bbbbbbbb.....DD.......',
    '.DBBBBBBD......bbBBBBBBBBBBbb.DBBD......',
    'DBBBBBBBBb....bBBBBBBBBBBBBBBbBBBD......',
    'BBBBBBBBBBbbbbBBBBBCBBBCBBBCBBBBBD......',
    'NBBBBBBBBBBBBBBBBBBCBBBCBBBCBBBBB.......',
    '.BBBBBBBBBBBBBBBBBBBBBBBBBBBBBB.........',
    '..TBBBBBBBBBBBBBBBBBBBBBBBBBBB..........',
    '...BBBBBBBBBBBBBBBBBBBBBBBBBB...........',
    '....LLL....LLL......LLL....LLL..........',
    '....LLL....LLL......LLL....LLL..........',
    '....LLL....LLL......LLL....LLL..........',
    '...DLLLD..DLLLD....DLLLD..DLLLD.........',
  ],
};

// Rust Brute: slab torso, long arms, glowing chest cracks.
const BRUTE = {
  palette: {
    D: '#5d3a22', B: '#a05a3c', b: '#b06a44', A: '#7d4526', a: '#93552f',
    H: '#8a4f30', E: '#ffcf8a', C: '#ffaa50', M: '#3a2415',
  },
  rows: [
    '...........DDDDDDDD...........',
    '..........DHHHHHHHHd..........',
    '..........HHHEHHHEHH..........',
    '..........HHHHHHHHHH..........',
    '...........MMMMMMMM...........',
    '....AA....DBBBBBBBBD....AA....',
    '...AAAA..DBbbbbbbbbBD..AAAA...',
    '..AAAAAA.DBbbCbbbbbbBD.AAAAAA..',
    '..AAAAA.DBbbbCbbbbbbBD.AAAAA..',
    '.AAAAAA.DBbbbbCbbCbbBD.AAAAAA.',
    '.AAAAA..DBbbbbbCCbbbBD..AAAAA.',
    '.AAAA...DBbbbbbbbbbbBD...AAAA.',
    'AAAA....DBbbCbbbbCbbBD....AAAA',
    'aaaa....DBbbbCbbCbbbBD....aaaa',
    'aaaaa...DBbbbbCCbbbbBD...aaaaa',
    '.aaaa...DBbbbbbbbbbbBD...aaaa.',
    '........DBBBBBBBBBBBBD........',
    '........DBBBBBBBBBBBBD........',
    '.........BBBBBBBBBBBB.........',
    '.........BBB......BBB.........',
    '........DDDD......DDDD........',
  ],
};

// Grave Knight: cape, plate, shield with ember crest, raised sword, plume.
const KNIGHT = {
  palette: {
    P: '#b03a3a', H: '#a89f8f', h: '#8a8274', V: '#241c18', E: '#ffb347',
    A: '#9d968a', a: '#b8b0a0', D: '#6e675c', C: '#4a2430', F: '#e86a2c',
    S: '#d8d2c4', G: '#e8c85a', d: '#463e34',
  },
  rows: [
    '................PPPP........S.',
    '...............PPPPPP......SS.',
    '..............HHHHHH......SS..',
    '.............HHHHHHHH....SS...',
    '.............HVVVVVVH...SS....',
    '.............HVEEVEEH..GS.....',
    '.............HHHHHHHH.GG......',
    '....DDDD....CCAAAAAACC.........',
    '...DhhhDD..CAAaaaaaaAAC.......',
    '..DhhhhhD.CAaaAAAAAAaaAC......',
    '..DhhFhhD.CAaAAAAAAAAaAC......',
    '..DhFFFhD.CAAAAAAAAAAAAAC.....',
    '..DhhFhhD.CAAAAddddAAAAC......',
    '..DhhhhhD.CAAAAFFFFAAAAC......',
    '...DhhhD..CAAAAFFFFAAAAC......',
    '....DDD...CAAAAAAAAAAAAC......',
    '..........CAAAAAAAAAAAAC......',
    '..........CAAaaaaaaAAAC.......',
    '..........CAAAAAAAAAAAAC.......',
    '..........CAAAAAAAAAAAAC.......',
    '.........CCAAAAAAAAAAACC......',
    '.........CCCCCCCCCCCCCC.......',
  ],
};

// The Ashen King: robe, ash beard, crown, burning scepter orb.
const KING = {
  palette: {
    G: '#e8c85a', g: '#c29a1e', F: '#c9a582', B: '#d8d2c8', E: '#ff9a3c',
    R: '#6e3a1e', r: '#8a4a24', D: '#3a1f16', O: '#ffb347', o: '#ffe2ae',
    W: '#8a6a30', J: '#e5484d',
  },
  rows: [
    '..........G..GG..G..........OooO..',
    '..........GG.GG.GG.........OooooO.',
    '..........GGGGGGGG.........OooOoO.',
    '..........gGGJJGGg..........OOO...',
    '..........FFFFFFFFFF.........W....',
    '.........FFFFFFFFFFF........W.....',
    '.........FFEEFFFEEFF.......W......',
    '.........FBBBBBBBBBF......W.......',
    '..........BBBBBBBBB......W........',
    '...........BBBBBBB......W.........',
    '....DD....RRRRRRRRR....W..........',
    '...DDDD..RRrrrrrrrRR..W...........',
    '..DDDDD.RRrrGGGGGrrRRW............',
    '..DDDD.RRrrrGGGrrrRR...............',
    '..DDD..RRrrrrOrrrrRR...............',
    '..DD...RRrrrOOOrrrRR...............',
    '..DD...RRrrrrOrrrrRR...............',
    '.DDD...RRrrrrrrrrrRR...............',
    '.DDD...RRrrrrrrrrrRR...............',
    'DDDD...RRrrrrrrrrrRR...............',
    'DDDD...RRRRRRRRRRRRR...............',
    'DDDDD..RRRRRRRRRRRRR...............',
    '.DDDD..DDDDDDDDDDDDD...............',
  ],
};

// Cinder Imp: small, quick, all grin and horns.
const IMP = {
  palette: { D: '#571f08', B: '#c24e14', b: '#e86a2c', E: '#ffe2ae', T: '#f2e7d5', H: '#8a3413' },
  rows: [
    '.HH..........HH.',
    '.HHH........HHH.',
    '..HH.BBBBBB.HH..',
    '....BBBBBBBB....',
    '...BBbBBBBbBB...',
    '...BBEEBBEEBB...',
    '...BBBBBBBBBB...',
    '....BTTTTTTB....',
    '.....BBBBBB.....',
    '..D..BBBBBB..D..',
    '.DDD.BBBBBB.DDD.',
    '.D...BbBBbB...D.',
    '.....BBBBBB.....',
    '....BBB..BBB....',
    '....BB....BB....',
    '...DDD....DDD...',
  ],
};

// Ash Wraith: a tattered shroud with two burning eyes (two tail frames).
const WRAITH_A = {
  palette: { D: '#2c2438', B: '#574a73', b: '#7a6a9a', E: '#8fe3d8', F: '#170f24' },
  rows: [
    '.......DDDDDD.......',
    '.....DDBBBBBBDD.....',
    '....DBBBBBBBBBBD....',
    '...DBBbBBBBBBbBBD...',
    '...DBBFFFFFFFFBBD...',
    '...DBFEEFFFFEEFBD...',
    '...DBBFFFFFFFFBBD...',
    '....DBBBBBBBBBBD....',
    '...DBBbBBBBBBbBBD...',
    '..DBBBBBBBBBBBBBBD..',
    '..DBBbBBBBBBBBbBBD..',
    '.DBBBBBBBBBBBBBBBBD.',
    '.DBBbBBBBBBBBBBbBBD.',
    '.DBBBBBBBBBBBBBBBBD.',
    '..DBBB.DBBB.DBBBD...',
    '..DBB...DBB..DBBD...',
    '...D.....D....D.....',
  ],
};
const WRAITH_B = {
  palette: WRAITH_A.palette,
  rows: [
    '.......DDDDDD.......',
    '.....DDBBBBBBDD.....',
    '....DBBBBBBBBBBD....',
    '...DBBbBBBBBBbBBD...',
    '...DBBFFFFFFFFBBD...',
    '...DBFEEFFFFEEFBD...',
    '...DBBFFFFFFFFBBD...',
    '....DBBBBBBBBBBD....',
    '...DBBbBBBBBBbBBD...',
    '..DBBBBBBBBBBBBBBD..',
    '..DBBbBBBBBBBBbBBD..',
    '.DBBBBBBBBBBBBBBBBD.',
    '.DBBbBBBBBBBBBBbBBD.',
    '.DBBBBBBBBBBBBBBBBD.',
    '...DBBD.DBBD.DBBD...',
    '....DB...DB...DB....',
    '.....D....D....D....',
  ],
};

// Slag Golem: a walking slag heap, molten cracks, shield-plate arms.
const GOLEM = {
  palette: {
    D: '#2e2620', B: '#57463a', b: '#6e5a48', P: '#463a30', C: '#ff9a3c',
    c: '#ffb347', E: '#ffe2ae', M: '#171310',
  },
  rows: [
    '..........DDDDDDDD..........',
    '.........DBBBBBBBBD.........',
    '.........BBEEBBEEBB.........',
    '.........BBBBBBBBBB.........',
    '..........MMMMMMMM..........',
    '..PPPP...DBBBBBBBBD...PPPP..',
    '.PPPPPP.DBBbBBBBbBBD.PPPPPP.',
    '.PPPPPPDBBbBCBBbCBBBPPPPPP..',
    '.PPcPPPDBBBCBBBCBBBPPPPcPP..',
    '.PPPPPPDBBBBCBBCBBBPPPPPP...',
    '..PPPP.DBbBBBCBBBBBD.PPPP...',
    '..PPPP.DBBBBBCBBBBBD.PPPP...',
    '.......DBBBCBBBBBBBD........',
    '.......DBBBBCBCBBBD.........',
    '.......DBBBBBBBBBBD.........',
    '........BBBBBBBBBB..........',
    '........BBB....BBB..........',
    '.......DDDD....DDDD.........',
  ],
};

// Pyre Witch: tall hat, ember robe, summoning staff.
const WITCH = {
  palette: {
    H: '#241735', h: '#463064', F: '#c9a582', E: '#ffb347', R: '#6e2430',
    r: '#8a3040', D: '#3a1420', G: '#e8c85a', W: '#6b543a', O: '#8fe3d8',
  },
  rows: [
    '..............HH............',
    '.............HHHH...........',
    '............HHHHHH......O...',
    '...........HHHHHHHH....OOO..',
    '..........HHHHHHHHHH....W...',
    '.....HHHHHHHHHHHHHHHHHH.W...',
    '..........FFFFFFFF......W...',
    '.........FFFFFFFFFF.....W...',
    '.........FFEEFFFEEF....W....',
    '.........FFFFFFFFFF....W....',
    '..........FFFFFFFF....W.....',
    '....DD...RRRRRRRRRR..W......',
    '...DDDD.RRrrrrrrrrRRW.......',
    '..DDDDD.RRrGGGGGGrRR........',
    '..DDDD.RRrrrrrrrrrrRR.......',
    '..DDD..RRrrrrrrrrrrRR.......',
    '..DD...RRrrrrrrrrrrRR.......',
    '.DDD...RRrrrrrrrrrrRR.......',
    '.DDD...RRrrrrrrrrrrRR.......',
    'DDDD...RRrrrrrrrrrrRR.......',
    'DDDD...RRRRRRRRRRRRRR.......',
    '.DDDD..DDDDDDDDDDDDDD.......',
  ],
};

// Ember sprite: a small floating mote of living element, two flicker
// frames. One shape, three palettes — orange Burn, blue Wet, yellow
// Shock — so the aura it was born carrying reads at a glance.
const SPRITE_A_ROWS = [
  '.......DD.......',
  '......DBBD......',
  '.....DBbbBD.....',
  '.....DBbbBD.....',
  '....DBbbbbBD....',
  '....DBbWWbBD....',
  '...DBbWWWWbBD...',
  '...DBbWEEWbBD...',
  '...DBbWWWWbBD...',
  '....DBbbbbBD....',
  '....DBbbbbBD....',
  '.....DBbbBD.....',
  '.....DBbbBD.....',
  '......DBBD......',
  '......DbbD......',
  '.....D.DD.D.....',
  '....D....D......',
];
const SPRITE_B_ROWS = [
  '........DD......',
  '.......DBBD.....',
  '......DBbbBD....',
  '.....DBbbBD.....',
  '....DBbbbbBD....',
  '....DBbWWbBD....',
  '...DBbWWWWbBD...',
  '...DBbWEEWbBD...',
  '...DBbWWWWbBD...',
  '....DBbbbbBD....',
  '....DBbbbbBD....',
  '.....DBbbBD.....',
  '......DBbBD.....',
  '......DBBD......',
  '.....DbbD.......',
  '....DD.D.D......',
  '......D...D.....',
];
function emberSprite(palette) {
  return [{ palette, rows: SPRITE_A_ROWS }, { palette, rows: SPRITE_B_ROWS }];
}
const SPRITE_BURN = emberSprite(
  { D: '#571f08', B: '#e86a2c', b: '#ffb347', W: '#ffe2ae', E: '#571f08' });
const SPRITE_WET = emberSprite(
  { D: '#1d4257', B: '#3d8ab0', b: '#7fc4e0', W: '#d8f4ff', E: '#1d4257' });
const SPRITE_SHOCK = emberSprite(
  { D: '#3d2a5c', B: '#9a6ac9', b: '#e8c85a', W: '#fff3c4', E: '#3d2a5c' });

export const SPRITES = {
  keeper: [KEEPER],
  ember_bat: [BAT_A, BAT_B],
  ash_hound: [HOUND],
  rust_brute: [BRUTE],
  grave_knight: [KNIGHT],
  ashen_king: [KING],
  cinder_imp: [IMP],
  ash_wraith: [WRAITH_A, WRAITH_B],
  slag_golem: [GOLEM],
  pyre_witch: [WITCH],
  ember_sprite: SPRITE_BURN,
  ember_sprite_burn: SPRITE_BURN,
  ember_sprite_wet: SPRITE_WET,
  ember_sprite_shock: SPRITE_SHOCK,
};

/** The distinct colours a sprite uses (for death-dissolve particles). */
export function spriteColors(id) {
  const def = SPRITES[id] && SPRITES[id][0];
  return def ? Object.values(def.palette) : ['#8a6a42'];
}

const baked = new Map();

function bake(def, flash) {
  const h = def.rows.length;
  const w = Math.max(...def.rows.map((r) => r.length));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  for (let y = 0; y < h; y += 1) {
    const row = def.rows[y];
    for (let x = 0; x < row.length; x += 1) {
      const ch = row[x];
      if (ch === '.') continue;
      ctx.fillStyle = flash ? '#ffffff' : (def.palette[ch] || '#f0f');
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return canvas;
}

/**
 * The baked canvas for a sprite frame (flash = white silhouette twin).
 * Returns null outside a browser so logic tests never need a DOM.
 */
export function spriteCanvas(id, frame = 0, flash = false) {
  if (typeof document === 'undefined') return null;
  const defs = SPRITES[id];
  if (!defs) return null;
  const key = `${id}:${frame % defs.length}:${flash ? 1 : 0}`;
  if (!baked.has(key)) baked.set(key, bake(defs[frame % defs.length], flash));
  return baked.get(key);
}

/** Pixel size of a sprite frame. */
export function spriteSize(id, frame = 0) {
  const defs = SPRITES[id];
  if (!defs) return { w: 24, h: 24 };
  const def = defs[frame % defs.length];
  return { w: Math.max(...def.rows.map((r) => r.length)), h: def.rows.length };
}

// Small 14x14 pixel icons for card art windows, one per motif.
const ICONS = {
  flame: {
    palette: { F: '#e86a2c', f: '#ffb347', Y: '#ffe2ae', D: '#8a3413' },
    rows: [
      '......FF......',
      '.....FFF......',
      '.....FFfF.....',
      '....FFffFF....',
      '....FffYYF....',
      '...FFfYYYFF...',
      '...FfYYYYfF...',
      '..FFfYYYYfFF..',
      '..FfYYYYYYfF..',
      '..FfYYffYYfF..',
      '..DFfFFFFfFD..',
      '...DDFFFFDD...',
      '....DDDDDD....',
      '..............',
    ],
  },
  sword: {
    palette: { S: '#d8d2c4', s: '#9a9484', G: '#e8c85a', H: '#6b543a' },
    rows: [
      '...........SS.',
      '..........SSS.',
      '.........SSs..',
      '........SSs...',
      '.......SSs....',
      '......SSs.....',
      '.....SSs......',
      '....SSs.......',
      '...GSS........',
      '..GGG.........',
      '.H.GG.........',
      'HH............',
      '..............',
      '..............',
    ],
  },
  shield: {
    palette: { B: '#7d7260', b: '#9a8f7d', F: '#e86a2c', D: '#463e34' },
    rows: [
      '..BBBBBBBBBB..',
      '.DBbbbbbbbbBD.',
      '.DBbbFFFFbbBD.',
      '.DBbFFFFFFbBD.',
      '.DBbFFffFFbBD.',
      '.DBbbFFFFbbBD.',
      '..DBbbFFbbBD..',
      '..DBbbbbbbBD..',
      '...DBbbbbBD...',
      '....DBbbBD....',
      '.....DBBD.....',
      '......DD......',
      '..............',
      '..............',
    ],
  },
  wind: {
    palette: { G: '#4fb3a9', g: '#8fe3d8', D: '#1f5f58' },
    rows: [
      '..............',
      '...GGGGGGgg...',
      '.GGGGGGGGGGg..',
      '..........GG..',
      '..............',
      '..GGGGGGGGGGg.',
      '.GGGGGGGGGGGG.',
      '..........GG..',
      '..............',
      '....GGGGGgg...',
      '..GGGGGGGGg...',
      '........GG....',
      '..............',
      '..............',
    ],
  },
  stone: {
    palette: { B: '#7d7260', b: '#9a8f7d', D: '#463e34', C: '#ffb347' },
    rows: [
      '..............',
      '....BBBBBB....',
      '..BBbbbbbbBB..',
      '.BbbbbbbbbbbB.',
      '.BbbCbbbbCbbB.',
      'BbbbbbbbbbbbbB',
      'BbbbbbCCbbbbbB',
      'BbbbbbbbbbbbbB',
      '.BbbbbbbbbbbB.',
      '.DBbbbbbbbbBD.',
      '..DDBBBBBBDD..',
      '..............',
      '..............',
      '..............',
    ],
  },
  heart: {
    palette: { R: '#e5484d', r: '#ff8a7a', D: '#6e1d1d' },
    rows: [
      '..RRR....RRR..',
      '.RrrrR..RrrrR.',
      '.RrrrrRRrrrrR.',
      '.RrrrrrrrrrrR.',
      '..RrrrrrrrrR..',
      '..DRrrrrrrRD..',
      '...DRrrrrRD...',
      '....DRrrRD....',
      '.....DRRD.....',
      '......DD......',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
  },
  star: {
    palette: { G: '#e8c85a', g: '#ffe9a8', D: '#8a6a10' },
    rows: [
      '......GG......',
      '......GG......',
      '.....GggG.....',
      '.....GggG.....',
      '.GGGGGggGGGGG.',
      '..GGGGggGGGG..',
      '...GGGggGGG...',
      '....GGggGG....',
      '...GGG..GGG...',
      '..GGG....GGG..',
      '..GG......GG..',
      '..............',
      '..............',
      '..............',
    ],
  },
  thorn: {
    palette: { G: '#4a9e4f', g: '#7fc97f', D: '#2e6e35', T: '#d8cbb2' },
    rows: [
      '......TT......',
      '.....TGGT.....',
      '....TGGGGT....',
      '...TGGggGGT...',
      '..TGGggggGGT..',
      '.TGGggGGggGGT.',
      '.GGggGGGGggGG.',
      '.GGGGGGGGGGGG.',
      '..DGGGGGGGGD..',
      '...DDGGGGDD...',
      '.....DDDD.....',
      '..............',
      '..............',
      '..............',
    ],
  },
  drop: {
    palette: { B: '#3d8ab0', b: '#7fc4e0', W: '#d8f4ff', D: '#1d4257' },
    rows: [
      '......BB......',
      '......BB......',
      '.....BBBB.....',
      '.....BbbB.....',
      '....BBbbBB....',
      '....BbbBBB....',
      '...BBbBBBBB...',
      '...BbBBBBBB...',
      '...BBBBBBBB...',
      '...DBBBBBBD...',
      '....DDDDDD....',
      '..............',
      '..............',
      '..............',
    ],
  },
  bolt: {
    palette: { Y: '#e8c85a', y: '#ffe9a8', P: '#9a6ac9', D: '#3d2a5c' },
    rows: [
      '.......YYYY...',
      '......YYYY....',
      '.....YYYY.....',
      '....YYYY......',
      '...YYYYYYY....',
      '..YYYYYYYY....',
      '.....YYYY.....',
      '....YYYY......',
      '...YYYY.......',
      '..YYY.........',
      '.YY...........',
      'YY............',
      '..............',
      '..............',
    ],
  },
  // Maelstrom: a whirlpool — broken rings spiralling into a bright eye.
  wave: {
    palette: { B: '#3d8ab0', b: '#7fc4e0', W: '#d8f4ff', D: '#1d4257' },
    rows: [
      '..............',
      '....bbbbbb....',
      '..bbBBBBBBbb..',
      '.bBB......BBb.',
      '.bB..bbbb..Bb.',
      '..B.bBWWBb.B..',
      '..B.bWWWWb.B..',
      '..B.bBWWBb.B..',
      '.bB..bbbb..Bb.',
      '.bBB......BBb.',
      '..bbBBBBBBbb..',
      '....bbbbbb....',
      '..............',
      '..............',
    ],
  },
  // Avalanche: a snow-and-rock slide pouring down a diagonal slope.
  rockfall: {
    palette: { B: '#7d7260', b: '#9a8f7d', W: '#e8e2d4', D: '#463e34' },
    rows: [
      '..........WWWW',
      '........WWWWWW',
      '......WWbbWWWW',
      '....WWbbbbWW..',
      '..WWbbBBBB....',
      '.WbbBBBBBB..b.',
      'bbBBBBBBBB....',
      'BBBBBBBBBB.b..',
      '.DDBBBBBBDD...',
      '..DDDDDDDD....',
      '..............',
      '..............',
      '..............',
      '..............',
    ],
  },
  // Tempest: a storm cloud with the bolt dropping out of it.
  storm: {
    palette: { P: '#9a6ac9', p: '#c9a8e8', Y: '#e8c85a', D: '#3d2a5c' },
    rows: [
      '..............',
      '....PPPPPP....',
      '..PPppppppPP..',
      '.PppppppppppP.',
      '.PPPPPPPPPPPP.',
      '..DDPPPPPPDD..',
      '.....YYYY.....',
      '....YYYY......',
      '...YYYYYYY....',
      '..YYYYYYYY....',
      '.....YYYY.....',
      '....YYYY......',
      '...YYY........',
      '..YY..........',
    ],
  },
};

export function iconCanvas(name) {
  if (typeof document === 'undefined') return null;
  const key = `icon:${name}`;
  if (!baked.has(key)) {
    const def = ICONS[name] || ICONS.flame;
    baked.set(key, bake(def, false));
  }
  return baked.get(key);
}
