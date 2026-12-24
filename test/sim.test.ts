import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, MATCH_TIME, DT, HOLD_TIME, type Team } from '../src/sim/world.ts';
import { Bot } from '../src/sim/bots.ts';
import { MAPS, MAP_W, MAP_H, expandMap, blocksWalk } from '../src/sim/maps.ts';
import { BRAWLER_IDS } from '../src/sim/brawlers.ts';

const play = (map: number, seed: number, skill = 0.6) => {
  const seats = Array.from({ length: 6 }, (_, i) => ({ brawler: BRAWLER_IDS[(i * 3 + seed * (i < 3 ? 1 : 5) + (i < 3 ? 0 : seed >> 3)) % 8], name: 'b' + i, team: (i < 3 ? 0 : 1) as Team, bot: true, level: 1 }));
  const w = new World({ map: MAPS[map], seats, seed });
  const bots = w.units.map((u) => new Bot(w, u, skill));
  let ticks = 0;
  const seen = new Set<string>();
  while (!w.over && ticks < (MATCH_TIME + 120) / DT) {
    bots.forEach((b) => b.update(DT));
    w.step(); ticks++;
    for (const e of w.events) seen.add(e.t);
    for (const u of w.units) {
      assert.ok(Number.isFinite(u.x + u.z + u.hp), 'finite state');
      if (u.alive) assert.ok(!blocksWalk(w.tile(u.x, u.z)), `unit inside a wall at ${u.x},${u.z}`);
    }
  }
  return { w, ticks, seen };
};

test('every walkable tile is reachable on every map', () => {
  for (const m of MAPS) {
    assert.ok(m.quarter.length === 16 && m.quarter.every((r) => r.length === 11), m.id);
    const t = expandMap(m), seen = new Set([MAP_W + 10]), q = [MAP_W + 10];
    for (const c of q) for (const n of [c + 1, c - 1, c + MAP_W, c - MAP_W]) {
      if (n < 0 || n >= t.length || Math.abs((n % MAP_W) - (c % MAP_W)) > 1 || seen.has(n) || blocksWalk(t[n])) continue;
      seen.add(n); q.push(n);
    }
    assert.equal(seen.size, t.filter((x) => !blocksWalk(x)).length, m.id);
    assert.equal(t.length, MAP_W * MAP_H);
  }
});

test('bot matches finish, with fighting and gold, on every map', () => {
  const wins = [0, 0, 0]; const len: number[] = []; const all = new Set<string>();
  const stat: Record<string, number[]> = {};
  for (let s = 1; s <= 48; s++) {
    const { w, ticks, seen } = play(s % 3, s);
    assert.ok(w.over, `match ${s} never ended`);
    wins[w.over!.winner + 1]++; len.push(ticks * DT);
    seen.forEach((e) => all.add(e));
    assert.ok(w.units.reduce((n, u) => n + u.kills, 0) > 0, 'someone was beaten');
    for (const u of w.units) { const r = (stat[u.brawler] ??= [0, 0, 0, 0, 0]); r[0]++; r[1] += u.kills; r[2] += u.deaths; r[3] += u.damage; r[4] += w.over!.winner === u.team ? 1 : 0; }
  }
  for (const e of ['shot', 'hit', 'heal', 'boom', 'break', 'death', 'spawn', 'mine', 'pickup', 'super', 'turret', 'lassoed', 'smoke', 'deflect', 'train', 'hold', 'end']) assert.ok(all.has(e), 'event ' + e);
  console.error('draw/blue/red', wins, 'avg s', (len.reduce((a, b) => a + b) / len.length).toFixed(0), 'min', Math.min(...len).toFixed(0), 'max', Math.max(...len).toFixed(0));
  for (const [k, r] of Object.entries(stat)) console.error(k.padEnd(7), 'K', (r[1] / r[0]).toFixed(1), 'D', (r[2] / r[0]).toFixed(1), 'dmg', (r[3] / r[0]).toFixed(0), 'win', (r[4] / r[0]).toFixed(2));
});

test('a match replays exactly from its seed', () => {
  const a = play(1, 7), b = play(1, 7);
  assert.equal(a.ticks, b.ticks);
  assert.deepEqual(a.w.units.map((u) => [u.x, u.z, u.damage]), b.w.units.map((u) => [u.x, u.z, u.damage]));
});

test('holding ten nuggets wins after the countdown', () => {
  const w = new World({ map: MAPS[0], seed: 1, seats: [{ brawler: 'marta', name: 'a', team: 0, bot: false, level: 1 }, { brawler: 'marta', name: 'b', team: 1, bot: false, level: 1 }] });
  w.units[0].gold = 10;
  for (let i = 0; i < (HOLD_TIME + 1) / DT && !w.over; i++) w.step();
  assert.equal(w.over?.winner, 0);
});
