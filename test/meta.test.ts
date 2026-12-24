import { test } from 'node:test';
import assert from 'node:assert/strict';
import { LUCK, ROAD_END, SAFES, SKIN_GEMS, openSafe, second, stake, ROAD, PASS, TIER_XP, buy, claimPass, claimRoad, dayNo, fresh, migrate, offers, passReady, roadReady, seasonNo, settle, tick, total, upgrade, type Result } from '../src/meta.ts';
import { BRAWLERS, BRAWLER_IDS } from '../src/sim/brawlers.ts';

const win = (o: Partial<Result> = {}): Result => ({ mode: 'gold', map: 'canyon', res: 1, sec: 90, kills: 4, damage: 9000, picked: 5, supers: 2, seats: [], ...o });
test('a win pays ingots, coins and quest progress; a loss never goes below zero', () => {
  const s = fresh(); tick(s); const c = s.coins; const g = settle(s, win());
  assert.equal(total(s), 25); assert.ok(s.coins > c && g.xp > 0); assert.ok(s.daily.some((q) => q.have > 0));
  const z = fresh(); settle(z, win({ res: -1 })); assert.equal(total(z), 0); assert.equal(s.log.length, 1);
});
test('the road runs to half a million and holds only starting and rare fighters', () => {
  assert.equal(ROAD_END, 500000); assert.equal(ROAD.at(-1)!.at, 500000); assert.ok(ROAD.every((n, i) => !i || n.at > ROAD[i - 1].at));
  const on = ROAD.flatMap((n) => n.r.fighter ?? []); assert.ok(on.every((i) => ['start', 'rare'].includes(BRAWLERS[i].rarity))); assert.equal(on.length + 1, BRAWLER_IDS.filter((i) => ['start', 'rare'].includes(BRAWLERS[i].rarity)).length);
  const s = fresh(); assert.deepEqual(BRAWLER_IDS.filter((i) => s.heroes[i].own), ['marta']); assert.equal(claimRoad(s, 0), null); s.top = 40; const k = ROAD.findIndex((n) => n.r.fighter === 'barney'); assert.ok(roadReady(s) > 0);
  assert.ok(claimRoad(s, k) || ROAD[k].at > 40); s.top = ROAD_END; ROAD.forEach((_, i) => claimRoad(s, i)); assert.ok(on.every((i) => s.heroes[i].own)); assert.equal(claimRoad(s, 0), null);
});
test('safes pay what their table says and a fighter is never too far away', () => {
  let seed = 1; const rnd = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
  for (const kind of ['small', 'big', 'ultra'] as const) {
    const d = SAFES[kind]; let gems = 0, skins = 0, fighters = 0; const N = 4000;
    for (let i = 0; i < N; i++) { const s = fresh(); s.safes[kind] = 1; const out = openSafe(s, kind, rnd)!; assert.equal(s.safes[kind], 0); assert.equal(openSafe(s, kind, rnd), null); gems += +out.some((r) => r.gems); skins += +out.some((r) => r.skin); fighters += +out.some((r) => r.fighter); }
    for (const [got, want] of [[gems, d.gemP], [skins, d.skinP], [fighters, d.fighterP]]) assert.ok(Math.abs(got / N - want) < 0.03, `${kind} ${got / N} ${want}`);
  }
  const s = fresh(); s.safes.small = LUCK; let got = 0; for (let i = 0; i < LUCK; i++) got += +openSafe(s, 'small', () => 0.999)!.some((r) => r.fighter); assert.equal(got, 1);
});
test('a streak raises the stake, losses take less than wins give, every third win brings a safe', () => {
  const s = fresh(), n = s.safes.small; const a = settle(s, win()), b = settle(s, win()), c = settle(s, win()); assert.ok(b.ingots >= a.ingots && c.ingots > a.ingots); assert.equal(c.safe, 'small'); assert.equal(s.safes.small, n + 1);
  const l = settle(s, win({ res: -1 })); assert.ok(l.ingots < 0 && -l.ingots < stake(s)); assert.equal(s.streak, 0); s.top = ROAD_END; assert.ok(stake(s) > 1500);
});
test('pass tiers open with badges, the top row needs Pass Plus', () => {
  const s = fresh(); s.xp = TIER_XP * 2; assert.equal(passReady(s), 2); assert.equal(claimPass(s, 0, true), null); assert.ok(claimPass(s, 0, false)); assert.equal(claimPass(s, 0, false), null); assert.equal(claimPass(s, 2, false), null);
  s.plus = true; assert.ok(claimPass(s, 0, true)); assert.equal(PASS.length, 20);
});
test('shop takes the price once and refuses what cannot be paid', () => {
  const s = fresh(); s.gems = 0; const [gift, skin] = offers(100); assert.ok(buy(s, gift)); assert.ok(!buy(s, gift)); assert.ok(!buy(s, skin)); s.gems = skin.cost.gems!; assert.ok(buy(s, skin)); assert.deepEqual(SKIN_GEMS.slice(1, 3), [19, 19]); assert.equal(s.gems, 0); assert.deepEqual(offers(100), offers(100));
});
test('upgrading spends both currencies', () => { const s = fresh(); s.points = 20; s.coins = 30; assert.ok(upgrade(s, 'marta')); assert.deepEqual([s.points, s.coins, s.heroes.marta.level], [0, 0, 2]); assert.ok(!upgrade(s, 'marta')); });
test('a new day brings new quests, a new season resets the pass', () => {
  const s = fresh(); const d = dayNo(); tick(s, d); s.daily[0].done = true; s.bought.push('day-gift'); s.xp = 900; tick(s, d); assert.ok(s.daily[0].done);
  tick(s, d + 28); assert.ok(!s.daily[0].done); assert.equal(s.bought.length, 0); assert.equal(s.xp, 0); assert.equal(s.season, seasonNo(d + 28));
});
test('old saves keep fighters, levels and coins, ingots count three times', () => {
  const s = migrate({ best: 55, glory: 40, coins: 777, hero: 'tuz', levels: { tuz: 4 } }, 'ru'); assert.ok(s.heroes.tuz.own && s.heroes.doc.own && !s.heroes.sova.own); assert.deepEqual([s.hero, s.heroes.tuz.level, s.coins, s.top, total(s)], ['tuz', 4, 777, 165, 120]);
  const f = fresh(), t = second({ ...f, v: 2, coins: 50, top: 100, road: [0, 1], heroes: { ...f.heroes, sova: { ...f.heroes.sova, own: true, level: 3, ingots: 60, best: 70, skins: [0, 2] } } } as never, 'en');
  assert.ok(t.heroes.sova.own); assert.deepEqual([t.heroes.sova.level, t.heroes.sova.ingots, t.top, t.coins, t.road.length, t.mail[0].gift.safe], [3, 180, 300, 50, 0, 'ultra']);
});
