// Win rates from bot matches: node tools/balance.ts <gold|knock|heist|last> <matches> [firstSeed]
import { World, DT, type Mode } from '../src/sim/world.ts';
import { Bot } from '../src/sim/bots.ts';
import { MAPS } from '../src/sim/maps.ts';
import { BRAWLER_IDS } from '../src/sim/brawlers.ts';
const mode = process.argv[2] as Mode, n = +process.argv[3], s0 = +(process.argv[4] ?? 1), by: Record<string, [number, number]> = {}; let sum = 0, draws = 0;
for (let s = s0; s < s0 + n; s++) {
  let q = s * 7919; const r = () => ((q = (q * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), mix = () => { const a = [...BRAWLER_IDS]; for (let i = 7; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ids = mode === 'last' ? mix() : [...mix().slice(0, 3), ...mix().slice(0, 3)];
  const w = new World({ map: MAPS[s % MAPS.length], seed: s, mode, seats: ids.map((b, i) => ({ brawler: b, name: b, team: mode === 'last' ? i : i < 3 ? 0 : 1, bot: true, level: 1 })) }), bots = w.units.map((u) => new Bot(w, u, 0.6));
  while (!w.over && w.time < 400) { bots.forEach((b) => b.update(DT)); w.step(); }
  sum += w.time; if (w.over!.winner === -1) draws++;
  for (const u of w.units) { const e = (by[u.brawler] ??= [0, 0]); e[0]++; e[1] += mode === 'last' ? (8 - u.place) / 7 : w.over!.winner === u.team ? 1 : w.over!.winner === -1 ? 0.5 : 0; }
}
console.log(mode, 'avg', (sum / n).toFixed(0), 'draws', draws, BRAWLER_IDS.map((k) => `${k} ${((by[k]?.[1] ?? 0) / (by[k]?.[0] || 1)).toFixed(2)}`).join('  '));
