import type * as THREE from 'three';
import { BRAWLERS, BRAWLER_IDS, MAX_LEVEL, type BrawlerId } from './sim/brawlers.ts';
import { MAPS, MAP_H, MAP_W } from './sim/maps.ts';
import { DT, World, type Ev, type Mode, type Seat, type Unit } from './sim/world.ts';
import { Bot } from './sim/bots.ts';
import { BattleView } from './render/view.ts';
import { InputHub } from './input.ts';
import type { Sound, SoundName } from './audio.ts';
import { icon } from './ui/icons.ts';
import { nick, t } from './text.ts';
import { MODES, mapFor, type Result, type Save } from './meta.ts';

const $ = (id: string) => document.getElementById(id)!;
const shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

export class Battle {
  readonly world: World; readonly view: BattleView; readonly input: InputHub;
  readonly me: Unit; readonly mode: Mode; readonly seats: Seat[]; readonly training: boolean; readonly map: string;
  readonly bots: Bot[];
  ready = false;
  private acc = 0; private ended = 0; private done = false; private supers = 0; private noteT = 0; private tickN = 0; private html = '';
  private want: { kind: 'fire' | 'super'; x: number; z: number; t: number } | null = null;
  private readonly save: Save; private readonly sound: Sound; private readonly finish: (r: Result) => void;

  constructor(o: { renderer: THREE.WebGLRenderer; pen: CanvasRenderingContext2D; save: Save; sound: Sound; training: boolean; hq: boolean; cell: number; finish: (r: Result) => void }) {
    const s = (this.save = o.save); this.sound = o.sound; this.finish = o.finish; this.training = o.training; this.mode = o.training ? 'gold' : MODES.includes(s.mode) ? s.mode : 'gold';
    const map = MAPS[o.training ? 0 : mapFor(this.mode)], lvl = s.heroes[s.hero].level, solo = this.mode === 'last'; this.map = map.id;
    const near = () => Math.max(1, Math.min(MAX_LEVEL, lvl + Math.floor(Math.random() * 3) - 1)), look = () => (Math.random() < 0.3 ? 1 + Math.floor(Math.random() * 2) : 0);
    const names = shuffle(Array.from({ length: 16 }, (_, i) => nick(i))), pick = (n: number) => shuffle(BRAWLER_IDS.filter((i) => i !== s.hero)).slice(0, n);
    const bot = (brawler: BrawlerId, team: number): Seat => ({ brawler, name: names.pop()!, team, bot: true, level: near(), skin: look() });
    const seats: Seat[] = (this.seats = [{ brawler: s.hero, name: s.name || t('you'), team: 0, bot: false, level: lvl, skin: s.heroes[s.hero].skin }]);
    if (solo) pick(7).forEach((b, i) => seats.push(bot(b, i + 1)));
    else { if (!this.training) pick(2).forEach((b) => seats.push(bot(b, 0))); shuffle(BRAWLER_IDS.slice()).slice(0, 3).forEach((b) => seats.push(bot(b, 1))); }
    this.world = new World({ map, seats, seed: (Math.random() * 2 ** 32) | 0, training: this.training, mode: this.mode }); this.me = this.world.units[0];
    if (this.training) this.world.units.forEach((u, i) => { if (i) { u.x = MAP_W / 2 + (i - 2) * 3; u.z = MAP_H - 8; } });
    const skill = Math.min(0.95, 0.2 + s.top / 700 + s.games / 120);
    this.bots = this.world.units.slice(1).map((u) => new Bot(this.world, u, u.team ? skill : Math.min(0.9, skill + 0.12), this.training));
    this.view = new BattleView(o.renderer, o.pen, this.world, this.me.id, o.hq, o.cell); this.input = new InputHub($('hud'));
  }
  start() {
    this.ready = true; $('hud').hidden = false; $('hud').className = this.input.touch ? 'touch' : ''; $('final').textContent = ''; $('note').className = 't'; $('score').hidden = this.training;
    document.querySelector('.super span')!.innerHTML = icon('star'); const l = $('leave'); l.hidden = !this.training; l.textContent = t('leave');
    this.sound.mode = 'battle'; this.hud(0);
  }
  private say(n: SoundName, g = 1) { this.sound.play(n, g); }
  private buzz(ms: number) { if (this.save.vibro) navigator.vibrate?.(ms); }
  /** One short line under the score, gone in a moment. */
  private note(s: string, sec = 1.6) { const n = $('note'); n.textContent = s; n.classList.add('on'); this.noteT = sec; }
  private reach() { return BRAWLERS[this.me.brawler].attack.range; }
  private superReach() { const s = BRAWLERS[this.me.brawler].super; return s.kind === 'turret' ? s.place : s.range; }

  /** Quick taps aim themselves at the nearest visible enemy, leading a moving one. */
  private auto(sup: boolean): [number, number] {
    const w = this.world, me = this.me, s = BRAWLERS[me.brawler], R = (sup ? this.superReach() : this.reach()) * 1.25; let best: { x: number; z: number; vx: number; vz: number } | null = null, bd = 1e9;
    if (sup && s.super.kind === 'elixir') return [0.01, 0.01];
    const see = (x: number, z: number, vx: number, vz: number, far: number) => { const d = Math.hypot(x - me.x, z - me.z) + far + (w.clearShot(me.x, me.z, x, z) || s.attack.kind === 'lob' ? 0 : 5); if (d < bd && d < R + 5) { bd = d; best = { x, z, vx, vz }; } };
    for (const u of w.units) if (u.team !== me.team && u.alive && w.visibleTo(u, me.team)) see(u.x, u.z, u.vx, u.vz, 0);
    for (const u of w.turrets) if (u.team !== me.team) see(u.x, u.z, 0, 0, 1.5);
    // With nobody around, a tap in Last Gun breaks the nearest powder crate.
    if (!best) for (const i of w.loot) if (w.tiles[i] === 'C') { const x = (i % MAP_W) + 0.5, z = Math.floor(i / MAP_W) + 0.5, d = Math.hypot(x - me.x, z - me.z); if (d < bd && d < R) { bd = d; best = { x, z, vx: 0, vz: 0 }; } }
    if (!best) return [Math.sin(me.face) * R * 0.7, Math.cos(me.face) * R * 0.7];
    const q = best as { x: number; z: number; vx: number; vz: number }, a = s.attack, d = Math.hypot(q.x - me.x, q.z - me.z), tt = (a.kind === 'lob' ? a.time : d / a.speed) * 0.7; return [q.x + q.vx * tt - me.x, q.z + q.vz * tt - me.z];
  }

  frame(dt: number) {
    if (!this.ready) return;
    const w = this.world, me = this.me, ground = (x: number, y: number) => this.view.groundAim(x, y), c = this.input.read(ground, this.reach(), this.superReach());
    for (const k of ['fire', 'super'] as const) { const f = c[k]; if (!f) continue; if (k === 'super' && me.charge < 1) { if (f.auto) this.say('tick', 0.4); continue; } const [x, z] = f.auto ? this.auto(k === 'super') : [f.x, f.z]; this.want = { kind: k, x, z, t: k === 'super' ? 0.9 : 0.3 }; }
    this.acc = Math.min(0.12, this.acc + dt);
    while (this.acc >= DT) {
      this.acc -= DT;
      const i = me.input; i.mx = c.mx; i.mz = c.mz; i.fire = i.super = false;
      if (this.want) { const q = this.want; i.ax = q.x; i.az = q.z; if (q.kind === 'fire') i.fire = true; else i.super = true; if ((q.t -= DT) <= 0) this.want = null; }
      const ammo = me.ammo, ch = me.charge;
      for (const b of this.bots) b.update(DT);
      w.step();
      if (this.want && (me.ammo < ammo - 0.5 || me.charge < ch)) this.want = null;
      this.view.onEvents(w.events); this.react(w.events);
    }
    this.hud(dt);
    this.view.frame(dt, w.over ? 0 : this.acc, this.input.hint(ground, this.reach(), this.superReach()));
    if (this.ended && (this.ended -= dt) <= 0) { this.ended = 0; this.finish(this.result()); }
  }

  result(): Result {
    const w = this.world, me = this.me, solo = this.mode === 'last', place = solo ? me.place || 1 : 0, win = w.over?.winner;
    const res = solo ? (place <= 4 ? 1 : -1) : win === -1 || win === undefined ? 0 : win === me.team ? 1 : -1;
    const star = w.units.slice().sort((a, b) => b.damage + b.healed + b.kills * 900 - (a.damage + a.healed + a.kills * 900))[0];
    return { mode: this.mode, map: this.map, res, place, sec: Math.round(w.time), kills: me.kills, damage: Math.round(me.damage), picked: me.picked, supers: this.supers, seats: w.units.map((u, i) => ({ b: u.brawler, n: u.name, t: u.team, l: u.level, s: this.seats[i].skin ?? 0, star: u === star })) };
  }
  private close(res: number, text: string) {
    if (this.done) return; this.done = true; this.ended = 2.6; this.input.enabled = false; $('hud').classList.add('out'); const f = $('final'); f.className = res < 0 ? 't bad' : 't'; f.textContent = text; this.sound.mode = 'off'; this.say(res < 0 ? 'lose' : 'win');
  }

  react(evs: Ev[]) {
    const w = this.world, me = this.me, vol = (x: number, z: number) => Math.max(0, 1 - Math.hypot(x - me.x, z - me.z) / 17) ** 1.4;
    for (const e of evs) switch (e.t) {
      case 'shot': { const k = e.kind; this.say(k === 'dynamite' || k === 'keg' || k === 'bottle' || k === 'elixir' ? 'throw' : k, vol(e.x, e.z) * (e.unit === me.id ? 1 : 0.65)); break; }
      case 'hit': if (e.target === me.id) this.say('hurt', 0.9); else if (e.by === me.id) this.say('hit', 0.9); break;
      case 'boom': this.say(e.kind === 'bottle' || e.kind === 'elixir' ? 'glass' : 'boom', vol(e.x, e.z)); break;
      case 'break': this.say('break', vol(e.x, e.z) * 0.8); break;
      case 'heal': if (e.target === me.id) this.say('heal', 0.7); break;
      case 'pickup': this.say('pickup', e.unit === me.id ? 1 : vol(e.x, e.z) * 0.35); break;
      case 'mine': this.say('mine', 0.35 + vol(e.x, e.z) * 0.5); break;
      case 'super': { const u = w.unit(e.unit)!; this.say('super', vol(u.x, u.z) * 0.8); if (e.unit === me.id) { this.supers++; this.buzz(25); } break; }
      case 'charged': if (e.unit === me.id) this.say('charged'); break;
      case 'smoke': this.say('smoke', vol(e.x, e.z)); break;
      case 'deflect': this.say('clang', vol(e.x, e.z)); break;
      case 'train': if (e.phase === 'warn') { this.say('bell'); this.say('whistle', 0.8); this.note(t('train')); } break;
      case 'hold': if (e.team !== -1) { this.say('horn'); this.note(t(e.team === me.team ? 'holdOurs' : 'holdTheirs')); } break;
      case 'storm': this.say('smoke'); this.note(t('storm')); break;
      case 'round': this.say('horn'); if (Math.max(...e.score) < 2) this.note(t('round', { n: e.score[0] + e.score[1] + 1 }), 2.2); break;
      case 'death': {
        const u = w.unit(e.unit)!; this.say('death', Math.max(0.35, vol(e.x, e.z))); if (u === me) this.buzz(90); else if (e.by === me.id) this.buzz(35);
        if (this.mode === 'last' && u === me && !w.over) this.close((me.place || 8) <= 4 ? 1 : -1, t('place', { n: me.place || 8 }));
        break;
      }
      case 'end': { if (this.mode === 'last') { if (me.alive) this.close(1, t('place', { n: 1 })); } else this.close(e.winner === me.team ? 1 : e.winner === -1 ? 0 : -1, t(e.winner === me.team ? 'victory' : e.winner === -1 ? 'draw' : 'defeat')); break; }
    }
  }

  private hud(dt: number) {
    const w = this.world, me = this.me;
    if (this.noteT > 0 && (this.noteT -= dt) <= 0) $('note').classList.remove('on');
    const sup = document.querySelector<HTMLElement>('.stick.super')!; sup.style.setProperty('--p', String(Math.round(me.charge * 100))); sup.classList.toggle('full', me.charge >= 1);
    if (this.done || this.training) return;
    if (!me.alive && me.respawn > 0 && this.mode !== 'knock') this.note(String(Math.ceil(me.respawn)), 0.2);
    const left = Math.ceil(w.left), alive = w.units.filter((u) => u.alive).length, clock = `<span class="c">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</span>`; let h = '';
    if (this.mode === 'gold') {
      const n = w.hold ? Math.ceil(w.hold.left) : 0; if (n !== this.tickN) { this.tickN = n; if (n && n <= 10) this.say('tick', 0.8); }
      h = `${icon('gold')}<span class="a">${w.teamGold(0)}</span>${n ? `<span class="c hot ${w.hold!.team ? 'f' : ''}">${n}</span>` : clock}<span class="f">${w.teamGold(1)}</span>${icon('gold')}`;
    } else if (this.mode === 'knock') { const pip = (k: number, c: string) => [0, 1].map((i) => `<i class="${w.rounds[k] > i ? c : ''}"></i>`).join(''); h = pip(0, 'a') + clock + pip(1, 'f'); }
    else if (this.mode === 'heist') { const pc = (k: number) => { const s = w.safeOf(k); return Math.max(0, Math.ceil(((s?.hp ?? 0) / (s?.maxHp ?? 1)) * 100)); }; h = `${icon('heist')}<span class="a">${pc(0)}%</span>${clock}<span class="f">${pc(1)}%</span>`; }
    else h = `${icon('last')}<span>${alive}</span>`;
    if (h !== this.html) $('score').innerHTML = this.html = h;
    this.sound.mode = w.hold || (this.mode !== 'last' && left < 20) || (this.mode === 'last' && alive <= 3) ? 'final' : 'battle';
  }
  dispose() { this.input.dispose(); this.view.dispose(); $('hud').hidden = true; }
}
