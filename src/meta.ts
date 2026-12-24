import { BRAWLERS, BRAWLER_IDS, MAX_LEVEL, type BrawlerId } from './sim/brawlers.ts';
import type { Mode } from './sim/world.ts';
import { MAPS } from './sim/maps.ts';
import { LANGS, type Lang } from './text.ts';

/** Everything that lasts between battles. No DOM in here, so tests can run it. */
export type Quality = 'low' | 'mid' | 'high';
export interface Hero { own: boolean; level: number; ingots: number; best: number; skin: number; skins: number[] }
export type SafeKind = 'small' | 'big' | 'ultra';
export type Reward = { safe?: SafeKind; coins?: number; gems?: number; points?: number; xp?: number; fighter?: BrawlerId; skin?: [BrawlerId, number] };
export type QuestKind = 'win' | 'play' | 'kill' | 'dmg' | 'gold' | 'super';
export interface Quest { kind: QuestKind; need: number; have: number; xp: number; done: boolean }
export interface LogRow { at: number; mode: Mode; map: string; res: 1 | 0 | -1; sec: number; delta: number; seats: { b: BrawlerId; n: string; t: number; l: number; s: number; star: boolean }[] }
export interface Mail { at: number; key: 'mWelcome' | 'mMoved' | 'mThird'; gift: Reward; got: boolean }
export interface Save {
  v: 3; name: string; lang: Lang; hero: BrawlerId; mode: Mode; heroes: Record<BrawlerId, Hero>;
  coins: number; gems: number; points: number; top: number; road: number[];
  xp: number; plus: boolean; season: number; passFree: number[]; passPlus: number[];
  day: number; daily: Quest[]; weekly: Quest[]; bought: string[];
  log: LogRow[]; mail: Mail[]; games: number; wins: number; streak: number;
  /** Unopened safes, and how long since the last one held a fighter. */
  safes: Record<SafeKind, number>; luck: number; taught?: boolean;
  sfx: number; music: number; vibro: boolean; quality: Quality;
}

const KEY = 'dust-and-powder-3', SECOND = 'dust-and-powder-2', FIRST = 'dust-and-powder-1';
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
  const heroes = Object.fromEntries(BRAWLER_IDS.map((i) => [i, { own: i === 'marta', level: 1, ingots: 0, best: 0, skin: 0, skins: [0] }])) as Save['heroes'];
  return { v: 3, name: '', lang, hero: 'marta', mode: 'gold', heroes, coins: 100, gems: 20, points: 40, top: 0, road: [], xp: 0, plus: false, season: seasonNo(), passFree: [], passPlus: [], day: -1, daily: [], weekly: [], bought: [], log: [], mail: [{ at: now(), key: 'mWelcome', gift: { safe: 'big' }, got: false }], games: 0, wins: 0, streak: 0, safes: { small: 1, big: 0, ultra: 0 }, luck: 0, sfx: 0.8, music: 0.5, vibro: true, quality: 'mid' };
}

type V1 = { best?: number; glory?: number; coins?: number; hero?: BrawlerId; levels?: Partial<Record<BrawlerId, number>>; games?: number; wins?: number; sfx?: number; music?: number };
/** The road grew from 2 000 to 500 000, so ingots of the older versions count three times. */
const WORTH = 3;
/** Turns a first-version save into the new shape without taking anything away. */
export function migrate(o: V1, lang: Lang): Save {
  const s = fresh(lang), need: Partial<Record<BrawlerId, number>> = { marta: 0, barney: 0, fitil: 0, harry: 10, doc: 30, tuz: 50, sova: 80, bolt: 120 };
  for (const i of BRAWLER_IDS) { s.heroes[i].level = Math.min(MAX_LEVEL, o.levels?.[i] ?? 1); if ((o.best ?? 0) >= (need[i] ?? Infinity)) s.heroes[i].own = true; }
  const h = o.hero && BRAWLERS[o.hero] && s.heroes[o.hero].own ? o.hero : 'marta'; s.hero = h;
  s.heroes[h].ingots = (o.glory ?? 0) * WORTH; s.heroes[h].best = s.top = Math.max(o.best ?? 0, o.glory ?? 0) * WORTH;
  Object.assign(s, { coins: Math.max(100, o.coins ?? 0), games: o.games ?? 0, wins: o.wins ?? 0, sfx: o.sfx ?? s.sfx, music: o.music ?? s.music });
  s.mail.unshift({ at: now(), key: 'mMoved', gift: { gems: 20 }, got: false });
  return s;
}
/** Fills whatever a stored save lacks, and drops what the game no longer has. */
export function mend(raw: Partial<Save>, lang: Lang): Save {
  const f = fresh(lang), s: Save = { ...f, ...raw, v: 3, heroes: { ...f.heroes }, safes: { ...f.safes, ...raw.safes } };
  for (const i of BRAWLER_IDS) s.heroes[i] = { ...f.heroes[i], ...raw.heroes?.[i] };
  if (!BRAWLERS[s.hero] || !s.heroes[s.hero].own) s.hero = 'marta';
  if (!MODES.includes(s.mode)) s.mode = 'gold';
  s.log = (s.log ?? []).filter((r) => MODES.includes(r.mode) && r.seats.every((q) => BRAWLERS[q.b]));
  return s;
}
export function second(raw: Partial<Save>, lang: Lang): Save {
  const s = mend(raw, lang); for (const i of BRAWLER_IDS) { s.heroes[i].ingots *= WORTH; s.heroes[i].best *= WORTH; }
  s.top *= WORTH; s.road = []; delete (s as { news?: number }).news;
  s.safes = { small: 3, big: 1, ultra: 0 }; s.mail = [{ at: now(), key: 'mThird', gift: { safe: 'ultra' }, got: false }, ...s.mail.slice(0, 5)];
  return s;
}

export function loadSave(): Save {
  // English is the official language; the player's own is used when the game speaks it.
  const nav = (typeof navigator === 'undefined' ? 'en' : navigator.language).slice(0, 2) as Lang, lang = LANGS.includes(nav) ? nav : 'en';
  let s = fresh(lang);
  try {
    const read = (k: string) => JSON.parse(localStorage.getItem(k) ?? 'null'), v3 = read(KEY), v2 = v3 ? null : read(SECOND), v1 = v3 || v2 ? null : read(FIRST);
    if (v3) s = mend(v3, lang); else if (v2) s = second(v2, lang);
    else { if (v1) s = migrate(v1, lang); if (typeof matchMedia !== 'undefined' && !matchMedia('(pointer: coarse)').matches) s.quality = 'high'; }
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
  if (r.safe) s.safes[r.safe]++;
  if (r.fighter) { if (s.heroes[r.fighter].own) s.gems += Math.round(BRAWLERS[r.fighter].gems / 2); else s.heroes[r.fighter].own = true; }
  if (r.skin) { const h = s.heroes[r.skin[0]]; if (!h.skins.includes(r.skin[1])) h.skins.push(r.skin[1]); }
}

// ---------------------------------------------------------------- gold road

/** A hundred stops up to half a million, each a little further than the last. Only starting and rare fighters wait here. */
export const ROAD_END = 500000;
const FIGHTERS: [number, BrawlerId][] = [[40, 'barney'], [120, 'fitil'], [300, 'harry'], [700, 'doc'], [1500, 'hvat'], [3000, 'dillo']];
const ROAD_SKINS: Record<number, [BrawlerId, number]> = { 32: ['marta', 1], 48: ['barney', 3], 56: ['doc', 2], 64: ['harry', 3], 72: ['hvat', 1], 88: ['dillo', 4], 96: ['marta', 4] };
export const ROAD: { at: number; r: Reward }[] = (() => {
  const out: { at: number; r: Reward }[] = [], wait = FIGHTERS.slice(); let at = 0;
  for (let k = 1; k <= 100; k++) {
    at += 25 + at * 0.076; const unit = at < 1000 ? 5 : at < 10000 ? 50 : at < 100000 ? 500 : 5000, n = k === 100 ? ROAD_END : Math.round(at / unit) * unit;
    const r: Reward = k === 100 ? { safe: 'ultra' } : wait.length && n >= wait[0][0] ? { fighter: wait.shift()![1] } : ROAD_SKINS[k] ? { skin: ROAD_SKINS[k] } : k % 20 === 0 ? { safe: 'ultra' } : k % 5 === 0 ? { safe: 'big' } : k % 5 === 1 || k % 5 === 3 ? (k % 10 < 5 ? { coins: 40 + k * 10 } : { points: 25 + k * 6 }) : k % 10 === 4 ? { gems: 10 + Math.floor(k / 4) } : { safe: 'small' };
    out.push({ at: n, r });
  }
  return out;
})();
export const roadReady = (s: Save) => ROAD.filter((n, i) => s.top >= n.at && !s.road.includes(i)).length;
export function claimRoad(s: Save, i: number): Reward | null { if (!ROAD[i] || s.top < ROAD[i].at || s.road.includes(i)) return null; s.road.push(i); give(s, ROAD[i].r); return ROAD[i].r; }

// ---------------------------------------------------------------- safes

interface SafeDef { gems: number; coins: number; items: number; coin: [number, number]; point: [number, number]; gem: [number, number]; gemP: number; skinP: number; costumeP: number; fighterP: number; rarity: Record<'rare' | 'epic' | 'legend', number> }
/** Chances are shown in the game exactly as they are written here. */
export const SAFES: Record<SafeKind, SafeDef> = {
  small: { gems: 12, coins: 200, items: 2, coin: [30, 80], point: [10, 25], gem: [4, 8], gemP: 0.15, skinP: 0.08, costumeP: 0.05, fighterP: 0.04, rarity: { rare: 0.7, epic: 0.26, legend: 0.04 } },
  big: { gems: 35, coins: 600, items: 3, coin: [90, 200], point: [30, 70], gem: [8, 16], gemP: 0.35, skinP: 0.25, costumeP: 0.25, fighterP: 0.14, rarity: { rare: 0.45, epic: 0.43, legend: 0.12 } },
  ultra: { gems: 95, coins: 0, items: 4, coin: [220, 480], point: [90, 180], gem: [20, 40], gemP: 1, skinP: 1, costumeP: 0.6, fighterP: 0.45, rarity: { rare: 0.15, epic: 0.55, legend: 0.3 } },
};
/** A safe is worth 1, 3 or 9 towards the next guaranteed fighter. */
export const LUCK = 30, LUCK_OF: Record<SafeKind, number> = { small: 1, big: 3, ultra: 9 };
export const lootFighters = (s: Save) => BRAWLER_IDS.filter((i) => !s.heroes[i].own && BRAWLERS[i].rarity !== 'start');
/** Opens one safe and hands everything over. Items come out from plain to precious; `dup` marks a consolation. */
export function openSafe(s: Save, kind: SafeKind, rnd: () => number = Math.random): Reward[] | null {
  if (s.safes[kind] <= 0) return null; s.safes[kind]--;
  const d = SAFES[kind], out: Reward[] = [], span = ([a, b]: [number, number]) => Math.round(a + rnd() * (b - a)), of = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];
  for (let i = 0; i < d.items; i++) out.push(i % 2 ? { points: span(d.point) } : { coins: span(d.coin) });
  if (rnd() < d.gemP) out.push({ gems: span(d.gem) });
  if (rnd() < d.skinP) {
    const costume = rnd() < d.costumeP, all = BRAWLER_IDS.flatMap((b) => (costume ? [3, 4] : [1, 2]).filter((n) => !s.heroes[b].skins.includes(n)).map((n) => [b, n] as [BrawlerId, number])), mine = all.filter(([b]) => s.heroes[b].own);
    out.push(all.length ? { skin: of(mine.length ? mine : all) } : { gems: costume ? 40 : 10 });
  }
  s.luck += LUCK_OF[kind]; const left = lootFighters(s), sure = s.luck >= LUCK;
  if (rnd() < d.fighterP || (sure && left.length)) {
    if (!left.length) out.push({ gems: 30 });
    else { const roll = rnd(), want = roll < d.rarity.legend ? 'legend' : roll < d.rarity.legend + d.rarity.epic ? 'epic' : 'rare', pool = left.filter((i) => BRAWLERS[i].rarity === want); out.push({ fighter: of(pool.length ? pool : left) }); s.luck = 0; }
  }
  for (const r of out) give(s, r); return out;
}

// ---------------------------------------------------------------- outlaw pass

export const TIER_XP = 200, PLUS_COST = 90;
export const PASS: { free: Reward; plus: Reward }[] = Array.from({ length: 20 }, (_, i) => {
  const k = i + 1, big = k % 5 === 0;
  const free: Reward = k === 10 ? { safe: 'big' } : k === 20 ? { safe: 'ultra' } : big ? { gems: 10 + k } : k % 3 === 0 ? { safe: 'small' } : k % 2 ? { coins: 50 + k * 8 } : { points: 20 + k * 4 };
  const plus: Reward = k === 1 ? { skin: ['fitil', 4] } : k === 10 ? { skin: ['tuz', 3] } : k === 20 ? { skin: ['bolt', 4] } : big ? { safe: 'big' } : k % 3 === 0 ? { gems: 12 } : k % 2 ? { points: 40 + k * 6 } : { coins: 90 + k * 12 };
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

/** Own look, two repaints for pocket money, two sculpted costumes. */
export const SKIN_GEMS = [0, 19, 19, 79, 149];
export interface Offer { id: string; cost: { coins?: number; gems?: number }; r: Reward; was?: number }
/** Daily offers follow the date, so reloading never rerolls them. */
export function offers(d = dayNo()): Offer[] {
  const r = rng(d * 31 + 7), pick = () => BRAWLER_IDS[Math.floor(r() * BRAWLER_IDS.length)], a = pick(); let b = pick(); if (b === a) b = BRAWLER_IDS[(BRAWLER_IDS.indexOf(a) + 5) % BRAWLER_IDS.length];
  return [
    { id: 'day-gift', cost: {}, r: d % 3 === 0 ? { safe: 'small' } : r() < 0.5 ? { coins: 80 } : { points: 30 } },
    { id: 'day-skin1', cost: { gems: 55 }, was: SKIN_GEMS[3], r: { skin: [a, 3] } },
    { id: 'day-skin2', cost: { gems: 105 }, was: SKIN_GEMS[4], r: { skin: [b, 4] } },
    { id: 'day-points', cost: { coins: 120 }, r: { points: 60 } },
  ];
}
export const RESOURCES: Offer[] = [
  { id: 'res-p', cost: { gems: 20 }, r: { points: 120 } }, { id: 'res-c', cost: { gems: 20 }, r: { coins: 250 } }, { id: 'res-p2', cost: { gems: 50 }, r: { points: 350 } }, { id: 'res-c2', cost: { gems: 50 }, r: { coins: 750 } },
];
export const SAFE_OFFERS: Offer[] = [
  { id: 'safe-s', cost: { coins: SAFES.small.coins }, r: { safe: 'small' } }, { id: 'safe-b', cost: { gems: SAFES.big.gems }, r: { safe: 'big' } }, { id: 'safe-u', cost: { gems: SAFES.ultra.gems }, r: { safe: 'ultra' } },
];
export function buy(s: Save, o: Offer): boolean {
  if (s.bought.includes(o.id) || s.coins < (o.cost.coins ?? 0) || s.gems < (o.cost.gems ?? 0)) return false;
  if (o.r.skin && s.heroes[o.r.skin[0]].skins.includes(o.r.skin[1])) return false;
  if (o.r.fighter && (s.heroes[o.r.fighter].own || !BRAWLERS[o.r.fighter].gems)) return false;
  s.coins -= o.cost.coins ?? 0; s.gems -= o.cost.gems ?? 0; give(s, o.r); if (o.id.startsWith('day')) s.bought.push(o.id); return true;
}

// ---------------------------------------------------------------- battles

export const MODES: Mode[] = ['gold', 'knock', 'heist'];
const ROTATE = 3600 * 2;
/** Maps rotate on the clock, each mode on its own list. */
export function mapFor(m: Mode, at = now()) { const n = Math.floor(at / ROTATE) + MODES.indexOf(m) * 2; return n % MAPS.length; }
export const mapLeft = () => ROTATE - (now() % ROTATE);

export interface Result { mode: Mode; map: string; res: 1 | 0 | -1; sec: number; kills: number; damage: number; picked: number; supers: number; seats: LogRow['seats'] }
export interface Gain { ingots: number; coins: number; points: number; xp: number; quests: Quest[]; safe?: SafeKind; streak: number }
/** What a win is worth: grows with the road, so its far end is never out of reach. */
export const stake = (s: Save) => Math.round((25 + s.top / 300) / 5) * 5;
export function settle(s: Save, r: Result): Gain {
  tick(s);
  const h = s.heroes[s.hero], win = r.res > 0; s.streak = win ? s.streak + 1 : r.res < 0 ? 0 : s.streak;
  const base = stake(s), raw = win ? Math.round((base * (1 + 0.1 * Math.min(5, s.streak - 1))) / 5) * 5 : r.res < 0 ? -Math.round((base * (h.ingots < 200 ? 0.2 : 0.4)) / 5) * 5 : 5, d = Math.max(-h.ingots, raw);
  h.ingots += d; h.best = Math.max(h.best, h.ingots); s.top = Math.max(s.top, total(s));
  const g: Gain = { ingots: d, coins: (r.res > 0 ? 30 : 12) + r.kills * 2, points: r.res > 0 ? 10 : 4, xp: r.res > 0 ? 40 : 20, quests: [], streak: s.streak };
  give(s, { coins: g.coins, points: g.points, xp: g.xp }); s.games++; if (win) { s.wins++; g.safe = s.wins % 12 === 0 ? 'big' : s.wins % 3 === 0 ? 'small' : undefined; if (g.safe) give(s, { safe: g.safe }); }
  const add: Record<QuestKind, number> = { win: r.res > 0 ? 1 : 0, play: 1, kill: r.kills, dmg: r.damage, gold: r.picked, super: r.supers };
  for (const q of [...s.daily, ...s.weekly]) { if (q.done) continue; q.have = Math.min(q.need, q.have + add[q.kind]); if (q.have >= q.need) { q.done = true; s.xp += q.xp; g.quests.push(q); } }
  s.log.unshift({ at: now(), mode: r.mode, map: r.map, res: r.res, sec: r.sec, delta: d, seats: r.seats }); s.log.length = Math.min(20, s.log.length);
  return g;
}
