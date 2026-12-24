import { test } from 'node:test';
import assert from 'node:assert/strict';
import { World, MATCH_TIME, DT, HOLD_TIME, SAFE_HP, type Mode, type Team } from '../src/sim/world.ts';
import { Bot } from '../src/sim/bots.ts';
import { MAPS, MAP_W, MAP_H, expandMap, blocksWalk } from '../src/sim/maps.ts';
import { BRAWLER_IDS } from '../src/sim/brawlers.ts';

const play = (map: number, seed: number, skill = 0.6, mode: Mode = 'gold') => {
  const seats = Array.from({ length: 6 }, (_, i) => ({ brawler: BRAWLER_IDS[(i * 5 + seed * (i < 3 ? 1 : 7) + (i < 3 ? 0 : seed >> 3)) % 12], name: 'b' + i, team: (i < 3 ? 0 : 1) as Team, bot: true, level: 1 }));
  const w = new World({ map: MAPS[map], seats, seed, mode });
  const bots = w.units.map((u) => new Bot(w, u, skill));
  let ticks = 0;
  const seen = new Set<string>();
  while (!w.over && ticks < (MATCH_TIME + 120) / DT) {
    bots.forEach((b) => b.update(DT));
    w.step(); ticks++;
    for (const e of w.events) seen.add(e.t);
    for (const u of w.units) {
      assert.ok(Number.isFinite(u.x + u.z + u.hp), 'finite state');
      if (u.alive && !u.leap) assert.ok(!blocksWalk(w.tile(u.x, u.z)), `unit inside a wall at ${u.x},${u.z}`);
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
  for (let s = 1; s <= 50; s++) {
    const { w, ticks, seen } = play(s % MAPS.length, s);
    assert.ok(w.over, `match ${s} never ended`);
    wins[w.over!.winner + 1]++; len.push(ticks * DT);
    seen.forEach((e) => all.add(e));
    assert.ok(w.units.reduce((n, u) => n + u.kills, 0) > 0, 'someone was beaten');
    for (const u of w.units) { const r = (stat[u.brawler] ??= [0, 0, 0, 0, 0]); r[0]++; r[1] += u.kills; r[2] += u.deaths; r[3] += u.damage; r[4] += w.over!.winner === u.team ? 1 : 0; }
  }
  for (const e of ['shot', 'hit', 'heal', 'boom', 'break', 'death', 'spawn', 'mine', 'pickup', 'super', 'turret', 'lassoed', 'smoke', 'deflect', 'leap', 'arc', 'train', 'hold', 'end']) assert.ok(all.has(e), 'event ' + e);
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

const modeRun = (mode: Mode, n: number) => {
  const wins: Record<string, number> = {}; const by: Record<string, number[]> = {}; let sum = 0; const seen = new Set<string>();
  for (let s = 1; s <= n; s++) {
    const { w, ticks, seen: e } = play(s % MAPS.length, s, 0.6, mode); assert.ok(w.over, `${mode} ${s} never ended`); sum += ticks * DT; e.forEach((x) => seen.add(x));
    wins[w.over!.winner] = (wins[w.over!.winner] ?? 0) + 1;
    for (const u of w.units) { const r = (by[u.brawler] ??= [0, 0]); r[0]++; r[1] += w.over!.winner === u.team ? 1 : 0; }
    if (mode === 'heist') assert.ok(w.turrets.filter((t) => t.safe).length === 2);
  }
  console.error(mode, wins, 'avg s', (sum / n).toFixed(0), Object.entries(by).map(([k, r]) => k + ' ' + (r[1] / r[0]).toFixed(2)).join(', '));
  return { wins, seen };
};
test('knockout ends after rounds', () => { const r = modeRun('knock', 30); assert.ok(r.seen.has('round')); assert.ok(r.wins[0] && r.wins[1]); });
test('heist is won by breaking the safe', () => { const r = modeRun('heist', 30); assert.ok(r.wins[0] && r.wins[1]); });
test('a charging bison breaks rock', () => {
  const w = new World({ map: MAPS[0], seed: 1, mode: 'knock', seats: [{ brawler: 'barney', name: 'a', team: 0, bot: false, level: 1 }, { brawler: 'marta', name: 'b', team: 1, bot: false, level: 1 }] });
  const u = w.units[0]; u.x = 6.5; u.z = 5.5; const at = 3 * MAP_W + 6; assert.equal(w.tiles[at], '#');
  u.charge = 1; Object.assign(u.input, { ax: 0, az: -1, super: true }); for (let i = 0; i < 60; i++) w.step();
  assert.equal(w.tiles[at], '.'); assert.ok(SAFE_HP > 0);
});

const duel = (id: 'hvat' | 'dillo' | 'tonk' | 'iskra', gap: number) => {
  const w = new World({ map: MAPS[0], seed: 1, training: true, seats: [{ brawler: id, name: 'a', team: 0, bot: false, level: 1 }, { brawler: 'marta', name: 'b', team: 1, bot: false, level: 1 }, { brawler: 'marta', name: 'c', team: 1, bot: false, level: 1 }] });
  w.tiles.fill('.'); const [a, b, c] = w.units; a.x = 10; a.z = 16; b.x = 10; b.z = 16 - gap; c.x = 11.5; c.z = 16 - gap; for (const u of w.units) u.shield = 0;
  return { w, a, b, c };
};
test('the four newcomers do what they say', () => {
  { const { w, a, b } = duel('hvat', 5); b.gold = 3; a.charge = 1; Object.assign(a.input, { ax: 0, az: -5, super: true }); for (let i = 0; i < 60; i++) w.step(); assert.equal(a.gold, 2); assert.ok(Math.hypot(a.x - 10, a.z - 11) < 1); assert.ok(b.hp < b.maxHp); }
  { const { w, a, b, c } = duel('dillo', 2); Object.assign(a.input, { ax: 0, az: 1, fire: true }); w.step(); assert.ok(b.hp < b.maxHp && c.hp < c.maxHp, 'the ring hits all around'); a.input.fire = false; for (let i = 0; i < 30; i++) w.step(); a.charge = 1; a.input.super = true; w.step(); let far = 0; for (let i = 0; i < 175; i++) { w.step(); far = Math.max(far, a.z); } assert.ok(a.roll > 0 && far > 25, 'rolls and bounces'); }
  { const { w, a, b, c } = duel('tonk', 6); Object.assign(a.input, { ax: 0.75, az: -6, fire: true }); w.step(); a.input.fire = false; for (let i = 0; i < 60; i++) w.step(); assert.ok(b.hp < b.maxHp && c.hp < c.maxHp, 'the wave widens'); }
  { const { w, a, b, c } = duel('iskra', 5); Object.assign(a.input, { ax: 0, az: -5, fire: true }); w.step(); a.input.fire = false; for (let i = 0; i < 40; i++) w.step(); assert.ok(b.hp < c.hp && c.hp < c.maxHp, 'lightning jumps on, weaker'); }
});
