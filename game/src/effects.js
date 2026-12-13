// Emberfall Wardens — particles, floating combat text, projectiles and screen
// shake. Effects live in screen space; the renderer feeds them tile centres.

export class Effects {
  constructor() {
    this.particles = [];
    this.floaters = [];
    this.projectiles = [];
    this.shake = 0;
    this.flash = 0;        // full-screen flash alpha (crits, nova)
    this.flashColor = '#ffffff';
  }

  burst(x, y, opts = {}) {
    const { count = 16, color = '#ffb34b', color2 = '#ff7a3b', speed = 130, life = 0.7, size = 3.4, gravity = 220, up = -60 } = opts;
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2;
      const v = speed * (0.35 + Math.random() * 0.85);
      this.particles.push({
        x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v * 0.62 + up,
        life: life * (0.6 + Math.random() * 0.7), age: 0,
        size: size * (0.6 + Math.random() * 0.9),
        color: Math.random() < 0.5 ? color : color2, gravity,
      });
    }
  }

  embers(x, y, count = 22) { // slow rising sparks for fire magic / deaths
    for (let i = 0; i < count; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 44, y: y + (Math.random() - 0.5) * 14,
        vx: (Math.random() - 0.5) * 26, vy: -34 - Math.random() * 55,
        life: 0.9 + Math.random() * 0.8, age: 0, size: 2 + Math.random() * 2.6,
        color: ['#ffd98a', '#ffb34b', '#ff7a3b'][i % 3], gravity: -26,
      });
    }
  }

  healSparkle(x, y) {
    for (let i = 0; i < 18; i++) {
      this.particles.push({
        x: x + (Math.random() - 0.5) * 40, y: y + 8 - Math.random() * 8,
        vx: (Math.random() - 0.5) * 18, vy: -46 - Math.random() * 40,
        life: 0.8 + Math.random() * 0.5, age: 0, size: 2.2 + Math.random() * 2,
        color: i % 3 ? '#a8e8b0' : '#fff3c4', gravity: -18,
      });
    }
  }

  ring(x, y, color = '#ffd98a') {
    this.particles.push({ ring: true, x, y, age: 0, life: 0.55, size: 8, color, vx: 0, vy: 0, gravity: 0 });
  }

  text(x, y, str, color = '#ffffff', size = 21) {
    this.floaters.push({ x, y, str, color, size, age: 0, life: 1.15 });
  }

  projectile(x0, y0, x1, y1, kind, dur = 0.34) {
    this.projectiles.push({ x0, y0, x1, y1, kind, age: 0, dur });
  }

  addShake(amount) { this.shake = Math.min(14, this.shake + amount); }
  addFlash(color, alpha = 0.28) { this.flashColor = color; this.flash = Math.max(this.flash, alpha); }

  update(dt) {
    for (const p of this.particles) {
      p.age += dt;
      p.vy += (p.gravity || 0) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
      if (p.ring) p.size += 130 * dt;
    }
    this.particles = this.particles.filter(p => p.age < p.life);
    for (const f of this.floaters) { f.age += dt; f.y -= 42 * dt; }
    this.floaters = this.floaters.filter(f => f.age < f.life);
    for (const pr of this.projectiles) pr.age += dt;
    this.projectiles = this.projectiles.filter(pr => pr.age < pr.dur);
    this.shake = Math.max(0, this.shake - dt * 34);
    this.flash = Math.max(0, this.flash - dt * 1.4);
  }

  shakeOffset() {
    if (this.shake <= 0.1) return { x: 0, y: 0 };
    return { x: (Math.random() - 0.5) * 2 * this.shake, y: (Math.random() - 0.5) * 1.4 * this.shake };
  }

  draw(ctx) {
    for (const pr of this.projectiles) {
      const t = pr.age / pr.dur;
      const x = pr.x0 + (pr.x1 - pr.x0) * t;
      const y = pr.y0 + (pr.y1 - pr.y0) * t - Math.sin(t * Math.PI) * 46;
      ctx.save();
      if (pr.kind === 'arrow') {
        const ang = Math.atan2((pr.y1 - pr.y0) - Math.cos(t * Math.PI) * 46, pr.x1 - pr.x0);
        ctx.translate(x, y); ctx.rotate(ang);
        ctx.strokeStyle = '#e8dcc0'; ctx.lineWidth = 2.4;
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(11, 0); ctx.stroke();
        ctx.fillStyle = '#d9d9d9';
        ctx.beginPath(); ctx.moveTo(16, 0); ctx.lineTo(9, -3.4); ctx.lineTo(9, 3.4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#c94b3b';
        ctx.beginPath(); ctx.moveTo(-13, 0); ctx.lineTo(-19, -4); ctx.lineTo(-17, 0); ctx.lineTo(-19, 4); ctx.closePath(); ctx.fill();
      } else { // magic bolt: glowing orb with trail
        const col = pr.kind === 'heal' ? '#a8e8b0' : pr.kind === 'hex' ? '#e87ab0' : '#ffb34b';
        ctx.globalAlpha = 0.35; ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x - (pr.x1 - pr.x0) * 0.05, y + 6, 9, 0, Math.PI * 2); ctx.fill();
        ctx.globalAlpha = 1;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.arc(x, y, 6.5, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff6dd';
        ctx.beginPath(); ctx.arc(x, y, 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    for (const p of this.particles) {
      const a = 1 - p.age / p.life;
      ctx.save();
      ctx.globalAlpha = Math.max(0, a);
      if (p.ring) {
        ctx.strokeStyle = p.color; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.ellipse(p.x, p.y, p.size, p.size * 0.5, 0, 0, Math.PI * 2); ctx.stroke();
      } else {
        ctx.fillStyle = p.color;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (0.5 + a * 0.5), 0, Math.PI * 2); ctx.fill();
      }
      ctx.restore();
    }
    for (const f of this.floaters) {
      const a = f.age < 0.12 ? f.age / 0.12 : 1 - Math.max(0, (f.age - f.life * 0.55)) / (f.life * 0.45);
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.font = `800 ${f.size}px Georgia, 'Times New Roman', serif`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(20,10,6,0.85)';
      ctx.strokeText(f.str, f.x, f.y);
      ctx.fillStyle = f.color;
      ctx.fillText(f.str, f.x, f.y);
      ctx.restore();
    }
    if (this.flash > 0.01) {
      ctx.save();
      ctx.globalAlpha = this.flash;
      ctx.fillStyle = this.flashColor;
      ctx.fillRect(0, 0, 1280, 720);
      ctx.restore();
    }
  }
}
