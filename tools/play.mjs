// Drives the real UI: menu, story, mouse and keyboard, then touch. Fails loudly if anything does not respond.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, mode, url = 'http://localhost:5173/'] = process.argv.slice(2), touch = mode !== 'desk';
const size = { desk: [1000, 600], land: [844, 390], port: [390, 844] }[mode];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ deviceScaleFactor: 1, viewport: { width: size[0], height: size[1] }, hasTouch: touch, isMobile: touch }), p = await ctx.newPage(); let bad = 0;
// Software rendering is slow, so play on the fast graphics preset.
await p.addInitScript(() => localStorage.setItem('dust-and-powder-1', JSON.stringify({ quality: 'low' })));
p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('ERR', m.text()); } }); p.on('pageerror', (e) => { bad++; console.log('PAGE', e.stack); });
await p.goto(url); await p.waitForFunction('window.ready', null, { timeout: 90000 }); 
// No GPU here: draw only the frames we photograph, so the game itself runs at full speed.
await p.evaluate(() => { const r = dbg.renderer, real = r.render.bind(r); window.draw = false; r.render = (s, c) => { if (window.draw) real(s, c); }; });
const shot = async (n) => { await p.evaluate(() => { window.draw = true; }); await p.waitForTimeout(900); await p.screenshot({ path: out + n }); await p.evaluate(() => { window.draw = false; }); };
await shot('menu.png');
const ok = (n, v) => { if (!v) bad++; console.log(mode, v ? 'ok  ' : 'FAIL', n); };
ok('no sideways overflow', await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
await p.click('#open-story'); await shot('story.png'); await p.click('[data-close]');
await p.click('#map-next'); await p.click('#play'); await p.waitForFunction('dbg.battle?.ready', null, { timeout: 60000 }); await p.waitForTimeout(500);
const st = () => p.evaluate(() => { const m = dbg.battle.me; return { x: m.x, z: m.z, ammo: m.ammo, charge: m.charge, shots: dbg.battle.world.shots.length, t: dbg.battle.world.time }; });
await p.evaluate(() => { window.draw = true; }); await p.waitForTimeout(900); console.log(mode, 'scene', await p.evaluate(() => { const i = dbg.renderer.info.render; return `${i.calls} draw calls, ${i.triangles} triangles`; })); await p.evaluate(() => { window.draw = false; });
const until = (f) => p.waitForFunction(f, null, { timeout: 9000 }).then(() => true, () => false);
await p.evaluate(() => { dbg.battle.bots.length = 0; });
const a = await st();
if (!touch) {
  await p.keyboard.down('KeyW'); await p.waitForTimeout(1500); await p.keyboard.up('KeyW'); ok('W moves up', (await st()).z < a.z - 0.4);
  await p.mouse.move(700, 200); await p.mouse.down(); ok('click fires', await until('dbg.battle.me.ammo < 2.5')); await p.mouse.up();
  await p.evaluate(() => { dbg.battle.me.charge = 1; }); await p.keyboard.down('Space'); await p.waitForTimeout(300); await p.keyboard.up('Space'); ok('Space casts super', await until('dbg.battle.me.charge < 1'));
  await p.keyboard.press('Escape'); await p.waitForTimeout(200); const t0 = (await st()).t; await p.waitForTimeout(500); ok('Esc pauses', (await st()).t === t0); await p.click('#resume'); ok('resume works', await until(`dbg.battle.world.time > ${t0}`));
} else {
  const c = await ctx.newCDPSession(p), T = (type, pts) => c.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
  const [W, H] = size, L = [W * 0.2, H * 0.75], R = [W * 0.6, H * 0.6];
  await T('touchStart', [[...L, 1]]); await T('touchMove', [[L[0], L[1] - 60, 1]]); await p.waitForTimeout(1500); ok('left stick moves', (await st()).z < a.z - 0.4);
  await T('touchStart', [[L[0], L[1] - 60, 1], [...R, 2]]); await T('touchMove', [[L[0], L[1] - 60, 1], [R[0] + 40, R[1] - 40, 2]]); await shot('fight.png');
  // CDP only ends all touches at once, which lifts the aiming finger too.
  await T('touchEnd', []); ok('right stick fires on release', await until('dbg.battle.me.ammo < 2.5'));
  await p.evaluate(() => { dbg.battle.me.charge = 1; }); const s = await p.locator('.stick.super').boundingBox(); await p.touchscreen.tap(s.x + s.width / 2, s.y + s.height / 2); ok('super button casts', await until('dbg.battle.me.charge < 1'));
}
await p.evaluate(() => { const w = dbg.battle.world; w.units[0].gold = 11; w.hold = { team: 0, left: 0.5 }; }); await p.waitForSelector('#again', { timeout: 40000 }); await shot('end.png');
ok('glory awarded', (await p.evaluate(() => dbg.save.glory)) === 10); await p.click('#home'); await p.waitForTimeout(500); ok('back to menu', await p.isVisible('#play'));
await b.close(); process.exit(bad ? 1 : 0);
