// Emberfall Wardens — enemy AI. Each foe scores every reachable tile against
// every target it could strike from there (damage, kill bonus, focus on the
// wounded and on healers, terrain safety, boss AoE clustering), then picks the
// best plan. With nothing in reach it advances toward the nearest Warden,
// preferring defensive ground and staying out of obvious suicide tiles.

import { CLASSES } from './data.js';
import { moveRange, pathTo, weaponRange, strikeForecast, terrainAt, manhattan, key, skillOf, skillReady, aoeTiles } from './board.js';

function targetValue(foe, target, forecast) {
  let v = forecast.damage * (forecast.hit / 100) * 3;
  if (forecast.damage >= target.hp) v += 90;                    // secure the kill
  v += (1 - target.hp / target.maxHp) * 15;                     // focus the wounded
  if (CLASSES[target.cls].healer) v += 10;                      // hunt the cleric
  if (CLASSES[target.cls].magic) v += 5;                       // and the mage
  if (target.shield > 0) v -= 18;                               // avoid the bulwark
  return v;
}

// Plan one enemy's activation. Returns one of:
// {type:'attack', path, targetId, skill} | {type:'aoe', path, cx, cy, skill}
// {type:'move', path} | {type:'wait', path:[self]}
export function planEnemy(state, foe) {
  const { map, units } = state;
  const heroes = units.filter(u => !u.dead && u.side === 'player');
  if (!heroes.length) return { type: 'wait', path: [{ x: foe.x, y: foe.y }] };
  const reach = moveRange(map, units, foe);
  const skill = skillReady(foe) ? skillOf(foe) : null;
  let best = null;

  const consider = (score, plan) => { if (!best || score > best.score) best = { score, ...plan }; };

  for (const node of reach.values()) {
    const t = terrainAt(map, node.x, node.y);
    const groundBonus = (t.def * 4) + (t.avo / 5) - (t.burn ? 30 : 0);
    // Exposure: how many heroes could hit this tile next phase (rough threat).
    let exposure = 0;
    for (const h of heroes) {
      const [, hi] = weaponRange(map, h);
      if (manhattan(node.x, node.y, h.x, h.y) <= hi + CLASSES[h.cls].move - 2) exposure += 5;
    }
    const safety = groundBonus - exposure * (foe.hp < foe.maxHp * 0.35 ? 1.6 : 0.7);

    // Normal weapon attacks from this tile.
    const [lo, hi] = weaponRange(map, foe, node.x, node.y);
    for (const h of heroes) {
      const d = manhattan(node.x, node.y, h.x, h.y);
      if (d < lo || d > hi) continue;
      const f = strikeForecast(map, foe, h, null, node.x, node.y);
      let score = targetValue(foe, h, f) + safety;
      // Expected counter damage taken.
      const [clo, chi] = weaponRange(map, h);
      if (d >= clo && d <= chi) {
        const cf = strikeForecast(map, h, foe, null, h.x, h.y);
        score -= cf.damage * (cf.hit / 100) * 1.4;
        if (cf.damage >= foe.hp) score -= 60;
      }
      consider(score, { type: 'attack', path: pathTo(reach, node.x, node.y), targetId: h.id, skill: null, dest: node });
    }

    // Signature skill from this tile.
    if (skill && skill.kind === 'damage') {
      for (const h of heroes) {
        const d = manhattan(node.x, node.y, h.x, h.y);
        if (d < skill.range[0] || d > skill.range[1]) continue;
        const f = strikeForecast(map, foe, h, skill, node.x, node.y);
        consider(targetValue(foe, h, f) + 14 + safety,
          { type: 'attack', path: pathTo(reach, node.x, node.y), targetId: h.id, skill: skill.id, dest: node });
      }
    }
    if (skill && skill.kind === 'aoe') {
      // Try centring the blast on each hero (and between pairs) — value the cluster.
      for (const h of heroes) {
        const d = manhattan(node.x, node.y, h.x, h.y);
        if (d < skill.range[0] || d > skill.range[1]) continue;
        let score = safety - 4;
        for (const tile of aoeTiles(map, h.x, h.y, skill.radius)) {
          const victim = heroes.find(u => u.x === tile.x && u.y === tile.y);
          if (victim) {
            const f = strikeForecast(map, foe, victim, skill, node.x, node.y);
            score += targetValue(foe, victim, f) * 0.92;
          }
          const ally = units.find(u => !u.dead && u.side === 'enemy' && u !== foe && u.x === tile.x && u.y === tile.y);
          if (ally) score -= 34; // friendly fire is not worth it
        }
        consider(score, { type: 'aoe', path: pathTo(reach, node.x, node.y), cx: h.x, cy: h.y, skill: skill.id, dest: node });
      }
    }
  }

  if (best && best.score > -20) return best;

  // Aggro range: foes hold their ground until Wardens come near, so the horde
  // arrives in waves the player can bait and break instead of one swarm.
  const aggro = CLASSES[foe.cls].boss ? 8 : foe.cls === 'wraith' ? 9 : 7;
  const nearestHero = Math.min(...heroes.map(h => manhattan(foe.x, foe.y, h.x, h.y)));
  if (nearestHero > aggro) return { type: 'wait', path: [{ x: foe.x, y: foe.y }] };

  // Nothing worth striking: advance on the nearest hero, favouring good ground.
  let bestMove = null;
  for (const node of reach.values()) {
    const t = terrainAt(map, node.x, node.y);
    const nearest = Math.min(...heroes.map(h => manhattan(node.x, node.y, h.x, h.y)));
    let score = -nearest * 6 + t.def * 3 + t.avo / 6 - (t.burn ? 40 : 0);
    // Archers/hexers keep a little distance; melee closes in.
    const [, hi] = weaponRange(map, foe, node.x, node.y);
    if (hi >= 2 && nearest < 2) score -= 16;
    if (!bestMove || score > bestMove.score) bestMove = { score, node };
  }
  if (bestMove && (bestMove.node.x !== foe.x || bestMove.node.y !== foe.y)) {
    return { type: 'move', path: pathTo(reach, bestMove.node.x, bestMove.node.y), dest: bestMove.node };
  }
  return { type: 'wait', path: [{ x: foe.x, y: foe.y }] };
}

// Turn order for the HUD ribbon: heroes first (by speed), then foes (boss first).
export function turnOrder(units) {
  const alive = units.filter(u => !u.dead);
  const heroes = alive.filter(u => u.side === 'player').sort((a, b) => b.spd - a.spd);
  const foes = alive.filter(u => u.side === 'enemy')
    .sort((a, b) => (CLASSES[b.cls].boss ? 1 : 0) - (CLASSES[a.cls].boss ? 1 : 0) || b.spd - a.spd);
  return [...heroes, ...foes];
}
