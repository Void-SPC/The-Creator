import { BRAWLERS, BRAWLER_IDS, MAX_LEVEL, levelMul, type BrawlerId } from '../sim/brawlers.ts';
import { MAPS, MAP_H, MAP_W, expandMap } from '../sim/maps.ts';
import type { Mode } from '../sim/world.ts';
import type { SoundName } from '../audio.ts';
import type { Pictures, Stage } from '../render/stage.ts';
import { LANGS, LANG_NAMES, bio, lang, mapName, modeName, modeText, num, rarityName, setLang, skinName, span, t, type Key, type Lang } from '../text.ts';
import { MODES, PASS, PLUS_COST, RESOURCES, ROAD, SKIN_GEMS, TIER_XP, buy, canUpgrade, claimPass, claimRoad, coinCost, dayLeft, give, mapFor, mapLeft, now, offers, passReady, pointCost, roadReady, seasonLeft, seasonNo, storeSave, tick, tier, total, upgrade, type Gain, type Offer, type Quality, type Quest, type Result, type Reward, type Save } from '../meta.ts';
import { icon, type Icon } from './icons.ts';

export interface Host { save: Save; stage: Stage; pics: Pictures; play(training: boolean): void; say(n: SoundName, g?: number): void; volume(): void; quality(): void }
type Name = 'home' | 'fighters' | 'fighter' | 'outfits' | 'shop' | 'modes' | 'road' | 'pass' | 'quests' | 'log' | 'inbox' | 'news' | 'help' | 'profile' | 'settings' | 'langs' | 'end';

const RARE = { start: '#4f9fc4', rare: '#2fae58', epic: '#a83ae0', legend: '#f0951c' } as const, RANK = { start: 0, rare: 1, epic: 2, legend: 3 };
export const MODE_COLOR: Record<Mode, string> = { gold: 'linear-gradient(#ffb52e,#e06a1c)', knock: 'linear-gradient(#5a7af0,#3a2fae)', heist: 'linear-gradient(#e85ac0,#8a2a9e)', last: 'linear-gradient(#3fc78a,#177a6a)' };
const NEWS = 2;
const QICON: Record<Quest['kind'], Icon> = { win: 'star', play: 'log', kill: 'target', dmg: 'attack', gold: 'gold', super: 'star' };
const QTEXT: Record<Quest['kind'], Key> = { win: 'qWin', play: 'qPlay', kill: 'qKill', dmg: 'qDmg', gold: 'qGold', super: 'qSuper' };
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);
const signed = (n: number) => (n > 0 ? '+' : '') + num(n);

/**
 * All menu screens. Each one is a function from the save to HTML; buttons say what they do
 * in `data-go` (open a screen) or `data-do` (run an action), and one listener handles them all.
 */
export class Screens {
  private readonly stack: Name[] = ['home'];
  private readonly ui = document.getElementById('ui')!;
  private readonly pop = document.getElementById('pop')!;
  private readonly ready = new Map<string, string>();
  private tab = 'deals'; private sort = 0; private toastT = 0;
  private who: BrawlerId; private look = 0; private onStage = '';
  private last: { r: Result; g: Gain } | null = null;
  private yes: (() => void) | null = null;
  private readonly h: Host; private readonly s: Save;

  constructor(h: Host) {
    this.h = h; this.s = h.save; this.who = h.save.hero;
    for (const root of [this.ui, this.pop]) root.addEventListener('click', (e) => this.click(e));
    addEventListener('keydown', (e) => { if (e.code === 'Escape' && !this.ui.hidden) { if (this.pop.innerHTML) this.shut(); else this.back(); } });
  }
  get at(): Name { return this.stack[this.stack.length - 1]; }
  /** Only these screens let the 3D stage show through. */
  get live() { return !this.ui.hidden && ['home', 'fighter', 'outfits', 'end'].includes(this.at); }

  // -------------------------------------------------------------- plumbing
  private click(e: Event) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('[data-go],[data-do]'); if (!el) { if ((e.target as HTMLElement).classList.contains('veil') && !this.yes) this.shut(); return; }
    this.h.say('click'); const { go, do: act } = el.dataset;
    if (go) { const [n, a] = go.split(':'); this.shut(); this.go(n as Name, a); } else { const [n, ...a] = act!.split(':'); (this.acts[n] ?? (() => {}))(...a); }
  }
  go(n: Name, arg?: string) {
    if (n === 'fighter') { this.who = (arg as BrawlerId) || this.who; this.look = this.s.heroes[this.who].skin; }
    if (n === 'shop') this.tab = arg || 'deals'; if (n === 'news') this.s.news = NEWS;
    if (n === 'home') this.stack.length = 0; if (this.at !== n) this.stack.push(n); this.draw(true);
  }
  back() { if (this.at === 'end') { this.go('home'); return; } if (this.stack.length > 1) { this.stack.pop(); if (this.at === 'fighter') this.look = this.s.heroes[this.who].skin; this.draw(true); } }
  hide() { this.ui.hidden = true; this.shut(); this.ui.innerHTML = ''; this.onStage = ''; }
  private shut() { this.pop.innerHTML = ''; this.yes = null; }
  toast(s: string) { const el = document.getElementById('toast')!; el.textContent = s; el.classList.add('on'); clearTimeout(this.toastT); this.toastT = window.setTimeout(() => el.classList.remove('on'), 1300); }
  private keep() { storeSave(this.s); }

  draw(fresh = false) {
    this.ui.hidden = false; tick(this.s); this.keep(); const old = this.ui.querySelector('.body,.lane'), pos: [number, number] = old && !fresh ? [old.scrollLeft, old.scrollTop] : [0, 0];
    this.ui.innerHTML = this[this.at](); this.paint(this.ui); if (!fresh) (this.ui.firstElementChild as HTMLElement).style.animation = 'none';
    const box = this.ui.querySelector('.body,.lane'); if (box && !fresh) { box.scrollLeft = pos[0]; box.scrollTop = pos[1]; } else if (box) box.querySelector('[data-here]')?.scrollIntoView({ inline: 'center', block: 'nearest' });
    this.scene();
  }
  /** Fill in pictures and little maps once the HTML is in place. */
  paint(root: HTMLElement) {
    root.querySelectorAll<HTMLImageElement>('img[data-pic]').forEach((im) => { const k = im.dataset.pic!, u = this.ready.get(k); if (u) { im.src = u; return; } im.style.visibility = 'hidden'; const [id, sk, b] = k.split(':'); void this.h.pics.get(id as BrawlerId, +sk, !!b).then((url) => { this.ready.set(k, url); im.src = url; im.style.visibility = ''; }); });
    // Long words in other languages shrink instead of breaking or spilling out.
    root.querySelectorAll<HTMLElement>('.tile span,.btn,.passb b,.prize .nm,.card .nm,header h2,.info h1').forEach((el) => { let k = 1; const px = parseFloat(getComputedStyle(el).fontSize); while (k > 0.55 && (el.scrollWidth > el.clientWidth + 1 || (el.matches('.prize .nm') && el.offsetWidth > (el.parentElement!.clientWidth || 999)))) { k -= 0.06; el.style.fontSize = px * k + 'px'; } });
    root.querySelectorAll<HTMLCanvasElement>('canvas[data-map]').forEach((c) => mini(c, +c.dataset.map!));
  }
  private scene() {
    const s = this.s, n = this.at; let key = ''; this.h.stage.lift = n === 'outfits' ? 0.42 : 0;
    if (n === 'home') { key = 'h' + s.hero + s.heroes[s.hero].skin; if (key !== this.onStage) void this.h.stage.show([{ id: s.hero, skin: s.heroes[s.hero].skin }], 'home'); }
    else if (n === 'fighter' || n === 'outfits') { key = 'f' + this.who + this.look; if (key !== this.onStage) void this.h.stage.show([{ id: this.who, skin: this.look }], 'plain'); }
    else if (n === 'end') { key = 'end' + s.games; if (key !== this.onStage) { const { r } = this.last!, mine = r.seats.filter((q) => q.t === 0); void this.h.stage.show(mine.map((q) => ({ id: q.b, skin: q.s })), 'end', r.res > 0 ? 'win' : r.res < 0 ? 'lose' : 'idle').then(() => this.tags()); } }
    else return;
    this.onStage = key;
  }
  tags() { if (this.at === 'end') this.ui.querySelectorAll<HTMLElement>('.who').forEach((el, i) => { const [x, y] = this.h.stage.head(i); el.style.left = x + 'px'; el.style.top = y + 'px'; }); }
  /** A tap on the 3D fighter. */
  poke() { if (this.at === 'home') { this.h.say('click'); this.go('fighter', this.s.hero); } else this.h.stage.poke(); }

  private readonly acts: Record<string, (...a: string[]) => void> = {
    back: () => this.back(), close: () => this.shut(), soon: () => { this.shut(); this.toast(t('soon')); },
    play: () => { if (!this.s.games && !this.s.taught) { this.s.taught = true; this.keep(); this.dialog(this.howto() + `<button class="btn yellow t" data-do="fight">${t('play')}</button>`); } else this.h.play(false); },
    fight: () => this.h.play(false), tryout: () => { this.trial(); },
    menu: () => this.side(),
    mode: (m) => { this.s.mode = m as Mode; this.go('home'); },
    select: () => { this.s.hero = this.who; this.h.say('charged'); this.go('home'); },
    upgrade: () => { const h = this.s.heroes[this.who]; if (!canUpgrade(this.s, this.who)) { this.toast(t('nomoney')); return; } upgrade(this.s, this.who); this.h.say('super'); this.h.stage.greet(); this.draw(); if (h.level >= MAX_LEVEL) this.toast(t('max')); },
    story: () => this.dialog(`<h2 class="t">${bio(this.who, 'name')}</h2><p class="dim">${bio(this.who, 'role')}</p><p>${bio(this.who, 'story')}</p>${this.ok()}`),
    stats: () => this.stats(), sort: () => { this.sort = (this.sort + 1) % 4; this.draw(true); },
    look: (n) => { this.look = +n; this.draw(); },
    wear: () => { this.s.heroes[this.who].skin = this.look; this.h.stage.greet(); this.h.say('charged'); this.draw(); },
    skin: () => this.pay({ id: 'skin', cost: { gems: SKIN_GEMS[this.look] }, r: { skin: [this.who, this.look] } }, () => { this.s.heroes[this.who].skin = this.look; }),
    unlock: () => this.pay({ id: 'hero', cost: { gems: BRAWLERS[this.who].gems }, r: { fighter: this.who } }),
    tab: (n) => { this.tab = n; this.draw(true); },
    buy: (id) => { const o = this.catalog().find((q) => q.id === id); if (o) this.pay(o); },
    yes: () => { const f = this.yes; this.shut(); f?.(); },
    road: (i) => { const r = claimRoad(this.s, +i); if (r) this.won(r); else this.toast(num(ROAD[+i].at)); },
    pass: (i, p) => { const plus = p === '1'; if (plus && !this.s.plus && +i < tier(this.s)) { this.acts.plus(); return; } const r = claimPass(this.s, +i, plus); if (r) this.won(r); },
    plus: () => { if (!this.s.plus) this.ask(`<h2 class="t">${t('plus')}</h2><p>${t('plusText')}</p>`, { gems: PLUS_COST }, () => { if (this.s.gems < PLUS_COST) { this.toast(t('nomoney')); return; } this.s.gems -= PLUS_COST; this.s.plus = true; this.h.say('win'); this.draw(); }); },
    mail: (i) => { const m = this.s.mail[+i]; if (m && !m.got) { m.got = true; give(this.s, m.gift); this.won(m.gift); } },
    lang: (l) => { this.s.lang = l as Lang; setLang(l as Lang); this.back(); },
    vibro: () => { this.s.vibro = !this.s.vibro; if (this.s.vibro) navigator.vibrate?.(40); this.draw(); },
    gfx: (q) => { this.s.quality = q as Quality; this.h.quality(); this.draw(); },
    about: () => this.dialog(`<h2 class="t">${t('title')}</h2><p>${t('aboutText')}</p><p>${t('noreal')}</p>${this.ok()}`),
  };
  /** Try a fighter on the training ground without changing the chosen one. */
  private trial() { const s = this.s, was = s.hero, sk = s.heroes[this.who].skin; s.hero = this.who; s.heroes[this.who].skin = this.look; this.h.play(true); s.hero = was; s.heroes[this.who].skin = sk; }

  // -------------------------------------------------------------- pieces
  private img(id: BrawlerId, skin: number, body = false, cls = '') { return `<img alt="" class="${cls}" data-pic="${id}:${skin}${body ? ':b' : ''}">`; }
  private header(title: string, purse = '') { return `<header><button class="btn sq flip" data-do="back" aria-label="←">${icon('back')}</button><h2 class="t">${title}</h2>${purse && `<div class="purse">${[...purse].map((c) => this.pill(c)).join('')}</div>`}<button class="btn sq" data-go="home" aria-label="${t('home')}">${icon('home')}</button></header>`; }
  private pill(c: string) { const [i, n, k] = ({ i: ['ingot', total(this.s), 'ingots'], c: ['coin', this.s.coins, 'coins'], g: ['gem', this.s.gems, 'gems'], p: ['power', this.s.points, 'points'] } as Record<string, [Icon, number, Key]>)[c]; return `<span class="pill" title="${t(k)}">${icon(i)}${num(n)}</span>`; }
  private bar(k: number, cls = '') { return `<div class="bar ${cls}"><em style="--w:${Math.round(Math.max(0, Math.min(1, k)) * 100)}%"></em></div>`; }
  private ok() { return `<button class="btn yellow t" data-do="close">OK</button>`; }
  private dot(n: number) { return n ? `<i class="dot" style="font-style:normal">${n > 9 ? '9+' : n}</i>` : ''; }
  private price(c: Offer['cost'], was?: number) { return c.gems ? `<span class="price">${icon('gem')}${was ? `<s>${was}</s> ` : ''}${num(c.gems)}</span>` : c.coins ? `<span class="price">${icon('coin')}${num(c.coins)}</span>` : t('free'); }
  private reward(r: Reward, big = false) {
    const out: string[] = [], add = (i: Icon, n?: number) => { if (n) out.push(`<div>${icon(i)}<span class="t">${num(n)}</span></div>`); };
    add('coin', r.coins); add('gem', r.gems); add('power', r.points); add('xp', r.xp);
    if (r.fighter) out.push(`<div>${this.img(r.fighter, 0, true)}<span class="t nm">${bio(r.fighter, 'name')}</span></div>`);
    if (r.skin) out.push(`<div>${this.img(r.skin[0], r.skin[1], true)}<span class="t nm">${skinName(...r.skin)}</span></div>`);
    return big ? `<div class="gain">${out.join('')}</div>` : out.join('');
  }
  private dialog(html: string) { this.pop.innerHTML = `<div class="veil"><div class="dlg box">${html}</div></div>`; this.paint(this.pop); }
  private won(r: Reward) { this.h.say('win', 0.6); this.draw(); this.dialog(`${r.fighter ? `<h2 class="t">${t('newfighter')}</h2>` : ''}${this.reward(r, true)}${this.ok()}`); }
  private ask(html: string, cost: Offer['cost'], f: () => void) { this.dialog(`${html}<div class="row"><button class="btn red" data-do="close" aria-label="×">${icon('close')}</button><button class="btn green t" data-do="yes">${this.price(cost)}</button></div>`); this.yes = f; }
  private pay(o: Offer, then?: () => void) {
    const go = () => { if (!buy(this.s, o)) { this.toast(t('nomoney')); return; } then?.(); this.won(o.r); };
    if (o.cost.gems || o.cost.coins) this.ask(this.reward(o.r, true), o.cost, go); else go();
  }
  private side() {
    const row = (i: Icon, k: Key, go: string, n = 0) => `<button class="btn t" ${go}>${icon(i)}<span>${t(k)}</span>${this.dot(n)}</button>`;
    this.pop.innerHTML = `<div class="veil"><nav class="side"><button class="btn sq red" style="align-self:flex-end;justify-content:center" data-do="close" aria-label="×">${icon('close')}</button>${row('settings', 'settings', 'data-go="settings"')}${row('log', 'log', 'data-go="log"')}${row('inbox', 'inbox', 'data-go="inbox"', this.mails())}${row('leaders', 'leaders', 'data-do="soon"')}${row('club', 'club', 'data-do="soon"')}${row('help', 'help', 'data-go="help"')}${row('globe', 'language', 'data-go="langs"')}</nav></div>`;
  }
  private mails() { return this.s.mail.filter((m) => !m.got).length; }
  private howto() { return `<h2 class="t">${t('help')}</h2><p>${t('howMove')}</p><p>${t('howKeys')}</p><p>${t('howBush')}</p>`; }

  // -------------------------------------------------------------- screens
  home() {
    const s = this.s, h = s.heroes[s.hero], up = BRAWLER_IDS.filter((i) => canUpgrade(s, i)).length, next = ROAD.find((n) => n.at > s.top), prev = [...ROAD].reverse().find((n) => n.at <= s.top)?.at ?? 0;
    const tile = (i: Icon, k: Key, go: string, n = 0, cls = '') => `<button class="tile ${cls}" ${go}>${icon(i)}<span class="t">${t(k)}</span>${this.dot(n)}</button>`;
    const gift = !s.bought.includes('day-gift'), k = tier(s);
    return `<div class="scr home"><div class="top"><button class="me" data-go="profile">${this.img(s.hero, h.skin)}<span><b>${esc(s.name || t('you'))}</b><small class="dim">${t('profile')}</small></span></button>
      <button class="roadb" data-go="road" title="${t('road')}">${icon('ingot')}<div><b class="t">${num(total(s))}</b>${this.bar(next ? (s.top - prev) / (next.at - prev) : 1)}</div>${this.dot(roadReady(s))}</button>
      <div class="purse">${this.pill('p')}${this.pill('c')}${this.pill('g')}</div><button class="btn sq" data-do="menu" aria-label="${t('settings')}">${icon('menu')}${this.dot(this.mails())}</button></div>
      <div class="col">${tile('shop', 'shop', 'data-go="shop"', +gift, 'hot')}${tile('fighters', 'fighters', 'data-go="fighters"', up, 'aqua')}${tile('news', 'news', 'data-go="news"', NEWS - Math.min(NEWS, s.news))}</div>
      <button class="plate" data-go="fighter:${s.hero}"><span class="lv t">${h.level}</span><span class="t">${bio(s.hero, 'name')}</span><span class="price t">${icon('ingot')}${h.ingots}</span></button>
      <div class="col r">${tile('friends', 'friends', 'data-do="soon"')}${tile('club', 'club', 'data-do="soon"')}${tile('leaders', 'leaders', 'data-do="soon"')}</div>
      <div class="foot"><button class="passb" data-go="pass"><b class="t">${t('pass')}</b><div>${icon('xp')}${this.bar(k >= PASS.length ? 1 : (s.xp % TIER_XP) / TIER_XP)}<span class="t">${k}</span></div>${this.dot(passReady(s))}</button>
        <button class="tile small" style="height:calc(128*var(--u));width:calc(150*var(--u))" data-go="quests" title="${t('quests')}">${icon('quests')}<span class="t" style="font-size:calc(21*var(--u));flex:none">${t('quests')}</span></button>
        <button class="modeb" style="--mc:${MODE_COLOR[s.mode]}" data-go="modes">${icon(s.mode)}<span><b class="t">${modeName(s.mode)}</b><small>${mapName(MAPS[mapFor(s.mode)].id)}</small></span></button><button class="btn yellow playb t" data-do="play">${t('play')}</button></div></div>`;
  }
  fighters() {
    const s = this.s, H = s.heroes, by: ((a: BrawlerId, b: BrawlerId) => number)[] = [(a, b) => RANK[BRAWLERS[b].rarity] - RANK[BRAWLERS[a].rarity], (a, b) => H[b].ingots - H[a].ingots, (a, b) => H[b].level - H[a].level, (a, b) => bio(a, 'name').localeCompare(bio(b, 'name'), lang())];
    const list = [...BRAWLER_IDS].sort(by[this.sort]).sort((a, b) => +H[b].own - +H[a].own), own = list.filter((i) => H[i].own).length;
    return `<div class="scr full">${this.header(`${t('fighters')} ${own}/${BRAWLER_IDS.length}`, 'pc').replace('<div class="purse">', `<button class="btn" style="font-size:calc(28*var(--u))" data-do="sort">${t((['byRare', 'byIngots', 'byPower', 'byName'] as Key[])[this.sort])}</button><div class="purse">`)}<div class="body"><div class="grid">${list.map((i) => {
      const h = H[i], o = h.own; return `<button class="card ${o ? '' : 'off'} ${s.hero === i ? 'sel' : ''}" style="--rc:${RARE[BRAWLERS[i].rarity]}" data-go="fighter:${i}"><div class="up t">${o ? `<span class="price">${icon('ingot')}${h.ingots}</span><span class="lv">${h.level}</span>` : `${icon('lock')}<span class="price">${icon('gem')}${BRAWLERS[i].gems}</span>`}</div>${this.img(i, h.skin, true)}<div class="nm t">${bio(i, 'name')}</div>${o && canUpgrade(s, i) ? `<i class="dot" style="top:calc(80*var(--u));inset-inline-end:calc(10*var(--u));background:#3fd06a;font-style:normal">↑</i>` : ''}</button>`; }).join('')}</div></div></div>`;
  }
  private damage(i: BrawlerId) { const a = BRAWLERS[i].attack, m = levelMul(this.s.heroes[i].level); return `${num(Math.round(a.dmg * m))}${'shots' in a ? ` × ${a.shots}` : ''}`; }
  fighter() {
    const s = this.s, i = this.who, b = BRAWLERS[i], h = s.heroes[i], m = levelMul(h.level), max = h.level >= MAX_LEVEL;
    const stat = (ic: Icon, a: string, v: string) => `<button class="stat" data-do="stats">${icon(ic)}<span><small>${a}</small><b>${v}</b></span></button>`;
    return `<div class="scr fight">${this.header('', 'pc')}<div class="info"><h1 class="t">${bio(i, 'name')}</h1><p class="t" style="font-size:calc(30*var(--u))">${bio(i, 'role')}</p><span class="tag t" style="--rc:${RARE[b.rarity]}">${rarityName(b.rarity)}</span><div class="row"><span class="pill" style="margin-inline-start:calc(16*var(--u))" title="${t('ingots')}">${icon('ingot')}${h.ingots}</span><button class="btn sq" data-do="story" aria-label="${t('story')}">${icon('book')}</button></div></div>
      <div class="stats"><div class="stat"><span class="t" style="font-size:calc(38*var(--u))">${t('power')} ${h.level}</span>${icon('power')}</div>${stat('heart', t('health'), num(Math.round(b.hp * m)))}${stat('attack', bio(i, 'atk'), this.damage(i))}${stat('star', bio(i, 'sup'), t('super'))}
      ${h.own ? `<button class="btn ${canUpgrade(s, i) ? 'green' : ''} t" data-do="upgrade" ${max ? 'disabled' : ''}>${max ? t('max') : `<span style="font-size:calc(30*var(--u))">${t('upgrade')}</span><span class="price">${icon('power')}${pointCost(h.level)}</span><span class="price">${icon('coin')}${coinCost(h.level)}</span>`}</button>` : ''}</div>
      <div class="acts"><div><button class="btn t" data-go="outfits">${icon('hanger')}${t('skins')}</button><button class="btn blue t" data-do="tryout">${icon('target')}${t('tryout')}</button></div>${h.own ? `<button class="btn yellow t" style="font-size:calc(46*var(--u));min-width:calc(340*var(--u));min-height:calc(110*var(--u))" data-do="select">${s.hero === i ? t('chosen') : t('select')}</button>` : `<div><button class="btn t" data-go="road">${icon('ingot')}${num(ROAD.find((n) => n.r.fighter === i)?.at ?? 0)}</button><button class="btn green t" data-do="unlock">${this.price({ gems: b.gems })}</button></div>`}</div></div>`;
  }
  private stats() {
    const i = this.who, b = BRAWLERS[i], m = levelMul(this.s.heroes[i].level), u = b.super, v = b.speed, R = b.attack.range;
    const row = (ic: Icon, k: Key, x: string) => `<div class="q" style="text-align:start;font-weight:800">${icon(ic)}<div>${t(k)}</div><span class="r">${x}</span></div>`, dmg = 'dmg' in u ? num(Math.round(u.dmg * m)) : 'heal' in u ? '+' + num(Math.round(u.heal * m)) : '';
    this.dialog(`<h2 class="t">${bio(i, 'name')}</h2><div class="cols" style="width:100%"><div class="list">${row('heart', 'health', num(Math.round(b.hp * m)))}${row('boot', 'speed', t(v < 2.7 ? 'vslow' : v < 2.95 ? 'slow' : v < 3.15 ? 'normal' : v < 3.5 ? 'fast' : 'vfast'))}${row('range', 'range', t(R < 6 ? 'short' : R < 8 ? 'normal' : 'long'))}${row('attack', 'damage', this.damage(i))}</div><div class="list" style="text-align:start"><p class="t">${bio(i, 'atk')}</p><p>${bio(i, 'atkT')}</p><p class="t">${bio(i, 'sup')}${dmg ? ` · ${dmg}` : ''}</p><p>${bio(i, 'supT')}</p></div></div>${this.ok()}`);
  }
  outfits() {
    const i = this.who, h = this.s.heroes[i], has = h.skins.includes(this.look);
    return `<div class="scr fight">${this.header(t('skins'), 'g')}<div class="acts"><div class="skins">${[0, 1, 2].map((n) => `<button class="card skin ${n === this.look ? 'sel' : ''}" style="--rc:${['#4f9fc4', '#a83ae0', '#f0951c'][n]}" data-do="look:${n}"><div class="up">${h.skins.includes(n) ? (h.skin === n ? icon('check') : '') : icon('lock')}</div>${this.img(i, n)}<div class="nm t">${skinName(i, n)}</div></button>`).join('')}</div><button class="btn ${has ? 'yellow' : 'green'} t" style="min-width:calc(300*var(--u));min-height:calc(110*var(--u))" ${has && h.skin === this.look ? 'disabled' : ''} data-do="${has ? 'wear' : 'skin'}">${has ? t(h.skin === this.look ? 'worn' : 'wear') : this.price({ gems: SKIN_GEMS[this.look] })}</button></div></div>`;
  }
  private catalog(): Offer[] {
    const H = this.s.heroes;
    if (this.tab === 'deals') return offers().filter((o) => !o.r.skin || !H[o.r.skin[0]].skins.includes(o.r.skin[1]) || this.s.bought.includes(o.id)); if (this.tab === 'res') return RESOURCES;
    if (this.tab === 'heroes') return BRAWLER_IDS.filter((i) => !H[i].own).map((i) => ({ id: 'h-' + i, cost: { gems: BRAWLERS[i].gems }, r: { fighter: i } }));
    return BRAWLER_IDS.flatMap((i) => [1, 2].filter((n) => !H[i].skins.includes(n)).map((n) => ({ id: `s-${i}-${n}`, cost: { gems: SKIN_GEMS[n] }, r: { skin: [i, n] } }) as Offer));
  }
  shop() {
    const list = this.catalog(), tabs: [string, Key][] = [['deals', 'deals'], ['heroes', 'fighters'], ['skins', 'skins'], ['res', 'resources']];
    return `<div class="scr full">${this.header(t('shop'), 'cg')}<div class="tabs"><nav>${tabs.map(([id, k]) => `<button class="btn t ${this.tab === id ? 'on' : ''}" data-do="tab:${id}">${t(k)}</button>`).join('')}</nav><div class="body">${this.tab === 'deals' ? `<p class="t" style="margin-bottom:calc(14*var(--u))">${t('resets', { t: span(dayLeft()) })}</p>` : ''}<div class="offers">${list.map((o) => {
      const got = this.s.bought.includes(o.id), n = o.r.fighter ? bio(o.r.fighter, 'name') : o.r.skin ? skinName(...o.r.skin) : o.id === 'day-gift' ? t('gift') : t(o.r.points ? 'points' : 'coins');
      const pic = o.r.fighter ? this.img(o.r.fighter, 0, true) : o.r.skin ? this.img(o.r.skin[0], o.r.skin[1], true) : `<span>${o.id === 'day-gift' ? icon('gift') : icon(o.r.points ? 'power' : 'coin')}</span><span class="t">${o.id === 'day-gift' ? '' : num(o.r.points ?? o.r.coins ?? 0)}</span>`;
      return `<div class="offer"><div class="pic">${pic}</div><div class="nm t">${n}</div><button class="btn ${got ? '' : 'green'} t" ${got ? 'disabled' : ''} data-do="buy:${o.id}">${got ? t('owned') : this.price(o.cost, o.was)}</button></div>`; }).join('') || `<p>${t('owned')}</p>`}</div><p class="dim">${t('noreal')}</p></div></div></div>`;
  }
  modes() {
    return `<div class="scr full">${this.header(t('modes'))}<div class="body"><div class="modes">${MODES.map((m) => { const n = mapFor(m); return `<button class="mode ${this.s.mode === m ? 'sel' : ''}" style="--mc:${MODE_COLOR[m]}" data-do="mode:${m}">${icon(m)}<h3 class="t">${modeName(m)}</h3><p>${modeText(m)}</p><canvas data-map="${n}" width="${MAP_W * 10}" height="${MAP_H * 10}"></canvas><b class="t">${mapName(MAPS[n].id)}</b><small>${t('newmap', { t: span(mapLeft()) })}</small></button>`; }).join('')}</div></div></div>`;
  }
  private prize(r: Reward, st: '' | 'ready' | 'done' | 'shut', act: string, cls = '') { const f = r.fighter ? this.img(r.fighter, 0) : r.skin ? this.img(...r.skin) : '', num1 = r.coins ?? r.gems ?? r.points ?? r.xp ?? 0; return `<button class="prize ${st} ${cls}" data-do="${act}">${f || icon(r.coins ? 'coin' : r.gems ? 'gem' : r.points ? 'power' : 'xp')}<span class="t ${f ? 'nm' : ''}">${r.fighter ? bio(r.fighter, 'name') : r.skin ? skinName(...r.skin) : num(num1)}</span>${st === 'done' ? icon('check', 'mk') : st === 'shut' ? icon('lock', 'mk') : ''}</button>`; }
  road() {
    const s = this.s, here = Math.max(0, ROAD.findIndex((n, i) => n.at > s.top || !s.road.includes(i)));
    return `<div class="scr full">${this.header(t('road'), 'i')}<div class="lane">${ROAD.map((n, i) => { const ok = s.top >= n.at, got = s.road.includes(i); return `<div class="node ${ok ? 'got' : ''}" ${i === here ? 'data-here' : ''}>${this.prize(n.r, got ? 'done' : ok ? 'ready' : '', `road:${i}`)}<span class="at t">${icon('ingot')}${num(n.at)}</span></div>`; }).join('')}</div></div>`;
  }
  pass() {
    const s = this.s, k = tier(s);
    return `<div class="scr full" style="background-color:#7a2a9e;background-blend-mode:hard-light">${this.header(t('pass'), 'g')}<div style="display:flex;align-items:center;gap:calc(20*var(--u))">${icon('xp')}<div style="flex:1">${this.bar(k >= PASS.length ? 1 : (s.xp % TIER_XP) / TIER_XP)}</div><span class="t">${k >= PASS.length ? t('max') : `${num(s.xp % TIER_XP)} / ${TIER_XP}`}</span><span class="dim">${seasonNo() % 100} · ${t('ends', { t: span(seasonLeft()) })}</span><button class="btn ${s.plus ? '' : 'yellow'} t" style="font-size:calc(30*var(--u))" ${s.plus ? 'disabled' : ''} data-do="plus">${t('plus')} ${s.plus ? icon('check') : this.price({ gems: PLUS_COST })}</button></div>
      <div class="lane">${PASS.map((p, i) => { const ok = i < k; return `<div class="pnode ${ok ? 'got' : ''}" ${i === Math.min(k, PASS.length - 1) ? 'data-here' : ''}>${this.prize(p.plus, s.passPlus.includes(i) ? 'done' : ok && s.plus ? 'ready' : s.plus ? '' : 'shut', `pass:${i}:1`, 'p')}<span class="at t">${i + 1}</span>${this.prize(p.free, s.passFree.includes(i) ? 'done' : ok ? 'ready' : '', `pass:${i}:0`)}</div>`; }).join('')}</div></div>`;
  }
  quests() {
    const col = (k: Key, left: number, q: Quest[]) => `<div class="list"><h3 class="t">${t(k)} <small class="dim" style="-webkit-text-stroke:0">${t('resets', { t: span(left) })}</small></h3>${q.map((x) => `<div class="q ${x.done ? 'done' : ''}">${icon(QICON[x.kind])}<div><b>${t(QTEXT[x.kind], { n: num(x.need) })}</b>${this.bar(x.have / x.need, 'green')}<small>${num(Math.round(x.have))} / ${num(x.need)}</small></div><span class="r t">${x.done ? icon('check') : `${x.xp}${icon('xp')}`}</span></div>`).join('')}</div>`;
    return `<div class="scr full">${this.header(t('quests'))}<div class="body"><div class="cols">${col('daily', dayLeft(), this.s.daily)}${col('season', seasonLeft(), this.s.weekly)}</div></div></div>`;
  }
  log() {
    return `<div class="scr full">${this.header(t('log'), 'i')}<div class="body"><div class="list">${this.s.log.map((r) => `<div class="log" style="--c:${r.res > 0 ? '#2f8fe8' : r.res < 0 ? '#c4323a' : '#7a6a9a'}">${icon(r.mode)}<div><b class="t">${r.place ? t('place', { n: r.place }) : t(r.res > 0 ? 'victory' : r.res < 0 ? 'defeat' : 'draw')}</b><br><small>${modeName(r.mode)} · ${mapName(r.map)}<br>${t('ago', { t: span(now() - r.at) })}</small></div><span class="price t" style="font-size:calc(40*var(--u))">${icon('ingot')}<bdi>${signed(r.delta)}</bdi></span><div class="who">${r.seats.map((q) => `${r.mode !== 'last' && q.t === 1 && r.seats.find((z) => z.t === 1) === q ? `<b class="t">${t('versus')}</b>` : ''}<span title="${esc(q.n)}">${this.img(q.b, q.s, false, `${q.t ? 'f' : ''} ${q.star ? 'st' : ''}`)}</span>`).join('')}</div></div>`).join('') || `<p>${t('empty')}</p>`}</div></div></div>`;
  }
  inbox() { return `<div class="scr full">${this.header(t('inbox'), 'cg')}<div class="body"><div class="list">${this.s.mail.map((m, i) => `<div class="q ${m.got ? 'done' : ''}">${icon('inbox')}<div>${t(m.key)}</div>${m.gift.coins ? `<span class="r t">${m.gift.coins}${icon('coin')}</span>` : ''}${m.gift.gems ? `<span class="r t">${m.gift.gems}${icon('gem')}</span>` : ''}${m.got ? icon('check') : `<button class="btn yellow t" data-do="mail:${i}">${t('claim')}</button>`}</div>`).join('')}</div></div></div>`; }
  news() { return `<div class="scr full">${this.header(t('news'))}<div class="body"><div class="list">${([['last', 'n1', 'n1t'], ['heist', 'n2', 'n2t'], ['heart', 'n3', 'n3t']] as [Icon, Key, Key][]).map(([i, a, b]) => `<div class="q">${icon(i)}<div><b class="t" style="font-size:calc(38*var(--u))">${t(a)}</b><p style="font-weight:600">${t(b)}</p></div></div>`).join('')}</div></div></div>`; }
  help() { return `<div class="scr full">${this.header(t('help'))}<div class="body"><div class="list">${([['fighters', 'howMove'], ['settings', 'howKeys'], ['target', 'howBush']] as [Icon, Key][]).map(([i, k]) => `<div class="q">${icon(i)}<div><p>${t(k)}</p></div></div>`).join('')}${MODES.map((m) => `<div class="q">${icon(m)}<div><b class="t">${modeName(m)}</b><p>${modeText(m)}</p></div></div>`).join('')}</div></div></div>`; }
  profile() {
    const s = this.s, best = [...BRAWLER_IDS].sort((a, b) => s.heroes[b].best - s.heroes[a].best)[0], fact = (i: Icon, v: string, k: Key) => `<div class="box">${icon(i)}<b class="t">${v}</b><small>${t(k)}</small></div>`;
    setTimeout(() => { const f = this.ui.querySelector<HTMLInputElement>('#name'); if (f) f.oninput = () => { s.name = f.value.trim().slice(0, 14); this.keep(); }; });
    return `<div class="scr full">${this.header(t('profile'))}<div class="body"><div class="prof"><div class="card" style="--rc:${RARE[BRAWLERS[best].rarity]}">${this.img(best, s.heroes[best].skin, true)}<div class="nm t">${bio(best, 'name')}</div></div><div class="facts"><label class="box wide"><small>${t('name')}</small><input id="name" type="text" maxlength="14" value="${esc(s.name)}" placeholder="${t('you')}"></label>${fact('ingot', num(total(s)), 'ingots')}${fact('star', num(s.wins), 'victory')}${fact('log', num(s.games), 'log')}${fact('fighters', `${BRAWLER_IDS.filter((i) => s.heroes[i].own).length}/${BRAWLER_IDS.length}`, 'fighters')}${fact('hanger', String(BRAWLER_IDS.reduce((n, i) => n + s.heroes[i].skins.length - 1, 0)), 'skins')}${fact('xp', String(tier(s)), 'pass')}</div></div></div></div>`;
  }
  settings() {
    const s = this.s, seg = (list: [string, string, boolean][]) => `<div class="seg">${list.map(([a, n, on]) => `<button class="btn t ${on ? 'on' : ''}" data-do="${a}">${n}</button>`).join('')}</div>`;
    setTimeout(() => { for (const k of ['sfx', 'music'] as const) { const f = this.ui.querySelector<HTMLInputElement>('#v-' + k); if (f) { f.oninput = () => { s[k] = +f.value; this.h.volume(); this.keep(); }; f.onchange = () => { if (k === 'sfx') this.h.say('pickup'); }; } } });
    return `<div class="scr full">${this.header(t('settings'))}<div class="body"><div class="set"><label class="box">${t('sfx')}<input id="v-sfx" type="range" min="0" max="1" step=".05" value="${s.sfx}"></label><label class="box">${t('music')}<input id="v-music" type="range" min="0" max="1" step=".05" value="${s.music}"></label><div class="box">${t('graphics')}${seg((['low', 'mid', 'high'] as Quality[]).map((q, i) => [`gfx:${q}`, t((['gLow', 'gMid', 'gHigh'] as Key[])[i]), s.quality === q]))}</div><div class="box">${t('vibro')}${seg([['vibro', t(s.vibro ? 'on' : 'off'), s.vibro]])}</div><button class="btn t" data-go="langs">${icon('globe')}${t('language')}: ${LANG_NAMES[lang()]}</button><button class="btn t" data-do="about">${icon('help')}${t('about')}</button></div></div></div>`;
  }
  langs() { return `<div class="scr full">${this.header(t('language'))}<div class="body"><div class="langs">${LANGS.map((l) => `<button class="btn t ${l === lang() ? 'yellow' : ''}" lang="${l}" data-do="lang:${l}">${LANG_NAMES[l]}</button>`).join('')}</div></div></div>`; }

  result(r: Result, g: Gain) { this.last = { r, g }; this.stack.length = 0; this.stack.push('home', 'end'); this.draw(true); }
  end() {
    const { r, g } = this.last!, mine = r.seats.filter((q) => q.t === 0), chip = (i: Icon, n: number, d: number) => (n ? `<span class="t" style="animation-delay:${d}s">${icon(i)}<bdi>${signed(n)}</bdi></span>` : '');
    return `<div class="scr end"><h1 class="t ${r.res < 0 ? 'bad' : ''}">${r.place ? t('place', { n: r.place }) : t(r.res > 0 ? 'victory' : r.res < 0 ? 'defeat' : 'draw')}</h1>${mine.map((q) => `<div class="who">${q.star ? `<small>${icon('star')}${t('star')}</small>` : ''}<b class="t">${esc(q.n)}</b></div>`).join('')}
      <div class="bot"><div class="got">${chip('ingot', g.ingots, 0.3)}${chip('coin', g.coins, 0.45)}${chip('power', g.points, 0.6)}${chip('xp', g.xp + g.quests.reduce((n, q) => n + q.xp, 0), 0.75)}${g.quests.length ? `<span class="t" style="animation-delay:1s;background:#2f8f56">${icon('quests')}${icon('check')}</span>` : ''}</div><button class="btn blue t" data-go="home">${t('next')}</button><button class="btn yellow t" data-do="fight">${t('again')}</button></div></div>`;
  }
}

/** A tiny picture of a map, drawn straight from its tiles. */
export function mini(c: HTMLCanvasElement, n: number) {
  const g = c.getContext('2d')!, map = MAPS[n], col: Record<string, string> = { '#': map.mood === 'snow' ? '#7d9cbd' : '#b8583a', K: '#2f9a56', C: '#d89a50', T: '#ff4a3a', b: '#8fd04a', W: '#38b0dc', F: '#8a5426', R: '#6a5a68', X: '#ffcb2e' };
  g.fillStyle = { noon: '#f2c284', sunset: '#f0a07a', dusk: '#8f86c8', snow: '#e2eefa' }[map.mood]; g.fillRect(0, 0, c.width, c.height);
  expandMap(map).forEach((v, i) => { if (v === '.') return; const x = (i % MAP_W) * 10, y = Math.floor(i / MAP_W) * 10; g.fillStyle = col[v]; if (v === 'X') { g.beginPath(); g.arc(x + 5, y + 5, 11, 0, 7); g.fill(); } else g.fillRect(x, y, 10, 10); });
}
