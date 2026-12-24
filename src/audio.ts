/** Every sound is synthesised here: no samples to download. */
type Name = 'bullet' | 'pellet' | 'rifle' | 'gear' | 'card' | 'coin' | 'lasso' | 'eagle' | 'turret' | 'throw' | 'boom' | 'glass' | 'hit' | 'hurt' | 'break' | 'death' | 'pickup' | 'mine' | 'super' | 'charged' | 'smoke' | 'clang' | 'whistle' | 'bell' | 'tick' | 'win' | 'lose' | 'click' | 'heal' | 'horn' | 'note' | 'zap' | 'stomp' | 'thunder' | 'latch' | 'open' | 'prize';

export class Sound {
  private ctx: AudioContext | null = null;
  private sfx!: GainNode; private mus!: GainNode;
  private noiseBuf!: AudioBuffer;
  private last = new Map<string, number>();
  private timer = 0; private beat = 0; private next = 0;
  mode: 'menu' | 'battle' | 'final' | 'off' = 'menu';
  vol = { sfx: 0.8, music: 0.5 };

  /** Must run inside a user gesture. */
  wake() {
    if (this.ctx) { void this.ctx.resume(); return; }
    try { this.ctx = new AudioContext(); } catch { return; }
    const c = this.ctx, comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(c.destination);
    this.sfx = c.createGain(); this.mus = c.createGain(); this.sfx.connect(comp); this.mus.connect(comp); this.setVol();
    this.noiseBuf = c.createBuffer(1, c.sampleRate, c.sampleRate); const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.next = c.currentTime + 0.1; this.timer = window.setInterval(() => this.music(), 60); void this.timer;
  }
  setVol() { if (!this.ctx) return; this.sfx.gain.value = this.vol.sfx * 0.9; this.mus.gain.value = this.vol.music * 0.45; }
  pause(on: boolean) { if (this.ctx) void (on ? this.ctx.suspend() : this.ctx.resume()); }

  private noise(t: number, len: number, f0: number, f1: number, g: number, type: BiquadFilterType = 'lowpass', q = 0.7, out: AudioNode = this.sfx) {
    const c = this.ctx!, s = c.createBufferSource(), f = c.createBiquadFilter(), a = c.createGain(); s.buffer = this.noiseBuf; f.type = type; f.Q.value = q;
    f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(30, f1), t + len); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.0008, t + len);
    s.connect(f).connect(a).connect(out); s.start(t, Math.random() * 0.5, len + 0.02);
  }
  private tone(t: number, len: number, f0: number, f1: number, g: number, type: OscillatorType = 'sine', out: AudioNode = this.sfx, attack = 0.004) {
    const c = this.ctx!, o = c.createOscillator(), a = c.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + len);
    a.gain.setValueAtTime(0.0001, t); a.gain.exponentialRampToValueAtTime(g, t + attack); a.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(a).connect(out); o.start(t); o.stop(t + len + 0.02);
  }

  /** `g` is loudness 0..1, already reduced for distance. */
  play(n: Name, g = 1) {
    if (!this.ctx || g < 0.04 || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime, gap = n === 'hit' || n === 'turret' ? 0.045 : 0.03;
    if (t - (this.last.get(n) ?? -1) < gap) return; this.last.set(n, t);
    const r = 0.94 + Math.random() * 0.12, N = this.noise.bind(this, t), T = this.tone.bind(this, t);
    switch (n) {
      case 'bullet': N(0.13, 5200 * r, 500, 0.5 * g); T(0.09, 320 * r, 70, 0.45 * g, 'square'); break;
      case 'pellet': N(0.32, 4200 * r, 160, 0.95 * g); T(0.22, 180, 38, 0.8 * g); break;
      case 'rifle': N(0.5, 7000 * r, 220, 0.85 * g); T(0.2, 420, 45, 0.7 * g, 'triangle'); this.noise(t + 0.14, 0.5, 1400, 200, 0.16 * g); break;
      case 'gear': T(0.24, 900 * r, 420, 0.22 * g, 'sawtooth'); N(0.16, 3500, 900, 0.3 * g, 'bandpass', 3); break;
      case 'card': N(0.12, 2500 * r, 6500, 0.35 * g, 'bandpass', 2); break;
      case 'coin': for (let i = 0; i < 4; i++) this.tone(t + i * 0.022, 0.16, (2100 + i * 370) * r, 1900, 0.13 * g, 'triangle'); N(0.1, 1800, 500, 0.3 * g); break;
      case 'lasso': N(0.4, 700, 3000, 0.4 * g, 'bandpass', 3); break;
      case 'eagle': T(0.7, 1500, 640, 0.2 * g, 'sawtooth'); N(0.9, 600, 2600, 0.4 * g, 'bandpass', 1.4); break;
      case 'turret': N(0.06, 4000 * r, 800, 0.3 * g); T(0.05, 240, 90, 0.25 * g, 'square'); break;
      case 'throw': N(0.2, 700, 2200, 0.28 * g, 'bandpass', 2); break;
      case 'boom': N(0.8, 1800, 50, 1.1 * g); T(0.55, 130, 26, 1.0 * g); break;
      case 'glass': for (let i = 0; i < 5; i++) this.tone(t + i * 0.018, 0.14, (2600 + Math.random() * 2600), 2000, 0.09 * g, 'triangle'); N(0.18, 7000, 2500, 0.32 * g, 'highpass'); break;
      case 'hit': N(0.06, 2400 * r, 600, 0.32 * g); T(0.06, 520 * r, 240, 0.2 * g, 'square'); break;
      case 'hurt': N(0.12, 1300, 240, 0.5 * g); T(0.13, 210, 80, 0.4 * g, 'square'); break;
      case 'break': N(0.28, 2600, 240, 0.6 * g); for (let i = 0; i < 3; i++) this.noise(t + 0.04 + i * 0.05, 0.05, 1500, 700, 0.35 * g, 'bandpass', 4); break;
      case 'death': T(0.4, 520, 60, 0.4 * g, 'triangle'); N(0.4, 1500, 100, 0.6 * g); break;
      case 'pickup': T(0.12, 1180, 1190, 0.25 * g, 'triangle'); this.tone(t + 0.07, 0.25, 1770, 1780, 0.25 * g, 'triangle'); break;
      case 'mine': T(0.3, 90, 40, 0.5 * g); for (let i = 0; i < 3; i++) this.tone(t + 0.08 + i * 0.06, 0.18, 1300 + i * 260, 1300, 0.1 * g, 'triangle'); break;
      case 'super': [392, 523, 659, 784].forEach((f, i) => this.tone(t + i * 0.045, 0.35, f, f * 1.01, 0.2 * g, 'sawtooth')); N(0.4, 400, 5000, 0.3 * g, 'bandpass', 1); break;
      case 'charged': [659, 988, 1319].forEach((f, i) => this.tone(t + i * 0.06, 0.3, f, f, 0.18 * g, 'triangle')); break;
      case 'smoke': N(0.9, 2600, 200, 0.6 * g, 'lowpass'); break;
      case 'clang': T(0.5, 1240 * r, 1180, 0.2 * g, 'square'); T(0.6, 1876 * r, 1800, 0.14 * g, 'triangle'); break;
      case 'whistle': [622, 740, 932].forEach((f) => { this.tone(t, 0.55, f, f * 1.01, 0.13 * g, 'sawtooth', this.sfx, 0.05); this.tone(t + 0.7, 1.1, f, f * 0.98, 0.13 * g, 'sawtooth', this.sfx, 0.05); }); N(1.6, 2600, 2400, 0.12 * g, 'bandpass', 2); break;
      case 'bell': T(0.9, 1318, 1312, 0.22 * g, 'triangle'); T(0.5, 2637, 2630, 0.1 * g); break;
      case 'tick': T(0.07, 1046, 1000, 0.3 * g, 'square'); break;
      case 'heal': [784, 1046].forEach((f, i) => this.tone(t + i * 0.07, 0.25, f, f * 1.02, 0.12 * g)); break;
      case 'click': T(0.06, 520, 300, 0.25 * g, 'triangle'); N(0.03, 3000, 1000, 0.15 * g); break;
      case 'horn': [196, 247, 294].forEach((f) => this.tone(t, 0.9, f, f, 0.12 * g, 'sawtooth', this.sfx, 0.06)); break;
      case 'note': [0, 4, 7].forEach((k, i) => { this.tone(t + i * 0.012, 0.42, 262 * r * 2 ** (k / 12), 262 * r * 2 ** (k / 12), 0.2 * g, 'triangle'); this.tone(t + i * 0.012, 0.2, 524 * r * 2 ** (k / 12), 524 * r * 2 ** (k / 12), 0.07 * g); }); N(0.04, 2200, 900, 0.18 * g, 'bandpass', 2); break;
      case 'zap': T(0.13, 1900 * r, 260, 0.2 * g, 'sawtooth'); N(0.12, 6500, 1800, 0.38 * g, 'bandpass', 2.5); break;
      case 'stomp': T(0.34, 120 * r, 32, 0.9 * g); N(0.3, 900, 90, 0.6 * g); break;
      case 'thunder': N(0.09, 8000, 2500, 0.5 * g, 'highpass'); N(0.7, 1300, 60, 0.6 * g); T(0.4, 90, 34, 0.4 * g); break;
      case 'latch': for (let i = 0; i < 5; i++) { this.tone(t + i * 0.07, 0.05, 1500 - i * 90, 700, 0.14 * g, 'square'); this.noise(t + i * 0.07, 0.03, 3600, 1500, 0.2 * g, 'bandpass', 5); } T(0.2, 130, 50, 0.6 * g); break;
      case 'open': N(0.5, 500, 4200, 0.35 * g, 'bandpass', 1.2); T(0.5, 110, 190, 0.3 * g, 'sawtooth'); [523, 659, 784, 1046].forEach((f, i) => this.tone(t + 0.18 + i * 0.05, 0.6, f, f, 0.16 * g, 'triangle')); break;
      case 'prize': [784, 988, 1175, 1568].forEach((f, i) => this.tone(t + i * 0.055, 0.4, f, f, 0.16 * g, 'triangle')); break;
      case 'win': [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) => { this.tone(t + i * 0.13, 0.4, f, f, 0.2 * g, 'triangle'); this.tone(t + i * 0.13, 0.35, f / 2, f / 2, 0.1 * g, 'sawtooth'); }); break;
      case 'lose': [440, 415, 392, 330].forEach((f, i) => this.tone(t + i * 0.28, 0.5, f, f * 0.97, 0.2 * g, 'triangle')); break;
    }
  }

  // Original tune in E minor: twangy guitar, galloping snare, lonely whistle.
  private pluck(t: number, f: number, g: number) {
    const c = this.ctx!, o = c.createOscillator(), o2 = c.createOscillator(), lp = c.createBiquadFilter(), a = c.createGain(); o.type = 'sawtooth'; o2.type = 'triangle'; o.frequency.setValueAtTime(f * 1.012, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.05); o2.frequency.value = f * 2;
    lp.type = 'lowpass'; lp.Q.value = 3; lp.frequency.setValueAtTime(3400, t); lp.frequency.exponentialRampToValueAtTime(420, t + 0.3); a.gain.setValueAtTime(g, t); a.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
    o.connect(lp); o2.connect(lp); lp.connect(a).connect(this.mus); o.start(t); o2.start(t); o.stop(t + 0.52); o2.stop(t + 0.52);
  }
  private whistleNote(t: number, f: number, len: number, g: number) {
    const c = this.ctx!, o = c.createOscillator(), v = c.createOscillator(), vg = c.createGain(), a = c.createGain(); o.frequency.setValueAtTime(f * 0.94, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); v.frequency.value = 5.6; vg.gain.value = f * 0.012; v.connect(vg).connect(o.frequency);
    a.gain.setValueAtTime(0.0001, t); a.gain.linearRampToValueAtTime(g, t + 0.05); a.gain.setValueAtTime(g, t + len * 0.7); a.gain.linearRampToValueAtTime(0.0001, t + len); o.connect(a).connect(this.mus); o.start(t); v.start(t); o.stop(t + len + 0.02); v.stop(t + len + 0.02);
  }
  private music() {
    const c = this.ctx!; if (c.state !== 'running') return;
    if (this.next < c.currentTime - 0.5) this.next = c.currentTime + 0.05;
    const step = 60 / (this.mode === 'menu' ? 92 : this.mode === 'final' ? 148 : 126) / 4, hz = (n: number) => 440 * 2 ** ((n - 69) / 12);
    const roots = [40, 40, 36, 38, 40, 43, 45, 47], minor = [1, 1, 0, 0, 1, 0, 1, 0];
    const tune: Record<number, [number, number]> = { 0: [76, 6], 6: [79, 2], 8: [83, 8], 18: [81, 2], 20: [79, 4], 24: [76, 7], 32: [72, 6], 38: [76, 2], 40: [79, 8], 50: [78, 2], 52: [74, 4], 56: [78, 7], 64: [76, 6], 70: [79, 2], 72: [83, 6], 78: [86, 2], 80: [83, 4], 84: [79, 4], 88: [81, 7], 96: [81, 4], 100: [79, 4], 104: [78, 4], 108: [75, 4], 112: [76, 14] };
    while (this.next < c.currentTime + 0.25) {
      const s = this.beat % 128, bar = (s >> 4) % 8, q = s % 16, root = roots[bar], t = this.next;
      if (this.mode !== 'off') {
        const battle = this.mode !== 'menu';
        if (q % 4 === 0) this.pluck(t, hz(root + (q === 8 ? 7 : 0)), 0.5);
        if (q === 2 || q === 6 || q === 7 || q === 10 || q === 14 || (battle && q === 15)) this.pluck(t, hz(root + 12 + [0, minor[bar] ? 3 : 4, 7, 12][(q >> 1) % 4]), 0.24);
        if (battle) { if (q % 4 === 0) { this.tone(t, 0.14, 120, 40, 0.8, 'sine', this.mus); } if (q % 4 !== 1) this.noise(t, 0.05, 5200, 2500, q % 8 === 4 ? 0.55 : 0.14, 'bandpass', 0.8, this.mus); }
        else if (q % 8 === 4) this.noise(t, 0.05, 3500, 1800, 0.14, 'bandpass', 2, this.mus);
        const loop = Math.floor(this.beat / 128) % 2, n = tune[s]; if (n && (loop === 1 || !battle || this.mode === 'final')) this.whistleNote(t, hz(n[0]), n[1] * step, 0.17);
      }
      this.next += step; this.beat++;
    }
  }
}
export type SoundName = Name;
