// Emberfall Wardens — game state, campaign flow, input, turn engine and combat
// resolution. A complete 3-battle turn-based tactics campaign: move/attack
// ranges, damage forecasts, counterattacks, skills, terrain, enemy AI,
// XP/levels, gold, boons, ranks and localStorage saves.

import { CLASSES, SKILLS, HEROES, MAPS, BOONS, DIFFICULTIES, TILE_W } from './data.js';
import {
  makeRng, key, manhattan, clamp, terrainAt, unitAt, moveRange, pathTo,
  attackTilesFrom, threatTiles, combatForecast, strikeForecast, rollStrike,
  skillOf, skillReady, aoeTiles, xpForKill, xpForHit, weaponRange,
} from './board.js';
import { planEnemy } from './ai.js';
import { Effects } from './effects.js';
import { SoundBank } from './audio.js';
import { draw, pickTile, tileCenter, getButtons, menuRect } from './render.js';

let nextId = 1;
export function makeUnit(cls, name, side, x, y, opts = {}) {
  const c = CLASSES[cls];
  const lvl = opts.lvl || 1;
  const u = {
    id: nextId++, cls, name, side, x, y, px: x, py: y, lvl,
    xp: opts.xp || 0,
    maxHp: c.hp + (opts.hpBonus || 0), maxMp: c.mp + (opts.mpBonus || 0),
    atk: c.atk + (opts.atkBonus || 0), def: c.def + (opts.defBonus || 0),
    mag: c.mag + (opts.magBonus || 0), res: c.res + (opts.resBonus || 0),
    spd: c.spd + (opts.spdBonus || 0), moveBonus: opts.moveBonus || 0,
    mpDiscount: opts.mpDiscount || 0,
    acted: false, moved: false, dead: false, deathT: 0,
    poison: 0, shield: 0, cds: {}, bobPhase: (nextId * 1.37) % 6.28,
    flashT: 0, lungeT: 0, jumpT: 0, moving: false,
  };
  u.hp = opts.hp != null ? opts.hp : u.maxHp;
  u.mp = u.maxMp;
  u.movePts = c.move + u.moveBonus;
  return u;
}

export function newCampaign(difficulty = 1) {
  return {
    difficulty, mapIndex: 0, gold: 150, kills: 0, losses: 0,
    heroes: HEROES.map(h => ({ cls: h.cls, name: h.name, lvl: 1, xp: 0,
      hpBonus: 0, mpBonus: 0, atkBonus: 0, defBonus: 0, magBonus: 0, resBonus: 0, spdBonus: 0,
      moveBonus: 0, mpDiscount: 0 })),
  };
}

export function createState() {
  return {
    screen: 'title', campaign: newCampaign(1), difficulty: 1,
    map: MAPS[0], mapIndex: 0, units: [], turn: 1, phase: 'player',
    selected: null, activeUnit: null, hover: null, hoverUnit: null,
    cursor: { x: 3, y: 5 }, keyboardMode: false, mouse: { x: -99, y: -99 },
    mode: 'idle', moveTiles: null, attackTiles: null, skillTiles: null,
    healTiles: null, aoePreview: null, pathPreview: null, forecast: null,
    menu: null, pendingSkill: null, undoStack: null,
    log: [], banner: null, toast: '', toastT: 0,
    gold: 150, kills: 0, busy: false, speed: 1, muted: false,
    showThreat: false, threatSet: null, help: false, hasSave: false,
    boonChoices: null, rank: null, visitedVillages: new Set(),
    effects: new Effects(), sound: new SoundBank(),
    rng: makeRng(20261214), instant: false, gen: 0,
    titleHeroes: HEROES.map((h, i) => makeUnit(h.cls, h.name, 'player', i, 0)),
    titleFoes: ['thrall', 'ashlord', 'hexer'].map((c, i) =>
      makeUnit(c, c === 'ashlord' ? 'Varghul' : CLASSES[c].title, 'enemy', i, 0)),
  };
}

function log(state, msg) {
  state.log.push(msg);
  if (state.log.length > 30) state.log.shift();
}
function toast(state, msg) { state.toast = msg; state.toastT = 2.6; }
function banner(state, text, sub, kind) { state.banner = { text, sub, kind, age: 0 }; }

const sleep = (state, ms) => state.instant
  ? Promise.resolve()
  : new Promise(r => setTimeout(r, ms / state.speed));

// ------------------------------------------------------------ battle setup
export function startBattle(state, mapIndex) {
  const camp = state.campaign;
  state.mapIndex = mapIndex;
  state.map = MAPS[mapIndex];
  state.turn = 1; state.phase = 'player'; state.kills = camp.kills;
  state.gold = camp.gold;
  state.visitedVillages = new Set();
  state.units = [];
  state.map.heroes.forEach(([heroIdx, x, y]) => {
    const h = camp.heroes[heroIdx];
    const u = makeUnit(h.cls, h.name, 'player', x, y, { ...h });
    u.heroIdx = heroIdx;
    state.units.push(u);
  });
  const diff = DIFFICULTIES[camp.difficulty];
  for (const [cls, x, y] of state.map.enemies) {
    const lvl = CLASSES[cls].boss ? 6 : 1 + mapIndex * 2 + (cls === 'brute' ? 1 : 0);
    const u = makeUnit(cls, CLASSES[cls].boss ? 'Varghul' : CLASSES[cls].title, 'enemy', x, y, {
      lvl,
      hpBonus: Math.round((CLASSES[cls].hp * (diff.enemyHp - 1)) + mapIndex * 3),
      atkBonus: diff.enemyAtk + mapIndex, magBonus: diff.enemyAtk + mapIndex,
      defBonus: mapIndex, resBonus: mapIndex,
    });
    state.units.push(u);
  }
  clearSelection(state);
  state.log = [];
  log(state, `⚔ ${state.map.name} — ${state.map.objective}.`);
  log(state, 'Click a Warden to see movement (blue) and attack range (red).');
  refreshThreat(state);
}

function refreshThreat(state) {
  if (!state.showThreat) { state.threatSet = null; return; }
  const set = new Set();
  for (const u of state.units) if (!u.dead && u.side === 'enemy')
    for (const k of threatTiles(state.map, state.units, u)) set.add(k);
  state.threatSet = set;
}

export function clearSelection(state) {
  state.selected = null; state.mode = 'idle'; state.menu = null;
  state.moveTiles = null; state.attackTiles = null; state.skillTiles = null;
  state.healTiles = null; state.aoePreview = null; state.pathPreview = null;
  state.forecast = null; state.pendingSkill = null;
}

// ------------------------------------------------------------ selection & ranges
export function selectUnit(state, unit) {
  clearSelection(state);
  state.selected = unit;
  state.mode = 'move';
  state.moveTiles = moveRange(state.map, state.units, unit);
  // Red = every tile attackable from any reachable tile (minus blue).
  const atk = new Set();
  for (const node of state.moveTiles.values())
    for (const k of attackTilesFrom(state.map, unit, node.x, node.y)) atk.add(k);
  for (const k of state.moveTiles.keys()) atk.delete(k);
  state.attackTiles = atk;
  state.cursor = { x: unit.x, y: unit.y };
  if (state.sound) state.sound.select();
}

function targetsFrom(state, unit, x, y, skill = null) {
  const range = skill ? skill.range : weaponRange(state.map, unit, x, y);
  return state.units.filter(u => !u.dead && u.side !== unit.side &&
    manhattan(x, y, u.x, u.y) >= range[0] && manhattan(x, y, u.x, u.y) <= range[1]);
}
function alliesInRange(state, unit, range) {
  return state.units.filter(u => !u.dead && u.side === unit.side &&
    manhattan(unit.x, unit.y, u.x, u.y) >= range[0] && manhattan(unit.x, unit.y, u.x, u.y) <= range[1]);
}

// After moving: present Attack / Skill / Heal / Wait / Undo as the action menu.
export function openActionMenu(state, unit) {
  state.mode = 'action';
  state.moveTiles = null; state.pathPreview = null;
  const foes = targetsFrom(state, unit, unit.x, unit.y);
  state.attackTiles = new Set(foes.map(f => key(f.x, f.y)));
  const skill = skillOf(unit);
  const menu = [];
  menu.push({ id: 'attack', icon: '⚔', label: 'Attack', sub: foes.length ? `${foes.length} foe${foes.length > 1 ? 's' : ''} in range` : 'No foe in range', enabled: foes.length > 0 });
  if (skill) {
    const cd = unit.cds[skill.id] || 0;
    const cost = Math.max(1, skill.mp - (unit.mpDiscount || 0));
    menu.push({ id: 'skill', icon: skill.icon, label: skill.name,
      sub: cd > 0 ? `Cooldown ${cd} rounds` : `MP ${cost} · ${skill.kind === 'aoe' ? 'area' : skill.kind}`,
      enabled: skillReady(unit) });
  }
  if (CLASSES[unit.cls].healer) {
    const hurt = alliesInRange(state, unit, SKILLS.mend.range).filter(a => a.hp < a.maxHp);
    menu.push({ id: 'heal', icon: '✚', label: 'Mend (heal)', sub: hurt.length ? `${hurt.length} wounded in reach` : 'No wounded ally near', enabled: hurt.length > 0 && unit.mp >= 4 });
  }
  menu.push({ id: 'wait', icon: '◆', label: 'Wait', sub: 'End this Warden\'s turn' });
  if (state.undoStack) menu.push({ id: 'undo', icon: '↩', label: 'Undo move', sub: 'Return to start tile' });
  state.menu = menu.slice(0, 5);
}

async function animateMove(state, unit, path) {
  if (!path || path.length < 2) { unit.px = unit.x; unit.py = unit.y; return; }
  unit.moving = true;
  for (let i = 1; i < path.length; i++) {
    const from = path[i - 1], to = path[i];
    const steps = state.instant ? 1 : 7;
    for (let s = 1; s <= steps; s++) {
      unit.px = from.x + (to.x - from.x) * (s / steps);
      unit.py = from.y + (to.y - from.y) * (s / steps);
      if (s === steps && state.sound && !state.instant) state.sound.step();
      await sleep(state, 26);
    }
  }
  unit.x = path[path.length - 1].x; unit.y = path[path.length - 1].y;
  unit.px = unit.x; unit.py = unit.y; unit.moving = false;
  // Village visit bonus (once per village per battle).
  const ch = state.map.rows[unit.y][unit.x];
  if (ch === 'V' && unit.side === 'player' && !state.visitedVillages.has(key(unit.x, unit.y))) {
    state.visitedVillages.add(key(unit.x, unit.y));
    state.gold += 100;
    const c = tileCenter(state.map, unit.x, unit.y);
    state.effects.text(c.x, c.y - 66, '+100 gold', '#ffd98a', 19);
    state.effects.burst(c.x, c.y - 30, { count: 14, color: '#ffd98a', color2: '#e8b34b' });
    if (state.sound) state.sound.coin();
    log(state, `⌂ The village shelters ${unit.name} and gifts 100 gold.`);
  }
}

// ------------------------------------------------------------ XP & levels
function gainXp(state, unit, amount) {
  if (unit.side !== 'player' || unit.dead) return;
  unit.xp += amount;
  const c = tileCenter(state.map, unit.x, unit.y);
  state.effects.text(c.x, c.y - 92, `+${amount} XP`, '#c9b8f2', 15);
  while (unit.xp >= 100) {
    unit.xp -= 100; unit.lvl++;
    const cls = CLASSES[unit.cls];
    unit.maxHp += 4; unit.hp = Math.min(unit.maxHp, unit.hp + 8);
    unit.maxMp += 2; unit.mp = unit.maxMp;
    if (cls.magic) unit.mag += 2; else unit.atk += 2;
    unit.def += 1; unit.res += 1; unit.spd += 1;
    state.effects.ring(c.x, c.y + 4, '#ffd98a');
    state.effects.burst(c.x, c.y - 34, { count: 26, color: '#ffd98a', color2: '#fff3c4' });
    state.effects.text(c.x, c.y - 112, `LEVEL ${unit.lvl}!`, '#ffd98a', 24);
    if (state.sound) state.sound.levelUp();
    log(state, `✦ ${unit.name} reached level ${unit.lvl}!`);
  }
}

// ------------------------------------------------------------ combat resolution
async function strikeOnce(state, attacker, defender, skill = null) {
  const fc = strikeForecast(state.map, attacker, defender, skill);
  const ac = tileCenter(state.map, attacker.x, attacker.y);
  const dc = tileCenter(state.map, defender.x, defender.y);
  const weapon = CLASSES[attacker.cls].weapon;
  const ranged = manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1 || weapon === 'bow' || weapon === 'tome';
  if (ranged) {
    state.effects.projectile(ac.x + 10, ac.y - 44, dc.x, dc.y - 34,
      weapon === 'bow' ? 'arrow' : attacker.side === 'enemy' ? 'hex' : 'magic');
    if (state.sound) (weapon === 'bow' ? state.sound.bow() : state.sound.magic());
    await sleep(state, 300);
  } else {
    attacker.lungeT = 0.32;
    if (state.sound) state.sound.swing();
    await sleep(state, 170);
  }
  const roll = rollStrike(state.rng, fc);
  if (!roll.hit) {
    state.effects.text(dc.x, dc.y - 84, 'MISS', '#c9d4dd', 19);
    if (state.sound) state.sound.miss();
    log(state, `${attacker.name} attacks ${defender.name} — miss!`);
    await sleep(state, 260);
    return roll;
  }
  defender.hp = Math.max(0, defender.hp - roll.damage);
  defender.flashT = 0.28;
  state.effects.burst(dc.x, dc.y - 34, {
    count: roll.crit ? 30 : 16,
    color: fc.magic ? '#ffb34b' : '#f2e2c4', color2: '#e85a3b',
  });
  state.effects.text(dc.x, dc.y - 88, roll.crit ? `CRIT ${roll.damage}!` : `${roll.damage}`,
    roll.crit ? '#ffd98a' : '#ffffff', roll.crit ? 27 : 22);
  if (state.sound) (roll.crit ? state.sound.crit() : state.sound.hit());
  if (roll.crit) { state.effects.addShake(6); state.effects.addFlash('#ffd98a', 0.14); }
  log(state, `${attacker.name} hits ${defender.name} for ${roll.damage}${roll.crit ? ' (CRITICAL)' : ''}. ${defender.name}: ${defender.hp}/${defender.maxHp} HP.`);
  await sleep(state, 340);
  if (defender.hp <= 0) await killUnit(state, defender, attacker);
  return roll;
}

async function killUnit(state, unit, killer) {
  unit.dead = true; unit.deathT = 0.8; unit.hp = 0;
  const c = tileCenter(state.map, unit.x, unit.y);
  state.effects.embers(c.x, c.y - 20, CLASSES[unit.cls].boss ? 60 : 26);
  state.effects.ring(c.x, c.y + 4, unit.side === 'player' ? '#7adbe8' : '#ff8a5c');
  if (CLASSES[unit.cls].boss) { state.effects.addShake(11); state.effects.addFlash('#ff9a4b', 0.32); }
  if (state.sound) state.sound.death();
  if (unit.side === 'enemy') {
    state.kills++;
    const gold = CLASSES[unit.cls].boss ? 400 : 35 + Math.floor(state.rng() * 45);
    state.gold += gold;
    state.effects.text(c.x, c.y - 108, `+${gold} gold`, '#ffd98a', 16);
    log(state, `☠ ${unit.name} is defeated! +${gold} gold.`);
    if (killer) gainXp(state, killer, xpForKill(killer, unit));
  } else {
    state.campaign.losses++;
    log(state, `☠ ${unit.name} has fallen!`);
  }
  await sleep(state, 420);
}

// Full exchange: strike, possible double, counterattack.
export async function resolveCombat(state, attacker, defender, skill = null) {
  const fc = combatForecast(state.map, attacker, defender, skill);
  await strikeOnce(state, attacker, defender, skill);
  if (!defender.dead && fc.doubles) {
    log(state, `${attacker.name} strikes again — too fast to follow!`);
    await strikeOnce(state, attacker, defender, null);
  }
  if (!defender.dead && !attacker.dead && fc.canCounter) {
    log(state, `${defender.name} counterattacks!`);
    await strikeOnce(state, defender, attacker, null);
  }
  if (!attacker.dead && attacker.side === 'player') gainXp(state, attacker, xpForHit());
  refreshThreat(state);
}

async function resolveSkill(state, unit, skillId, tx, ty) {
  const skill = { id: skillId, ...SKILLS[skillId] };
  unit.mp -= Math.max(1, skill.mp - (unit.mpDiscount || 0));
  unit.cds[skillId] = skill.cd;
  const c = tileCenter(state.map, unit.x, unit.y);
  const tc = tileCenter(state.map, tx, ty);
  log(state, `${skill.icon} ${unit.name} uses ${skill.name}!`);

  if (skill.kind === 'buff') {
    unit.shield = 2;
    state.effects.ring(c.x, c.y + 4, '#7adbe8');
    state.effects.text(c.x, c.y - 92, 'SHIELD WALL', '#9adbe8', 19);
    if (state.sound) state.sound.clash();
    await sleep(state, 420);
  } else if (skill.kind === 'aoe' || skill.kind === 'aoeheal') {
    if (state.sound) (skill.kind === 'aoe' ? state.sound.nova() : state.sound.heal());
    state.effects.projectile(c.x + 10, c.y - 48, tc.x, tc.y - 26, skill.kind === 'aoe' ? 'magic' : 'heal', 0.42);
    await sleep(state, 400);
    state.effects.addShake(skill.kind === 'aoe' ? 7 : 0);
    if (skill.kind === 'aoe') state.effects.addFlash('#ff9a4b', 0.2);
    let healedTotal = 0;
    for (const tile of aoeTiles(state.map, tx, ty, skill.radius)) {
      const victim = unitAt(state.units, tile.x, tile.y);
      const vc = tileCenter(state.map, tile.x, tile.y);
      if (skill.kind === 'aoe') state.effects.burst(vc.x, vc.y - 16, { count: 18, color: '#ffb34b', color2: '#ff5a3b', speed: 105 });
      if (!victim) continue;
      if (skill.kind === 'aoe' && victim.side !== unit.side) {
        const fc = strikeForecast(state.map, unit, victim, skill);
        const roll = rollStrike(state.rng, { ...fc, hit: 100 });
        victim.hp = Math.max(0, victim.hp - roll.damage);
        victim.flashT = 0.28;
        healedTotal += roll.damage;
        state.effects.text(vc.x, vc.y - 86, `${roll.damage}`, '#ffb08a', 22);
        log(state, `  ${victim.name} takes ${roll.damage} ${skill.name} damage (${victim.hp}/${victim.maxHp} HP).`);
        if (victim.hp <= 0) await killUnit(state, victim, unit);
      } else if (skill.kind === 'aoeheal' && victim.side === unit.side) {
        const amount = Math.min(victim.maxHp - victim.hp, skill.power + unit.mag);
        victim.hp += amount; victim.poison = 0;
        state.effects.healSparkle(vc.x, vc.y - 14);
        if (amount > 0) state.effects.text(vc.x, vc.y - 86, `+${amount}`, '#a8e8b0', 21);
      }
    }
    if (skill.lifesteal && healedTotal > 0 && !unit.dead) {
      const healed = Math.min(unit.maxHp - unit.hp, Math.ceil(healedTotal / 2));
      unit.hp += healed;
      state.effects.text(c.x, c.y - 96, `+${healed} devoured`, '#ff8a5c', 17);
    }
    await sleep(state, 460);
  } else if (skill.kind === 'heal') {
    const target = unitAt(state.units, tx, ty);
    if (target) {
      const amount = Math.min(target.maxHp - target.hp, skill.power + unit.mag);
      target.hp += amount;
      const vc = tileCenter(state.map, target.x, target.y);
      state.effects.healSparkle(vc.x, vc.y - 14);
      state.effects.text(vc.x, vc.y - 88, `+${amount}`, '#a8e8b0', 23);
      if (state.sound) state.sound.heal();
      log(state, `✚ ${unit.name} mends ${target.name} for ${amount} HP.`);
      gainXp(state, unit, 16);
    }
    await sleep(state, 420);
  } else if (skill.kind === 'dash') {
    state.effects.burst(c.x, c.y - 26, { count: 20, color: '#7adbe8', color2: '#3d4a5c' });
    unit.x = tx; unit.y = ty; unit.px = tx; unit.py = ty; unit.jumpT = 0.4;
    state.effects.burst(tc.x, tc.y - 26, { count: 20, color: '#7adbe8', color2: '#bdeef7' });
    if (state.sound) state.sound.magic();
    await sleep(state, 360);
    return 'act-again';
  } else { // single-target damage skill
    const target = unitAt(state.units, tx, ty);
    if (target) {
      const before = target.hp;
      await strikeOnce(state, unit, target, skill);
      if (!target.dead && target.hp < before) {
        if (skill.poison) { target.poison = skill.poison; log(state, `☠ ${target.name} is poisoned!`); }
        if (skill.knockback) {
          const dx = Math.sign(target.x - unit.x), dy = Math.sign(target.y - unit.y);
          const nx = target.x + dx, ny = target.y + dy;
          const terr = terrainAt(state.map, nx, ny);
          if (terr && terr.cost < 99 && !unitAt(state.units, nx, ny)) {
            target.x = nx; target.y = ny; target.px = nx; target.py = ny; target.jumpT = 0.4;
            log(state, `${target.name} is knocked back!`);
          }
        }
      }
      if (!unit.dead) gainXp(state, unit, xpForHit());
    }
  }
  refreshThreat(state);
  return null;
}
// ------------------------------------------------------------ turn flow
async function finishUnit(state, unit) {
  unit.acted = true;
  state.undoStack = null;
  clearSelection(state);
  state.activeUnit = null;
  refreshThreat(state);
  if (await checkEnd(state)) return;
  const ready = state.units.filter(u => !u.dead && u.side === 'player' && !u.acted);
  if (ready.length === 0 && state.phase === 'player') {
    toast(state, 'All Wardens acted — End Turn when ready');
    log(state, 'All Wardens have acted. Press End Turn (E).');
  }
}

export async function checkEnd(state) {
  const heroesAlive = state.units.some(u => !u.dead && u.side === 'player');
  const boss = state.units.find(u => CLASSES[u.cls].boss);
  const foesAlive = state.units.some(u => !u.dead && u.side === 'enemy');
  if (!heroesAlive) {
    state.screen = 'defeat';
    if (state.sound) state.sound.defeat();
    return true;
  }
  if ((boss && boss.dead) || !foesAlive) {
    await onVictory(state);
    return true;
  }
  return false;
}

function computeRank(state) {
  const heroesAlive = state.units.filter(u => !u.dead && u.side === 'player').length;
  let score = 100;
  score -= Math.max(0, state.turn - state.map.par) * 7;
  score -= (6 - heroesAlive) * 16;
  score += Math.min(12, Math.floor(state.gold / 120));
  return score >= 92 ? 'S' : score >= 74 ? 'A' : score >= 52 ? 'B' : 'C';
}

async function onVictory(state) {
  state.rank = computeRank(state);
  // Write hero growth back to the campaign; fallen Wardens recover wounded.
  for (const u of state.units) {
    if (u.side !== 'player') continue;
    const h = state.campaign.heroes[u.heroIdx];
    h.lvl = u.lvl; h.xp = u.xp;
    const c = CLASSES[u.cls];
    h.hpBonus = u.maxHp - c.hp; h.mpBonus = u.maxMp - c.mp;
    h.atkBonus = u.atk - c.atk; h.defBonus = u.def - c.def;
    h.magBonus = u.mag - c.mag; h.resBonus = u.res - c.res;
    h.spdBonus = u.spd - c.spd; h.moveBonus = u.moveBonus; h.mpDiscount = u.mpDiscount;
  }
  state.campaign.gold = state.gold;
  state.campaign.kills = state.kills;
  clearSelection(state);
  state.screen = 'victory';
  if (state.sound) state.sound.victory();
  banner(state, 'VICTORY', state.map.name + ' is won', 'victory');
  if (state.mapIndex < MAPS.length - 1) {
    const pool = [...BOONS];
    state.boonChoices = [];
    for (let i = 0; i < 3; i++) {
      const idx = Math.floor(state.rng() * pool.length);
      state.boonChoices.push(pool.splice(idx, 1)[0]);
    }
  } else {
    state.boonChoices = null;
    clearSave(state);
  }
}

export function applyBoon(state, boon) {
  const camp = state.campaign;
  for (const h of camp.heroes) {
    if (boon.id === 'vigor') h.hpBonus += 6;
    if (boon.id === 'edge') { h.atkBonus += 2; h.magBonus += 2; }
    if (boon.id === 'aegis') { h.defBonus += 2; h.resBonus += 2; }
    if (boon.id === 'swift') h.moveBonus += 1;
    if (boon.id === 'focus') { h.mpBonus += 6; h.mpDiscount += 1; }
  }
  if (boon.id === 'purse') camp.gold += 300;
  camp.mapIndex = state.mapIndex + 1;
  state.boonChoices = null;
  saveCampaign(state);
  startBattle(state, camp.mapIndex);
  state.screen = 'intro';
}

async function phaseStartEffects(state, side) {
  for (const u of state.units) {
    if (u.dead || u.side !== side) continue;
    const terr = terrainAt(state.map, u.x, u.y);
    const c = tileCenter(state.map, u.x, u.y);
    if (u.poison > 0) {
      u.poison--;
      u.hp = Math.max(0, u.hp - 4);
      state.effects.text(c.x, c.y - 86, '☠ -4', '#a8e8b0', 18);
      log(state, `☠ Poison bites ${u.name} for 4.`);
      if (u.hp <= 0) { await killUnit(state, u, null); continue; }
    }
    if (terr && terr.burn) {
      u.hp = Math.max(0, u.hp - terr.burn);
      state.effects.embers(c.x, c.y - 12, 12);
      state.effects.text(c.x, c.y - 86, `♨ -${terr.burn}`, '#ff8a5c', 18);
      log(state, `♨ Emberflow burns ${u.name} for ${terr.burn}.`);
      if (u.hp <= 0) { await killUnit(state, u, null); continue; }
    }
    if (terr && terr.heal && u.hp < u.maxHp) {
      const amount = Math.min(terr.heal, u.maxHp - u.hp);
      u.hp += amount;
      state.effects.healSparkle(c.x, c.y - 12);
      state.effects.text(c.x, c.y - 86, `+${amount}`, '#a8e8b0', 17);
    }
    u.mp = Math.min(u.maxMp, u.mp + 3);
    for (const id of Object.keys(u.cds)) if (u.cds[id] > 0) u.cds[id]--;
    if (u.shield > 0) u.shield--;
  }
}

export async function endPlayerTurn(state) {
  if (state.busy || state.phase !== 'player' || state.screen !== 'battle') return;
  state.busy = true;
  clearSelection(state);
  state.phase = 'enemy';
  banner(state, 'ENEMY PHASE', 'The Ash Horde advances…', 'enemy');
  if (state.sound) state.sound.enemyTurn();
  log(state, `— Round ${state.turn}: enemy phase —`);
  await sleep(state, 900);
  await phaseStartEffects(state, 'enemy');
  if (await checkEnd(state)) { state.busy = false; return; }

  const foes = state.units.filter(u => !u.dead && u.side === 'enemy')
    .sort((a, b) => (CLASSES[b.cls].boss ? 1 : 0) - (CLASSES[a.cls].boss ? 1 : 0) || b.spd - a.spd);
  for (const foe of foes) {
    if (foe.dead || state.screen !== 'battle') continue;
    state.activeUnit = foe;
    const plan = planEnemy(state, foe);
    if (plan.path && plan.path.length > 1) {
      await animateMove(state, foe, plan.path);
      await sleep(state, 120);
    }
    if (plan.type === 'attack') {
      const target = state.units.find(u => u.id === plan.targetId && !u.dead);
      if (target) {
        if (plan.skill) await resolveSkill(state, foe, plan.skill, target.x, target.y);
        else await resolveCombat(state, foe, target, null);
      }
    } else if (plan.type === 'aoe') {
      await resolveSkill(state, foe, plan.skill, plan.cx, plan.cy);
    }
    foe.acted = true;
    if (await checkEnd(state)) { state.busy = false; state.activeUnit = null; return; }
    await sleep(state, 160);
  }
  state.activeUnit = null;
  state.turn++;
  state.phase = 'player';
  for (const u of state.units) if (u.side === 'player') { u.acted = false; u.moved = false; }
  banner(state, 'PLAYER PHASE', `Round ${state.turn} — ${state.map.objective}`, 'player');
  if (state.sound) state.sound.turn();
  log(state, `— Round ${state.turn}: player phase —`);
  await phaseStartEffects(state, 'player');
  refreshThreat(state);
  state.busy = false;
  await checkEnd(state);
}

// ------------------------------------------------------------ player actions
async function playerMoveTo(state, unit, tx, ty) {
  const path = pathTo(state.moveTiles, tx, ty);
  if (!path) return false;
  state.undoStack = { unitId: unit.id, x: unit.x, y: unit.y };
  state.busy = true;
  state.pathPreview = null;
  await animateMove(state, unit, path);
  unit.moved = true;
  state.busy = false;
  openActionMenu(state, unit);
  return true;
}

async function confirmForecast(state) {
  const { attacker, defender, skill } = state.forecast;
  state.forecast = null; state.menu = null; state.attackTiles = null;
  state.busy = true;
  if (skill) await resolveSkill(state, attacker, skill.id, defender.x, defender.y);
  else await resolveCombat(state, attacker, defender, null);
  state.busy = false;
  await finishUnit(state, attacker);
}

function beginSkillTargeting(state, unit) {
  const skill = skillOf(unit);
  if (!skill) return;
  state.pendingSkill = skill;
  state.menu = null; state.attackTiles = null;
  if (skill.kind === 'buff' || skill.id === 'radiance') {
    state.busy = true;
    resolveSkill(state, unit, skill.id, unit.x, unit.y).then(async () => {
      state.busy = false;
      await finishUnit(state, unit);
    });
    return;
  }
  state.mode = 'skill';
  const tiles = new Set();
  const W = state.map.rows[0].length, H = state.map.rows.length;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const d = manhattan(unit.x, unit.y, x, y);
    if (d < skill.range[0] || d > skill.range[1]) continue;
    if (skill.kind === 'dash') {
      const terr = terrainAt(state.map, x, y);
      if (terr.cost >= 99 || unitAt(state.units, x, y)) continue;
    }
    tiles.add(key(x, y));
  }
  state.skillTiles = tiles;
  toast(state, `${skill.icon} ${skill.name}: choose a target (Esc cancels)`);
}

async function chooseMenu(state, item) {
  const unit = state.selected;
  if (!unit || item.enabled === false) { if (state.sound) state.sound.denied(); return; }
  if (state.sound) state.sound.select();
  if (item.id === 'wait') {
    log(state, `${unit.name} waits.`);
    await finishUnit(state, unit);
  } else if (item.id === 'undo' && state.undoStack) {
    unit.x = state.undoStack.x; unit.y = state.undoStack.y;
    unit.px = unit.x; unit.py = unit.y; unit.moved = false;
    state.undoStack = null;
    selectUnit(state, unit);
  } else if (item.id === 'attack') {
    state.mode = 'target'; state.menu = null;
    toast(state, 'Choose a foe to preview damage');
  } else if (item.id === 'skill') {
    beginSkillTargeting(state, unit);
  } else if (item.id === 'heal') {
    state.pendingSkill = { id: 'mend', ...SKILLS.mend };
    state.mode = 'skill'; state.menu = null;
    state.healTiles = new Set(alliesInRange(state, unit, SKILLS.mend.range)
      .filter(a => a.hp < a.maxHp).map(a => key(a.x, a.y)));
    state.skillTiles = state.healTiles;
    toast(state, '✚ Mend: choose a wounded ally');
  }
}

async function clickTile(state, tx, ty) {
  if (state.busy || state.phase !== 'player' || state.screen !== 'battle') return;
  const clicked = unitAt(state.units, tx, ty);
  const unit = state.selected;

  if (state.mode === 'forecast' && state.forecast) {
    if (clicked === state.forecast.defender) await confirmForecast(state);
    else { state.forecast = null; openActionMenu(state, unit); }
    return;
  }
  if (state.mode === 'target' && unit) {
    if (clicked && clicked.side === 'enemy' && state.attackTiles && state.attackTiles.has(key(tx, ty))) {
      state.mode = 'forecast';
      state.forecast = { attacker: unit, defender: clicked, skill: null, fc: combatForecast(state.map, unit, clicked, null) };
      if (state.sound) state.sound.select();
    } else if (clicked === unit) openActionMenu(state, unit);
    return;
  }
  if (state.mode === 'skill' && unit && state.pendingSkill) {
    const skill = state.pendingSkill;
    if (!state.skillTiles || !state.skillTiles.has(key(tx, ty))) return;
    if (skill.kind === 'damage' || skill.kind === 'heal') {
      const target = clicked;
      const valid = target && (skill.kind === 'heal' ? target.side === 'player' : target.side === 'enemy');
      if (!valid) { toast(state, skill.kind === 'heal' ? 'Choose a wounded ally' : 'Choose a foe in range'); return; }
      if (skill.kind === 'damage') {
        state.mode = 'forecast';
        state.forecast = { attacker: unit, defender: target, skill, fc: combatForecast(state.map, unit, target, skill) };
        state.skillTiles = null; state.healTiles = null;
        return;
      }
    }
    state.skillTiles = null; state.healTiles = null; state.aoePreview = null;
    state.busy = true;
    const result = await resolveSkill(state, unit, skill.id, tx, ty);
    state.busy = false;
    state.pendingSkill = null;
    if (result === 'act-again' && !unit.dead) { openActionMenu(state, unit); return; }
    await finishUnit(state, unit);
    return;
  }
  if (state.mode === 'move' && unit) {
    if (clicked && clicked.side === 'enemy' && state.attackTiles && state.attackTiles.has(key(tx, ty))) {
      // Auto-move to the cheapest tile that can strike this foe, then forecast.
      let bestNode = null;
      for (const node of state.moveTiles.values()) {
        const [lo, hi] = weaponRange(state.map, unit, node.x, node.y);
        const d = manhattan(node.x, node.y, clicked.x, clicked.y);
        if (d >= lo && d <= hi && (!bestNode || node.cost < bestNode.cost)) bestNode = node;
      }
      if (bestNode) {
        await playerMoveTo(state, unit, bestNode.x, bestNode.y);
        state.mode = 'forecast'; state.menu = null;
        state.attackTiles = new Set([key(clicked.x, clicked.y)]);
        state.forecast = { attacker: unit, defender: clicked, skill: null, fc: combatForecast(state.map, unit, clicked, null) };
      }
      return;
    }
    if (state.moveTiles && state.moveTiles.has(key(tx, ty)) && !(tx === unit.x && ty === unit.y)) {
      await playerMoveTo(state, unit, tx, ty);
      return;
    }
    if (clicked === unit) { openActionMenu(state, unit); return; }
  }
  if (state.mode === 'action' && unit && clicked === unit) return;
  // Select a ready Warden (or inspect a foe).
  if (clicked && clicked.side === 'player' && !clicked.acted && state.phase === 'player') {
    selectUnit(state, clicked);
  } else if (clicked && clicked.side === 'enemy') {
    clearSelection(state);
    state.hoverUnit = clicked;
    // Show this foe's danger zone briefly via threat overlay.
    state.showThreat = true; refreshThreat(state);
    toast(state, `${clicked.name}: red zone is where it can strike`);
  } else if (!clicked && state.mode === 'idle') {
    clearSelection(state);
  }
}

function updateHover(state) {
  if (state.screen !== 'battle') return;
  const tile = pickTile(state.map, state.mouse.x, state.mouse.y);
  state.hover = tile;
  state.hoverUnit = tile ? unitAt(state.units, tile.x, tile.y) : null;
  if (tile) state.cursor = { x: tile.x, y: tile.y };
  // Path preview while choosing a move.
  if (state.mode === 'move' && state.selected && tile && state.moveTiles && state.moveTiles.has(key(tile.x, tile.y))) {
    state.pathPreview = pathTo(state.moveTiles, tile.x, tile.y);
  } else if (state.mode === 'move') state.pathPreview = null;
  // AoE footprint while targeting a blast.
  if (state.mode === 'skill' && state.pendingSkill && state.pendingSkill.kind === 'aoe' && tile &&
      state.skillTiles && state.skillTiles.has(key(tile.x, tile.y))) {
    state.aoePreview = aoeTiles(state.map, tile.x, tile.y, state.pendingSkill.radius);
  } else if (state.mode === 'skill') state.aoePreview = null;
}

// ------------------------------------------------------------ save / load
const SAVE_KEY = 'emberfall-wardens-save-v1';
function saveCampaign(state) {
  try {
    if (typeof localStorage === 'undefined') return;
    localStorage.setItem(SAVE_KEY, JSON.stringify(state.campaign));
    state.hasSave = true;
  } catch (e) { /* private mode: play on without saving */ }
}
function loadCampaign(state) {
  try {
    if (typeof localStorage === 'undefined') return false;
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return false;
    const camp = JSON.parse(raw);
    if (!camp || !Array.isArray(camp.heroes) || camp.heroes.length !== 6) return false;
    state.campaign = camp;
    state.difficulty = camp.difficulty;
    state.hasSave = true;
    return true;
  } catch (e) { return false; }
}
function clearSave(state) {
  try { if (typeof localStorage !== 'undefined') localStorage.removeItem(SAVE_KEY); } catch (e) {}
  state.hasSave = false;
}

// ------------------------------------------------------------ buttons & keys
async function pressButton(state, id) {
  if (state.sound) { state.sound.ensure(); state.sound.select(); }
  if (id === 'closehelp') { state.help = false; return; }
  if (id === 'help') { state.help = true; return; }
  if (id === 'difficulty') {
    state.difficulty = (state.difficulty + 1) % DIFFICULTIES.length;
    return;
  }
  if (id === 'new') {
    state.campaign = newCampaign(state.difficulty);
    state.gen++;
    startBattle(state, 0);
    state.screen = 'intro';
    saveCampaign(state);
    return;
  }
  if (id === 'continue') {
    if (loadCampaign(state)) {
      startBattle(state, state.campaign.mapIndex || 0);
      state.screen = 'intro';
    }
    return;
  }
  if (id === 'begin') {
    state.screen = 'battle';
    banner(state, 'PLAYER PHASE', `Round 1 — ${state.map.objective}`, 'player');
    if (state.sound) { state.sound.startMusic(); state.sound.turn(); }
    return;
  }
  if (id === 'endturn') { await endPlayerTurn(state); return; }
  if (id === 'threat') {
    state.showThreat = !state.showThreat;
    refreshThreat(state);
    toast(state, state.showThreat ? 'Threat zone shown' : 'Threat zone hidden');
    return;
  }
  if (id === 'speed') { state.speed = state.speed >= 4 ? 1 : state.speed * 2; return; }
  if (id === 'sound') {
    state.muted = state.sound ? state.sound.toggleMute() : !state.muted;
    return;
  }
  if (id.startsWith('boon')) {
    const boon = state.boonChoices[Number(id.slice(4))];
    if (boon) { log(state, `✦ Boon chosen: ${boon.name}`); applyBoon(state, boon); }
    return;
  }
  if (id === 'retry') {
    startBattle(state, state.mapIndex);
    state.screen = 'intro';
    return;
  }
  if (id === 'again' || id === 'title') {
    state.screen = 'title';
    state.help = false;
    loadCampaign(state);
    return;
  }
}

function cancel(state) {
  if (state.help) { state.help = false; return; }
  if (state.mode === 'forecast' && state.selected) { state.forecast = null; openActionMenu(state, state.selected); return; }
  if ((state.mode === 'target' || state.mode === 'skill') && state.selected) {
    state.skillTiles = null; state.healTiles = null; state.aoePreview = null; state.pendingSkill = null;
    openActionMenu(state, state.selected);
    return;
  }
  if (state.mode === 'action' && state.undoStack && state.selected) {
    const unit = state.selected;
    unit.x = state.undoStack.x; unit.y = state.undoStack.y; unit.px = unit.x; unit.py = unit.y;
    unit.moved = false; state.undoStack = null;
    selectUnit(state, unit);
    return;
  }
  clearSelection(state);
}

async function handleKey(state, e) {
  const k = e.key.toLowerCase();
  if (state.screen === 'battle') {
    const dirs = { arrowup: [0, -1], w: [0, -1], arrowdown: [0, 1], s: [0, 1], arrowleft: [-1, 0], a: [-1, 0], arrowright: [1, 0], d: [1, 0] };
    if (dirs[k]) {
      state.keyboardMode = true;
      const [dx, dy] = dirs[k];
      state.cursor.x = clamp(state.cursor.x + dx, 0, state.map.rows[0].length - 1);
      state.cursor.y = clamp(state.cursor.y + dy, 0, state.map.rows.length - 1);
      state.hover = { ...state.cursor };
      state.hoverUnit = unitAt(state.units, state.cursor.x, state.cursor.y);
      const c = tileCenter(state.map, state.cursor.x, state.cursor.y);
      state.mouse = { x: c.x, y: c.y };
      updateHover(state);
      state.hover = { ...state.cursor };
      e.preventDefault();
      return;
    }
    if (k === 'enter' || k === ' ') {
      e.preventDefault();
      if (state.mode === 'forecast') await confirmForecast(state);
      else await clickTile(state, state.cursor.x, state.cursor.y);
      return;
    }
    if (k === 'escape') { cancel(state); return; }
    if (k === 'tab') {
      e.preventDefault();
      const ready = state.units.filter(u => !u.dead && u.side === 'player' && !u.acted);
      if (ready.length) {
        const idx = state.selected ? ready.indexOf(state.selected) : -1;
        selectUnit(state, ready[(idx + 1) % ready.length]);
      }
      return;
    }
    if (k === 'e') { await endPlayerTurn(state); return; }
    if (k === 't') { await pressButton(state, 'threat'); return; }
    if (k === 'u' && state.mode === 'action') {
      const item = (state.menu || []).find(m => m.id === 'undo');
      if (item) await chooseMenu(state, item);
      return;
    }
    if (['1', '2', '3', '4', '5'].includes(k) && state.menu) {
      const item = state.menu[Number(k) - 1];
      if (item) await chooseMenu(state, item);
      return;
    }
  }
  if (k === 'h') { state.help = !state.help; return; }
  if (k === 'm') { await pressButton(state, 'sound'); return; }
  if (k === 'escape' && state.help) state.help = false;
  if ((k === 'enter' || k === ' ') && state.screen === 'title') await pressButton(state, 'new');
  if ((k === 'enter' || k === ' ') && state.screen === 'intro') await pressButton(state, 'begin');
}

// ------------------------------------------------------------ screenshot scenes
// Deterministic, rich mid-battle setups for ?shot=<name> (also used to render
// the entry screenshots with the game's own code).
export function createShotState(name) {
  const state = createState();
  state.rng = makeRng(777);
  state.instant = true;
  state.sound = null;
  const place = (unit, x, y, hpFrac = 1) => {
    unit.x = x; unit.y = y; unit.px = x; unit.py = y;
    unit.hp = Math.max(1, Math.round(unit.maxHp * hpFrac));
  };
  const byCls = cls => state.units.find(u => u.cls === cls);
  const foes = () => state.units.filter(u => u.side === 'enemy');

  if (name === 'title') {
    state.screen = 'title';
    state.hasSave = false;
    return state;
  }
  if (name === 'boss') {
    state.campaign = newCampaign(1);
    state.campaign.heroes.forEach((h, i) => { h.lvl = 4 + (i % 2); h.atkBonus = 4; h.magBonus = 4; h.hpBonus = 12; h.defBonus = 3; });
    startBattle(state, 2);
    state.screen = 'battle'; state.turn = 5; state.gold = 640; state.kills = 17;
    place(byCls('knight'), 6, 5, 0.82); place(byCls('archer'), 4, 6, 1);
    place(byCls('mage'), 8, 6, 0.9); place(byCls('cleric'), 6, 7, 1);
    place(byCls('cavalier'), 3, 5, 0.74); place(byCls('rogue'), 9, 5, 0.88);
    const boss = byCls('ashlord'); place(boss, 6, 3, 0.68); boss.poison = 2;
    place(byCls('brute'), 4, 3, 0.8);
    const brutes = foes().filter(u => u.cls === 'brute'); place(brutes[1], 8, 3, 0.95);
    const hexers = foes().filter(u => u.cls === 'hexer');
    place(hexers[0], 3, 4, 0.7); place(hexers[1], 9, 4, 1);
    const thralls = foes().filter(u => u.cls === 'thrall');
    place(thralls[0], 5, 4, 0.6); place(thralls[1], 7, 4, 0.85); place(thralls[2], 6, 4, 0.45);
    log(state, '♜ Varghul: "Your little island burns tonight, Wardens."');
    log(state, '☠ Fen poisoned Varghul! Spread out — Devour Flame is coming.');
    selectUnit(state, byCls('archer'));
    state.hover = { x: 6, y: 3 }; state.hoverUnit = boss;
    state.pathPreview = pathTo(state.moveTiles, 5, 5);
    return state;
  }
  if (name === 'forecast') {
    startBattle(state, 1);
    state.screen = 'battle'; state.turn = 4; state.gold = 385; state.kills = 9;
    place(byCls('knight'), 6, 5, 0.78); place(byCls('archer'), 5, 3, 1);
    place(byCls('mage'), 5, 6, 0.92); place(byCls('cleric'), 4, 5, 1);
    place(byCls('cavalier'), 7, 7, 0.85); place(byCls('rogue'), 7, 3, 0.7);
    const brute = foes().find(u => u.cls === 'brute'); place(brute, 8, 5, 0.64);
    const thralls = foes().filter(u => u.cls === 'thrall');
    place(thralls[0], 8, 4, 0.8); place(thralls[1], 9, 6, 1); place(thralls[2], 10, 3, 0.9);
    const hexer = foes().find(u => u.cls === 'hexer'); place(hexer, 9, 4, 0.75);
    const wraith = foes().find(u => u.cls === 'wraith'); place(wraith, 8, 7, 1);
    const bow = foes().find(u => u.cls === 'cinderbow'); place(bow, 11, 5, 1);
    byCls('knight').shield = 2; byCls('rogue').poison = 2;
    log(state, '✹ Mira is ready: Ember Nova will catch three foes in the blast.');
    log(state, 'Ser Kael holds the bridge behind his Shield Wall.');
    const mage = byCls('mage');
    selectUnit(state, mage);
    state.mode = 'skill';
    state.pendingSkill = { id: 'embernova', ...SKILLS.embernova };
    state.moveTiles = null;
    const tiles = new Set();
    for (let y = 0; y < state.map.rows.length; y++) for (let x = 0; x < state.map.rows[0].length; x++) {
      const d = manhattan(mage.x, mage.y, x, y);
      if (d >= 1 && d <= 3) tiles.add(key(x, y));
    }
    state.skillTiles = tiles;
    state.aoePreview = aoeTiles(state.map, 8, 5, 1);
    state.hover = { x: 8, y: 5 }; state.hoverUnit = brute;
    state.toast = '✹ Ember Nova: choose a target (Esc cancels)'; state.toastT = 9;
    return state;
  }
  // cover: the ford mid-battle, knight selected, ranges + path + log visible
  startBattle(state, 0);
  state.screen = 'battle'; state.turn = 3; state.gold = 265; state.kills = 4;
  place(byCls('knight'), 6, 5, 0.86); place(byCls('archer'), 5, 3, 1);
  place(byCls('mage'), 5, 7, 0.94); place(byCls('cleric'), 4, 5, 1);
  place(byCls('cavalier'), 6, 8, 0.79); place(byCls('rogue'), 7, 3, 0.72);
  const thralls = foes().filter(u => u.cls === 'thrall');
  place(thralls[0], 8, 4, 0.7); place(thralls[1], 9, 5, 1);
  place(thralls[2], 8, 6, 0.55); place(thralls[3], 10, 7, 0.9);
  const brute = foes().find(u => u.cls === 'brute'); place(brute, 9, 6, 0.88);
  const hexer = foes().find(u => u.cls === 'hexer'); place(hexer, 10, 3, 1);
  const bow = foes().find(u => u.cls === 'cinderbow'); place(bow, 11, 4, 0.8);
  const wraith = foes().find(u => u.cls === 'wraith'); place(wraith, 9, 8, 1);
  byCls('archer').acted = true;
  log(state, '➹ Lyra\'s Piercing Shot dropped the Cinder Archer for 14!');
  log(state, 'Ser Kael can reach the bridge — blue is movement, red is attack range.');
  selectUnit(state, byCls('knight'));
  state.hover = { x: 7, y: 5 };
  state.pathPreview = pathTo(state.moveTiles, 7, 5);
  return state;
}

// ------------------------------------------------------------ browser boot
export function boot() {
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const state = createState();
  loadCampaign(state);
  const params = new URLSearchParams(location.search);
  const shot = params.get('shot');
  let view = state;
  if (shot) {
    view = createShotState(shot);
    view.mouse = { x: -99, y: -99 };
  }
  const toGameCoords = e => {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (1280 / rect.width),
      y: (e.clientY - rect.top) * (720 / rect.height),
    };
  };
  canvas.addEventListener('mousemove', e => {
    view.mouse = toGameCoords(e);
    view.keyboardMode = false;
    updateHover(view);
  });
  canvas.addEventListener('click', async e => {
    view.mouse = toGameCoords(e);
    if (view.sound) { view.sound.ensure(); if (view.screen !== 'title') view.sound.startMusic(); }
    for (const b of getButtons(view)) {
      if (b.enabled === false) continue;
      if (view.mouse.x >= b.x && view.mouse.x <= b.x + b.w && view.mouse.y >= b.y && view.mouse.y <= b.y + b.h) {
        await pressButton(view, b.id);
        return;
      }
    }
    if (view.menu && view.screen === 'battle') {
      for (let i = 0; i < view.menu.length; i++) {
        const r = menuRect(i);
        if (view.mouse.x >= r.x && view.mouse.x <= r.x + r.w && view.mouse.y >= r.y && view.mouse.y <= r.y + r.h) {
          await chooseMenu(view, view.menu[i]);
          return;
        }
      }
    }
    if (view.screen === 'battle' && !view.help) {
      const tile = pickTile(view.map, view.mouse.x, view.mouse.y);
      if (tile) await clickTile(view, tile.x, tile.y);
    }
  });
  window.addEventListener('keydown', e => { handleKey(view, e); });

  let last = performance.now();
  const frame = now => {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    const t = now / 1000;
    if (view.banner) {
      view.banner.age += dt;
      if (view.banner.age > 1.75) view.banner = null;
    }
    if (view.toastT > 0) view.toastT -= dt;
    for (const u of view.units) {
      if (u.flashT > 0) u.flashT -= dt;
      if (u.lungeT > 0) u.lungeT -= dt;
      if (u.jumpT > 0) u.jumpT -= dt;
      if (u.dead && u.deathT > 0) u.deathT -= dt;
    }
    view.effects.update(dt);
    draw(ctx, view, shot ? 12.34 : t);
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  return view;
}

if (typeof document !== 'undefined' && document.getElementById('game')) boot();
