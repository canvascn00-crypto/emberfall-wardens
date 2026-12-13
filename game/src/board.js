// Emberfall Wardens — board logic: terrain, movement flood-fill, attack ranges,
// damage forecasts and combat maths. Pure functions, no DOM, fully unit-testable.

import { TERRAIN, CLASSES, SKILLS } from './data.js';

// Deterministic seeded RNG (mulberry32) so screenshots and tests are reproducible.
export function makeRng(seed) {
  let a = seed >>> 0 || 1;
  return function rng() {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const key = (x, y) => x + ',' + y;
export const manhattan = (ax, ay, bx, by) => Math.abs(ax - bx) + Math.abs(ay - by);
export const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

export function terrainAt(map, x, y) {
  if (y < 0 || y >= map.rows.length || x < 0 || x >= map.rows[0].length) return null;
  return TERRAIN[map.rows[y][x]] || TERRAIN['.'];
}
export function terrainChar(map, x, y) {
  if (y < 0 || y >= map.rows.length || x < 0 || x >= map.rows[0].length) return null;
  return map.rows[y][x];
}
export function unitAt(units, x, y) {
  return units.find(u => !u.dead && u.x === x && u.y === y) || null;
}

// Effective weapon range, including high-ground / watchtower bonus for ranged units.
export function weaponRange(map, unit, x = unit.x, y = unit.y) {
  const cls = CLASSES[unit.cls];
  let [lo, hi] = cls.range;
  const t = terrainAt(map, x, y);
  if (t && t.rangeBonus && hi >= 2) hi += t.rangeBonus;
  return [lo, hi];
}

// Dijkstra flood-fill of every tile a unit can reach this turn.
// Returns Map key -> {x, y, cost, prev} including the start tile (cost 0).
// Enemies block passage; allies can be passed through but not stopped on.
export function moveRange(map, units, unit) {
  const cls = CLASSES[unit.cls];
  const budget = unit.movePts != null ? unit.movePts : cls.move;
  const W = map.rows[0].length, H = map.rows.length;
  const best = new Map();
  const start = { x: unit.x, y: unit.y, cost: 0, prev: null };
  best.set(key(unit.x, unit.y), start);
  const queue = [start];
  while (queue.length) {
    // tiny board: linear extract-min is fine and keeps the code honest
    let bi = 0;
    for (let i = 1; i < queue.length; i++) if (queue[i].cost < queue[bi].cost) bi = i;
    const cur = queue.splice(bi, 1)[0];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const t = terrainAt(map, nx, ny);
      let step = t.cost;
      if (cls.flying) step = 1;
      if (cls.mounted && (map.rows[ny][nx] === 'F' || map.rows[ny][nx] === 'H')) step += 1;
      if (step >= 99 && !cls.flying) continue;
      if (cls.flying && (map.rows[ny][nx] === 'C' || map.rows[ny][nx] === 'M')) continue;
      const occ = unitAt(units, nx, ny);
      if (occ && occ.side !== unit.side) continue; // cannot pass through foes
      const cost = cur.cost + step;
      if (cost > budget) continue;
      const k = key(nx, ny);
      const old = best.get(k);
      if (!old || cost < old.cost) {
        const node = { x: nx, y: ny, cost, prev: cur };
        best.set(k, node);
        queue.push(node);
      }
    }
  }
  // Cannot end on an occupied tile (except own start).
  for (const [k, node] of [...best]) {
    const occ = unitAt(units, node.x, node.y);
    if (occ && occ !== unit) best.delete(k);
  }
  return best;
}

// Reconstruct the path (array of {x,y} from start to target) from a moveRange map.
export function pathTo(rangeMap, x, y) {
  let node = rangeMap.get(key(x, y));
  if (!node) return null;
  const path = [];
  while (node) { path.unshift({ x: node.x, y: node.y }); node = node.prev; }
  return path;
}

// All tiles a unit could attack from a given tile (its weapon ring).
export function attackTilesFrom(map, unit, x, y) {
  const [lo, hi] = weaponRange(map, unit, x, y);
  const out = new Set();
  const W = map.rows[0].length, H = map.rows.length;
  for (let ty = 0; ty < H; ty++) for (let tx = 0; tx < W; tx++) {
    const d = manhattan(x, y, tx, ty);
    if (d >= lo && d <= hi) out.add(key(tx, ty));
  }
  return out;
}

// Danger zone: union of attack tiles from every tile the unit can move to.
export function threatTiles(map, units, unit) {
  const reach = moveRange(map, units, unit);
  const out = new Set();
  for (const node of reach.values()) {
    for (const k of attackTilesFrom(map, unit, node.x, node.y)) out.add(k);
  }
  return out;
}

// One strike's numbers: damage, hit chance, crit chance.
// skill (optional) overrides power / pierce / magic behaviour.
export function strikeForecast(map, attacker, defender, skill = null, fromX = attacker.x, fromY = attacker.y) {
  const aCls = CLASSES[attacker.cls];
  const magic = skill ? (skill.kind === 'aoe' || aCls.magic) : !!aCls.magic;
  const atkStat = magic ? attacker.mag : attacker.atk;
  let power = skill && skill.power != null ? skill.power : 0;
  let guard = magic ? defender.res : defender.def;
  if (defender.shield > 0 && !magic) guard += 6;
  const t = terrainAt(map, defender.x, defender.y);
  let terrainDef = skill && skill.pierce ? 0 : (t ? t.def : 0);
  if (skill && skill.pierce) guard = Math.floor(guard / 2);
  const damage = Math.max(1, atkStat + power - guard - terrainDef);
  const avo = (skill && skill.pierce) ? 0 : (t ? t.avo : 0);
  const hit = clamp(88 + (attacker.spd - defender.spd) * 2 - avo + (skill ? 8 : 0), 35, 100);
  const crit = clamp(5 + Math.floor((attacker.spd - defender.spd) / 2) + (aCls.weapon === 'dagger' ? 10 : 0), 0, 45);
  // High ground accuracy bonus for the attacker.
  const at = terrainAt(map, fromX, fromY);
  const hitFinal = clamp(hit + (at && at.rangeBonus ? 10 : 0), 35, 100);
  return { damage, hit: hitFinal, crit, magic };
}

// Full exchange forecast shown before the player commits: strike + possible counter.
export function combatForecast(map, attacker, defender, skill = null, fromX = attacker.x, fromY = attacker.y) {
  const strike = strikeForecast(map, attacker, defender, skill, fromX, fromY);
  const d = manhattan(fromX, fromY, defender.x, defender.y);
  const [lo, hi] = weaponRange(map, defender);
  const canCounter = !defender.dead && d >= lo && d <= hi && !(skill && skill.kind === 'aoe');
  const counter = canCounter ? strikeForecast(map, defender, attacker, null) : null;
  // Faster units strike twice when they out-speed by 5+.
  const doubles = attacker.spd - defender.spd >= 5 && !skill;
  return { strike, counter, canCounter, doubles, lethal: strike.damage * (doubles ? 2 : 1) >= defender.hp };
}

// Resolve one strike with the RNG. Returns {hit, crit, damage}.
export function rollStrike(rng, forecast) {
  if (rng() * 100 >= forecast.hit) return { hit: false, crit: false, damage: 0 };
  const crit = rng() * 100 < forecast.crit;
  return { hit: true, crit, damage: forecast.damage * (crit ? 2 : 1) };
}

export function skillOf(unit) {
  const id = CLASSES[unit.cls].skill;
  return id ? { id, ...SKILLS[id] } : null;
}
export function skillReady(unit) {
  const s = skillOf(unit);
  if (!s) return false;
  return unit.mp >= Math.max(1, s.mp - (unit.mpDiscount || 0)) && (unit.cds[s.id] || 0) <= 0;
}

// Tiles covered by an AoE centred on (cx, cy) with Chebyshev radius.
export function aoeTiles(map, cx, cy, radius) {
  const out = [];
  const W = map.rows[0].length, H = map.rows.length;
  for (let y = cy - radius; y <= cy + radius; y++)
    for (let x = cx - radius; x <= cx + radius; x++)
      if (x >= 0 && y >= 0 && x < W && y < H) out.push({ x, y });
  return out;
}

// XP curve: level up every 100 XP; growth applied by the caller.
export function xpForKill(attacker, defender) {
  return 34 + Math.max(0, (defender.lvl - attacker.lvl)) * 8 + (CLASSES[defender.cls].boss ? 60 : 0);
}
export function xpForHit() { return 12; }
