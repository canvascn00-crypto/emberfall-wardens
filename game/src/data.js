// Emberfall Wardens — game data: classes, skills, terrain and the three campaign maps.
// Everything is original: the Wardens of the last sky-island hold the Ember Gate
// against the Ash Horde that burned the lowlands below.

export const TILE_W = 62;
export const TILE_H = 31;
export const VIEW_W = 1280;
export const VIEW_H = 720;

// Terrain table. `cost` is movement points to enter (99 = impassable).
// `def` subtracts from physical damage, `avo` lowers enemy hit chance,
// `heal` restores HP at the start of the owner's phase, `elev` is visual height.
export const TERRAIN = {
  '.': { name: 'Meadow',    cost: 1, def: 0, avo: 0,  heal: 0,  elev: 0 },
  'r': { name: 'Old Road',  cost: 1, def: 0, avo: 0,  heal: 0,  elev: 0 },
  'F': { name: 'Pinewood',  cost: 2, def: 2, avo: 15, heal: 0,  elev: 0 },
  'H': { name: 'High Hill', cost: 2, def: 1, avo: 10, heal: 0,  elev: 14, rangeBonus: 1 },
  'M': { name: 'Crag',      cost: 99, def: 0, avo: 0, heal: 0,  elev: 30 },
  'W': { name: 'River',     cost: 99, def: 0, avo: 0, heal: 0,  elev: -7 },
  'B': { name: 'Bridge',    cost: 1, def: 0, avo: 0,  heal: 0,  elev: 2 },
  'V': { name: 'Village',   cost: 1, def: 1, avo: 5,  heal: 6,  elev: 0 },
  'T': { name: 'Watchtower',cost: 2, def: 3, avo: 15, heal: 4,  elev: 18, rangeBonus: 1 },
  'L': { name: 'Emberflow', cost: 2, def: 0, avo: 0,  heal: 0,  elev: -4, burn: 4 },
  'C': { name: 'Gate Wall', cost: 99, def: 0, avo: 0, heal: 0,  elev: 26 },
  'G': { name: 'Ember Gate',cost: 1, def: 2, avo: 10, heal: 0,  elev: 6 },
  'S': { name: 'Ashfield',  cost: 1, def: 0, avo: 0,  heal: 0,  elev: 0 },
  'K': { name: 'Sky Dock',  cost: 1, def: 1, avo: 5,  heal: 0,  elev: 4 },
};

// Skills. kind: damage | aoe | heal | buff | debuff | dash.
// Every hero and several enemies carry one signature skill with mana + cooldown.
export const SKILLS = {
  shieldwall: { name: 'Shield Wall', icon: '◆', mp: 4, cd: 3, kind: 'buff',   range: [0, 0],
    desc: 'Raise a bulwark: +6 DEF and taunt nearby foes for 2 rounds.' },
  piercing:   { name: 'Piercing Shot', icon: '➹', mp: 4, cd: 2, kind: 'damage', range: [2, 4], power: 6, pierce: true,
    desc: 'A sky-iron arrow that ignores terrain and half of DEF.' },
  embernova:  { name: 'Ember Nova', icon: '✹', mp: 7, cd: 3, kind: 'aoe',    range: [1, 3], power: 9, radius: 1,
    desc: 'Detonate a star of embers: magic damage to a 3×3 area.' },
  mend:       { name: 'Mend', icon: '✚', mp: 4, cd: 0, kind: 'heal',   range: [0, 2], power: 16,
    desc: 'Restore 16 + MAG HP to an ally (or self).' },
  radiance:   { name: 'Radiance', icon: '☀', mp: 8, cd: 4, kind: 'aoeheal', range: [0, 0], power: 12, radius: 2,
    desc: 'Heal all allies within 2 tiles and cleanse poison.' },
  charge:     { name: 'Lance Charge', icon: '♞', mp: 5, cd: 3, kind: 'damage', range: [1, 1], power: 8, knockback: true,
    desc: 'A thundering charge: heavy damage and knockback 1 tile.' },
  venom:      { name: 'Venom Edge', icon: '☠', mp: 4, cd: 2, kind: 'damage', range: [1, 1], power: 3, poison: 3,
    desc: 'Strike and poison: 4 damage per round for 3 rounds.' },
  shadowstep: { name: 'Shadowstep', icon: '☾', mp: 5, cd: 3, kind: 'dash',   range: [1, 4],
    desc: 'Blink to any open tile within 4, then act again.' },
  cinderblast:{ name: 'Cinder Blast', icon: '♨', mp: 6, cd: 3, kind: 'aoe',    range: [1, 3], power: 8, radius: 1,
    desc: 'Hurl burning cinders over a 3×3 area.' },
  devour:     { name: 'Devour Flame', icon: '♜', mp: 8, cd: 4, kind: 'aoe',  range: [1, 4], power: 12, radius: 1, lifesteal: true,
    desc: 'The Ashlord feasts: area damage that heals him.' },
  rend:       { name: 'Rending Claws', icon: '⚔', mp: 4, cd: 2, kind: 'damage', range: [1, 1], power: 5, bleed: true,
    desc: 'Tear open a wound: bonus damage, target bleeds.' },
};

// Unit classes. weapon: sword | lance | bow | tome | staff | dagger | claw | axe
export const CLASSES = {
  knight:   { title: 'Ember Knight', weapon: 'sword',  move: 5, range: [1, 1], hp: 38, mp: 10, atk: 14, def: 10,  mag: 3,  res: 5, spd: 7,  skill: 'shieldwall',
    palette: { main: '#2e6f8e', trim: '#e8b34b', cloth: '#17384a', skin: '#e8b98d', hair: '#4a2f1d' } },
  archer:   { title: 'Sky Archer',   weapon: 'bow',    move: 6, range: [2, 3], hp: 28, mp: 10, atk: 13, def: 6,  mag: 4,  res: 7, spd: 11, skill: 'piercing',
    palette: { main: '#3f7d4e', trim: '#d9c26a', cloth: '#24402c', skin: '#f0c49b', hair: '#7a4a21' } },
  mage:     { title: 'Ember Mage',   weapon: 'tome',   move: 5, range: [1, 2], hp: 26, mp: 16, atk: 6,  def: 5,  mag: 15, res: 9, spd: 8,  skill: 'embernova', magic: true },
  cleric:   { title: 'Dawn Cleric',  weapon: 'staff',  move: 5, range: [1, 2], hp: 28, mp: 16, atk: 5,  def: 6,  mag: 13, res: 10, spd: 9, skill: 'mend', magic: true, healer: true },
  cavalier: { title: 'Wind Cavalier',weapon: 'lance',  move: 8, range: [1, 1], hp: 35, mp: 10, atk: 13, def: 8,  mag: 3,  res: 5, spd: 10, skill: 'charge', mounted: true },
  rogue:    { title: 'Mist Rogue',   weapon: 'dagger', move: 7, range: [1, 1], hp: 29, mp: 12, atk: 12, def: 6,  mag: 5,  res: 7, spd: 14, skill: 'venom' },
  thrall:   { title: 'Ash Thrall',   weapon: 'axe',    move: 5, range: [1, 1], hp: 22, mp: 6,  atk: 9, def: 4,  mag: 2,  res: 3, spd: 6,
    palette: { main: '#6e3b2e', trim: '#c96a3b', cloth: '#3a241e', skin: '#b98a6b', hair: '#2b1c16' } },
  cinderbow:{ title: 'Cinder Archer',weapon: 'bow',    move: 5, range: [2, 3], hp: 20, mp: 8,  atk: 9, def: 3,  mag: 4,  res: 4, spd: 9,
    palette: { main: '#7a4630', trim: '#e08a4b', cloth: '#40271b', skin: '#c79a77', hair: '#331f16' } },
  hexer:    { title: 'Ash Hexer',    weapon: 'tome',   move: 5, range: [1, 2], hp: 20, mp: 14, atk: 5,  def: 3,  mag: 11, res: 8, spd: 8,  skill: 'cinderblast', magic: true,
    palette: { main: '#5d3550', trim: '#d96a8a', cloth: '#2e1a28', skin: '#cfa28a', hair: '#1f1420' } },
  brute:    { title: 'Cinder Brute', weapon: 'axe',    move: 4, range: [1, 1], hp: 38, mp: 6,  atk: 13, def: 6,  mag: 2,  res: 3, spd: 4,  skill: 'rend', big: true,
    palette: { main: '#7d3a26', trim: '#e8a34b', cloth: '#40200f', skin: '#a97a58', hair: '#241207' } },
  wraith:   { title: 'Smoke Wraith', weapon: 'dagger', move: 7, range: [1, 1], hp: 22, mp: 10, atk: 10, def: 3,  mag: 6,  res: 8, spd: 15, skill: 'venom', flying: true,
    palette: { main: '#4a4a63', trim: '#9adbe8', cloth: '#26263a', skin: '#c9d4dd', hair: '#10101c' } },
  ashlord:  { title: 'Varghul, the Ashlord', weapon: 'sword', move: 6, range: [1, 2], hp: 80, mp: 20, atk: 15, def: 9, mag: 12, res: 9, spd: 9, skill: 'devour', boss: true, big: true,
    palette: { main: '#3a2a33', trim: '#ff7a3b', cloth: '#1c1218', skin: '#c98a6b', hair: '#120a0e' } },
};
CLASSES.mage.palette    = { main: '#8e3b63', trim: '#ffb34b', cloth: '#4a1f36', skin: '#f2c9a4', hair: '#8e2f2f' };
CLASSES.cleric.palette  = { main: '#e6ddc8', trim: '#e8b34b', cloth: '#8a7a52', skin: '#eec39c', hair: '#d9c26a' };
CLASSES.cavalier.palette= { main: '#31517d', trim: '#c9d4dd', cloth: '#1c2f4a', skin: '#d9a878', hair: '#2b1c10' };
CLASSES.rogue.palette   = { main: '#3d4a5c', trim: '#7adbe8', cloth: '#202a36', skin: '#e0b48c', hair: '#18222e' };

// The six Wardens who carry through the campaign (levels/XP persist between maps).
export const HEROES = [
  { cls: 'knight',   name: 'Ser Kael' },
  { cls: 'archer',   name: 'Lyra' },
  { cls: 'mage',     name: 'Mira' },
  { cls: 'cleric',   name: 'Sister Wren' },
  { cls: 'cavalier', name: 'Dario' },
  { cls: 'rogue',    name: 'Fen' },
];

// Three linked battles. rows: terrain chars; heroes/enemies: [classOrHeroIndex, x, y].
export const MAPS = [
  {
    name: 'I · The Burning Ford',
    objective: 'Rout the Ash Horde at the ford',
    intro: 'Ash raiders crossed the river at dawn and torched the mill. Drive them back across the bridge — hold the village, use the pinewood, and keep Sister Wren behind the line.',
    par: 7,
    rows: [
      '..FF....WW..FF',
      '.F....H.WW....',
      '....T...WW.F..',
      '..F.....BB....',
      '.V....F.BB..F.',
      '....r...WW....',
      '..F.r.H.WW..V.',
      '....r...WW.F..',
      '.FF.r...WW....',
      '....r...WW..F.',
      '..F.....WW....',
    ],
    heroes: [[0, 3, 5], [1, 2, 4], [2, 2, 6], [3, 1, 5], [4, 4, 7], [5, 4, 3]],
    enemies: [
      ['thrall', 10, 3], ['thrall', 11, 5], ['thrall', 10, 7], ['cinderbow', 12, 4],
      ['cinderbow', 12, 8], ['hexer', 11, 2], ['thrall', 9, 4], ['brute', 11, 6],
      ['wraith', 10, 9], ['thrall', 12, 6],
    ],
  },
  {
    name: 'II · Emberflow Crossing',
    objective: 'Cross the emberflow and break the horde',
    intro: 'The lowland burns below the island rim. Lava channels cut the ashfield — they wound anyone who ends a turn in them. The watchtowers extend an archer\'s reach; the horde knows it too.',
    par: 9,
    rows: [
      'SS..FF..LL..SS',
      'S....H.LL..T.S',
      '..F....LL.....',
      '.V..F..BB..F..',
      '....H..LL..H..',
      '..F....LL.....',
      '....r..BB..V..',
      '.T..r..LL..F..',
      '....r..LL.....',
      '..F.r..LL..F..',
      'SS..r..LL..SS.',
    ],
    heroes: [[0, 3, 5], [1, 2, 4], [2, 2, 6], [3, 1, 5], [4, 4, 8], [5, 4, 2]],
    enemies: [
      ['thrall', 10, 3], ['thrall', 11, 6], ['cinderbow', 12, 2], ['cinderbow', 12, 8],
      ['hexer', 11, 4], ['hexer', 10, 8], ['brute', 11, 5], ['wraith', 9, 2],
      ['wraith', 9, 9], ['thrall', 12, 5], ['thrall', 10, 1], ['brute', 12, 9],
    ],
  },
  {
    name: 'III · The Ember Gate',
    objective: 'Slay Varghul, the Ashlord',
    intro: 'Varghul himself has come for the Ember Gate, the last door between the horde and the sky. His Devour Flame feeds on clustered Wardens — spread out, strike, and end the Ash Age.',
    par: 10,
    rows: [
      'CCCCCGGCCCCC..',
      '....F....F....',
      '..H....T....H.',
      '....F.....F...',
      '.V....SS....V.',
      '....F.SS..F...',
      '..F...SS......',
      '....H.SS..H...',
      '.T....SS....T.',
      '....F.SS..F...',
      '..F...KK......',
    ],
    heroes: [[0, 6, 8], [1, 4, 9], [2, 8, 9], [3, 6, 10], [4, 3, 8], [5, 9, 8]],
    enemies: [
      ['ashlord', 6, 2], ['brute', 4, 2], ['brute', 8, 2], ['hexer', 3, 3],
      ['hexer', 9, 3], ['cinderbow', 2, 4], ['cinderbow', 11, 4], ['thrall', 5, 4],
      ['thrall', 7, 4], ['wraith', 1, 6], ['wraith', 12, 6], ['thrall', 6, 5],
    ],
  },
];

// Between-battle boons: pick one of three after each victory.
export const BOONS = [
  { id: 'vigor',   icon: '♥', name: 'Ember Vigor',    desc: 'All Wardens +6 max HP and fully heal.' },
  { id: 'edge',    icon: '⚔', name: 'Sky-Iron Edge',  desc: 'All Wardens +2 ATK and +2 MAG.' },
  { id: 'aegis',   icon: '◆', name: 'Aegis Plating',  desc: 'All Wardens +2 DEF and +2 RES.' },
  { id: 'swift',   icon: '➤', name: 'Windstep Boots', desc: 'All Wardens +1 movement.' },
  { id: 'focus',   icon: '✦', name: 'Star Focus',     desc: 'All Wardens +6 max MP, skills cost 1 less.' },
  { id: 'purse',   icon: '●', name: 'War Purse',      desc: '+300 gold toward the final rank.' },
];

export const DIFFICULTIES = [
  { id: 'story',   name: 'Story',   enemyHp: 0.85, enemyAtk: -2, label: 'A gentler ashfall' },
  { id: 'warden',  name: 'Warden',  enemyHp: 1.0,  enemyAtk: 0,  label: 'The intended trial' },
  { id: 'ashfall', name: 'Ashfall', enemyHp: 1.2,  enemyAtk: 2,  label: 'For veteran tacticians' },
];
