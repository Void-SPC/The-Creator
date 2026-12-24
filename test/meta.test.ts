import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ROAD, PASS, TIER_XP, buy, claimPass, claimRoad, dayNo, fresh, migrate, offers, passReady, roadReady, seasonNo, settle, tick, total, upgrade, type Result } from '../src/meta.ts';
import { BRAWLER_IDS } from '../src/sim/brawlers.ts';

const win = (o: Partial<Result> = {}): Result => ({ mode: 'gold', map: 'canyon', res: 1, place: 0, sec: 90, kills: 4, damage: 9000, picked: 5, supers: 2, seats: [], ...o });
test('a win pays ingots, coins and quest progress; a loss never goes below zero', () => {
  const s = fresh(); tick(s); const c = s.coins; const g = settle(s, win());
  assert.equal(total(s), 8); assert.ok(s.coins > c && g.xp > 0); assert.ok(s.daily.some((q) => q.have > 0));
  const z = fresh(); settle(z, win({ res: -1 })); assert.equal(total(z), 0); assert.equal(s.log.length, 1);
});
test('road rewards need their milestone and are paid once; every fighter is on it', () => {
  const s = fresh(); assert.equal(claimRoad(s, 0), null); s.top = 30; assert.equal(roadReady(s), 3);
  assert.ok(claimRoad(s, 2)); assert.ok(s.heroes.harry.own); assert.equal(claimRoad(s, 2), null);
  s.top = 1e6; ROAD.forEach((_, i) => claimRoad(s, i)); assert.ok(BRAWLER_IDS.every((i) => s.heroes[i].own));
});
test('pass tiers open with badges, the top row needs Pass Plus', () => {
  const s = fresh(); s.xp = TIER_XP * 2; assert.equal(passReady(s), 2); assert.equal(claimPass(s, 0, true), null); assert.ok(claimPass(s, 0, false)); assert.equal(claimPass(s, 0, false), null); assert.equal(claimPass(s, 2, false), null);
  s.plus = true; assert.ok(claimPass(s, 0, true)); assert.equal(PASS.length, 20);
});
test('shop takes the price once and refuses what cannot be paid', () => {
  const s = fresh(); s.gems = 0; const [gift, skin] = offers(100); assert.ok(buy(s, gift)); assert.ok(!buy(s, gift)); assert.ok(!buy(s, skin)); s.gems = 34; assert.ok(buy(s, skin)); assert.equal(s.gems, 0); assert.deepEqual(offers(100), offers(100));
});
test('upgrading spends both currencies', () => { const s = fresh(); s.points = 20; s.coins = 30; assert.ok(upgrade(s, 'marta')); assert.deepEqual([s.points, s.coins, s.heroes.marta.level], [0, 0, 2]); assert.ok(!upgrade(s, 'marta')); });
test('a new day brings new quests, a new season resets the pass', () => {
  const s = fresh(); const d = dayNo(); tick(s, d); s.daily[0].done = true; s.bought.push('day-gift'); s.xp = 900; tick(s, d); assert.ok(s.daily[0].done);
  tick(s, d + 28); assert.ok(!s.daily[0].done); assert.equal(s.bought.length, 0); assert.equal(s.xp, 0); assert.equal(s.season, seasonNo(d + 28));
});
test('old saves keep fighters, levels and coins', () => { const s = migrate({ best: 55, glory: 40, coins: 777, hero: 'tuz', levels: { tuz: 4 } }, 'ru'); assert.ok(s.heroes.tuz.own && s.heroes.doc.own && !s.heroes.sova.own); assert.deepEqual([s.hero, s.heroes.tuz.level, s.coins, s.top, total(s)], ['tuz', 4, 777, 55, 40]); });
