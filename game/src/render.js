// Emberfall Wardens — all canvas rendering: a dusk sky-island battlefield in
// isometric view, hand-drawn vector units and terrain, HUD panels, turn-order
// ribbon, damage forecasts and every screen (title, intro, victory, help).
// Uses only a small, portable subset of the Canvas2D API.

import { TILE_W, TILE_H, VIEW_W, VIEW_H, CLASSES, SKILLS, TERRAIN, MAPS, BOONS, DIFFICULTIES } from './data.js';
import { terrainAt, terrainChar, key, manhattan, skillOf } from './board.js';
import { turnOrder } from './ai.js';

export const ORIGIN_X = 594;
export const ORIGIN_Y = 118;

// Screen position of a tile centre (before elevation).
export function iso(x, y) {
  return { x: ORIGIN_X + (x - y) * (TILE_W / 2), y: ORIGIN_Y + (x + y) * (TILE_H / 2) };
}
export function tileCenter(map, x, y) {
  const p = iso(x, y);
  const t = terrainAt(map, x, y);
  return { x: p.x, y: p.y - (t ? t.elev : 0) };
}
// Inverse pick: test the 9 nearest candidate tiles, nearest centre wins.
export function pickTile(map, px, py) {
  const dx = (px - ORIGIN_X) / (TILE_W / 2);
  const dy = (py - ORIGIN_Y) / (TILE_H / 2);
  const cx = Math.round((dx + dy) / 2), cy = Math.round((dy - dx) / 2);
  let best = null, bestD = 1e9;
  for (let y = cy - 2; y <= cy + 2; y++) for (let x = cx - 2; x <= cx + 2; x++) {
    if (x < 0 || y < 0 || x >= map.rows[0].length || y >= map.rows.length) continue;
    const c = tileCenter(map, x, y);
    const d = ((px - c.x) / (TILE_W / 2)) ** 2 + ((py - c.y) / (TILE_H / 2)) ** 2;
    if (d < bestD) { bestD = d; best = { x, y }; }
  }
  return bestD <= 1.6 ? best : null;
}

// Deterministic per-tile hash for texture detail (stable between frames).
function hash(x, y, salt = 0) {
  let h = (x * 73856093) ^ (y * 19349663) ^ (salt * 83492791);
  h = (h ^ (h >> 13)) * 1274126177;
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

export function rr(ctx, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}
function diamond(ctx, cx, cy, w = TILE_W, h = TILE_H) {
  ctx.beginPath();
  ctx.moveTo(cx, cy - h / 2); ctx.lineTo(cx + w / 2, cy);
  ctx.lineTo(cx, cy + h / 2); ctx.lineTo(cx - w / 2, cy);
  ctx.closePath();
}
function poly(ctx, pts) {
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
  ctx.closePath();
}
function circle(ctx, x, y, r) { ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); }
function ellipse(ctx, x, y, rx, ry) { ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); }

export function text(ctx, str, x, y, { size = 14, weight = 600, color = '#f3e9d2', align = 'left', font = 'sans', alpha = 1, spacing = 0 } = {}) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.font = `${weight} ${size}px ${font === 'serif' ? "Georgia, 'Times New Roman', serif" : "system-ui, 'Segoe UI', sans-serif"}`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(12,8,10,0.55)';
  ctx.fillText(str, x + 1, y + 1.4);
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
  ctx.restore();
}

// ---------------------------------------------------------------- sky & island
function drawSky(ctx, t, mood = 'dusk') {
  const g = ctx.createLinearGradient(0, 0, 0, VIEW_H);
  if (mood === 'title') {
    g.addColorStop(0, '#171233'); g.addColorStop(0.42, '#3c2350');
    g.addColorStop(0.72, '#8e3b4e'); g.addColorStop(1, '#e07a3b');
  } else {
    g.addColorStop(0, '#1b1c3a'); g.addColorStop(0.45, '#43304f');
    g.addColorStop(0.78, '#7d4453'); g.addColorStop(1, '#c96a3b');
  }
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // stars in the upper sky
  for (let i = 0; i < 90; i++) {
    const sx = hash(i, 7) * VIEW_W, sy = hash(i, 13) * 300;
    const tw = 0.35 + 0.65 * Math.abs(Math.sin(t * 0.7 + i * 1.7));
    ctx.save(); ctx.globalAlpha = tw * (1 - sy / 340) * 0.9;
    ctx.fillStyle = '#ffeecf';
    circle(ctx, sx, sy, hash(i, 3) * 1.5 + 0.5); ctx.fill();
    ctx.restore();
  }
  // low ember sun with halo
  const sunX = 1052, sunY = 128;
  const halo = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
  halo.addColorStop(0, 'rgba(255,196,110,0.85)');
  halo.addColorStop(0.35, 'rgba(255,140,70,0.32)');
  halo.addColorStop(1, 'rgba(255,120,60,0)');
  ctx.fillStyle = halo; circle(ctx, sunX, sunY, 190); ctx.fill();
  ctx.fillStyle = '#ffd98a'; circle(ctx, sunX, sunY, 40); ctx.fill();
  ctx.fillStyle = '#fff3c4'; circle(ctx, sunX, sunY, 31); ctx.fill();

  // distant floating islets (silhouettes with tiny pines)
  for (const [ix, iy, s, ph] of [[120, 210, 1, 0], [1160, 300, 0.8, 2], [210, 430, 0.6, 4], [1090, 500, 0.55, 1]]) {
    const bob = Math.sin(t * 0.35 + ph) * 5;
    ctx.save(); ctx.translate(ix, iy + bob); ctx.scale(s, s);
    ctx.globalAlpha = 0.75;
    ctx.fillStyle = '#2c2140';
    poly(ctx, [[-58, 0], [58, 0], [26, 30], [0, 62], [-28, 30]]); ctx.fill();
    ctx.fillStyle = '#3d5c46';
    ellipse(ctx, 0, -2, 58, 13); ctx.fill();
    ctx.fillStyle = '#24402c';
    for (const px of [-34, -8, 20, 40]) {
      poly(ctx, [[px - 8, -6], [px + 8, -6], [px, -30 - hash(px, 1) * 12]]); ctx.fill();
    }
    ctx.restore();
  }
  // drifting cloud banks
  for (let i = 0; i < 7; i++) {
    const speed = 6 + i * 2.2;
    const cx = ((hash(i, 21) * 1500 + t * speed) % 1560) - 140;
    const cy = 70 + hash(i, 31) * 560;
    ctx.save();
    ctx.globalAlpha = cy > 480 ? 0.26 : 0.15;
    ctx.fillStyle = cy > 480 ? '#f2c49b' : '#cdb8d9';
    ellipse(ctx, cx, cy, 92, 17); ctx.fill();
    ellipse(ctx, cx - 46, cy + 7, 56, 13); ctx.fill();
    ellipse(ctx, cx + 52, cy + 6, 62, 14); ctx.fill();
    ellipse(ctx, cx - 18, cy - 10, 48, 14); ctx.fill();
    ellipse(ctx, cx + 30, cy - 8, 40, 12); ctx.fill();
    ctx.restore();
  }
  // rising embers in the air
  for (let i = 0; i < 42; i++) {
    const ex = (hash(i, 41) * VIEW_W + Math.sin(t * 0.6 + i) * 22 + VIEW_W) % VIEW_W;
    const ey = VIEW_H - ((hash(i, 43) * VIEW_H + t * (14 + hash(i, 47) * 22)) % VIEW_H);
    ctx.save();
    ctx.globalAlpha = 0.25 + 0.55 * Math.abs(Math.sin(t * 1.6 + i * 2.3));
    ctx.fillStyle = i % 3 ? '#ffb34b' : '#ffd98a';
    circle(ctx, ex, ey, 1.3 + hash(i, 53) * 1.7); ctx.fill();
    ctx.restore();
  }
}

// Rock underside of the sky-island beneath the board.
function drawIslandBase(ctx, map, t) {
  const W = map.rows[0].length, H = map.rows.length;
  const top = iso(0, 0), right = iso(W - 1, 0), bottom = iso(W - 1, H - 1), left = iso(0, H - 1);
  const cx = (top.x + bottom.x) / 2;
  const rimY = bottom.y + 26;
  ctx.save();
  // soft shadow cloud far below
  ctx.globalAlpha = 0.3; ctx.fillStyle = '#2c1a2e';
  ellipse(ctx, cx, rimY + 196, 330, 34); ctx.fill();
  ctx.globalAlpha = 1;
  // cliff body: layered strata tapering to a point
  const cliff = ctx.createLinearGradient(0, left.y, 0, rimY + 190);
  cliff.addColorStop(0, '#5c4356'); cliff.addColorStop(0.5, '#46304a'); cliff.addColorStop(1, '#2c1e38');
  ctx.fillStyle = cliff;
  poly(ctx, [
    [left.x - 26, left.y + 6], [bottom.x, rimY], [right.x + 26, right.y + 6],
    [right.x - 60, right.y + 92], [cx + 90, rimY + 128], [cx, rimY + 198],
    [cx - 110, rimY + 120], [left.x + 54, left.y + 96],
  ]);
  ctx.fill();
  // strata lines
  ctx.strokeStyle = 'rgba(20,12,26,0.5)'; ctx.lineWidth = 3;
  for (let i = 1; i <= 4; i++) {
    const yy = left.y + 26 + i * 34;
    const inset = i * 44;
    ctx.beginPath();
    ctx.moveTo(left.x - 10 + inset, yy + 40);
    ctx.quadraticCurveTo(cx, yy + 84, right.x + 10 - inset, yy - 6);
    ctx.stroke();
  }
  // glowing ember crystals in the rock
  for (let i = 0; i < 9; i++) {
    const kx = cx + (hash(i, 61) - 0.5) * 430;
    const ky = rimY + 16 + hash(i, 67) * 120;
    const glow = 0.55 + 0.45 * Math.sin(t * 2 + i * 1.9);
    ctx.save(); ctx.globalAlpha = glow;
    ctx.fillStyle = '#ff9a4b';
    poly(ctx, [[kx, ky - 9], [kx + 5, ky], [kx, ky + 10], [kx - 5, ky]]); ctx.fill();
    ctx.fillStyle = '#ffd98a';
    poly(ctx, [[kx, ky - 5], [kx + 2.6, ky], [kx, ky + 5], [kx - 2.6, ky]]); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

// ---------------------------------------------------------------- terrain
const TILE_COLORS = {
  '.': ['#5d8a4e', '#527c44'], 'r': ['#b09a6d', '#a18a5e'], 'F': ['#47703f', '#3e6338'],
  'H': ['#7d9a52', '#708a49'], 'M': ['#6b6274', '#5d5468'], 'W': ['#2e6f8e', '#27637f'],
  'B': ['#9a7448', '#8a663e'], 'V': ['#6d9455', '#60854b'], 'T': ['#7d8a5c', '#6f7c51'],
  'L': ['#4a2a26', '#3e2320'], 'C': ['#7a7284', '#6a6376'], 'G': ['#8a7a5c', '#7a6a4f'],
  'S': ['#8a7a72', '#7c6c64'], 'K': ['#9a7a52', '#8a6c46'],
};

function drawPine(ctx, x, y, s, dark) {
  ctx.fillStyle = '#4a3220';
  ctx.fillRect(x - 1.6 * s, y - 6 * s, 3.2 * s, 7 * s);
  const greens = dark ? ['#23402c', '#2c4f36', '#356040'] : ['#2c5c3a', '#37704a', '#42855a'];
  for (let i = 0; i < 3; i++) {
    const w = (15 - i * 3.6) * s, top = y - (16 + i * 10) * s, bot = y - (4 + i * 9) * s;
    ctx.fillStyle = greens[i];
    poly(ctx, [[x - w / 2, bot], [x + w / 2, bot], [x, top]]); ctx.fill();
  }
  ctx.fillStyle = 'rgba(255,217,138,0.75)';
  circle(ctx, x, y - 37 * s, 1.7 * s); ctx.fill();
}

function drawTile(ctx, map, x, y, t) {
  const ch = terrainChar(map, x, y);
  const terr = TERRAIN[ch];
  const c = tileCenter(map, x, y);
  const [c1, c2] = TILE_COLORS[ch] || TILE_COLORS['.'];
  const checker = (x + y) % 2 === 0;

  // extruded side faces (south-west / south-east) for depth
  const depth = 9 + Math.max(0, terr.elev) * 0.55;
  ctx.fillStyle = shade(c2, -34);
  poly(ctx, [[c.x - TILE_W / 2, c.y], [c.x, c.y + TILE_H / 2], [c.x, c.y + TILE_H / 2 + depth], [c.x - TILE_W / 2, c.y + depth]]); ctx.fill();
  ctx.fillStyle = shade(c2, -52);
  poly(ctx, [[c.x + TILE_W / 2, c.y], [c.x, c.y + TILE_H / 2], [c.x, c.y + TILE_H / 2 + depth], [c.x + TILE_W / 2, c.y + depth]]); ctx.fill();

  // top face
  const g = ctx.createLinearGradient(c.x, c.y - TILE_H / 2, c.x, c.y + TILE_H / 2);
  g.addColorStop(0, shade(checker ? c1 : c2, 10));
  g.addColorStop(1, shade(checker ? c1 : c2, -8));
  ctx.fillStyle = g;
  diamond(ctx, c.x, c.y); ctx.fill();
  ctx.strokeStyle = 'rgba(24,16,20,0.28)'; ctx.lineWidth = 1;
  diamond(ctx, c.x, c.y); ctx.stroke();

  const h1 = hash(x, y, 1), h2 = hash(x, y, 2), h3 = hash(x, y, 3);
  ctx.save();
  if (ch === '.' || ch === 'V' || ch === 'T') {           // grass tufts + flowers
    ctx.strokeStyle = 'rgba(38,74,34,0.8)'; ctx.lineWidth = 1.6;
    for (let i = 0; i < 4; i++) {
      const gx = c.x + (hash(x, y, 10 + i) - 0.5) * 40, gy = c.y + (hash(x, y, 20 + i) - 0.5) * 16;
      ctx.beginPath(); ctx.moveTo(gx, gy); ctx.lineTo(gx - 2, gy - 5); ctx.moveTo(gx + 2, gy); ctx.lineTo(gx + 3.4, gy - 5.4); ctx.stroke();
    }
    if (h1 > 0.55) { ctx.fillStyle = h2 > 0.5 ? '#ffd98a' : '#f2a7c3'; circle(ctx, c.x + (h2 - 0.5) * 34, c.y + (h3 - 0.5) * 14, 1.9); ctx.fill(); }
  } else if (ch === 'F') {                                 // pinewood cluster
    drawPine(ctx, c.x - 13 + h1 * 6, c.y + 3, 0.92, false);
    drawPine(ctx, c.x + 12 - h2 * 5, c.y + 5, 0.78, true);
    drawPine(ctx, c.x + (h3 - 0.5) * 10, c.y - 3, 1.05, false);
  } else if (ch === 'H') {                                 // high hill contours
    ctx.strokeStyle = 'rgba(70,96,44,0.75)'; ctx.lineWidth = 2;
    diamond(ctx, c.x, c.y - 2, TILE_W * 0.62, TILE_H * 0.62); ctx.stroke();
    diamond(ctx, c.x, c.y - 4, TILE_W * 0.34, TILE_H * 0.34); ctx.stroke();
    drawPine(ctx, c.x + 15, c.y + 2, 0.62, true);
    ctx.fillStyle = '#9a9484'; circle(ctx, c.x - 14, c.y + 4, 3.4); ctx.fill();
    circle(ctx, c.x - 9, c.y + 6, 2.4); ctx.fill();
  } else if (ch === 'M') {                                 // crag peak with snow
    ctx.fillStyle = '#575064';
    poly(ctx, [[c.x - 24, c.y + 6], [c.x + 24, c.y + 6], [c.x + 3, c.y - 38]]); ctx.fill();
    ctx.fillStyle = '#6e6478';
    poly(ctx, [[c.x - 24, c.y + 6], [c.x + 3, c.y - 38], [c.x - 2, c.y + 6]]); ctx.fill();
    ctx.fillStyle = '#eef2f5';
    poly(ctx, [[c.x - 4, c.y - 27], [c.x + 3, c.y - 38], [c.x + 9, c.y - 26], [c.x + 3, c.y - 21], [c.x - 1, c.y - 24]]); ctx.fill();
  } else if (ch === 'W') {                                 // river with shimmer
    ctx.strokeStyle = 'rgba(190,230,245,0.75)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = c.y - 7 + i * 7;
      const off = Math.sin(t * 2.2 + x * 1.3 + y + i * 2) * 4;
      ctx.beginPath();
      ctx.moveTo(c.x - 17 + off, wy);
      ctx.quadraticCurveTo(c.x - 6 + off, wy - 3.4, c.x + 4 + off, wy);
      ctx.quadraticCurveTo(c.x + 12 + off, wy + 3, c.x + 19 + off, wy - 1);
      ctx.stroke();
    }
    ctx.fillStyle = 'rgba(255,240,200,0.5)';
    circle(ctx, c.x + (h1 - 0.5) * 30, c.y + (h2 - 0.5) * 12, 1.6); ctx.fill();
  } else if (ch === 'B' || ch === 'K') {                   // bridge / dock planks
    ctx.strokeStyle = 'rgba(74,50,28,0.85)'; ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath(); ctx.moveTo(c.x + i * 11 - 8, c.y + 7); ctx.lineTo(c.x + i * 11 + 8, c.y - 7); ctx.stroke();
    }
    ctx.fillStyle = '#6e4f2c';
    ctx.fillRect(c.x - 27, c.y - 3, 4, 10); ctx.fillRect(c.x + 23, c.y - 3, 4, 10);
    circle(ctx, c.x - 25, c.y - 4, 3); ctx.fill(); circle(ctx, c.x + 25, c.y - 4, 3); ctx.fill();
  } else if (ch === 'V') {                                 // village cottage
    ctx.fillStyle = '#e6d7b8'; ctx.fillRect(c.x - 13, c.y - 16, 26, 17);
    ctx.fillStyle = '#b8a37e'; ctx.fillRect(c.x + 4, c.y - 16, 9, 17);
    ctx.fillStyle = '#a34a38';
    poly(ctx, [[c.x - 17, c.y - 15], [c.x + 17, c.y - 15], [c.x, c.y - 30]]); ctx.fill();
    ctx.fillStyle = '#8e3b2e';
    poly(ctx, [[c.x, c.y - 30], [c.x + 17, c.y - 15], [c.x, c.y - 15]]); ctx.fill();
    ctx.fillStyle = '#5c3a22'; ctx.fillRect(c.x - 3.6, c.y - 10, 7.2, 11);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(c.x - 10.5, c.y - 12, 5, 5); ctx.fillRect(c.x + 6, c.y - 12, 5, 5);
    ctx.strokeStyle = 'rgba(92,58,34,0.9)'; ctx.lineWidth = 1;
    ctx.strokeRect(c.x - 10.5, c.y - 12, 5, 5); ctx.strokeRect(c.x + 6, c.y - 12, 5, 5);
  } else if (ch === 'T') {                                 // watchtower
    ctx.fillStyle = '#8a8296'; ctx.fillRect(c.x - 10, c.y - 34, 20, 36);
    ctx.fillStyle = '#6e6478'; ctx.fillRect(c.x + 2, c.y - 34, 8, 36);
    ctx.strokeStyle = 'rgba(40,34,48,0.55)'; ctx.lineWidth = 1.2;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(c.x - 10, c.y - 26 + i * 8); ctx.lineTo(c.x + 10, c.y - 26 + i * 8); ctx.stroke(); }
    ctx.fillStyle = '#5d5468';
    for (const bx of [-11, -4, 3]) ctx.fillRect(c.x + bx, c.y - 40, 6, 7);
    ctx.fillStyle = '#ffd98a'; ctx.fillRect(c.x - 3, c.y - 24, 6, 8);
    // banner
    const wave = Math.sin(t * 3 + x) * 2.4;
    ctx.strokeStyle = '#4a3220'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(c.x, c.y - 40); ctx.lineTo(c.x, c.y - 56); ctx.stroke();
    ctx.fillStyle = '#2e6f8e';
    poly(ctx, [[c.x, c.y - 56], [c.x + 17, c.y - 51 + wave], [c.x, c.y - 45]]); ctx.fill();
    ctx.fillStyle = '#e8b34b'; circle(ctx, c.x + 5, c.y - 50.6 + wave * 0.4, 2.4); ctx.fill();
  } else if (ch === 'L') {                                 // emberflow lava
    const pulse = 0.72 + 0.28 * Math.sin(t * 2.6 + x * 2.1 + y * 1.4);
    ctx.save(); ctx.globalAlpha = pulse;
    ctx.strokeStyle = '#ff7a3b'; ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.moveTo(c.x - 22, c.y + 3); ctx.quadraticCurveTo(c.x - 6, c.y - 6, c.x + 6, c.y + 1);
    ctx.quadraticCurveTo(c.x + 15, c.y + 5, c.x + 23, c.y - 2); ctx.stroke();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(c.x - 14, c.y - 4); ctx.quadraticCurveTo(c.x, c.y + 3, c.x + 15, c.y - 5); ctx.stroke();
    ctx.fillStyle = '#ffb34b';
    circle(ctx, c.x + (h1 - 0.5) * 30, c.y + (h2 - 0.5) * 12, 2.6); ctx.fill();
    ctx.restore();
  } else if (ch === 'C') {                                 // gate wall block
    ctx.fillStyle = '#8a8296'; ctx.fillRect(c.x - 24, c.y - 30, 48, 32);
    ctx.fillStyle = '#6e6478'; ctx.fillRect(c.x + 8, c.y - 30, 16, 32);
    ctx.strokeStyle = 'rgba(40,34,48,0.5)'; ctx.lineWidth = 1.3;
    for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.moveTo(c.x - 24, c.y - 22 + i * 8); ctx.lineTo(c.x + 24, c.y - 22 + i * 8); ctx.stroke(); }
    ctx.fillStyle = '#5d5468';
    for (const bx of [-24, -9, 6]) ctx.fillRect(c.x + bx, c.y - 38, 9, 9);
    ctx.fillStyle = 'rgba(255,150,70,0.85)';
    circle(ctx, c.x - 14 + h1 * 26, c.y - 12, 1.8); ctx.fill();
  } else if (ch === 'G') {                                 // the Ember Gate arch
    ctx.fillStyle = '#6e6478';
    ctx.fillRect(c.x - 26, c.y - 44, 11, 46); ctx.fillRect(c.x + 15, c.y - 44, 11, 46);
    ctx.fillStyle = '#8a8296'; ctx.fillRect(c.x - 30, c.y - 54, 60, 13);
    ctx.fillStyle = '#5d5468'; ctx.fillRect(c.x - 30, c.y - 54, 60, 4);
    ctx.fillStyle = '#2c1e38';
    ctx.beginPath(); ctx.arc(c.x, c.y - 18, 15, Math.PI, 0); ctx.lineTo(c.x + 15, c.y + 2); ctx.lineTo(c.x - 15, c.y + 2); ctx.closePath(); ctx.fill();
    const glow = 0.6 + 0.4 * Math.sin(t * 3.2);
    ctx.save(); ctx.globalAlpha = glow; ctx.fillStyle = '#ffb34b';
    circle(ctx, c.x, c.y - 46, 5); ctx.fill();
    ctx.fillStyle = '#ffd98a'; circle(ctx, c.x, c.y - 46, 2.8); ctx.fill();
    ctx.restore();
    for (const bx of [-20, 20]) { // braziers
      ctx.fillStyle = '#4a3220'; ctx.fillRect(c.x + bx - 2, c.y - 6, 4, 8);
      ctx.save(); ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 6 + bx);
      ctx.fillStyle = '#ff7a3b';
      poly(ctx, [[c.x + bx - 4.6, c.y - 6], [c.x + bx + 4.6, c.y - 6], [c.x + bx, c.y - 17 - Math.sin(t * 7 + bx) * 2]]); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      poly(ctx, [[c.x + bx - 2.2, c.y - 6], [c.x + bx + 2.2, c.y - 6], [c.x + bx, c.y - 12]]); ctx.fill();
      ctx.restore();
    }
  } else if (ch === 'r') {                                 // old road stones
    ctx.fillStyle = 'rgba(120,100,70,0.8)';
    for (let i = 0; i < 4; i++) { ellipse(ctx, c.x + (hash(x, y, 30 + i) - 0.5) * 36, c.y + (hash(x, y, 40 + i) - 0.5) * 14, 3.4, 1.9); ctx.fill(); }
  } else if (ch === 'S') {                                 // ashfield: grey drifts + embers
    ctx.fillStyle = 'rgba(70,58,54,0.65)';
    ellipse(ctx, c.x - 9 + h1 * 16, c.y + 2, 11, 4); ctx.fill();
    ellipse(ctx, c.x + 8 - h2 * 12, c.y - 3, 8, 3.2); ctx.fill();
    ctx.save(); ctx.globalAlpha = 0.5 + 0.5 * Math.sin(t * 2 + x * 3 + y);
    ctx.fillStyle = '#ff9a4b'; circle(ctx, c.x + (h3 - 0.5) * 34, c.y + (h1 - 0.5) * 14, 1.7); ctx.fill();
    ctx.restore();
    if (h2 > 0.62) { // charred stump
      ctx.strokeStyle = '#33241e'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(c.x + 13, c.y + 4); ctx.lineTo(c.x + 11, c.y - 9); ctx.moveTo(c.x + 12, c.y - 5); ctx.lineTo(c.x + 18, c.y - 12); ctx.stroke();
    }
  }
  ctx.restore();
}

// Lighten/darken a #rrggbb colour by amount (-255..255).
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 0xff) + amt));
  const b = Math.max(0, Math.min(255, (n & 0xff) + amt));
  return `rgb(${r},${g},${b})`;
}

// ---------------------------------------------------------------- units
// A chibi vector figure per class: distinct silhouette, weapon, headgear and
// palette so every unit reads at a glance even shrunk to thumbnail size.
export function drawUnitFigure(ctx, unit, cx, cy, scale, t, opts = {}) {
  const cls = CLASSES[unit.cls];
  const pal = cls.palette;
  const flip = opts.flip != null ? opts.flip : (unit.side === 'enemy' ? -1 : 1);
  const bob = opts.still ? 0 : Math.sin(t * 2.4 + (unit.bobPhase || 0)) * 1.6;
  const s = scale * (cls.big ? 1.22 : 1) * (cls.boss ? 1.14 : 1);
  ctx.save();
  ctx.translate(cx, cy + bob);
  ctx.scale(s * flip, s);
  if (unit.cls === 'wraith') ctx.globalAlpha = 0.88;
  const lunge = unit.lungeT > 0 ? Math.sin((1 - unit.lungeT / 0.32) * Math.PI) * 13 : 0;
  ctx.translate(lunge, 0);

  if (cls.mounted) drawHorse(ctx, pal, t, unit);
  const hipY = cls.mounted ? -26 : -14;

  // cape behind
  if (['knight', 'mage', 'ashlord', 'hexer'].includes(unit.cls)) {
    ctx.fillStyle = shade(pal.cloth, -12);
    const sway = Math.sin(t * 2 + (unit.bobPhase || 0)) * 2.4;
    poly(ctx, [[-6, hipY - 16], [4, hipY - 18], [10 + sway, hipY + 13], [-13 + sway, hipY + 12]]); ctx.fill();
  }
  // legs / robe / wispy tail
  if (unit.cls === 'wraith') {
    ctx.fillStyle = pal.cloth;
    poly(ctx, [[-8, hipY], [8, hipY], [11, hipY + 16], [4, hipY + 11], [0, hipY + 18], [-5, hipY + 11], [-11, hipY + 15]]); ctx.fill();
  } else if (['mage', 'cleric', 'hexer'].includes(unit.cls)) {
    const g = ctx.createLinearGradient(0, hipY - 14, 0, hipY + 16);
    g.addColorStop(0, pal.main); g.addColorStop(1, shade(pal.main, -42));
    ctx.fillStyle = g;
    poly(ctx, [[-7, hipY - 13], [7, hipY - 13], [12, hipY + 15], [-12, hipY + 15]]); ctx.fill();
    ctx.fillStyle = pal.trim; ctx.fillRect(-12, hipY + 12.4, 24, 2.8);
  } else if (!cls.mounted) {
    ctx.fillStyle = shade(pal.cloth, 6);
    ctx.fillRect(-7.4, hipY - 2, 6, 13); ctx.fillRect(1.6, hipY - 2, 6, 13);
    ctx.fillStyle = '#3a2a1c';
    ctx.fillRect(-8.4, hipY + 10, 8, 4); ctx.fillRect(1.2, hipY + 10, 8, 4);
  }
  // torso
  const tg = ctx.createLinearGradient(-9, hipY - 20, 9, hipY);
  tg.addColorStop(0, shade(pal.main, 26)); tg.addColorStop(0.55, pal.main); tg.addColorStop(1, shade(pal.main, -34));
  ctx.fillStyle = tg;
  poly(ctx, [[-8.6, hipY - 19], [8.6, hipY - 19], [7, hipY - 1], [-7, hipY - 1]]); ctx.fill();
  ctx.fillStyle = pal.trim; ctx.fillRect(-7.6, hipY - 4.6, 15.2, 3);          // belt
  ctx.fillStyle = shade(pal.trim, 30); ctx.fillRect(-2, hipY - 4.8, 4, 3.4);   // buckle
  if (['knight', 'brute', 'ashlord', 'thrall'].includes(unit.cls)) {          // chest plate
    ctx.fillStyle = 'rgba(230,235,240,0.32)';
    poly(ctx, [[-6.4, hipY - 18], [6.4, hipY - 18], [4.6, hipY - 7], [-4.6, hipY - 7]]); ctx.fill();
    ctx.fillStyle = pal.trim; circle(ctx, 0, hipY - 13.4, 2.6); ctx.fill();
  }
  if (unit.cls === 'archer') {                                                 // quiver strap
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(-7, hipY - 18); ctx.lineTo(7, hipY - 5); ctx.stroke();
  }
  // arms
  ctx.strokeStyle = shade(pal.main, -16); ctx.lineWidth = 5.4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-7.6, hipY - 16); ctx.lineTo(-12.4, hipY - 6); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(7.6, hipY - 16); ctx.lineTo(12.6, hipY - 8); ctx.stroke();
  ctx.fillStyle = pal.skin;
  circle(ctx, -12.8, hipY - 5, 3); ctx.fill();
  circle(ctx, 13, hipY - 7.4, 3); ctx.fill();

  drawWeapon(ctx, unit, pal, hipY, t);
  if (unit.cls === 'knight') {                                                 // kite shield
    ctx.fillStyle = '#31517d';
    poly(ctx, [[-19, hipY - 18], [-7, hipY - 18], [-8, hipY - 2], [-13, hipY + 6], [-18, hipY - 2]]); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2;
    poly(ctx, [[-19, hipY - 18], [-7, hipY - 18], [-8, hipY - 2], [-13, hipY + 6], [-18, hipY - 2]]); ctx.stroke();
    ctx.fillStyle = '#e8b34b'; circle(ctx, -13, hipY - 11, 3.4); ctx.fill();
    ctx.fillStyle = '#fff3c4'; circle(ctx, -13, hipY - 11, 1.7); ctx.fill();
  }

  // head
  const headY = hipY - 27;
  ctx.fillStyle = pal.skin; circle(ctx, 0, headY, 8.6); ctx.fill();
  ctx.fillStyle = 'rgba(0,0,0,0.12)'; circle(ctx, 3.4, headY + 2.4, 6.4); ctx.fill();
  ctx.fillStyle = pal.skin; circle(ctx, -0.8, headY - 0.6, 8); ctx.fill();
  // eyes (determined brows)
  ctx.fillStyle = '#241a14';
  circle(ctx, 3.4, headY + 0.6, 1.25); ctx.fill();
  circle(ctx, -2.6, headY + 0.6, 1.25); ctx.fill();
  ctx.strokeStyle = 'rgba(36,26,20,0.85)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.moveTo(1.8, headY - 2.6); ctx.lineTo(5, headY - 1.8); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-4.2, headY - 1.8); ctx.lineTo(-1, headY - 2.6); ctx.stroke();
  if (unit.side === 'enemy') { ctx.fillStyle = '#ff5a3b'; circle(ctx, 3.4, headY + 0.6, 0.75); ctx.fill(); circle(ctx, -2.6, headY + 0.6, 0.75); ctx.fill(); }

  drawHeadgear(ctx, unit, pal, headY, t);
  ctx.restore();
}

function drawHorse(ctx, pal, t, unit) {
  const trot = unit.moving ? Math.sin(t * 16) * 3 : 0;
  ctx.fillStyle = '#7a5a3e';
  ellipse(ctx, -2, -19, 21, 10.5); ctx.fill();                                  // body
  ctx.fillStyle = '#8a6847';
  ellipse(ctx, -4, -22, 18, 8.6); ctx.fill();
  poly(ctx, [[13, -27], [24, -36], [29, -31], [20, -19]]); ctx.fill();        // neck+head
  ctx.fillStyle = '#6e4f2c';
  poly(ctx, [[16, -34], [20, -42], [23, -34]]); ctx.fill();                    // ear
  ctx.fillStyle = '#3a2a1c';                                                  // mane + tail
  poly(ctx, [[11, -28], [19, -39], [15, -24], [9, -18]]); ctx.fill();
  const sway = Math.sin(t * 3 + (unit.bobPhase || 0)) * 3;
  poly(ctx, [[-21, -24], [-29 + sway, -8], [-24, -6], [-18, -18]]); ctx.fill();
  ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 4.6; ctx.lineCap = 'round';     // legs
  for (const [lx, ph] of [[-15, 0], [-8, 1], [9, 1], [15, 0]]) {
    ctx.beginPath(); ctx.moveTo(lx, -13);
    ctx.lineTo(lx + (ph ? trot : -trot), 0); ctx.stroke();
  }
  ctx.fillStyle = pal.main;                                                    // saddle blanket
  poly(ctx, [[-11, -27], [7, -27], [9, -15], [-13, -15]]); ctx.fill();
  ctx.fillStyle = pal.trim; ctx.fillRect(-12.4, -16.6, 21, 2.6);
  ctx.fillStyle = '#4a3220'; ellipse(ctx, -2, -28.6, 8, 3.6); ctx.fill();      // saddle
}

function drawWeapon(ctx, unit, pal, hipY, t) {
  const w = CLASSES[unit.cls].weapon;
  const hx = 13, hy = hipY - 7.4;
  ctx.save();
  if (w === 'sword') {
    ctx.translate(hx, hy); ctx.rotate(-0.5);
    ctx.fillStyle = '#d9e2ea'; poly(ctx, [[-2, 0], [2, 0], [1.2, -24], [0, -29], [-1.2, -24]]); ctx.fill();
    ctx.fillStyle = '#aebfcc'; poly(ctx, [[0, 0], [2, 0], [1.2, -24], [0, -29]]); ctx.fill();
    ctx.fillStyle = pal.trim; ctx.fillRect(-5.4, -1.6, 10.8, 3);
    ctx.fillStyle = '#4a3220'; ctx.fillRect(-1.6, 1.4, 3.2, 6);
    ctx.fillStyle = '#ff7a3b'; circle(ctx, 0, 8.6, 2.2); ctx.fill();
  } else if (w === 'lance') {
    ctx.translate(hx, hy); ctx.rotate(0.62);
    ctx.strokeStyle = '#8a6847'; ctx.lineWidth = 3.4;
    ctx.beginPath(); ctx.moveTo(0, 14); ctx.lineTo(0, -34); ctx.stroke();
    ctx.fillStyle = '#d9e2ea'; poly(ctx, [[-3, -32], [3, -32], [0, -44]]); ctx.fill();
    ctx.fillStyle = '#31517d';                                                  // pennant
    const wave = Math.sin(t * 5 + (unit.bobPhase || 0)) * 2;
    poly(ctx, [[0, -32], [15, -28 + wave], [0, -23]]); ctx.fill();
  } else if (w === 'bow') {
    ctx.translate(hx + 2, hy - 4); ctx.rotate(0.12);
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(0, 0, 17, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,230,210,0.9)'; ctx.lineWidth = 1.1;
    const ex = Math.cos(1.25) * 17, ey = Math.sin(1.25) * 17;
    ctx.beginPath(); ctx.moveTo(ex, -ey); ctx.lineTo(ex - 4, 0); ctx.lineTo(ex, ey); ctx.stroke();
    ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.moveTo(ex - 4, 0); ctx.lineTo(ex + 13, 0); ctx.stroke();
    ctx.fillStyle = '#d9d9d9'; poly(ctx, [[ex + 18, 0], [ex + 11, -2.6], [ex + 11, 2.6]]); ctx.fill();
  } else if (w === 'tome') {
    ctx.translate(hx - 1, hy - 2); ctx.rotate(-0.18);
    ctx.fillStyle = shade(pal.main, -30); ctx.fillRect(-7, -9, 14, 17);
    ctx.fillStyle = '#f3e9d2'; ctx.fillRect(-5.6, -7.6, 11.2, 14.2);
    ctx.fillStyle = pal.trim; ctx.fillRect(-7, -9, 3, 17);
    const glow = 0.6 + 0.4 * Math.sin(t * 3.4 + (unit.bobPhase || 0));
    ctx.save(); ctx.globalAlpha = glow; ctx.fillStyle = unit.side === 'enemy' ? '#e87ab0' : '#ffb34b';
    circle(ctx, 1, -1, 3.4); ctx.fill(); ctx.restore();
    ctx.strokeStyle = 'rgba(90,70,50,0.7)'; ctx.lineWidth = 1;
    for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.moveTo(-3.4, 2.6 + i * 2.6); ctx.lineTo(4.4, 2.6 + i * 2.6); ctx.stroke(); }
  } else if (w === 'staff') {
    ctx.translate(hx, hy + 6); ctx.rotate(0.1);
    ctx.strokeStyle = '#8a6847'; ctx.lineWidth = 3.2;
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -34); ctx.stroke();
    const glow = 0.65 + 0.35 * Math.sin(t * 2.8 + (unit.bobPhase || 0));
    ctx.save(); ctx.globalAlpha = 0.35 * glow; ctx.fillStyle = '#ffd98a';
    circle(ctx, 0, -39, 10); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ffd98a'; circle(ctx, 0, -39, 5.2); ctx.fill();
    ctx.fillStyle = '#fff6dd'; circle(ctx, -1.4, -40.6, 2.2); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(0, -39, 7.6, 0.4, Math.PI * 1.7); ctx.stroke();
  } else if (w === 'dagger') {
    ctx.translate(hx, hy); ctx.rotate(0.85);
    ctx.fillStyle = '#d9e2ea'; poly(ctx, [[-1.8, 0], [1.8, 0], [0.8, -15], [0, -18.6], [-0.8, -15]]); ctx.fill();
    ctx.fillStyle = pal.trim; ctx.fillRect(-4, -1.4, 8, 2.6);
    ctx.fillStyle = '#2c2c38'; ctx.fillRect(-1.4, 1.2, 2.8, 5.4);
    if (unit.cls === 'rogue') { ctx.fillStyle = 'rgba(122,219,232,0.85)'; circle(ctx, 0, -16, 1.7); ctx.fill(); }
  } else if (w === 'axe') {
    ctx.translate(hx, hy); ctx.rotate(-0.34);
    ctx.strokeStyle = '#6e4f2c'; ctx.lineWidth = 3.6;
    ctx.beginPath(); ctx.moveTo(0, 9); ctx.lineTo(0, -20); ctx.stroke();
    ctx.fillStyle = '#b8c4cf';
    poly(ctx, [[0, -22], [13, -26], [15, -13], [4, -8], [0, -11]]); ctx.fill();
    ctx.fillStyle = '#8a97a3';
    poly(ctx, [[0, -22], [13, -26], [13.6, -19], [0, -15]]); ctx.fill();
    ctx.fillStyle = '#ff7a3b'; circle(ctx, 3, -16, 2); ctx.fill();
  }
  ctx.restore();
}

function drawHeadgear(ctx, unit, pal, headY, t) {
  const c = unit.cls;
  if (c === 'knight') {                                                        // great helm + plume
    ctx.fillStyle = '#b8c4cf';
    ctx.beginPath(); ctx.arc(0, headY - 1, 9.4, Math.PI, 0); ctx.lineTo(9.4, headY + 3); ctx.lineTo(-9.4, headY + 3); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#8a97a3'; ctx.fillRect(2, headY - 10.4, 7.4, 13.4);
    ctx.fillStyle = '#2c2c38'; ctx.fillRect(-6.4, headY - 2.6, 12.8, 2.6);     // visor slit
    ctx.fillStyle = '#e8b34b'; ctx.fillRect(-1.4, headY - 10.4, 2.8, 13.4);
    ctx.fillStyle = '#c94b3b';                                                  // plume
    const sway = Math.sin(t * 3 + (unit.bobPhase || 0)) * 2;
    poly(ctx, [[0, headY - 10], [-13 + sway, headY - 15], [-16 + sway, headY - 5], [-3, headY - 7]]); ctx.fill();
  } else if (c === 'archer' || c === 'cinderbow') {                            // hood
    ctx.fillStyle = pal.cloth;
    ctx.beginPath(); ctx.arc(0, headY - 0.6, 10, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(8.6, headY + 6); ctx.lineTo(-8.6, headY + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.hair;
    ctx.beginPath(); ctx.arc(-0.6, headY - 2.4, 7.6, Math.PI, Math.PI * 2); ctx.lineTo(7, headY - 1); ctx.lineTo(-8.2, headY - 1); ctx.closePath(); ctx.fill();
    ctx.fillStyle = pal.trim; circle(ctx, 8.2, headY - 4, 1.9); ctx.fill();
  } else if (c === 'mage' || c === 'hexer') {                                  // tall hat
    ctx.fillStyle = pal.hair;
    ctx.beginPath(); ctx.arc(0, headY - 1.6, 8.4, Math.PI, 0); ctx.lineTo(8.4, headY + 4); ctx.lineTo(-8.4, headY + 4); ctx.closePath(); ctx.fill();
    ctx.fillRect(6.4, headY - 2, 3.6, 15); ctx.fillRect(-10, headY - 2, 3.6, 13);
    ctx.fillStyle = pal.cloth;
    ellipse(ctx, 0, headY - 7.4, 13.4, 3.6); ctx.fill();                        // brim
    const lean = Math.sin(t * 1.8 + (unit.bobPhase || 0)) * 1.6;
    poly(ctx, [[-8, headY - 8], [8, headY - 8], [2.6 + lean, headY - 30]]); ctx.fill();
    ctx.fillStyle = pal.trim; ctx.fillRect(-8, headY - 10.4, 16, 3);
    ctx.save(); ctx.globalAlpha = 0.7 + 0.3 * Math.sin(t * 4);
    ctx.fillStyle = '#ffd98a'; circle(ctx, 2.6 + lean, headY - 30, 2.6); ctx.fill(); ctx.restore();
  } else if (c === 'cleric') {                                                 // circlet + hair
    ctx.fillStyle = pal.hair;
    ctx.beginPath(); ctx.arc(0, headY - 1.4, 9, Math.PI, 0); ctx.lineTo(9, headY + 9); ctx.lineTo(5.6, headY + 9); ctx.lineTo(5.6, headY - 2); ctx.lineTo(-5.6, headY - 2); ctx.lineTo(-5.6, headY + 9); ctx.lineTo(-9, headY + 9); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#e8b34b'; ctx.lineWidth = 2.6;
    ctx.beginPath(); ctx.arc(0, headY - 2.4, 8.8, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.fillStyle = '#ffd98a'; circle(ctx, 0, headY - 10.6, 2.8); ctx.fill();
    ctx.fillStyle = '#fff6dd'; circle(ctx, 0, headY - 10.6, 1.4); ctx.fill();
  } else if (c === 'cavalier') {                                               // winged helm
    ctx.fillStyle = '#b8c4cf';
    ctx.beginPath(); ctx.arc(0, headY - 1, 9.2, Math.PI, 0); ctx.lineTo(9.2, headY + 2.6); ctx.lineTo(-9.2, headY + 2.6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#31517d'; ctx.fillRect(-9.2, headY - 0.4, 18.4, 3);
    ctx.fillStyle = '#eef2f5';
    poly(ctx, [[-8, headY - 6], [-19, headY - 14], [-17, headY - 3], [-8, headY - 1]]); ctx.fill();
    poly(ctx, [[8, headY - 6], [18, headY - 13], [16, headY - 3], [8, headY - 1]]); ctx.fill();
  } else if (c === 'rogue' || c === 'wraith') {                                // hood + mask
    ctx.fillStyle = pal.cloth;
    ctx.beginPath(); ctx.arc(0, headY - 0.8, 10.2, Math.PI * 0.92, Math.PI * 2.08); ctx.lineTo(9, headY + 7); ctx.lineTo(-9, headY + 7); ctx.closePath(); ctx.fill();
    ctx.fillStyle = shade(pal.cloth, 22); ctx.fillRect(-7.6, headY + 2.6, 15.2, 5.6);  // mask
    if (c === 'wraith') { ctx.fillStyle = '#9adbe8'; circle(ctx, 3.4, headY + 0.6, 1.5); ctx.fill(); circle(ctx, -2.6, headY + 0.6, 1.5); ctx.fill(); }
  } else if (c === 'ashlord') {                                                // horned crown of flame
    ctx.fillStyle = pal.hair;
    ctx.beginPath(); ctx.arc(0, headY - 1.6, 8.8, Math.PI, 0); ctx.lineTo(8.8, headY + 6); ctx.lineTo(-8.8, headY + 6); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#241a20';
    poly(ctx, [[-7, headY - 7], [-17, headY - 19], [-13, headY - 5]]); ctx.fill();
    poly(ctx, [[7, headY - 7], [17, headY - 19], [13, headY - 5]]); ctx.fill();
    ctx.fillStyle = '#3a2a33'; ctx.fillRect(-8.6, headY - 9.6, 17.2, 4.4);
    for (let i = -1; i <= 1; i++) {
      const fh = 9 + Math.sin(t * 6 + i * 2.1) * 2.6;
      ctx.save(); ctx.globalAlpha = 0.9; ctx.fillStyle = '#ff7a3b';
      poly(ctx, [[i * 6 - 3, headY - 9.6], [i * 6 + 3, headY - 9.6], [i * 6, headY - 9.6 - fh]]); ctx.fill();
      ctx.fillStyle = '#ffd98a';
      poly(ctx, [[i * 6 - 1.6, headY - 9.6], [i * 6 + 1.6, headY - 9.6], [i * 6, headY - 9.6 - fh * 0.62]]); ctx.fill();
      ctx.restore();
    }
    ctx.fillStyle = '#ff5a3b'; circle(ctx, 0, headY - 7.4, 2.4); ctx.fill();
  } else {                                                                     // thrall / brute: war paint + mohawk
    ctx.fillStyle = pal.hair;
    poly(ctx, [[-3, headY - 7], [3, headY - 7], [1.6, headY - 17], [-1.6, headY - 17]]); ctx.fill();
    ctx.fillStyle = 'rgba(201,75,59,0.85)';
    ctx.fillRect(-7.8, headY + 2.8, 4.6, 2); ctx.fillRect(3.2, headY + 2.8, 4.6, 2);
    if (c === 'brute') {
      ctx.strokeStyle = '#d9c9a8'; ctx.lineWidth = 2.6;
      ctx.beginPath(); ctx.arc(-8.6, headY - 3, 5, Math.PI * 0.6, Math.PI * 1.5); ctx.stroke();
      ctx.beginPath(); ctx.arc(8.6, headY - 3, 5, Math.PI * 1.5, Math.PI * 0.4); ctx.stroke();
    }
  }
}

// Round portrait used in the turn-order ribbon and unit cards.
export function drawPortrait(ctx, unit, cx, cy, r, t) {
  const pal = CLASSES[unit.cls].palette;
  ctx.save();
  const g = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.4, r * 0.2, cx, cy, r);
  g.addColorStop(0, shade(pal.main, 44)); g.addColorStop(1, shade(pal.cloth, -6));
  ctx.fillStyle = g; circle(ctx, cx, cy, r); ctx.fill();
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r - 1.5, 0, Math.PI * 2); ctx.clip();
  const shrink = (CLASSES[unit.cls].big ? 1.22 : 1) * (CLASSES[unit.cls].boss ? 1.14 : 1);
  drawUnitFigure(ctx, { ...unit, lungeT: 0 }, cx, cy + r * 1.06, (r / 30) / shrink, t, { still: true, flip: unit.side === 'enemy' ? -1 : 1 });
  ctx.restore();
  ctx.strokeStyle = unit.side === 'player' ? '#7adbe8' : '#ff8a5c'; ctx.lineWidth = 2.4;
  circle(ctx, cx, cy, r); ctx.stroke();
  ctx.restore();
}

// ---------------------------------------------------------------- HUD helpers
export function wrapLines(ctx, str, maxW, size = 13, weight = 600, font = 'sans') {
  ctx.save();
  ctx.font = `${weight} ${size}px ${font === 'serif' ? "Georgia, serif" : "system-ui, sans-serif"}`;
  const words = String(str).split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const trial = line ? line + ' ' + w : w;
    if (ctx.measureText(trial).width > maxW && line) { lines.push(line); line = w; }
    else line = trial;
  }
  if (line) lines.push(line);
  ctx.restore();
  return lines;
}

function panel(ctx, x, y, w, h, alpha = 0.88) {
  ctx.save();
  ctx.globalAlpha = alpha;
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, '#2b2138'); g.addColorStop(1, '#1c1526');
  ctx.fillStyle = g; rr(ctx, x, y, w, h, 12); ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = 'rgba(232,179,75,0.55)'; ctx.lineWidth = 1.6;
  rr(ctx, x, y, w, h, 12); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,243,196,0.16)'; ctx.lineWidth = 1;
  rr(ctx, x + 3.5, y + 3.5, w - 7, h - 7, 9); ctx.stroke();
  ctx.restore();
}

function bar(ctx, x, y, w, h, frac, color, back = 'rgba(10,8,14,0.75)') {
  ctx.fillStyle = back; rr(ctx, x, y, w, h, h / 2); ctx.fill();
  if (frac > 0.01) {
    const g = ctx.createLinearGradient(x, y, x, y + h);
    g.addColorStop(0, shade(color.startsWith('#') ? color : '#7ac74f', 42));
    g.addColorStop(1, color);
    ctx.fillStyle = g; rr(ctx, x, y, Math.max(h, w * Math.min(1, frac)), h, h / 2); ctx.fill();
  }
  ctx.strokeStyle = 'rgba(255,243,196,0.35)'; ctx.lineWidth = 1;
  rr(ctx, x, y, w, h, h / 2); ctx.stroke();
}

export function menuRect(i) { return { x: 1034, y: 472 + i * 47, w: 232, h: 41 }; }

// All clickable buttons for the current screen (shared by render + input).
export function getButtons(state) {
  const btns = [];
  if (state.screen === 'title') {
    let y = 452;
    if (state.hasSave) { btns.push({ id: 'continue', x: 465, y, w: 350, h: 46, label: 'Continue Campaign' }); y += 56; }
    btns.push({ id: 'new', x: 465, y, w: 350, h: 46, label: 'New Campaign', primary: true }); y += 56;
    btns.push({ id: 'difficulty', x: 465, y, w: 350, h: 42, label: 'Difficulty: ' + DIFFICULTIES[state.difficulty].name + '  ◂ ▸' }); y += 52;
    btns.push({ id: 'help', x: 465, y, w: 350, h: 42, label: 'How to Play' });
  } else if (state.screen === 'intro') {
    btns.push({ id: 'begin', x: 490, y: 612, w: 300, h: 50, label: '⚔  Begin Battle', primary: true });
  } else if (state.screen === 'battle') {
    const y = 650;
    btns.push({ id: 'endturn', x: 336, y, w: 168, h: 46, label: 'End Turn  ⏎', primary: state.phase === 'player', enabled: state.phase === 'player' && !state.busy });
    btns.push({ id: 'threat', x: 514, y, w: 128, h: 46, label: (state.showThreat ? '◉ ' : '○ ') + 'Threat [T]' });
    btns.push({ id: 'speed', x: 652, y, w: 104, h: 46, label: 'Speed ×' + state.speed });
    btns.push({ id: 'sound', x: 766, y, w: 104, h: 46, label: state.muted ? '♪ Off' : '♪ On' });
    btns.push({ id: 'help', x: 880, y, w: 104, h: 46, label: '? Help [H]' });
  } else if (state.screen === 'victory') {
    if (state.boonChoices && state.boonChoices.length) {
      state.boonChoices.forEach((b, i) => btns.push({ id: 'boon' + i, x: 250 + i * 272, y: 452, w: 252, h: 148, boon: b }));
    } else {
      btns.push({ id: 'again', x: 490, y: 560, w: 300, h: 50, label: 'Play Again', primary: true });
      btns.push({ id: 'title', x: 490, y: 620, w: 300, h: 44, label: 'Title Screen' });
    }
  } else if (state.screen === 'defeat') {
    btns.push({ id: 'retry', x: 490, y: 470, w: 300, h: 50, label: 'Retry Battle', primary: true });
    btns.push({ id: 'title', x: 490, y: 532, w: 300, h: 44, label: 'Title Screen' });
  }
  if (state.help) btns.push({ id: 'closehelp', x: 1046, y: 66, w: 120, h: 40, label: 'Close ✕' });
  return btns;
}

function drawButton(ctx, b, state, t) {
  const hover = state.mouse && state.mouse.x >= b.x && state.mouse.x <= b.x + b.w && state.mouse.y >= b.y && state.mouse.y <= b.y + b.h;
  const enabled = b.enabled !== false;
  ctx.save();
  if (!enabled) ctx.globalAlpha = 0.45;
  const g = ctx.createLinearGradient(b.x, b.y, b.x, b.y + b.h);
  if (b.primary) { g.addColorStop(0, hover ? '#f0b95c' : '#e8a34b'); g.addColorStop(1, hover ? '#c96a3b' : '#b85a30'); }
  else { g.addColorStop(0, hover ? '#453a5c' : '#362c4a'); g.addColorStop(1, hover ? '#332845' : '#261e38'); }
  ctx.fillStyle = g; rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.fill();
  ctx.strokeStyle = b.primary ? '#ffd98a' : 'rgba(232,179,75,0.6)'; ctx.lineWidth = 1.8;
  rr(ctx, b.x, b.y, b.w, b.h, 10); ctx.stroke();
  if (b.boon) {
    text(ctx, b.boon.icon, b.x + b.w / 2, b.y + 34, { size: 34, align: 'center', color: '#ffd98a', font: 'serif' });
    text(ctx, b.boon.name, b.x + b.w / 2, b.y + 72, { size: 18, weight: 800, align: 'center', font: 'serif' });
    wrapLines(ctx, b.boon.desc, b.w - 28, 13).forEach((ln, i) =>
      text(ctx, ln, b.x + b.w / 2, b.y + 100 + i * 18, { size: 13, align: 'center', color: '#d8cbb2' }));
  } else {
    text(ctx, b.label, b.x + b.w / 2, b.y + b.h / 2 + 1, {
      size: b.h > 44 ? 18 : 15, weight: 800, align: 'center',
      color: b.primary ? '#2c1a10' : '#f3e9d2', font: 'serif',
    });
  }
  ctx.restore();
}

// ---------------------------------------------------------------- battle HUD
function drawTopBar(ctx, state, t) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 0, 0, 74);
  g.addColorStop(0, 'rgba(20,14,30,0.92)'); g.addColorStop(1, 'rgba(20,14,30,0.55)');
  ctx.fillStyle = g; ctx.fillRect(0, 0, VIEW_W, 74);
  ctx.fillStyle = 'rgba(232,179,75,0.5)'; ctx.fillRect(0, 73, VIEW_W, 1.6);
  text(ctx, 'EMBERFALL', 26, 26, { size: 21, weight: 800, font: 'serif', color: '#ffd98a' });
  text(ctx, 'W A R D E N S', 27, 50, { size: 12.5, weight: 700, color: '#c9b896' });
  // phase + round, right side
  const phaseTxt = state.phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE';
  text(ctx, phaseTxt, 1254, 25, { size: 18, weight: 800, align: 'right', font: 'serif', color: state.phase === 'player' ? '#7adbe8' : '#ff8a5c' });
  text(ctx, `Round ${state.turn}   ·   ⬢ ${state.gold} gold`, 1254, 50, { size: 14, align: 'right', color: '#e8dcc0' });
  ctx.restore();

  // turn-order ribbon: every living unit, heroes then foes, acted dimmed
  const order = turnOrder(state.units);
  const spacing = Math.min(41, 640 / Math.max(1, order.length));
  const startX = 640 - (order.length - 1) * spacing / 2;
  text(ctx, 'TURN ORDER', 640, 14, { size: 10.5, weight: 800, align: 'center', color: '#a89878' });
  order.forEach((u, i) => {
    const cx = startX + i * spacing, cy = 44;
    const isActive = state.activeUnit === u || state.selected === u;
    ctx.save();
    if (u.acted && u.side === 'player') ctx.globalAlpha = 0.38;
    if (isActive) {
      ctx.fillStyle = 'rgba(255,217,138,0.28)';
      circle(ctx, cx, cy, 20 + Math.sin(t * 5) * 1.6); ctx.fill();
    }
    drawPortrait(ctx, u, cx, cy, 16, t);
    ctx.restore();
    bar(ctx, cx - 14, cy + 18.5, 28, 4.4, u.hp / u.maxHp, u.hp / u.maxHp > 0.35 ? '#7ac74f' : '#e85a3b');
    if (CLASSES[u.cls].boss) text(ctx, '♜', cx, cy - 24, { size: 14, align: 'center', color: '#ff8a5c' });
  });

  // boss health bar
  const boss = state.units.find(u => !u.dead && CLASSES[u.cls].boss);
  if (boss) {
    panel(ctx, 410, 546, 460, 44, 0.88);
    text(ctx, '♜ ' + boss.name.toUpperCase(), 640, 561, { size: 14.5, weight: 800, align: 'center', font: 'serif', color: '#ffb08a' });
    bar(ctx, 430, 572, 420, 10, boss.hp / boss.maxHp, '#e85a3b');
    text(ctx, `${boss.hp} / ${boss.maxHp}`, 640, 577.5, { size: 10.5, weight: 800, align: 'center', color: '#fff3c4' });
  }
}

function drawLeftPanel(ctx, state, t) {
  const x = 14, y = 86, w = 248, h = 610;
  panel(ctx, x, y, w, h);
  const map = state.map;
  text(ctx, map.name, x + 16, y + 26, { size: map.name.length > 20 ? 15 : 17.5, weight: 800, font: 'serif', color: '#ffd98a' });
  text(ctx, 'OBJECTIVE', x + 16, y + 52, { size: 10.5, weight: 800, color: '#a89878' });
  wrapLines(ctx, map.objective, w - 32, 14.5, 700).forEach((ln, i) =>
    text(ctx, ln, x + 16, y + 72 + i * 19, { size: 14.5, weight: 700, color: '#f3e9d2' }));
  const foes = state.units.filter(u => !u.dead && u.side === 'enemy').length;
  const heroes = state.units.filter(u => !u.dead && u.side === 'player').length;
  text(ctx, `⚔ Foes remaining: ${foes}`, x + 16, y + 122, { size: 13.5, color: '#ffb08a' });
  text(ctx, `◆ Wardens standing: ${heroes}`, x + 16, y + 143, { size: 13.5, color: '#a8e8f0' });

  text(ctx, 'TURN ORDER', x + 16, y + 172, { size: 10.5, weight: 800, color: '#a89878' });
  ctx.fillStyle = 'rgba(232,179,75,0.4)'; ctx.fillRect(x + 16, y + 182, w - 32, 1.2);
  const order = turnOrder(state.units);
  const maxRows = 10;
  order.slice(0, maxRows).forEach((u, i) => {
    const ry = y + 200 + i * 28.5;
    ctx.save();
    if (u.acted && u.side === 'player') ctx.globalAlpha = 0.42;
    if (state.selected === u || state.activeUnit === u) {
      ctx.fillStyle = 'rgba(255,217,138,0.16)'; rr(ctx, x + 8, ry - 13, w - 16, 26, 7); ctx.fill();
    }
    drawPortrait(ctx, u, x + 28, ry, 11.5, t);
    text(ctx, u.name, x + 46, ry - 5.5, { size: 13, weight: 700, color: u.side === 'player' ? '#eaf6f8' : '#ffd9c4' });
    bar(ctx, x + 46, ry + 3.5, 118, 5.4, u.hp / u.maxHp, u.hp / u.maxHp > 0.35 ? '#7ac74f' : '#e85a3b');
    text(ctx, `${u.hp}`, x + 172, ry + 5.5, { size: 11.5, weight: 700, color: '#d8cbb2' });
    if (u.acted && u.side === 'player') text(ctx, '✓', x + w - 24, ry, { size: 14, weight: 800, color: '#7ac74f' });
    if (CLASSES[u.cls].boss) text(ctx, 'BOSS', x + w - 46, ry - 5.5, { size: 9.5, weight: 800, color: '#ff8a5c' });
    ctx.restore();
  });
  if (order.length > maxRows) text(ctx, `+ ${order.length - maxRows} more foes…`, x + 46, y + 200 + maxRows * 28.5, { size: 12, color: '#a89878' });

  // terrain card for the hovered / cursor tile
  const tile = state.hover || state.cursor;
  const ty = y + h - 86;
  ctx.fillStyle = 'rgba(232,179,75,0.4)'; ctx.fillRect(x + 16, ty - 14, w - 32, 1.2);
  if (tile) {
    const terr = terrainAt(map, tile.x, tile.y);
    text(ctx, terr.name, x + 16, ty + 4, { size: 15, weight: 800, font: 'serif', color: '#ffd98a' });
    const bits = [];
    if (terr.cost >= 99) bits.push('Impassable'); else bits.push(`Move cost ${terr.cost}`);
    if (terr.def) bits.push(`DEF +${terr.def}`);
    if (terr.avo) bits.push(`Avoid +${terr.avo}`);
    if (terr.heal) bits.push(`Heals ${terr.heal}/round`);
    if (terr.rangeBonus) bits.push('Ranged +1 range');
    if (terr.burn) bits.push(`Burns ${terr.burn}/round`);
    wrapLines(ctx, bits.join(' · '), w - 32, 12.5).forEach((ln, i) =>
      text(ctx, ln, x + 16, ty + 26 + i * 17, { size: 12.5, color: '#d8cbb2' }));
  }
}

function drawRightPanel(ctx, state, t) {
  const x = 1018, y = 86, w = 248, h = 610;
  panel(ctx, x, y, w, h);
  const u = state.forecast ? state.forecast.defender
    : (state.hoverUnit || state.selected || state.activeUnit ||
       state.units.find(v => !v.dead && v.side === 'player'));
  if (!u) return;
  const cls = CLASSES[u.cls];
  // header: portrait + name
  const g = ctx.createLinearGradient(x, y, x, y + 108);
  g.addColorStop(0, u.side === 'player' ? 'rgba(46,111,142,0.5)' : 'rgba(142,59,46,0.5)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g; rr(ctx, x + 2, y + 2, w - 4, 106, 11); ctx.fill();
  drawPortrait(ctx, u, x + 46, y + 48, 33, t);
  text(ctx, u.name, x + 90, y + 32, { size: u.name.length > 14 ? 15 : 18, weight: 800, font: 'serif', color: '#fff3c4' });
  text(ctx, cls.title, x + 90, y + 54, { size: 12.5, color: '#d8cbb2' });
  text(ctx, `Lv ${u.lvl}` + (u.side === 'player' ? `  ·  XP ${u.xp}/100` : ''), x + 90, y + 74, { size: 12.5, weight: 700, color: '#ffd98a' });
  if (u.side === 'player') bar(ctx, x + 90, y + 86, 128, 5, u.xp / 100, '#e8b34b');

  // HP / MP
  text(ctx, 'HP', x + 16, y + 126, { size: 12, weight: 800, color: '#a8e8b0' });
  bar(ctx, x + 44, y + 120, 142, 12, u.hp / u.maxHp, u.hp / u.maxHp > 0.35 ? '#7ac74f' : '#e85a3b');
  text(ctx, `${u.hp}/${u.maxHp}`, x + 194, y + 126, { size: 12.5, weight: 800 });
  text(ctx, 'MP', x + 16, y + 148, { size: 12, weight: 800, color: '#9adbe8' });
  bar(ctx, x + 44, y + 142, 142, 12, u.mp / u.maxMp, '#4b9ad8');
  text(ctx, `${u.mp}/${u.maxMp}`, x + 194, y + 148, { size: 12.5, weight: 800 });

  // stat grid
  const stats = [['ATK', u.atk], ['DEF', u.def], ['MAG', u.mag], ['RES', u.res], ['SPD', u.spd], ['MOV', cls.move + (u.moveBonus || 0)],
                 ['RNG', cls.range[0] === cls.range[1] ? `${cls.range[0]}` : `${cls.range[0]}–${cls.range[1]}`], ['CRIT', `${5 + (cls.weapon === 'dagger' ? 10 : 0)}%`]];
  stats.forEach(([label, val], i) => {
    const sx = x + 16 + (i % 4) * 56, sy = y + 178 + Math.floor(i / 4) * 40;
    ctx.fillStyle = 'rgba(255,243,196,0.07)'; rr(ctx, sx, sy, 50, 34, 7); ctx.fill();
    text(ctx, label, sx + 25, sy + 10, { size: 9.5, weight: 800, align: 'center', color: '#a89878' });
    text(ctx, String(val), sx + 25, sy + 24.5, { size: 15.5, weight: 800, align: 'center', color: '#f3e9d2' });
  });

  // status chips
  let chipX = x + 16;
  const chip = (label, color) => {
    ctx.save(); ctx.font = "700 11px system-ui, sans-serif";
    const wChip = ctx.measureText(label).width + 16;
    ctx.fillStyle = color; rr(ctx, chipX, y + 262, wChip, 19, 9); ctx.fill();
    text(ctx, label, chipX + wChip / 2, y + 272, { size: 11, weight: 800, align: 'center', color: '#1c1526' });
    chipX += wChip + 6; ctx.restore();
  };
  if (u.poison > 0) chip(`☠ Poison ${u.poison}`, '#a8e8b0');
  if (u.shield > 0) chip(`◆ Shield ${u.shield}`, '#9adbe8');
  if (u.acted && u.side === 'player') chip('✓ Acted', '#c9b896');

  // skill box
  const skill = skillOf(u);
  if (skill) {
    const sy = y + 292;
    ctx.fillStyle = 'rgba(142,59,99,0.28)'; rr(ctx, x + 12, sy, w - 24, 76, 9); ctx.fill();
    ctx.strokeStyle = 'rgba(232,179,75,0.45)'; ctx.lineWidth = 1.2; rr(ctx, x + 12, sy, w - 24, 76, 9); ctx.stroke();
    text(ctx, skill.icon, x + 34, sy + 24, { size: 24, align: 'center', color: '#ffd98a', font: 'serif' });
    text(ctx, skill.name, x + 56, sy + 17, { size: 15, weight: 800, font: 'serif', color: '#fff3c4' });
    const cd = u.cds[skill.id] || 0;
    text(ctx, `MP ${Math.max(1, skill.mp - (u.mpDiscount || 0))}` + (cd > 0 ? `  ·  CD ${cd}` : '  ·  Ready'), x + 56, sy + 36, { size: 11.5, weight: 700, color: cd > 0 ? '#ff8a5c' : '#a8e8b0' });
    wrapLines(ctx, skill.desc, w - 44, 11.5).slice(0, 2).forEach((ln, i) =>
      text(ctx, ln, x + 22, sy + 51 + i * 14.5, { size: 11.5, color: '#d8cbb2' }));
  }

  // action menu / forecast / hint occupies the lower panel
  if (state.forecast) drawForecast(ctx, state, x, y, w, t);
  else if (state.menu && state.menu.length) {
    text(ctx, 'CHOOSE ACTION', x + 16, y + 376, { size: 10.5, weight: 800, color: '#a89878' });
    state.menu.forEach((m, i) => {
      const r = menuRect(i);
      const hover = state.mouse && state.mouse.x >= r.x && state.mouse.x <= r.x + r.w && state.mouse.y >= r.y && state.mouse.y <= r.y + r.h;
      ctx.save();
      if (m.enabled === false) ctx.globalAlpha = 0.42;
      const g2 = ctx.createLinearGradient(r.x, r.y, r.x, r.y + r.h);
      g2.addColorStop(0, hover && m.enabled !== false ? '#5c4a7d' : '#3d3157');
      g2.addColorStop(1, '#2b2138');
      ctx.fillStyle = g2; rr(ctx, r.x, r.y, r.w, r.h, 9); ctx.fill();
      ctx.strokeStyle = 'rgba(232,179,75,0.65)'; ctx.lineWidth = 1.5; rr(ctx, r.x, r.y, r.w, r.h, 9); ctx.stroke();
      text(ctx, m.icon || '•', r.x + 24, r.y + r.h / 2, { size: 19, align: 'center', color: '#ffd98a', font: 'serif' });
      text(ctx, m.label, r.x + 46, r.y + (m.sub ? 15 : r.h / 2), { size: 15.5, weight: 800, font: 'serif' });
      if (m.sub) text(ctx, m.sub, r.x + 46, r.y + 31, { size: 11, color: '#c9b896' });
      ctx.restore();
    });
  } else {
    const hints = state.mode === 'skill' && state.pendingSkill
      ? [`${state.pendingSkill.icon} ${state.pendingSkill.name}`, 'Orange tiles: valid targets.', 'The bright footprint is the', 'blast area. Click to unleash,', 'Esc to cancel.']
      : state.mode === 'target'
        ? ['Click a foe in red range', 'to preview damage, hit %', 'and the counterattack.']
        : state.phase === 'enemy'
      ? ['The Ash Horde is moving…', 'Press Speed to hurry the phase.']
      : state.selected
        ? ['Blue tiles: movement range.', 'Red tiles: attack range.', 'Click a tile to move,', 'a foe to preview damage.', 'Esc cancels · U undoes a move.']
        : ['Click a Warden to command them.', 'Tab cycles ready Wardens.', 'T shows the enemy threat zone.', 'Arrows + Enter play by keyboard.'];
    text(ctx, 'ORDERS', x + 16, y + 376, { size: 10.5, weight: 800, color: '#a89878' });
    hints.forEach((ln, i) => text(ctx, ln, x + 16, y + 400 + i * 21, { size: 13, color: '#d8cbb2' }));
  }
}

function drawForecast(ctx, state, x, y, w, t) {
  const { attacker, defender, fc, skill } = state.forecast;
  const fy = y + 372;
  text(ctx, 'DAMAGE FORECAST', x + 16, fy, { size: 10.5, weight: 800, color: '#a89878' });
  panel(ctx, x + 10, fy + 12, w - 20, 168, 0.94);
  drawPortrait(ctx, attacker, x + 44, fy + 44, 21, t);
  drawPortrait(ctx, defender, x + w - 44, fy + 44, 21, t);
  text(ctx, '⚔', x + w / 2, fy + 44, { size: 22, align: 'center', color: '#ffd98a' });
  text(ctx, attacker.name, x + 44, fy + 78, { size: 11.5, weight: 800, align: 'center', color: '#a8e8f0' });
  text(ctx, defender.name, x + w - 44, fy + 78, { size: 11.5, weight: 800, align: 'center', color: '#ffb08a' });
  const row = (label, val, ry, color = '#f3e9d2') => {
    text(ctx, label, x + 24, ry, { size: 12.5, color: '#c9b896' });
    text(ctx, val, x + w - 24, ry, { size: 14, weight: 800, align: 'right', color });
  };
  const hits = fc.doubles ? ' ×2' : '';
  row(skill ? skill.name : 'Damage', `${fc.strike.damage}${hits}`, fy + 102, '#ffd98a');
  row('Hit chance', `${fc.strike.hit}%`, fy + 124);
  row('Crit chance', `${fc.strike.crit}%`, fy + 146);
  if (fc.counter) row('Counter', `${fc.counter.damage} dmg · ${fc.counter.hit}%`, fy + 168, '#ff8a5c');
  else row('Counter', 'none', fy + 168, '#a8e8b0');
  if (fc.lethal) text(ctx, '☠ LETHAL', x + w / 2, fy + 196, { size: 14, weight: 800, align: 'center', color: '#ff5a3b', font: 'serif' });
  else text(ctx, 'Click foe again / Enter to strike · Esc cancels', x + w / 2, fy + 196, { size: 10.5, align: 'center', color: '#c9b896' });
}

// ---------------------------------------------------------------- battlefield
function highlightTile(ctx, map, x, y, fill, stroke, t, pulse = 0) {
  const c = tileCenter(map, x, y);
  ctx.save();
  ctx.fillStyle = fill;
  diamond(ctx, c.x, c.y, TILE_W - 3, TILE_H - 2); ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke; ctx.lineWidth = 1.8;
    diamond(ctx, c.x, c.y, TILE_W - 3 - pulse, TILE_H - 2 - pulse * 0.5); ctx.stroke();
  }
  ctx.restore();
}

function drawBattlefield(ctx, state, t) {
  const map = state.map;
  const W = map.rows[0].length, H = map.rows.length;
  drawIslandBase(ctx, map, t);

  // tiles back-to-front
  for (let s = 0; s <= W + H - 2; s++)
    for (let x = 0; x < W; x++) {
      const y = s - x;
      if (y >= 0 && y < H) drawTile(ctx, map, x, y, t);
    }

  // threat zone under everything else
  if (state.showThreat && state.threatSet) {
    for (const k of state.threatSet) {
      const [x, y] = k.split(',').map(Number);
      highlightTile(ctx, map, x, y, 'rgba(201,59,90,0.20)', null, t);
    }
  }
  // movement (blue) and attack (red) ranges — the heart of the tactics read
  if (state.moveTiles) {
    for (const node of state.moveTiles.values()) {
      const isStart = state.selected && node.x === state.selected.x && node.y === state.selected.y;
      highlightTile(ctx, map, node.x, node.y,
        isStart ? 'rgba(255,217,138,0.42)' : 'rgba(64,150,255,0.34)',
        'rgba(150,210,255,0.85)', t);
    }
  }
  if (state.attackTiles) {
    for (const k of state.attackTiles) {
      const [x, y] = k.split(',').map(Number);
      const inMove = state.moveTiles && state.moveTiles.has(k);
      highlightTile(ctx, map, x, y,
        inMove ? 'rgba(190,90,220,0.38)' : 'rgba(232,70,50,0.40)',
        'rgba(255,150,120,0.9)', t);
    }
  }
  if (state.skillTiles) {
    for (const k of state.skillTiles) {
      const [x, y] = k.split(',').map(Number);
      highlightTile(ctx, map, x, y, 'rgba(255,160,60,0.30)', 'rgba(255,210,130,0.8)', t);
    }
  }
  if (state.aoePreview) {
    for (const tile of state.aoePreview) {
      const pulse = Math.sin(t * 6) * 2;
      highlightTile(ctx, map, tile.x, tile.y, 'rgba(255,96,32,0.68)', '#fff3c4', t, pulse);
    }
  }
  // heal targets glow green
  if (state.healTiles) {
    for (const k of state.healTiles) {
      const [x, y] = k.split(',').map(Number);
      highlightTile(ctx, map, x, y, 'rgba(110,220,140,0.45)', 'rgba(190,255,205,0.95)', t);
    }
  }

  // path preview: dotted route with arrowhead
  if (state.pathPreview && state.pathPreview.length > 1) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,243,196,0.95)'; ctx.lineWidth = 3.4;
    ctx.setLineDash([1, 9]); ctx.lineCap = 'round';
    ctx.beginPath();
    state.pathPreview.forEach((p, i) => {
      const c = tileCenter(map, p.x, p.y);
      if (i === 0) ctx.moveTo(c.x, c.y); else ctx.lineTo(c.x, c.y);
    });
    ctx.stroke();
    ctx.setLineDash([]);
    const last = state.pathPreview[state.pathPreview.length - 1];
    const prev = state.pathPreview[state.pathPreview.length - 2];
    const lc = tileCenter(map, last.x, last.y), pc = tileCenter(map, prev.x, prev.y);
    const ang = Math.atan2(lc.y - pc.y, lc.x - pc.x);
    ctx.fillStyle = '#fff3c4';
    ctx.translate(lc.x, lc.y); ctx.rotate(ang);
    poly(ctx, [[11, 0], [-4, -6.4], [-4, 6.4]]); ctx.fill();
    ctx.restore();
  }

  // hover + keyboard cursor
  if (state.hover && state.screen === 'battle') {
    const c = tileCenter(map, state.hover.x, state.hover.y);
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.2;
    diamond(ctx, c.x, c.y, TILE_W - 2, TILE_H - 1); ctx.stroke();
  }
  if (state.cursor && state.screen === 'battle' && state.keyboardMode) {
    const c = tileCenter(map, state.cursor.x, state.cursor.y);
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
    const w2 = TILE_W / 2 - 2, h2 = TILE_H / 2 - 1, L = 13;
    for (const [sx, sy, dx, dy] of [[0, -h2, 1, 1], [w2, 0, -1, 1], [0, h2, -1, -1], [-w2, 0, 1, -1]]) {
      ctx.beginPath();
      ctx.moveTo(c.x + sx, c.y + sy);
      ctx.lineTo(c.x + sx + dx * L * 0.86, c.y + sy + dy * L * 0.43);
      ctx.stroke();
    }
  }

  // units back-to-front so front rows overlap correctly
  const sorted = [...state.units].filter(u => !u.dead || u.deathT > 0)
    .sort((a, b) => (a.px + a.py) - (b.px + b.py));
  for (const u of sorted) drawUnitOnBoard(ctx, state, u, t);

  // objective marker: pulsing ring on the boss / gate
  const boss = state.units.find(u => !u.dead && CLASSES[u.cls].boss);
  if (boss && state.screen === 'battle') {
    const c = tileCenter(map, boss.x, boss.y);
    ctx.save();
    ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 3.4);
    ctx.strokeStyle = '#ff7a3b'; ctx.lineWidth = 2.6;
    ellipse(ctx, c.x, c.y + 4, 30 + Math.sin(t * 3.4) * 3, 15 + Math.sin(t * 3.4) * 1.6); ctx.stroke();
    ctx.restore();
  }
}

function drawUnitOnBoard(ctx, state, u, t) {
  const map = state.map;
  const base = iso(u.px, u.py);
  const terr = terrainAt(map, Math.round(u.px), Math.round(u.py));
  const cx = base.x, cy = base.y - (terr ? terr.elev : 0);
  const cls = CLASSES[u.cls];
  ctx.save();
  if (u.dead) ctx.globalAlpha = Math.max(0, u.deathT / 0.8);
  if (u.acted && u.side === 'player' && state.phase === 'player' && !u.dead) ctx.globalAlpha = 0.62;

  // team ring + shadow
  const ringColor = u.side === 'player' ? '#57c8dc' : '#e85a3b';
  ctx.fillStyle = 'rgba(16,10,14,0.42)';
  ellipse(ctx, cx, cy + 5, cls.big ? 25 : 19, cls.big ? 10 : 7.6); ctx.fill();
  ctx.strokeStyle = ringColor; ctx.lineWidth = 2.6;
  ellipse(ctx, cx, cy + 5, cls.big ? 26 : 20, cls.big ? 10.6 : 8.2); ctx.stroke();
  ctx.save(); ctx.globalAlpha *= 0.5; ctx.fillStyle = ringColor;
  ellipse(ctx, cx, cy + 5, cls.big ? 26 : 20, cls.big ? 10.6 : 8.2); ctx.fill(); ctx.restore();

  const selected = state.selected === u || state.activeUnit === u;
  if (selected && !u.dead) {
    ctx.save();
    ctx.globalAlpha = 0.75 + 0.25 * Math.sin(t * 6);
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 3;
    ellipse(ctx, cx, cy + 5, 27 + Math.sin(t * 6) * 2.4, 11.4 + Math.sin(t * 6) * 1.2); ctx.stroke();
    // bouncing chevron above head
    const bobY = Math.sin(t * 5) * 3.4;
    ctx.fillStyle = '#ffd98a';
    poly(ctx, [[cx - 8, cy - 86 + bobY], [cx + 8, cy - 86 + bobY], [cx, cy - 74 + bobY]]); ctx.fill();
    ctx.restore();
  }

  const jump = u.jumpT > 0 ? Math.sin((1 - u.jumpT / 0.4) * Math.PI) * 16 : 0;
  drawUnitFigure(ctx, u, cx, cy + 4 - jump, 1.06, t);

  if (u.flashT > 0) { // hit flash
    ctx.save(); ctx.globalAlpha = Math.min(0.75, u.flashT * 3);
    ctx.fillStyle = '#ffffff';
    ellipse(ctx, cx, cy - 26, 17, 30); ctx.fill();
    ctx.restore();
  }
  if (u.shield > 0 && !u.dead) { // shield bubble
    ctx.save(); ctx.globalAlpha = 0.32 + 0.12 * Math.sin(t * 4);
    ctx.fillStyle = '#7adbe8';
    ellipse(ctx, cx, cy - 24, 25, 36); ctx.fill();
    ctx.globalAlpha = 0.8; ctx.strokeStyle = '#bdeef7'; ctx.lineWidth = 2;
    ellipse(ctx, cx, cy - 24, 25, 36); ctx.stroke();
    ctx.restore();
  }

  // HP bar + level badge + status icons
  if (!u.dead) {
    const bw = cls.big ? 52 : 42, bx = cx - bw / 2, by = cy - (cls.big ? 88 : 76);
    bar(ctx, bx, by, bw, 6.4, u.hp / u.maxHp, u.hp / u.maxHp > 0.35 ? '#7ac74f' : '#e85a3b');
    if (u.side === 'player') bar(ctx, bx, by + 7.6, bw, 3.6, u.mp / u.maxMp, '#4b9ad8');
    ctx.fillStyle = u.side === 'player' ? '#2e6f8e' : '#8e3b2e';
    circle(ctx, bx - 2, by + 3, 8); ctx.fill();
    ctx.strokeStyle = '#ffd98a'; ctx.lineWidth = 1.4; circle(ctx, bx - 2, by + 3, 8); ctx.stroke();
    text(ctx, String(u.lvl), bx - 2, by + 3.6, { size: 10.5, weight: 800, align: 'center', color: '#fff3c4' });
    let ix = bx + bw + 9;
    if (u.poison > 0) { text(ctx, '☠', ix, by + 3, { size: 13, align: 'center', color: '#a8e8b0' }); ix += 15; }
    if (u.shield > 0) { text(ctx, '◆', ix, by + 3, { size: 13, align: 'center', color: '#9adbe8' }); }
    if (cls.boss) text(ctx, '♜ BOSS', cx, by - 13, { size: 12, weight: 800, align: 'center', color: '#ff8a5c', font: 'serif' });
  }
  ctx.restore();
}

function drawLogStrip(ctx, state) {
  panel(ctx, 286, 596, 708, 44, 0.82);
  const lines = state.log.slice(-2);
  lines.forEach((ln, i) => {
    const alpha = i === lines.length - 1 ? 1 : 0.55;
    text(ctx, ln, 306, 610 + i * 19, { size: 13.5, color: '#f3e9d2', alpha });
  });
  if (state.toast && state.toastT > 0) {
    ctx.save();
    ctx.font = "800 14px system-ui, sans-serif";
    const tw = ctx.measureText(state.toast).width + 36;
    ctx.globalAlpha = Math.min(1, state.toastT);
    ctx.fillStyle = 'rgba(28,20,40,0.92)';
    rr(ctx, 640 - tw / 2, 92, tw, 32, 16); ctx.fill();
    ctx.strokeStyle = 'rgba(255,217,138,0.8)'; ctx.lineWidth = 1.6;
    rr(ctx, 640 - tw / 2, 92, tw, 32, 16); ctx.stroke();
    ctx.restore();
    text(ctx, state.toast, 640, 108.5, { size: 14, weight: 800, align: 'center', color: '#ffd98a', alpha: Math.min(1, state.toastT) });
  }
}

function drawBanner(ctx, state, t) {
  if (!state.banner) return;
  const age = state.banner.age;
  const alpha = age < 0.25 ? age / 0.25 : age > 1.35 ? Math.max(0, (1.7 - age) / 0.35) : 1;
  if (alpha <= 0) return;
  const slide = age < 0.35 ? (1 - age / 0.35) * -46 : 0;
  ctx.save();
  ctx.globalAlpha = alpha;
  const cy = 300 + slide;
  const g = ctx.createLinearGradient(290, cy - 52, 990, cy + 52);
  g.addColorStop(0, 'rgba(28,20,40,0)');
  g.addColorStop(0.22, 'rgba(28,20,40,0.92)');
  g.addColorStop(0.78, 'rgba(28,20,40,0.92)');
  g.addColorStop(1, 'rgba(28,20,40,0)');
  ctx.fillStyle = g; ctx.fillRect(290, cy - 52, 700, 104);
  ctx.fillStyle = 'rgba(232,179,75,0.85)';
  ctx.fillRect(430, cy - 52, 420, 2); ctx.fillRect(430, cy + 50, 420, 2);
  const isPlayer = state.banner.kind === 'player';
  text(ctx, state.banner.text, 640, cy - 12, {
    size: 46, weight: 800, align: 'center', font: 'serif',
    color: isPlayer ? '#a8e8f0' : state.banner.kind === 'victory' ? '#ffd98a' : '#ffb08a',
  });
  if (state.banner.sub) text(ctx, state.banner.sub, 640, cy + 28, { size: 16, align: 'center', color: '#e8dcc0' });
  ctx.restore();
}

// ---------------------------------------------------------------- screens
function drawTitle(ctx, state, t) {
  drawSky(ctx, t, 'title');
  // hero island platform, left; ash horde silhouette, right
  const groundY = 448;
  ctx.save();
  ctx.fillStyle = '#2c2140';
  poly(ctx, [[70, groundY], [520, groundY], [430, groundY + 66], [300, groundY + 128], [170, groundY + 62]]); ctx.fill();
  const gg = ctx.createLinearGradient(70, groundY - 16, 520, groundY + 16);
  gg.addColorStop(0, '#5d8a4e'); gg.addColorStop(1, '#47703f');
  ctx.fillStyle = gg; ellipse(ctx, 295, groundY, 228, 30); ctx.fill();
  drawPine(ctx, 108, groundY - 4, 1.5, true);
  drawPine(ctx, 482, groundY - 2, 1.3, false);
  drawPine(ctx, 440, groundY + 8, 1.0, true);
  // watchtower silhouette
  ctx.fillStyle = '#3d3157'; ctx.fillRect(128, groundY - 104, 34, 102);
  ctx.fillStyle = '#2b2138';
  for (const bx of [124, 140, 156]) ctx.fillRect(bx, groundY - 116, 11, 13);
  ctx.fillStyle = '#ffd98a'; ctx.fillRect(140, groundY - 84, 10, 14);
  ctx.strokeStyle = '#2b2138'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(145, groundY - 116); ctx.lineTo(145, groundY - 142); ctx.stroke();
  ctx.fillStyle = '#2e6f8e';
  poly(ctx, [[145, groundY - 142], [178, groundY - 134 + Math.sin(t * 3) * 3], [145, groundY - 125]]); ctx.fill();
  ctx.restore();

  const heroes = state.titleHeroes || [];
  heroes.forEach((u, i) => {
    const hx = 196 + i * 52, hy = groundY + 16 - (i % 2) * 10;
    ctx.fillStyle = 'rgba(16,10,14,0.4)'; ellipse(ctx, hx, hy + 4, 22, 8); ctx.fill();
    drawUnitFigure(ctx, u, hx, hy, 1.55, t);
  });
  // ash horde on their own crag
  ctx.save();
  ctx.fillStyle = '#241a2e';
  poly(ctx, [[872, groundY + 6], [1226, groundY + 6], [1140, groundY + 74], [1048, groundY + 132], [956, groundY + 68]]); ctx.fill();
  ctx.fillStyle = '#4a3a42'; ellipse(ctx, 1049, groundY + 6, 180, 25); ctx.fill();
  ctx.restore();
  (state.titleFoes || []).forEach((u, i) => {
    const fx = 952 + i * 62, fy = groundY + 20 - (i % 2) * 12;
    ctx.fillStyle = 'rgba(16,10,14,0.45)'; ellipse(ctx, fx, fy + 4, 24, 8.6); ctx.fill();
    drawUnitFigure(ctx, u, fx, fy, i === 1 ? 1.9 : 1.5, t);
  });

  // title block
  const titleY = 118 + Math.sin(t * 0.8) * 3;
  text(ctx, 'EMBERFALL', 640, titleY, { size: 84, weight: 800, align: 'center', font: 'serif', color: '#ffd98a' });
  text(ctx, '—  W A R D E N S  —', 640, titleY + 62, { size: 30, weight: 700, align: 'center', font: 'serif', color: '#a8e8f0' });
  text(ctx, 'A turn-based tactics campaign on the last sky-island', 640, titleY + 100, { size: 16.5, align: 'center', color: '#f3e9d2' });
  // ember underline flourish
  ctx.strokeStyle = 'rgba(232,179,75,0.8)'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(430, titleY + 34); ctx.lineTo(850, titleY + 34); ctx.stroke();
  ctx.fillStyle = '#ff9a4b';
  poly(ctx, [[640, titleY + 26], [648, titleY + 34], [640, titleY + 42], [632, titleY + 34]]); ctx.fill();

  const titleBtns = getButtons(state).filter(b => b.id !== 'closehelp');
  for (const b of titleBtns) drawButton(ctx, b, state, t);
  const lastBtn = titleBtns[titleBtns.length - 1];
  text(ctx, DIFFICULTIES[state.difficulty].label, 640, lastBtn.y + lastBtn.h + 17, { size: 13, align: 'center', color: '#d8cbb2' });
  text(ctx, '6 Wardens · 3 battles · skills, terrain, counterattacks & a boss who feeds on flame', 640, 694, { size: 13.5, align: 'center', color: '#c9b896' });
  text(ctx, 'Mouse + keyboard · sound on recommended ♪', 640, 714 - 6, { size: 12, align: 'center', color: '#a89878' });
}

function drawIntro(ctx, state, t) {
  drawSky(ctx, t);
  drawBattlefield(ctx, state, t);
  ctx.fillStyle = 'rgba(16,10,22,0.62)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 300, 92, 680, 496, 0.96);
  const map = state.map;
  text(ctx, 'BATTLE ' + (state.mapIndex + 1) + ' OF 3', 640, 132, { size: 12, weight: 800, align: 'center', color: '#a89878' });
  text(ctx, map.name, 640, 166, { size: 38, weight: 800, align: 'center', font: 'serif', color: '#ffd98a' });
  ctx.strokeStyle = 'rgba(232,179,75,0.7)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.moveTo(470, 192); ctx.lineTo(810, 192); ctx.stroke();
  wrapLines(ctx, map.intro, 600, 16, 600, 'serif').forEach((ln, i) =>
    text(ctx, ln, 640, 222 + i * 24, { size: 16, align: 'center', font: 'serif', color: '#f3e9d2' }));
  text(ctx, 'OBJECTIVE', 640, 322, { size: 11, weight: 800, align: 'center', color: '#a89878' });
  text(ctx, '⚔  ' + map.objective, 640, 348, { size: 19, weight: 800, align: 'center', font: 'serif', color: '#a8e8f0' });
  // enemy roster portraits
  const foes = state.units.filter(u => u.side === 'enemy');
  text(ctx, `THE ASH HORDE — ${foes.length} FOES`, 640, 392, { size: 11, weight: 800, align: 'center', color: '#a89878' });
  foes.forEach((u, i) => {
    const cx = 640 + (i - (foes.length - 1) / 2) * 52;
    drawPortrait(ctx, u, cx, 430, 21, t);
    if (CLASSES[u.cls].boss) text(ctx, 'BOSS', cx, 462, { size: 9.5, weight: 800, align: 'center', color: '#ff8a5c' });
  });
  const heroes = state.units.filter(u => u.side === 'player');
  text(ctx, 'YOUR WARDENS', 640, 492, { size: 11, weight: 800, align: 'center', color: '#a89878' });
  heroes.forEach((u, i) => {
    const cx = 640 + (i - (heroes.length - 1) / 2) * 92;
    drawPortrait(ctx, u, cx, 528, 24, t);
    text(ctx, u.name, cx, 562, { size: 12, weight: 700, align: 'center', color: '#eaf6f8' });
  });
  for (const b of getButtons(state)) if (b.id !== 'closehelp') drawButton(ctx, b, state, t);
}

function drawVictory(ctx, state, t) {
  drawSky(ctx, t, 'title');
  drawBattlefield(ctx, state, t);
  ctx.fillStyle = 'rgba(16,10,22,0.58)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  const final = state.mapIndex >= MAPS.length - 1;
  text(ctx, final ? 'THE ASH AGE ENDS' : 'VICTORY', 640, 108, { size: 58, weight: 800, align: 'center', font: 'serif', color: '#ffd98a' });
  text(ctx, final
    ? 'Varghul falls, and dawn returns to the Ember Gate. The sky-island endures.'
    : `${state.map.name} is won. The Wardens press on toward the Ember Gate.`,
    640, 150, { size: 16.5, align: 'center', font: 'serif', color: '#f3e9d2' });

  // rank medallion
  const rank = state.rank || 'B';
  const rankColor = { S: '#ffd98a', A: '#a8e8f0', B: '#a8e8b0', C: '#d8cbb2' }[rank];
  ctx.save();
  const g = ctx.createRadialGradient(528, 196, 8, 548, 222, 62);
  g.addColorStop(0, '#453a5c'); g.addColorStop(1, '#241a38');
  ctx.fillStyle = g; circle(ctx, 548, 222, 54); ctx.fill();
  ctx.strokeStyle = rankColor; ctx.lineWidth = 3.4; circle(ctx, 548, 222, 54); ctx.stroke();
  ctx.strokeStyle = 'rgba(232,179,75,0.5)'; ctx.lineWidth = 1.4; circle(ctx, 548, 222, 46); ctx.stroke();
  text(ctx, rank, 548, 224, { size: 58, weight: 800, align: 'center', font: 'serif', color: rankColor });
  text(ctx, 'RANK', 548, 292, { size: 11, weight: 800, align: 'center', color: '#a89878' });
  // laurel sprigs
  ctx.strokeStyle = '#7ac74f'; ctx.lineWidth = 2.6;
  for (const dir of [-1, 1]) {
    ctx.beginPath(); ctx.arc(548, 222, 64, dir > 0 ? -0.5 : Math.PI - 0.9, dir > 0 ? 0.9 : Math.PI + 0.5); ctx.stroke();
  }
  ctx.restore();

  panel(ctx, 636, 168, 330, 150, 0.92);
  const rows = [
    ['Rounds taken', `${state.turn}  (par ${state.map.par})`],
    ['Wardens standing', `${state.units.filter(u => !u.dead && u.side === 'player').length} / 6`],
    ['Foes defeated', `${state.kills}`],
    ['Gold earned', `⬢ ${state.gold}`],
  ];
  rows.forEach(([label, val], i) => {
    text(ctx, label, 662, 198 + i * 32, { size: 14.5, color: '#c9b896' });
    text(ctx, val, 940, 198 + i * 32, { size: 15.5, weight: 800, align: 'right', color: '#fff3c4' });
  });

  // surviving heroes celebrate
  state.units.filter(u => !u.dead && u.side === 'player').forEach((u, i) => {
    const hx = 400 + i * 96, hy = 404;
    ctx.fillStyle = 'rgba(16,10,14,0.4)'; ellipse(ctx, hx, hy + 4, 24, 9); ctx.fill();
    drawUnitFigure(ctx, u, hx, hy, 1.7, t + i * 0.4);
    text(ctx, u.name, hx, hy + 26, { size: 12.5, weight: 700, align: 'center', color: '#eaf6f8' });
    text(ctx, 'Lv ' + u.lvl, hx, hy + 43, { size: 11, align: 'center', color: '#ffd98a' });
  });

  if (state.boonChoices && state.boonChoices.length) {
    text(ctx, 'CHOOSE A BOON BEFORE THE NEXT BATTLE', 640, 432, { size: 13, weight: 800, align: 'center', color: '#ffd98a' });
  }
  for (const b of getButtons(state)) if (b.id !== 'closehelp') drawButton(ctx, b, state, t);
}

function drawDefeat(ctx, state, t) {
  drawSky(ctx, t);
  drawBattlefield(ctx, state, t);
  ctx.fillStyle = 'rgba(22,8,10,0.72)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  text(ctx, 'THE GATE FALLS', 640, 190, { size: 56, weight: 800, align: 'center', font: 'serif', color: '#ff8a5c' });
  text(ctx, 'The last Warden has fallen and ash covers the sky-island…', 640, 242, { size: 17, align: 'center', font: 'serif', color: '#f3e9d2' });
  text(ctx, 'But embers remember. Rise, and try the battle again —', 640, 272, { size: 15, align: 'center', color: '#d8cbb2' });
  text(ctx, 'hold the pinewood, guard Sister Wren, and never cluster before Varghul.', 640, 296, { size: 15, align: 'center', color: '#d8cbb2' });
  text(ctx, `Survived ${state.turn} rounds · ${state.kills} foes defeated`, 640, 348, { size: 15, weight: 700, align: 'center', color: '#ffd98a' });
  for (const b of getButtons(state)) if (b.id !== 'closehelp') drawButton(ctx, b, state, t);
}

function drawHelp(ctx, state, t) {
  ctx.fillStyle = 'rgba(12,8,18,0.78)'; ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  panel(ctx, 190, 56, 900, 608, 0.97);
  text(ctx, 'HOW TO PLAY', 640, 100, { size: 34, weight: 800, align: 'center', font: 'serif', color: '#ffd98a' });
  const left = [
    ['THE GOAL', 'Win 3 linked battles. Rout the horde at the ford and the emberflow, then slay Varghul at the Ember Gate. If all 6 Wardens fall, the campaign is lost.'],
    ['YOUR TURN', 'Click a Warden: blue tiles are movement, red tiles are attack range. Click a blue tile to move, then choose Attack, Skill, Heal or Wait. Click a foe to see the damage forecast, click again to strike.'],
    ['COMBAT', 'Foes counterattack if you are in their range. Speed +5 strikes twice. Forests and towers grant DEF and avoid; hills and towers extend ranged reach by 1. Villages and towers heal each round; emberflow burns.'],
    ['SKILLS & GROWTH', 'Every Warden has a signature skill costing MP with a cooldown. Kills grant XP and gold; level-ups raise stats. After each victory, choose 1 of 3 boons.'],
  ];
  let ly = 142;
  for (const [head, body] of left) {
    text(ctx, head, 232, ly, { size: 13, weight: 800, color: '#7adbe8' });
    const lines = wrapLines(ctx, body, 470, 13.5);
    lines.forEach((ln, i) => text(ctx, ln, 232, ly + 22 + i * 19, { size: 13.5, color: '#f3e9d2' }));
    ly += 34 + lines.length * 19 + 12;
  }
  text(ctx, 'CONTROLS', 756, 142, { size: 13, weight: 800, color: '#7adbe8' });
  const controls = [
    ['Mouse', 'select · move · target'], ['Arrows / WASD', 'move cursor'],
    ['Enter / Space', 'confirm'], ['Esc', 'cancel / deselect'],
    ['Tab', 'next ready Warden'], ['E', 'end turn'],
    ['T', 'enemy threat zone'], ['U', 'undo move'],
    ['1–4', 'choose action'], ['H', 'this help'], ['M', 'mute'],
  ];
  controls.forEach(([k, v], i) => {
    text(ctx, k, 756, 170 + i * 25, { size: 13.5, weight: 800, color: '#ffd98a' });
    text(ctx, v, 900, 170 + i * 25, { size: 13.5, color: '#f3e9d2' });
  });
  text(ctx, 'TERRAIN', 756, 466, { size: 13, weight: 800, color: '#7adbe8' });
  const legend = ['Pinewood  DEF+2 · Avoid+15', 'Hill / Tower  ranged +1', 'Village / Tower  heals / round',
                  'River · Crag · Wall  impassable', 'Emberflow  burns 4 / round'];
  legend.forEach((ln, i) => text(ctx, '•  ' + ln, 756, 492 + i * 23, { size: 13.5, color: '#d8cbb2' }));
  for (const b of getButtons(state)) if (b.id === 'closehelp') drawButton(ctx, b, state, t);
}

// ---------------------------------------------------------------- entry point
export function draw(ctx, state, t) {
  ctx.save();
  if (state.screen === 'title') {
    drawTitle(ctx, state, t);
  } else if (state.screen === 'intro') {
    drawIntro(ctx, state, t);
  } else if (state.screen === 'victory') {
    drawVictory(ctx, state, t);
  } else if (state.screen === 'defeat') {
    drawDefeat(ctx, state, t);
  } else {
    drawSky(ctx, t);
    const shake = state.effects ? state.effects.shakeOffset() : { x: 0, y: 0 };
    ctx.save();
    ctx.translate(shake.x, shake.y);
    drawBattlefield(ctx, state, t);
    ctx.restore();
    drawTopBar(ctx, state, t);
    drawLeftPanel(ctx, state, t);
    drawRightPanel(ctx, state, t);
    drawLogStrip(ctx, state);
    for (const b of getButtons(state)) if (b.id !== 'closehelp') drawButton(ctx, b, state, t);
    drawBanner(ctx, state, t);
  }
  if (state.effects) state.effects.draw(ctx);
  if (state.help) drawHelp(ctx, state, t);
  ctx.restore();
}
