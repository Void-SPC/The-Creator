'use strict';
// Сеть. Три дороги с одинаковым устройством: у каждого игрока есть один объект, который видят остальные в комнате.
//  1) комнаты Claude (страница открыта на claude.ai)   2) свой сервер server.js (WebSocket)   3) вкладки одного браузера (для проверки: ?tabs)
const Net = {
  kind: '', ns: null, lobby: null,
  async init() { // какая дорога доступна
    if (/[?&]tabs\b/.test(location.search) && 'BroadcastChannel' in window) { this.kind = 'tabs'; return; }
    if (window.DLZ_WS) { this.kind = 'ws'; return; }
    try { if (window.claude?.use) { const ns = await window.claude.use('room'); if (ns) { this.ns = ns; this.kind = 'claude'; } } } catch (e) { /* играем одни */ }
  },
  async open(name) { // → { peers():[{id,me,p}], set(obj), leave(), alive() }
    if (this.kind === 'claude') { // имена комнат только строчными; если платформа закрыла комнату, входим снова
      const nm = 'dolzhok.' + name.toLowerCase(), my = {}; let r = null, end = false, t = 0; const fatal = c => /not_permitted|not_granted|revoked|capability|transform/.test(c || ''), lost = e => { if (end || !r) return; r = null; o.dead = true; if (!fatal(e?.code) && t++ < 20) setTimeout(link, 1500); }, link = async () => { if (end) return; try { const q = await this.ns.join(nm); if (end) return q.leave(); r = q; o.dead = false; t = 0; r.onPeers(() => 0, lost); if (Object.keys(my).length) o.set({}); } catch (e) { if (!o.ok) throw e; if (!fatal(e?.code) && t++ < 20) setTimeout(link, 1500); } };
      const o = { ok: false, dead: false, peers: () => r ? r.peers().filter(p => p.kind === 'viewer').map(p => ({ id: p.peer, me: p.sameTab, p: p.presence || {} })) : [], set(v) { Object.assign(my, v); r?.presence(Object.keys(v).length ? v : my).catch(() => 0); }, leave() { end = true; r?.leave().catch(() => 0); r = null; }, alive: () => !!r && r.connected() }; await link(); o.ok = true; return o; }
    if (this.kind === 'ws') return new Promise((ok, no) => { const L = new Map(), my = {}; let id = '', dead = false, shut = false, ws, t = 0; const link = () => { ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host + '/ws?room=' + encodeURIComponent(name)); ws.onmessage = e => { let m; try { m = JSON.parse(e.data); } catch (x) { return; } if (m.id) { id = m.id; L.clear(); dead = false; ws.send(JSON.stringify(my)); ok(o); } else if (m.gone) L.delete(m.gone); else if (m.from) L.set(m.from, Object.assign(L.get(m.from) || {}, m.d)); }; ws.onclose = () => { dead = true; if (shut) return; if (!id) return no(new Error('ws')); if (t++ < 40) setTimeout(link, 700); }; }; const o = { peers: () => [{ id, me: true, p: my }, ...[...L].map(([k, p]) => ({ id: k, me: false, p }))], set(v) { Object.assign(my, v); if (ws.readyState === 1 && ws.bufferedAmount < 6e4) ws.send(JSON.stringify(v)); }, leave() { shut = true; ws.close(); }, alive: () => !dead }; link(); });
    const id = Math.random().toString(36).slice(2), L = new Map(), my = {}, ch = new BroadcastChannel('dolzhok.' + name); ch.onmessage = ({ data: m }) => { if (m.gone) L.delete(m.id); else { if (!L.has(m.id)) setTimeout(() => ch.postMessage({ id, d: my }), 0); L.set(m.id, { d: Object.assign(L.get(m.id)?.d || {}, m.d), t: Date.now() }); } }; const o = { peers() { for (const [k, v] of L) if (Date.now() - v.t > 4000) L.delete(k); return [{ id, me: true, p: my }, ...[...L].map(([k, v]) => ({ id: k, me: false, p: v.d }))]; }, set(v) { Object.assign(my, v); ch.postMessage({ id, d: v }); }, leave() { ch.postMessage({ id, gone: 1 }); ch.close(); }, alive: () => true }; ch.postMessage({ id, d: {} }); return o;
  },
  async rooms() { if (!this.kind) return []; try { this.lobby ||= await this.open('lobby'); } catch (e) { return []; } const seen = new Set(); return this.lobby.peers().filter(p => !p.me && p.p.r && /^[A-Z0-9]{4}$/.test(p.p.r.c) && !seen.has(p.p.r.c) && seen.add(p.p.r.c)).map(p => ({ c: p.p.r.c, n: clamp(p.p.r.n | 0, 1, 3), nm: String(p.p.r.nm || '').slice(0, 14) })); },
  async show(r) { if (!this.kind) return; try { this.lobby ||= await this.open('lobby'); this.lobby.set({ r }); } catch (e) { /* список комнат не обязателен */ } },
};

// Партия: у хозяина внутри Sim, у остальных последний снимок мира. Если хозяин пропал, мир подхватывает следующий.
class Game {
  constructor(pid, name, look) { this.pid = pid; this.name = name; this.look = look; this.S = null; this.sim = null; this.room = null; this.code = ''; this.q = []; this.aid = 0; this.my = null; this.tx = 0; this.gen = 1; this.lost = 0; this.stale = 0; this.err = ''; }
  get host() { return !!this.sim; } get me() { return this.S?.pl[this.pid]; }
  solo(cfg, seed) { this.sim = new Sim(cfg, seed); this.sim.join(this.pid, this.name, this.look); this.S = this.sim.S; }
  async create(cfg, code, seed) { this.room = await Net.open(code); this.code = code; this.solo(cfg, seed); this.push(); }
  async enter(code) { this.room = await Net.open(code); this.code = code; this.hello(); for (let i = 0; i < 80; i++) { await new Promise(r => setTimeout(r, 100)); this.pull(); if (this.me) return true; if (this.full) break; } this.leave(); this.err = this.full ? 'full' : 'none'; return false; }
  hello() { this.room.set({ pid: this.pid, nm: this.name, lk: this.look, h: 0 }); }
  act(...a) { if (!this.S) return; if (this.sim) this.sim.act(this.pid, a); else { this.q.push([++this.aid, a]); if (this.q.length > 12) this.q.shift(); this.tx = 0; } }
  move(x, z, yaw, mv, lk) { this.my = [r2(x), r2(z), r2(yaw), mv, r2(lk), this.me?.tp || 0]; if (this.sim) this.sim.input(this.pid, x, z, yaw, mv, lk); }
  hosts() { return this.room.peers().filter(p => !p.me && p.p.h && p.p.w); }
  pull() { // клиент: взять свежий снимок
    const H = this.hosts().sort((a, b) => b.p.h - a.p.h || (a.id < b.id ? -1 : 1))[0]; if (!H) return false; if (H.p.w === this.raw) return true; this.raw = H.p.w; this.full = false; let S; try { S = unpackState(H.p.w); if (!S.cfg || !S.pl) return false; S.cfg = fixRules(S.cfg); } catch (e) { return false; } this.gen = H.p.h; this.S = S; this.wt = performance.now(); const m = S.pl[this.pid]; if (m) { this.aid = Math.max(this.aid, m.last); this.q = this.q.filter(q => q[0] > m.last); } else this.full = Object.values(S.pl).filter(p => p.on).length >= 3; return true; }
  push() { if (this.room) this.room.set({ pid: this.pid, nm: this.name, lk: this.look, h: this.gen, w: fit(packState(this.sim.S)), i: null, q: null }); }
  tick(dt) { // каждый кадр
    if (this.room && !this.sim) { const ok = this.pull(); const old = performance.now() - (this.wt || 0) > 5000; this.lost = ok && !old ? 0 : this.lost + dt; if (this.lost > 3 && this.room.alive() && this.S && this.me && !this.S.end) { // хозяин ушёл
        const L = this.room.peers().filter(p => p.p.pid && this.S.pl[p.p.pid] && !(p.p.h && p.p.w)).map(p => p.p.pid).sort(); if (L[0] === this.pid || this.lost > 9) { this.sim = Sim.restore(this.S); this.S = this.sim.S; this.gen++; this.lost = 0; this.q = []; this.took = true; this.push(); } } }
    if (this.sim) { if (this.room) { const O = this.hosts().find(p => p.p.h > this.gen || (p.p.h === this.gen && p.id < this.room.peers().find(q => q.me)?.id)); if (O) { this.sim = null; this.hello(); this.pull(); return; } const on = new Set([this.pid]); for (const p of this.room.peers()) { const d = p.p, id = d.pid; if (p.me || typeof id !== 'string' || id === this.pid || id.length > 24) continue; const pl = this.sim.S.pl[id]; if (!pl || !pl.on) { if (!this.sim.join(id, d.nm, cleanLook(d.lk))) continue; } on.add(id); const P = this.sim.S.pl[id]; if (d.lk && JSON.stringify(d.lk) !== P.lkj) { P.look = cleanLook(d.lk); Object.defineProperty(P, 'lkj', { value: JSON.stringify(d.lk), writable: true, configurable: true, enumerable: false }); } if (Array.isArray(d.i)) this.sim.input(id, +d.i[0], +d.i[1], +d.i[2], +d.i[3], +d.i[4], d.i[5]); if (Array.isArray(d.q)) for (const e of d.q.slice(0, 12)) if (Array.isArray(e) && e[0] > P.last) { P.last = e[0]; try { this.sim.act(id, e[1]); } catch (x) { /* чужое кривое действие пропускаем */ } } } for (const id in this.sim.S.pl) if (!on.has(id) && this.sim.S.pl[id].on) { this.gone ||= {}; this.gone[id] = (this.gone[id] || 0) + dt; if (this.gone[id] > 4) { this.sim.leave(id); this.gone[id] = 0; } } else if (this.gone) this.gone[id] = 0; } this.sim.step(dt); }
    if (this.room && (this.tx -= dt) <= 0) { this.tx = .08; if (this.sim) this.push(); else if (this.my) this.room.set({ i: this.my, q: this.q }); }
  }
  leave() { if (this.room) { this.room.leave(); this.room = null; } if (Net.lobby) Net.lobby.set({ r: null }); }
}
// Один игрок может показать остальным не больше 4 КБ, поэтому при тесноте уходят старые события и мелочь на снегу
const enc = new TextEncoder(), bytes = o => enc.encode(JSON.stringify(o)).length;
function fit(w) { let n = bytes(w); if (n > 3500) { w.ev = w.ev.slice(-7); n = bytes(w); } while (n > 3500 && w.ex.length > 4) { w.ex = w.ex.slice(3); n = bytes(w); } return w; }
function cleanLook(l) { const s = v => /^[a-z0-9]{1,10}$/.test(v) ? v : 'none', c = v => clamp(v >>> 0, 0, 0xffffff); l = l && typeof l === 'object' ? l : {}; return { hero: typeof FIT !== 'undefined' && FIT[l.hero] ? l.hero : 'vega', hat: s(l.hat), face: s(l.face), back: s(l.back), step: s(l.step), c1: c(l.c1), c2: c(l.c2) }; }
