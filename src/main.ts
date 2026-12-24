import * as THREE from 'three';
import './ui/style.css';
import { BRAWLERS, BRAWLER_IDS, LORE, MAX_LEVEL, levelMul, upgradeCost, type BrawlerId } from './sim/brawlers.ts';
import { MAPS, MAP_H, MAP_W, expandMap } from './sim/maps.ts';
import { DT, GOLD_TO_WIN, MATCH_TIME, World, type Ev, type Seat, type Team, type Unit } from './sim/world.ts';
import { Bot } from './sim/bots.ts';
import { CELL, brawlerGeometry } from './models/library.ts';
import { BattleView } from './render/view.ts';
import { Stage, portraits } from './render/stage.ts';
import { InputHub } from './input.ts';
import { Sound, type SoundName } from './audio.ts';
import { loadSave, storeSave, unlocked } from './save.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const save = loadSave(), sound = new Sound();
sound.vol = { sfx: save.sfx, music: save.music };
const coarse = matchMedia('(pointer: coarse)').matches;
const hq = () => (save.quality === 'auto' ? !coarse : save.quality === 'high');

const gl = $<HTMLCanvasElement>('gl'), over = $<HTMLCanvasElement>('over');
let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('load-text').textContent = 'Игре нужен WebGL 2, а этот браузер его не даёт. Включите аппаратное ускорение или откройте игру в другом браузере.'; throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.NoToneMapping;
const pen = over.getContext('2d')!;

// Resolution drops by itself when frames get slow.
let ratio = Math.min(devicePixelRatio, hq() ? 2 : 1.5), slow = 0, frames = 0;
let battle: Battle | null = null;
let stage: Stage;
const faces: Partial<Record<BrawlerId, string>> = {};

function resize() {
  renderer.setPixelRatio(ratio); renderer.setSize(innerWidth, innerHeight, false);
  const k = Math.min(2, devicePixelRatio); over.width = innerWidth * k; over.height = innerHeight * k;
  stage?.resize(innerWidth < 700); battle?.view.resize();
}
addEventListener('resize', resize);
const say = (n: SoundName, g = 1) => sound.play(n, g);
addEventListener('pointerdown', () => sound.wake(), true); addEventListener('keydown', () => sound.wake(), true);
document.addEventListener('visibilitychange', () => { sound.pause(document.hidden); if (document.hidden && battle && !battle.world.over) pause(); });
document.addEventListener('click', (e) => { if ((e.target as HTMLElement).closest('button')) say('click'); });

// ---------------------------------------------------------------- battle

const NICKS = ['Кактус Джо', 'Рыжий Билл', 'Пыльная Роза', 'Хромой Гусь', 'Тихоня Пит', 'Мадам Перец', 'Седой Койот', 'Шпора', 'Дикий Боб', 'Мятный Сэм', 'Гремучка', 'Бешеная Кэт', 'Полдень', 'Одноглазый', 'Долли Гром', 'Скорый Ник'];
const shuffle = <T,>(a: T[]) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

class Battle {
  readonly world: World; readonly view: BattleView; readonly input: InputHub;
  private readonly bots: Bot[];
  readonly me: Unit;
  private acc = 0; paused = false; ready = false;
  private want: { kind: 'fire' | 'super'; x: number; z: number; t: number } | null = null;
  private bannerT = 0; private lastTick = 0; private ended = 0; private streak = { n: 0, t: 0 }; private hintT = 0;
  readonly training: boolean;

  constructor(training: boolean) {
    this.training = training;
    const names = shuffle(NICKS.slice()), lvl = save.levels[save.hero], pick = (n: number, not?: BrawlerId) => shuffle(BRAWLER_IDS.filter((i) => i !== not)).slice(0, n);
    const near = () => Math.max(1, Math.min(MAX_LEVEL, lvl + Math.floor(Math.random() * 3) - 1));
    const seats: Seat[] = [{ brawler: save.hero, name: 'Вы', team: 0, bot: false, level: lvl }];
    if (!training) pick(2, save.hero).forEach((b) => seats.push({ brawler: b, name: names.pop()!, team: 0, bot: true, level: near() }));
    pick(3).forEach((b) => seats.push({ brawler: b, name: training ? 'Чучело' : names.pop()!, team: 1, bot: true, level: near() }));
    this.world = new World({ map: MAPS[save.map], seats, seed: (Math.random() * 2 ** 32) | 0, training });
    this.me = this.world.units[0];
    if (training) { this.world.units.forEach((u, i) => { if (i) { u.x = MAP_W / 2 + (i - 2) * 3; u.z = MAP_H - 8; } }); }
    const skill = Math.min(0.95, 0.22 + save.glory / 420);
    this.bots = this.world.units.slice(1).map((u) => new Bot(this.world, u, u.team ? skill : Math.min(0.9, skill + 0.12), training));
    this.view = new BattleView(renderer, pen, this.world, this.me.id, hq());
    this.input = new InputHub($('hud'));
  }
  private reach() { const a = BRAWLERS[this.me.brawler].attack; return a.range; }
  private superReach() { const s = BRAWLERS[this.me.brawler].super; return s.kind === 'turret' ? s.place : s.range; }

  /** Quick taps aim themselves at the nearest visible enemy, leading a moving one. */
  private auto(sup: boolean): [number, number] {
    const w = this.world, me = this.me, s = BRAWLERS[me.brawler], R = (sup ? this.superReach() : this.reach()) * 1.25; let best: Unit | null = null, bd = 1e9;
    if (sup && s.super.kind === 'elixir') return [0.01, 0.01];
    for (const u of w.units) { if (u.team === me.team || !u.alive || !w.visibleTo(u, me.team)) continue; const d = Math.hypot(u.x - me.x, u.z - me.z) + (w.clearShot(me.x, me.z, u.x, u.z) || s.attack.kind === 'lob' ? 0 : 5); if (d < bd && d < R + 5) { bd = d; best = u; } }
    if (!best) return [Math.sin(me.face) * R * 0.7, Math.cos(me.face) * R * 0.7];
    const a = s.attack, d = Math.hypot(best.x - me.x, best.z - me.z), t = (a.kind === 'lob' ? a.time : d / a.speed) * 0.7; return [best.x + best.vx * t - me.x, best.z + best.vz * t - me.z];
  }

  frame(dt: number) {
    if (!this.ready) return;
    const w = this.world, me = this.me, ground = (x: number, y: number) => this.view.groundAim(x, y);
    if (!this.paused) {
      const c = this.input.read(ground, this.reach(), this.superReach());
      for (const k of ['fire', 'super'] as const) { const f = c[k]; if (!f) continue; if (k === 'super' && me.charge < 1) { if (f.auto) say('tick', 0.4); continue; } const [x, z] = f.auto ? this.auto(k === 'super') : [f.x, f.z]; this.want = { kind: k, x, z, t: k === 'super' ? 0.9 : 0.3 }; }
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
    }
    this.view.frame(this.paused ? 0 : dt, this.paused || w.over ? 0 : this.acc, this.paused ? null : this.input.hint(ground, this.reach(), this.superReach()));
    if (this.ended && !this.paused && (this.ended -= dt) <= 0) { this.ended = 0; finish(this); }
  }

  private react(evs: Ev[]) {
    const w = this.world, me = this.me, vol = (x: number, z: number) => Math.max(0, 1 - Math.hypot(x - me.x, z - me.z) / 17) ** 1.4;
    for (const e of evs) switch (e.t) {
      case 'shot': { const k = e.kind; say(k === 'dynamite' || k === 'keg' || k === 'bottle' || k === 'elixir' ? 'throw' : k, vol(e.x, e.z) * (e.unit === me.id ? 1 : 0.65)); break; }
      case 'hit': if (e.target === me.id) say('hurt', 0.9); else if (e.by === me.id) say('hit', 0.9); break;
      case 'boom': say(e.kind === 'bottle' || e.kind === 'elixir' ? 'glass' : 'boom', vol(e.x, e.z)); break;
      case 'break': say('break', vol(e.x, e.z) * 0.8); break;
      case 'heal': if (e.target === me.id) say('heal', 0.7); break;
      case 'pickup': if (e.unit === me.id) say('pickup'); else say('pickup', vol(e.x, e.z) * 0.35); break;
      case 'mine': say('mine', 0.35 + vol(e.x, e.z) * 0.5); break;
      case 'super': { const u = w.unit(e.unit)!; say('super', vol(u.x, u.z) * 0.8); if (e.unit === me.id) this.learned = true; break; }
      case 'charged': if (e.unit === me.id) say('charged'); break;
      case 'smoke': say('smoke', vol(e.x, e.z)); break;
      case 'deflect': say('clang', vol(e.x, e.z)); break;
      case 'train': if (e.phase === 'warn') { say('bell'); say('whistle', 0.8); this.banner('Поезд! Прочь с рельсов!', 1.8); } break;
      case 'hold': if (e.team === -1) this.banner('Отсчёт сорван!', 1.4); else { say('horn'); this.banner(e.team === me.team ? 'Держите золото!' : 'Отберите у них золото!', 2); } break;
      case 'death': {
        const u = w.unit(e.unit)!, by = w.unit(e.by); say('death', Math.max(0.35, vol(e.x, e.z)));
        const d = document.createElement('div'), tag = (n: Unit) => { const s = document.createElement('span'); s.className = n.team === me.team ? 'a' : 'f'; s.textContent = n.name; return s; }, mid = document.createElement('i');
        mid.textContent = by ? '→' : 'попадает под поезд'; if (by) d.append(tag(by), mid, tag(u)); else d.append(tag(u), mid);
        $('feed').append(d); setTimeout(() => d.remove(), 4200); while ($('feed').children.length > 4) $('feed').firstChild!.remove();
        if (by === me && u !== me) { this.streak.n = w.time - this.streak.t < 6 ? this.streak.n + 1 : 1; this.streak.t = w.time; if (this.streak.n === 2) this.banner('Двойной удар!', 1.3); else if (this.streak.n >= 3) this.banner('Гроза прерий!', 1.6); }
        break;
      }
      case 'end': { const win = e.winner === me.team; sound.mode = 'off'; say(win ? 'win' : 'lose'); this.banner(e.winner === -1 ? 'Ничья!' : win ? 'Победа!' : 'Поражение', 3); $('count').textContent = ''; $('down').hidden = $('hint').hidden = true; this.input.enabled = false; $('hud').classList.add('over'); this.ended = 2.9; break; }
    }
  }
  private learned = false;
  banner(t: string, sec: number) { const b = $('banner'); b.textContent = t; b.classList.remove('pop'); void b.offsetWidth; b.classList.add('pop'); this.bannerT = sec; }

  private hud(dt: number) {
    const w = this.world, me = this.me;
    if (this.bannerT > 0 && (this.bannerT -= dt) <= 0) $('banner').textContent = '';
    const sup = document.querySelector<HTMLElement>('.stick.super')!; sup.style.setProperty('--p', String(me.charge * 100)); sup.classList.toggle('full', me.charge >= 1);
    if (w.over) return;
    if (!this.training) {
      ([0, 1] as Team[]).forEach((t) => { const g = w.teamGold(t); $('s' + t).textContent = String(g); $('g' + t).style.width = Math.min(100, (g / GOLD_TO_WIN) * 100) + '%'; $('g' + t).closest('.side')!.classList.toggle('lead', w.hold?.team === t); });
      const left = Math.max(0, Math.ceil(MATCH_TIME - w.time)); $('clock').textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
      const n = w.hold ? Math.ceil(w.hold.left) : 0; $('count').textContent = n && this.bannerT <= 0 ? String(n) : ''; $('count').classList.toggle('bad', w.hold?.team === 1);
      if (n !== this.lastTick) { this.lastTick = n; if (n && n <= 10) say('tick', 0.8); }
      sound.mode = w.hold || left < 30 ? 'final' : 'battle';
    }
    $('down').hidden = me.alive; if (!me.alive) $('down').querySelector('b')!.textContent = String(Math.ceil(me.respawn));
    this.hintT += dt;
    if (!save.taught || this.training) {
      const T = this.input.touch, t = this.hintT;
      const h = me.charge >= 1 && !this.learned ? (T ? 'Супер готов! Потяните <b>жёлтую звезду</b> и отпустите' : 'Супер готов! Удерживайте <b>Пробел</b> или <b>правую кнопку</b>, наведите и отпустите') : t < 7 ? (T ? '<b>Левый палец</b> ведёт бойца. <b>Правым</b> тяните для прицела, а касание стреляет само' : '<b>WASD</b> ведёт бойца, <b>мышь</b> целится, <b>левая кнопка</b> стреляет') : t < 14 && !this.training ? 'Соберите банде <b>10 самородков</b> из шахты и продержитесь 15 секунд' : t < 21 && !this.training ? 'В <b>полыни</b> вас не видно, пока вы не стреляете' : '';
      $('hint').hidden = !h; if ($('hint').innerHTML !== h) $('hint').innerHTML = h;
    } else $('hint').hidden = true;
  }
  dispose() { this.input.dispose(); this.view.dispose(); }
}

async function startBattle(training: boolean) {
  sound.wake(); $('menu').hidden = true; $('modal').hidden = true;
  const L = $('loading'); L.hidden = false; L.classList.remove('out'); bar(0); $('load-text').textContent = tips[Math.floor(Math.random() * tips.length)];
  await new Promise((r) => setTimeout(r, 60));
  battle?.dispose(); battle = new Battle(training); const b = battle;
  await b.view.load(bar);
  $('hud').hidden = false; $('hud').classList.remove('over'); $('feed').textContent = $('banner').textContent = $('count').textContent = ''; $('score').hidden = training; $('down').hidden = true;
  b.ready = true; L.classList.add('out'); setTimeout(() => { if (L.classList.contains('out')) L.hidden = true; }, 380);
  sound.mode = 'battle'; b.banner(training ? 'Полигон' : 'Соберите 10 самородков!', 2.4); if (!training) say('horn', 0.8);
}
const tips = ['Бочка с черепом взрывается от любой пули. Своих она тоже не щадит.', 'Карты Туза возвращаются и бьют второй раз.', 'Чем дальше цель, тем больнее стреляет Сова.', 'Гарри с закрытой дверцей отбивает пули обратно.', 'Склянка Дока лечит своих и ранит чужих.', 'Проиграв бой, боец роняет всё своё золото.', 'Не стреляйте три секунды, и раны начнут затягиваться.'];
const bar = (k: number) => { document.querySelector<HTMLElement>('#loading em')!.style.width = Math.round(k * 100) + '%'; };

function toMenu() { battle?.dispose(); battle = null; pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, over.width, over.height); $('hud').hidden = $('modal').hidden = true; $('menu').hidden = false; sound.mode = 'menu'; void refresh(); }

// ---------------------------------------------------------------- dialogs

function modal(html: string, close = true) {
  const m = $('modal'), c = m.firstElementChild as HTMLElement; c.className = 'card'; c.innerHTML = html; m.hidden = false; c.scrollTop = 0;
  m.onclick = (e) => { if (close && e.target === m) m.hidden = true; };
  c.querySelectorAll<HTMLElement>('[data-close]').forEach((b) => (b.onclick = () => { m.hidden = true; }));
  c.querySelector<HTMLElement>('button')?.focus({ preventScroll: true }); return c;
}
const soundRows = () => `<label>Звуки <input type="range" id="v-sfx" min="0" max="1" step="0.05" value="${save.sfx}"></label><label>Музыка <input type="range" id="v-mus" min="0" max="1" step="0.05" value="${save.music}"></label>`;
function bindSound() { for (const [id, k] of [['v-sfx', 'sfx'], ['v-mus', 'music']] as const) $<HTMLInputElement>(id).oninput = (e) => { save[k] = +(e.target as HTMLInputElement).value; sound.vol = { sfx: save.sfx, music: save.music }; sound.setVol(); storeSave(save); }; }

function pause() {
  if (!battle?.ready || battle.world.over || battle.paused) return;
  battle.paused = true;
  const c = modal(`<h3>Привал</h3>${soundRows()}<div class="row"><button class="btn gold" id="resume">Продолжить</button><button class="btn red" id="quit">${battle.training ? 'Выйти в меню' : 'Сдаться и выйти'}</button></div>`, false);
  bindSound(); $('resume').onclick = () => { $('modal').hidden = true; if (battle) battle.paused = false; }; $('quit').onclick = () => { if (battle && !battle.training) { save.glory = Math.max(0, save.glory - 3); save.games++; storeSave(save); } toMenu(); }; void c;
}
$('pause').onclick = pause; $('pause').addEventListener('pointerdown', (e) => e.stopPropagation());
addEventListener('keydown', (e) => { if (e.code !== 'Escape') return; if (battle) { if (battle.paused) $('resume')?.click(); else pause(); } else $('modal').hidden = true; });

$('open-settings').onclick = () => {
  modal(`<h3>Настройки</h3>${soundRows()}<label>Графика <select id="v-q"><option value="auto">Авто</option><option value="high">Высокая</option><option value="low">Быстрая</option></select></label><p class="lore">На компьютере: WASD, мышь, пробел для супера. На телефоне: два пальца. Прогресс хранится в этом браузере.</p><div class="row"><button class="btn gold" data-close>Готово</button></div>`);
  bindSound(); const q = $<HTMLSelectElement>('v-q'); q.value = save.quality; q.onchange = () => { save.quality = q.value as typeof save.quality; ratio = Math.min(devicePixelRatio, hq() ? 2 : 1.25); resize(); storeSave(save); };
};
$('open-story').onclick = () => { const b = BRAWLERS[save.hero]; modal(`<div class="head" style="--c:${b.color}">${faces[b.id] ? `<img src="${faces[b.id]}" alt="">` : ''}<div><p class="nature">${b.nature}</p><h2>${b.name}</h2></div></div>${b.story.map((s) => `<p>${s}</p>`).join('')}<p class="lore">${LORE}</p><div class="row"><button class="btn gold" data-close>Закрыть</button></div>`); };

function finish(b: Battle) {
  const w = b.world, me = b.me, res = w.over!.winner === -1 ? 0 : w.over!.winner === me.team ? 1 : -1, was = save.best;
  const glory = res > 0 ? 10 : res < 0 ? -3 : 3, coins = (res > 0 ? 50 : 20) + me.kills * 4 + me.picked;
  const before = save.glory; save.glory = Math.max(0, save.glory + glory); save.best = Math.max(save.best, save.glory); save.coins += coins; save.games++; if (res > 0) save.wins++; save.taught = true; storeSave(save);
  const fresh = BRAWLER_IDS.filter((i) => BRAWLERS[i].unlock > was && BRAWLERS[i].unlock <= save.best);
  const rows = w.units.slice().sort((p, q) => p.team - q.team || q.damage - p.damage).map((u) => `<tr class="${u === me ? 'me' : u.team === me.team ? 'a' : 'f'}"><td>${faces[u.brawler] ? `<img src="${faces[u.brawler]}" alt="">` : ''}${u.name}</td><td>${u.kills}</td><td>${u.deaths}</td><td>${u.picked}</td><td>${(u.damage + u.healed).toLocaleString('ru')}</td></tr>`).join('');
  const c = modal(`<div class="end ${res > 0 ? 'win' : res < 0 ? 'lose' : ''}"><h2>${res > 0 ? 'Победа!' : res < 0 ? 'Поражение' : 'Ничья'}</h2></div><div class="gain"><span><i class="ic star"></i>${save.glory - before >= 0 ? '+' : ''}${save.glory - before}</span><span><i class="ic coin"></i>+${coins}</span></div>${fresh.map((i) => `<p class="new">Новый боец в банде: ${BRAWLERS[i].name}!</p>`).join('')}<table><tr><th>Боец</th><th>Выбил</th><th>Выбыл</th><th>Золото</th><th>Урон и лечение</th></tr>${rows}</table><div class="row" style="justify-content:center"><button class="btn gold" id="again">Ещё бой</button><button class="btn plum" id="home">В меню</button></div>`, false);
  void c; $('again').onclick = () => void startBattle(false); $('home').onclick = toMenu;
}

// ---------------------------------------------------------------- menu

const roster = $('roster');
for (const id of BRAWLER_IDS) {
  const b = document.createElement('button'); b.style.setProperty('--c', BRAWLERS[id].color); b.dataset.id = id; b.innerHTML = `<img alt=""><span>${BRAWLERS[id].name}</span><em></em>`;
  b.querySelector('img')!.style.visibility = 'hidden';
  b.onclick = () => { save.hero = id; storeSave(save); void refresh(); }; roster.append(b);
}
let shown: BrawlerId | null = null;
async function refresh() {
  const b = BRAWLERS[save.hero], lvl = save.levels[save.hero], own = unlocked(save, save.hero), m = levelMul(lvl);
  $('glory').textContent = String(save.glory); $('coins').textContent = String(save.coins);
  $('nature').textContent = `${b.nature}. ${b.role}`; $('name').textContent = b.name; $('quote').textContent = `«${b.quote}»`;
  const bolt = '<svg viewBox="0 0 24 24"><path d="M12 2v4m0 12v4M2 12h4m12 0h4"/><circle cx="12" cy="12" r="6"/></svg>', star = '<svg viewBox="0 0 24 24"><path fill="currentColor" d="M12 3l2.600 6 6.400.6-4.800 4.300 1.400 6.300L12 17l-5.600 3.200 1.400-6.300L3 9.600 9.400 9z"/></svg>';
  $('moves').innerHTML = `<div class="stat"><dt>Здоровье</dt><u><em style="width:${(b.hp / 6400) * 100}%"></em></u><b>${Math.round(b.hp * m)}</b></div><div><i>${bolt}</i><dt>${b.attackName}</dt><dd>${b.attackText}</dd></div><div><i>${star}</i><dt>${b.superName}</dt><dd>${b.superText}</dd></div>`;
  const cost = upgradeCost(lvl), up = $<HTMLButtonElement>('upgrade'); up.innerHTML = lvl >= MAX_LEVEL ? `Уровень ${lvl}<small>Максимум</small>` : `Уровень ${lvl + 1}<small>${cost} монет</small>`; up.disabled = !own || lvl >= MAX_LEVEL || save.coins < cost;
  const play = $<HTMLButtonElement>('play'); play.disabled = !own; play.innerHTML = own ? 'В бой!' : `<small>Нужно ${b.unlock} славы</small>Закрыт`;
  roster.querySelectorAll<HTMLButtonElement>('button').forEach((el) => { const id = el.dataset.id as BrawlerId, o = unlocked(save, id); el.setAttribute('aria-pressed', String(id === save.hero)); el.classList.toggle('locked', !o); el.querySelector('em')!.textContent = String(save.levels[id]); el.querySelector('em')!.hidden = !o; el.querySelector('.lock')?.remove(); if (!o) el.insertAdjacentHTML('beforeend', `<span class="lock"><i class="ic star"></i>${BRAWLERS[id].unlock}</span>`); });
  const map = MAPS[save.map]; $('map-name').textContent = map.name; $('map-blurb').textContent = map.blurb; mini();
  if (shown !== save.hero) { shown = save.hero; roster.querySelector('[aria-pressed=true]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); await stage.show(save.hero); }
}
function mini() {
  const c = $<HTMLCanvasElement>('mini').getContext('2d')!, map = MAPS[save.map], t = expandMap(map), sand = { noon: '#edb877', sunset: '#e79a78', dusk: '#8a7fb8' }[map.mood], col: Record<string, string> = { '#': '#9a5238', K: '#3f9a55', C: '#b87a45', T: '#e5432f', b: '#a9c25e', W: '#2a9fc0', F: '#7a4a28', R: '#6a5a58', X: '#ffcb2e' };
  c.fillStyle = sand; c.fillRect(0, 0, 210, 310); t.forEach((v, i) => { if (v === '.') return; const x = (i % MAP_W) * 10, y = Math.floor(i / MAP_W) * 10; c.fillStyle = col[v]; if (v === 'X') { c.beginPath(); c.arc(x + 5, y + 5, 11, 0, 7); c.fill(); } else c.fillRect(x, y, 10, 10); });
}
$('map-prev').onclick = () => { save.map = (save.map + MAPS.length - 1) % MAPS.length; storeSave(save); void refresh(); };
$('map-next').onclick = () => { save.map = (save.map + 1) % MAPS.length; storeSave(save); void refresh(); };
$('upgrade').onclick = () => { const l = save.levels[save.hero], c = upgradeCost(l); if (save.coins < c || l >= MAX_LEVEL) return; save.coins -= c; save.levels[save.hero]++; storeSave(save); say('charged'); stage.poke(); void refresh(); };
$('play').onclick = () => void startBattle(false); $('train').onclick = () => void startBattle(true);
let drag = 0, moved = 0, held = false;
gl.addEventListener('pointerdown', (e) => { held = true; drag = e.clientX; moved = 0; });
$('menu').addEventListener('pointerdown', () => {});
addEventListener('pointermove', (e) => { if (!held) return; stage?.drag(e.clientX - drag); moved += Math.abs(e.clientX - drag); drag = e.clientX; });
addEventListener('pointerup', () => { if (held && moved < 6 && !battle) stage?.poke(); held = false; });

// ---------------------------------------------------------------- boot

let last = performance.now();
function loop(now: number) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000, dt = Math.min(0.1, raw); last = now;
  if (battle) { if (battle.ready) battle.frame(dt); } else if (!$('menu').hidden) stage.frame(dt);
  if (raw < 0.25) { slow += raw; if (++frames >= 50) { const avg = slow / frames; frames = slow = 0; if (avg > 0.024 && ratio > 0.7) { ratio = Math.max(0.7, ratio * 0.82); resize(); } } }
}
async function boot() {
  stage = new Stage(renderer, !hq()); resize();
  await document.fonts.load('800 40px "Podkova Variable"', 'Ы').catch(() => {});
  let n = 0; await Promise.all(BRAWLER_IDS.map((i) => brawlerGeometry(i, CELL.battle).then(() => bar(++n / 8))));
  await portraits(renderer, (id, url) => { faces[id] = url; const im = roster.querySelector<HTMLImageElement>(`[data-id=${id}] img`)!; im.src = url; im.style.visibility = ''; });
  void refresh(); $('menu').hidden = false; $('loading').classList.add('out'); setTimeout(() => { if ($('loading').classList.contains('out')) $('loading').hidden = true; }, 380);
  requestAnimationFrame(loop); (window as unknown as { ready: number }).ready = 1;
}
if (import.meta.env.DEV) Object.assign(window, { dbg: { get battle() { return battle; }, save, renderer, startBattle, refresh } });
void boot();
