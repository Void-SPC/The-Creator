// Photographs a battle at chosen seconds: node tools/battle.mjs <outprefix> <mode> <hero> <w> <h> <sec,sec,...> [touch]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, mode, hero, w, h, times, touch] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: +w, height: +h }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: +(process.env.DPR ?? 1) })).newPage();
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); }); p.on('pageerror', (e) => console.log('PAGE', e.stack));
if (process.env.HOURS) await p.addInitScript((h) => { const n = Date.now; Date.now = () => n() + h * 36e5; }, +process.env.HOURS);
await p.goto('http://localhost:5173/'); await p.waitForFunction('window.ready', null, { timeout: 110000 });
await p.evaluate(async ([m, id]) => { Object.assign(dbg.save, { mode: m, hero: id, games: 1 }); dbg.save.heroes[id].own = true; await dbg.play(false); }, [mode, hero]);
await p.evaluate(async () => {
  const { Bot } = await import('/src/sim/bots.ts'); const B = dbg.battle, bot = new Bot(B.world, B.me, 0.7);
  // Skip ahead without rendering, letting a bot drive the hero.
  window.skip = (t) => { while (B.world.time < t && !B.world.over) { bot.update(1 / 60); B.bots.forEach((x) => x.update(1 / 60)); B.world.step(); B.view.onEvents(B.world.events); B.react(B.world.events); B.view.fx.update(1 / 60); } };
});
let i = 0;
for (const t of times.split(',')) { if (process.env.EVAL) await p.evaluate(process.env.EVAL); await p.evaluate((x) => skip(x), +t); await p.waitForTimeout(1300); await p.screenshot({ path: `${out}${i++}.png` }); }
if (process.env.END) { await p.evaluate(() => skip(400)); await p.waitForTimeout(1500); await p.screenshot({ path: `${out}end1.png` }); await p.waitForSelector('.end', { timeout: 50000 }); await p.waitForTimeout(3500); await p.screenshot({ path: `${out}end2.png` }); }
await b.close();
