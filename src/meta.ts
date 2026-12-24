import { BRAWLERS, BRAWLER_IDS, MAX_LEVEL, type BrawlerId } from './sim/brawlers.ts';
import type { Mode } from './sim/world.ts';
import { MAPS } from './sim/maps.ts';
import { LANGS, type Lang } from './text.ts';

/** Everything that lasts between battles. No DOM in here, so tests can run it. */
export type Quality = 'low' | 'mid' | 'high';
export interface Hero { own: boolean; level: number; ingots: number; best: number; skin: number; skins: number[] }
export type Reward = { coins?: number; gems?: number; points?: number; xp?: number; fighter?: BrawlerId; skin?: [BrawlerId, number] };
export type QuestKind = 'win' | 'play' | 'kill' | 'dmg' | 'gold' | 'super';
export interface Quest { kind: QuestKind; need: number; have: number; xp: number; done: boolean }
export interface LogRow { at: number; mode: Mode; map: string; res: 1 | 0 | -1; place: number; sec: number; delta: number; seats: { b: BrawlerId; n: string; t: number; l: number; s: number; star: boolean }[] }
export interface Mail { at: number; key: 'mWelcome' | 'mMoved'; gift: Reward; got: boolean }
export interface Save {
  v: 2; name: string; lang: Lang; hero: BrawlerId; mode: Mode; heroes: Record<BrawlerId, Hero>;
  coins: number; gems: number; points: number; top: number; road: number[];
  xp: number; plus: boolean; season: number; passFree: number[]; passPlus: number[];
  day: number; daily: Quest[]; weekly: Quest[]; bought: string[];
  log: LogRow[]; mail: Mail[]; news: number; games: number; wins: number; taught?: boolean;
  sfx: number; music: number; vibro: boolean; quality: Quality;
}

const KEY = 'dust-and-powder-2', OLD = 'dust-and-powder-1';
export const DAY = 86400, SEASON_DAYS = 28;
export const now = () => Date.now() / 1000;
export const dayNo = (t = now()) => Math.floor(t / DAY);
export const seasonNo = (d = dayNo()) => Math.floor(d / SEASON_DAYS);
export const dayLeft = () => DAY - (now() % DAY);
export const seasonLeft = () => (seasonNo() + 1) * SEASON_DAYS * DAY - now();

const rng = (seed: number) => () => { seed = (seed + 0x6d2b79f5) >>> 0; let t = seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };

const QUESTS: Record<QuestKind, number> = { win: 3, play: 5, kill: 12, dmg: 40000, gold: 15, super: 8 };
const deal = (seed: number, n: number, mul: number, xp: number): Quest[] => { const r = rng(seed), kinds = Object.keys(QUESTS) as QuestKind[]; return Array.from({ length: n }, () => { const kind = kinds.splice(Math.floor(r() * kinds.length), 1)[0]; return { kind, need: QUESTS[kind] * mul, have: 0, xp, done: false }; }); };

export function fresh(lang: Lang = 'en'): Save {
  const heroes = Object.fromEntries(BRAWLER_IDS.map((i) => [i, { own: BRAWLERS[i].rarity === 'start', level: 1, ingots: 0, best: 0, skin: 0, skins: [0] }])) as Save['heroes'];
  return { v: 2, name: '', lang, hero: 'marta', mode: 'gold', heroes, coins: 100, gems: 20, points: 40, top: 0, road: [], xp: 0, plus: false, season: seasonNo(), passFree: [], passPlus: [], day: -1, daily: [], weekly: [], bought: [], log: [], mail: [{ at: now(), key: 'mWelcome', gift: { coins: 100, gems: 30 }, got: false }], news: 0, games: 0, wins: 0, sfx: 0.8, music: 0.5, vibro: true, quality: 'mid' };
}

/** Turns a first-version save into the new shape without taking anything away. */
export function migrate(o: { best?: number; glory?: number; coins?: number; hero?: BrawlerId; levels?: Partial<Record<BrawlerId, number>>; games?: number; wins?: number; sfx?: number; music?: number }, lang: Lang): Save {
  const s = fresh(lang), need: Record<BrawlerId, number> = { marta: 0, barney: 0, fitil: 0, harry: 10, doc: 30, tuz: 50, sova: 80, bolt: 120 };
  for (const i of BRAWLER_IDS) { s.heroes[i].level = Math.min(MAX_LEVEL, o.levels?.[i] ?? 1); if ((o.best ?? 0) >= need[i]) s.heroes[i].own = true; }
  const h = o.hero && BRAWLERS[o.hero] && s.heroes[o.hero].own ? o.hero : 'marta'; s.hero = h;
  s.heroes[h].ingots = o.glory ?? 0; s.heroes[h].best = s.top = Math.max(o.best ?? 0, o.glory ?? 0);
  Object.assign(s, { coins: Math.max(100, o.coins ?? 0), games: o.games ?? 0, wins: o.wins ?? 0, sfx: o.sfx ?? s.sfx, music: o.music ?? s.music });
  s.mail.unshift({ at: now(), key: 'mMoved', gift: { gems: 20 }, got: false });
  return s;
}

export function loadSave(): Save {
  // English is the official language; the player's own is used when the game speaks it.
  const nav = (typeof navigator === 'undefined' ? 'en' : navigator.language).slice(0, 2) as Lang, lang = LANGS.includes(nav) ? nav : 'en';
  let s = fresh(lang);
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    if (raw) { const f = s; s = { ...f, ...raw, heroes: { ...f.heroes } }; for (const i of BRAWLER_IDS) s.heroes[i] = { ...f.heroes[i], ...raw.heroes?.[i] }; if (!BRAWLERS[s.hero]) s.hero = 'marta'; }
    else { const old = JSON.parse(localStorage.getItem(OLD) ?? 'null'); if (old) s = migrate(old, lang); if (typeof matchMedia !== 'undefined' && !matchMedia('(pointer: coarse)').matches) s.quality = 'high'; }
  } catch { /* private mode: play without saving */ }
  tick(s); return s;
}
export function storeSave(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }

/** New day and new season. */
export function tick(s: Save, d = dayNo()) {
  if (s.day !== d) { s.day = d; s.daily = deal(d * 7 + 1, 3, 1, 100); s.bought = s.bought.filter((b) => !b.startsWith('day')); }
  const n = seasonNo(d);
  if (s.season !== n) { s.season = n; s.xp = 0; s.plus = false; s.passFree = []; s.passPlus = []; s.weekly = []; }
  if (!s.weekly.length) s.weekly = deal(n * 13 + 5, 4, 5, 300);
}

export const total = (s: Save) => BRAWLER_IDS.reduce((n, i) => n + s.heroes[i].ingots, 0);
export function give(s: Save, r: Reward) {
  s.coins += r.coins ?? 0; s.gems += r.gems ?? 0; s.points += r.points ?? 0; s.xp += r.xp ?? 0;
  if (r.fighter) { if (s.heroes[r.fighter].own) s.gems += Math.round(BRAWLERS[r.fighter].gems / 2); else s.heroes[r.fighter].own = true; }
  if (r.skin) { const h = s.heroes[r.skin[0]]; if (!h.skins.includes(r.skin[1])) h.skins.push(r.skin[1]); }
}

// ---------------------------------------------------------------- gold road

export const ROAD: { at: number; r: Reward }[] = [
  { at: 8, r: { coins: 60 } }, { at: 16, r: { points: 30 } }, { at: 30, r: { fighter: 'harry' } }, { at: 45, r: { gems: 15 } }, { at: 60, r: { coins: 100 } }, { at: 80, r: { fighter: 'doc' } }, { at: 100, r: { points: 60 } }, { at: 125, r: { xp: 150 } }, { at: 150, r: { fighter: 'tuz' } }, { at: 180, r: { gems: 20 } },
  { at: 210, r: { coins: 200 } }, { at: 250, r: { fighter: 'sova' } }, { at: 300, r: { points: 120 } }, { at: 350, r: { gems: 25 } }, { at: 400, r: { fighter: 'bolt' } }, { at: 460, r: { coins: 350 } }, { at: 530, r: { points: 200 } }, { at: 600, r: { gems: 40 } }, { at: 700, r: { coins: 500 } }, { at: 800, r: { points: 300 } },
  { at: 900, r: { gems: 50 } }, { at: 1000, r: { skin: ['marta', 2] } }, { at: 1200, r: { coins: 900 } }, { at: 1400, r: { points: 500 } }, { at: 1600, r: { gems: 80 } }, { at: 2000, r: { skin: ['harry', 2] } },
];
export const roadReady = (s: Save) => ROAD.filter((n, i) => s.top >= n.at && !s.road.includes(i)).length;
export function claimRoad(s: Save, i: number): Reward | null { if (!ROAD[i] || s.top < ROAD[i].at || s.road.includes(i)) return null; s.road.push(i); give(s, ROAD[i].r); return ROAD[i].r; }

// ---------------------------------------------------------------- outlaw pass

export const TIER_XP = 200, PLUS_COST = 90;
export const PASS: { free: Reward; plus: Reward }[] = Array.from({ length: 20 }, (_, i) => {
  const k = i + 1, big = k % 5 === 0;
  const free: Reward = k === 10 ? { gems: 20 } : k === 20 ? { gems: 40 } : big ? { coins: 40 * k } : k % 2 ? { coins: 50 + k * 8 } : { points: 20 + k * 4 };
  const plus: Reward = k === 1 ? { skin: ['fitil', 1] } : k === 10 ? { skin: ['tuz', 2] } : k === 20 ? { skin: ['bolt', 2] } : big ? { gems: 25 } : k % 2 ? { points: 40 + k * 6 } : { coins: 90 + k * 12 };
  return { free, plus };
});
export const tier = (s: Save) => Math.min(PASS.length, Math.floor(s.xp / TIER_XP));
export const passReady = (s: Save) => PASS.reduce((n, _, i) => n + (i < tier(s) ? +!s.passFree.includes(i) + +(s.plus && !s.passPlus.includes(i)) : 0), 0);
export function claimPass(s: Save, i: number, plus: boolean): Reward | null {
  const got = plus ? s.passPlus : s.passFree; if (i >= tier(s) || got.includes(i) || (plus && !s.plus)) return null;
  got.push(i); const r = plus ? PASS[i].plus : PASS[i].free; give(s, r); return r;
}

// ---------------------------------------------------------------- power, shop

export const pointCost = (l: number) => [0, 20, 30, 50, 80, 120, 180, 260, 360, 500, 700][l] ?? 0;
export const coinCost = (l: number) => [0, 30, 50, 90, 150, 250, 400, 600, 900, 1300, 1800][l] ?? 0;
export const canUpgrade = (s: Save, i: BrawlerId) => { const h = s.heroes[i]; return h.own && h.level < MAX_LEVEL && s.points >= pointCost(h.level) && s.coins >= coinCost(h.level); };
export function upgrade(s: Save, i: BrawlerId) { if (!canUpgrade(s, i)) return false; const h = s.heroes[i]; s.points -= pointCost(h.level); s.coins -= coinCost(h.level); h.level++; return true; }

export const SKIN_GEMS = [0, 49, 129];
export interface Offer { id: string; cost: { coins?: number; gems?: number }; r: Reward; was?: number }
/** Daily offers follow the date, so reloading never rerolls them. */
export function offers(d = dayNo()): Offer[] {
  const r = rng(d * 31 + 7), pick = () => BRAWLER_IDS[Math.floor(r() * BRAWLER_IDS.length)], a = pick(); let b = pick(); if (b === a) b = BRAWLER_IDS[(BRAWLER_IDS.indexOf(a) + 3) % 8];
  return [
    { id: 'day-gift', cost: {}, r: r() < 0.5 ? { coins: 60 } : { points: 25 } },
    { id: 'day-skin1', cost: { gems: 34 }, was: SKIN_GEMS[1], r: { skin: [a, 1] } },
    { id: 'day-skin2', cost: { gems: 89 }, was: SKIN_GEMS[2], r: { skin: [b, 2] } },
    { id: 'day-points', cost: { coins: 120 }, r: { points: 60 } },
  ];
}
export const RESOURCES: Offer[] = [
  { id: 'res-p', cost: { gems: 20 }, r: { points: 120 } }, { id: 'res-c', cost: { gems: 20 }, r: { coins: 250 } }, { id: 'res-p2', cost: { gems: 50 }, r: { points: 350 } }, { id: 'res-c2', cost: { gems: 50 }, r: { coins: 750 } },
];
export function buy(s: Save, o: Offer): boolean {
  if (s.bought.includes(o.id) || s.coins < (o.cost.coins ?? 0) || s.gems < (o.cost.gems ?? 0)) return false;
  if (o.r.skin && s.heroes[o.r.skin[0]].skins.includes(o.r.skin[1])) return false;
  if (o.r.fighter && s.heroes[o.r.fighter].own) return false;
  s.coins -= o.cost.coins ?? 0; s.gems -= o.cost.gems ?? 0; give(s, o.r); if (o.id.startsWith('day')) s.bought.push(o.id); return true;
}

// ---------------------------------------------------------------- battles

export const MODES: Mode[] = ['gold', 'knock', 'heist', 'last'];
const ROTATE = 3600 * 2;
/** Maps rotate on the clock, each mode on its own list. */
export function mapFor(m: Mode, at = now()) { const n = Math.floor(at / ROTATE) + MODES.indexOf(m) * 2; return n % MAPS.length; }
export const mapLeft = () => ROTATE - (now() % ROTATE);

export interface Result { mode: Mode; map: string; res: 1 | 0 | -1; place: number; sec: number; kills: number; damage: number; picked: number; supers: number; seats: LogRow['seats'] }
export interface Gain { ingots: number; coins: number; points: number; xp: number; quests: Quest[] }
const LAST = [10, 7, 5, 3, 0, -2, -4, -5];
export function settle(s: Save, r: Result): Gain {
  tick(s);
  const h = s.heroes[s.hero], soft = h.ingots < 40, raw = r.mode === 'last' ? LAST[r.place - 1] : r.res > 0 ? 8 : r.res < 0 ? -5 : 1;
  const d = raw < 0 ? Math.max(-h.ingots, soft ? Math.ceil(raw / 2) : raw) : raw;
  h.ingots += d; h.best = Math.max(h.best, h.ingots); s.top = Math.max(s.top, total(s));
  const g: Gain = { ingots: d, coins: (r.res > 0 ? 30 : 12) + r.kills * 2, points: r.res > 0 ? 10 : 4, xp: r.res > 0 ? 40 : 20, quests: [] };
  give(s, { coins: g.coins, points: g.points, xp: g.xp }); s.games++; if (r.res > 0) s.wins++;
  const add: Record<QuestKind, number> = { win: r.res > 0 ? 1 : 0, play: 1, kill: r.kills, dmg: r.damage, gold: r.picked, super: r.supers };
  for (const q of [...s.daily, ...s.weekly]) { if (q.done) continue; q.have = Math.min(q.need, q.have + add[q.kind]); if (q.have >= q.need) { q.done = true; s.xp += q.xp; g.quests.push(q); } }
  s.log.unshift({ at: now(), mode: r.mode, map: r.map, res: r.res, place: r.place, sec: r.sec, delta: d, seats: r.seats }); s.log.length = Math.min(20, s.log.length);
  return g;
}
