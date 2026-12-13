// Emberfall Wardens — fully synthesized WebAudio: sword clashes, bow shots,
// ember magic, heal chimes and a slow modal music loop. No audio files.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.musicTimer = null;
    this.step = 0;
  }

  ensure() {
    if (this.ctx || typeof window === 'undefined' || !window.AudioContext) return;
    try {
      this.ctx = new window.AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.5;
      this.master.connect(this.ctx.destination);
    } catch (e) { this.ctx = null; }
  }

  tone(freq, dur, { type = 'sine', vol = 0.2, slide = 0, delay = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slide) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t0 + dur);
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.02);
  }

  noise(dur, { vol = 0.2, freq = 1200, q = 0.8, delay = 0, slide = 0 } = {}) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(this.ctx.sampleRate * dur));
    const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = this.ctx.createBufferSource(); src.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.setValueAtTime(freq, t0); filter.Q.value = q;
    if (slide) filter.frequency.exponentialRampToValueAtTime(Math.max(60, freq + slide), t0 + dur);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(vol, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    src.connect(filter); filter.connect(gain); gain.connect(this.master);
    src.start(t0);
  }

  select()   { this.tone(660, 0.07, { type: 'triangle', vol: 0.1 }); }
  move()     { this.noise(0.12, { vol: 0.05, freq: 500 }); }
  step()     { this.noise(0.05, { vol: 0.035, freq: 380 }); }
  swing()    { this.noise(0.16, { vol: 0.14, freq: 2400, slide: -1700 }); }
  clash()    { this.tone(1900, 0.14, { type: 'square', vol: 0.05 }); this.noise(0.1, { vol: 0.12, freq: 3200 }); }
  hit()      { this.noise(0.14, { vol: 0.2, freq: 700, slide: -400 }); this.tone(130, 0.16, { type: 'triangle', vol: 0.22, slide: -60 }); }
  crit()     { this.hit(); this.tone(1180, 0.3, { type: 'sawtooth', vol: 0.08, slide: 500 }); }
  miss()     { this.noise(0.18, { vol: 0.08, freq: 1800, slide: -900 }); }
  bow()      { this.noise(0.2, { vol: 0.1, freq: 2600, slide: -1600 }); this.tone(220, 0.1, { type: 'triangle', vol: 0.08, slide: -90 }); }
  magic()    { this.tone(520, 0.34, { type: 'sine', vol: 0.14, slide: 640 }); this.tone(1040, 0.3, { type: 'triangle', vol: 0.07, slide: 500, delay: 0.05 }); }
  nova()     { this.noise(0.55, { vol: 0.3, freq: 900, slide: -650 }); this.tone(90, 0.5, { type: 'sine', vol: 0.3, slide: -40 }); }
  heal()     { [523, 659, 784].forEach((f, i) => this.tone(f, 0.32, { type: 'sine', vol: 0.1, delay: i * 0.09 })); }
  death()    { this.tone(300, 0.45, { type: 'triangle', vol: 0.16, slide: -210 }); this.noise(0.3, { vol: 0.08, freq: 600, slide: -350 }); }
  levelUp()  { [440, 554, 659, 880].forEach((f, i) => this.tone(f, 0.3, { type: 'triangle', vol: 0.12, delay: i * 0.1 })); }
  coin()     { this.tone(1320, 0.09, { type: 'square', vol: 0.05 }); this.tone(1760, 0.16, { type: 'square', vol: 0.05, delay: 0.07 }); }
  turn()     { this.tone(392, 0.22, { type: 'triangle', vol: 0.12 }); this.tone(587, 0.3, { type: 'triangle', vol: 0.1, delay: 0.12 }); }
  enemyTurn(){ this.tone(196, 0.34, { type: 'sawtooth', vol: 0.06 }); this.tone(147, 0.42, { type: 'sawtooth', vol: 0.06, delay: 0.16 }); }
  victory()  { [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, 0.42, { type: 'triangle', vol: 0.14, delay: i * 0.16 })); }
  defeat()   { [392, 370, 349, 262].forEach((f, i) => this.tone(f, 0.55, { type: 'triangle', vol: 0.13, delay: i * 0.24 })); }
  denied()   { this.tone(180, 0.14, { type: 'square', vol: 0.06 }); }

  // Slow D-dorian arpeggio over a low drone; deliberately sparse so it can loop.
  startMusic() {
    this.ensure();
    if (!this.ctx || this.musicTimer) return;
    const scale = [293.7, 349.2, 440, 523.3, 587.3, 523.3, 440, 349.2, 293.7, 329.6, 392, 493.9, 587.3, 493.9, 392, 329.6];
    const bass = [73.4, 73.4, 87.3, 98];
    const tick = () => {
      if (!this.muted) {
        const i = this.step % scale.length;
        this.tone(scale[i], 0.85, { type: 'triangle', vol: 0.045 });
        if (i % 4 === 0) this.tone(bass[(this.step >> 2) % bass.length], 2.6, { type: 'sine', vol: 0.09 });
        if (i % 8 === 4) this.tone(scale[i] * 2, 0.5, { type: 'sine', vol: 0.02 });
      }
      this.step++;
    };
    tick();
    this.musicTimer = setInterval(tick, 460);
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
