'use strict';
// Весь звук синтезируется на лету: ветер, снег, пад, музыкальная шкатулка и голоса гостей.
const Sound = (() => {
  let ctx, out, wet, dry, noise, muted = false, step = 0, next = 0, timer, wind, glide, glideF, guests = [], mood = 0, energy = 1;
  const STEP = .43, SC = [0, 2, 4, 7, 9], CH = [[41, 57, 60, 64, 67], [40, 55, 60, 64, 67], [45, 57, 60, 64, 71], [43, 55, 59, 62, 69]];
  const hz = m => 440 * Math.pow(2, (m - 69) / 12), deg = d => 60 + SC[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5);
  function init() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return; ctx = new AC();
    out = ctx.createGain(); out.gain.value = muted ? 0 : .85; const cp = ctx.createDynamicsCompressor(); cp.threshold.value = -16; cp.ratio.value = 3; out.connect(cp); cp.connect(ctx.destination);
    dry = ctx.createGain(); dry.connect(out); wet = ctx.createConvolver(); const L = ctx.sampleRate * 3.6 | 0, b = ctx.createBuffer(2, L, ctx.sampleRate); for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < L; i++) { const k = i / L; lp += ((Math.random() * 2 - 1) - lp) * (.65 - .5 * k); d[i] = lp * Math.pow(1 - k, 2.6); } } wet.buffer = b; const wg = ctx.createGain(); wg.gain.value = .75; wet.connect(wg); wg.connect(out);
    noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate); { const d = noise.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; }
    const loop = (f, q, type) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; const fl = ctx.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(dry); s.start(); return [g, fl]; };
    wind = loop(320, .8, 'bandpass'); [glide, glideF] = loop(1500, .6, 'bandpass'); next = ctx.currentTime + .3; timer = setInterval(sched, 70);
  }
  const env = (g, t, a, pk, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(pk, t + a); g.gain.exponentialRampToValueAtTime(.0001, t + a + d); };
  function osc(type, f, t, a, pk, d, { send = .5, det = 0, filt = 0, pan = 0, vib = 0 } = {}) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.value = f; o.detune.value = det; env(g, t, a, pk, d); let n = o;
    if (vib) { const l = ctx.createOscillator(), lg = ctx.createGain(); l.frequency.value = 5; lg.gain.value = vib; l.connect(lg); lg.connect(o.detune); l.start(t); l.stop(t + a + d + .1); }
    if (filt) { const f2 = ctx.createBiquadFilter(); f2.type = 'lowpass'; f2.frequency.value = filt; n.connect(f2); n = f2; } n.connect(g); let e = g;
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); e = p; } e.connect(dry); const s = ctx.createGain(); s.gain.value = send; e.connect(s); s.connect(wet); o.start(t); o.stop(t + a + d + .1); return o;
  }
  const INST = {
    linden: (f, t, v, p) => { osc('sine', f, t, .004, .16 * v, 1.1, { pan: p }); osc('sine', f * 3.01, t, .002, .04 * v, .18, { pan: p }); },
    rowan: (f, t, v, p) => { osc('triangle', f, t, .003, .17 * v, .5, { filt: 2400, pan: p }); osc('sawtooth', f, t, .002, .035 * v, .22, { filt: 1900, pan: p }); },
    star: (f, t, v, p) => { osc('sine', f * 2, t, .004, .075 * v, 2.2, { send: 1, pan: p }); osc('sine', f * 5.42, t, .002, .022 * v, .9, { send: 1, pan: p }); },
    honey: (f, t, v, p) => { osc('triangle', f / 2, t, .07, .19 * v, .7, { filt: 900, vib: 9, pan: p }); osc('sine', f, t, .08, .05 * v, .6, { pan: p }); },
    sleep: (f, t, v, p) => { osc('sine', f, t, .14, .10 * v, 1.2, { vib: 22, send: 1, pan: p }); osc('triangle', f * 1.003, t, .16, .06 * v, 1.0, { filt: 1200, vib: 18, send: 1, pan: p }); },
  };
  function sched() {
    if (!ctx || ctx.state !== 'running') return; if (next < ctx.currentTime - 1) next = ctx.currentTime + .1;
    while (next < ctx.currentTime + .3) {
      const s = step % 8, bar = Math.floor(step / 8), ch = CH[Math.floor(bar / 2) % 4], t = next;
      if (s === 0 && bar % 2 === 0) ch.forEach((m, i) => { for (const d of [-6, 5]) osc(i ? 'triangle' : 'sine', hz(m), t, 2.4, (i ? .021 : .07) * energy, 6.2, { filt: 700 + 500 * mood, det: d, send: .8, pan: (i - 2) * .2 }); });
      if (s % 2 === 0 && hash2(bar % 16, s) > .52) { const q = ch[1 + Math.floor(hash2(s, bar % 16) * 4)] + 12; osc('sine', hz(q), t, .004, .055, 1.6, { send: 1, pan: hash2(s, 9) - .5 }); osc('sine', hz(q) * 4, t, .002, .010, .4, { send: 1 }); }
      guests.forEach((g, i) => { const n = guests.length; if (n > 2 && (bar + i) % Math.ceil(n / 2.5) !== 0) return; const m = g.mel[s]; if (m < 0 || (m === g.mel[(s + 7) % 8] && s % 2)) return; INST[g.tea](hz(deg(m)), t + Math.random() * .012, .62 / Math.sqrt(Math.max(1, n * .6)), (i % 5 - 2) * .22); });
      next += STEP; step++;
    }
  }
  const api = {
    init, get on() { return !muted; }, toggle() { muted = !muted; if (out) out.gain.setTargetAtTime(muted ? 0 : .85, ctx.currentTime, .1); return !muted; },
    setGuests(l) { guests = l; }, setMood(m, e = 1) { mood = m; energy = e; },
    beat() { if (!ctx || ctx.state !== 'running') return 0; const k = ((next - ctx.currentTime) / STEP / 2 + step / 2) % 1; return Math.pow(1 - Math.abs(k * 2 - 1), 2); },
    tick(t, speed, ice) { if (!ctx) return; const n = ctx.currentTime; wind[0].gain.setTargetAtTime(.035 + .03 * noise2(t * .13, 2), n, .5); wind[1].frequency.setTargetAtTime(240 + 420 * noise2(t * .1, 7), n, .6); const cr = .6 + .4 * Math.sin(t * 13) * Math.sin(t * 7.3); glide.gain.setTargetAtTime(clamp(speed / 4) * (ice ? .018 : .05) * cr, n, .05); glideF.frequency.setTargetAtTime(ice ? 3600 : 900 + speed * 160 + 300 * Math.random(), n, .06); },
    note(tea, d, v = 1, dl = 0) { if (ctx) INST[tea](hz(deg(d)), ctx.currentTime + dl, v, 0); },
    melody(tea, mel) { if (ctx) mel.forEach((m, i) => m >= 0 && INST[tea](hz(deg(m)), ctx.currentTime + .05 + i * .16, 1, 0)); },
    babble(tea, H) { if (!ctx) return; const n = 3 + Math.floor(Math.random() * 4), b = 330 / Math.pow(H, .8); for (let i = 0; i < n; i++) { const t = ctx.currentTime + i * .1, f = b * (1 + Math.random() * .6), o = osc('triangle', f, t, .015, .07, .1, { filt: 1600, send: .25 }); o.frequency.linearRampToValueAtTime(f * (Math.random() < .5 ? 1.3 : .8), t + .1); } },
    chime(k = 0) { if (ctx) [0, 2, 4, 7].forEach((d, i) => INST.star(hz(deg(d + k)), ctx.currentTime + i * .09, .9, (i - 1.5) * .2)); },
    puff(v = 1) { if (!ctx) return; const s = ctx.createBufferSource(); s.buffer = noise; const f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.Q.value = .5; const t = ctx.currentTime; f.frequency.setValueAtTime(500, t); f.frequency.linearRampToValueAtTime(1500, t + .3); f.frequency.linearRampToValueAtTime(400, t + 1); const g = ctx.createGain(); env(g, t, .18, .16 * v, .9); s.connect(f); f.connect(g); g.connect(dry); g.connect(wet); s.start(t, Math.random()); s.stop(t + 1.3); },
    thud() { if (ctx) { const o = osc('sine', 120, ctx.currentTime, .004, .18, .16, { send: .1 }); o.frequency.exponentialRampToValueAtTime(48, ctx.currentTime + .15); } },
    hum() { if (ctx) [0, 2, 4].forEach((d, i) => INST.sleep(hz(deg(d) - 12), ctx.currentTime + i * .07, .8, 0)); },
  };
  return api;
})();
