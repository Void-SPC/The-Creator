import { BRAWLERS, BRAWLER_IDS, type BrawlerId } from './sim/brawlers.ts';

export interface Save { glory: number; best: number; coins: number; hero: BrawlerId; map: number; levels: Record<BrawlerId, number>; games: number; wins: number; sfx: number; music: number; quality: 'auto' | 'high' | 'low'; seen: BrawlerId[]; taught: boolean }
const KEY = 'dust-and-powder-1';
const fresh = (): Save => ({ glory: 0, best: 0, coins: 100, hero: 'marta', map: 0, levels: Object.fromEntries(BRAWLER_IDS.map((i) => [i, 1])) as Save['levels'], games: 0, wins: 0, sfx: 0.8, music: 0.5, quality: 'auto', seen: ['marta', 'barney', 'fitil'], taught: false });
export function loadSave(): Save {
  const f = fresh();
  try { const s = JSON.parse(localStorage.getItem(KEY) ?? 'null'); if (s) { const o = { ...f, ...s, levels: { ...f.levels, ...s.levels } } as Save; if (!BRAWLERS[o.hero]) o.hero = 'marta'; return o; } } catch { /* private mode: play without saving */ }
  return f;
}
export function storeSave(s: Save) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch { /* ignore */ } }
/** Unlocks follow the best glory ever reached, so a losing streak never takes a hero away. */
export const unlocked = (s: Save, id: BrawlerId) => s.best >= BRAWLERS[id].unlock;
