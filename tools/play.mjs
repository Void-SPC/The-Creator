// Drives the real UI like a player: menus, shop, battle controls, result. Fails loudly if anything does not respond.
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, mode, url = 'http://localhost:5173/'] = process.argv.slice(2), touch = mode !== 'desk', port = mode === 'port';
const [W, H] = { desk: [1000, 600], land: [844, 390], port: [390, 844] }[mode];
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const ctx = await b.newContext({ viewport: { width: W, height: H }, hasTouch: touch, isMobile: touch, locale: 'en-US' }), p = await ctx.newPage(); let bad = 0;
await p.addInitScript(() => { if (!localStorage.getItem('dust-and-powder-3')) localStorage.setItem('dust-and-powder-3', JSON.stringify({ v: 3, quality: 'low' })); Element.prototype.requestFullscreen = () => Promise.reject(); });
p.on('console', (m) => { if (m.type() === 'error') { bad++; console.log('ERR', m.text()); } }); p.on('pageerror', (e) => { bad++; console.log('PAGE', e.stack); });
await p.goto(url); await p.waitForFunction('window.ready', null, { timeout: 90000 });
// No GPU here: draw only the frames we photograph, so the game itself runs at full speed.
await p.evaluate(() => { const r = dbg.renderer, real = r.render.bind(r); window.draw = false; r.render = (s, c) => { if (window.draw) real(s, c); else { c.updateMatrixWorld(); } }; });
const shot = async (n) => { await p.evaluate(() => { window.draw = true; }); await p.waitForTimeout(700); await p.screenshot({ path: out + n }); await p.evaluate(() => { window.draw = false; }); };
const ok = (n, v) => { if (!v) bad++; console.log(mode, v ? 'ok  ' : 'FAIL', n); }, tap = (s) => (touch ? p.tap(s, { timeout: 5000 }) : p.click(s, { timeout: 5000 })), sv = (f) => p.evaluate(`dbg.save.${f}`);
const until = (f) => p.waitForFunction(f, null, { timeout: 9000 }).then(() => true, () => false);
// Menus.
await tap('[data-go=shop]'); const sum = 'dbg.save.coins + dbg.save.points + dbg.save.safes.small', c0 = await p.evaluate(sum); await tap('[data-do="buy:day-gift"]'); ok('daily gift pays', (await p.evaluate(sum)) > c0); if (await p.$('#pop [data-do=close]')) await tap('#pop [data-do=close]');
await p.evaluate("dbg.save.safes.big = 1; dbg.ui.go('home')"); await tap('[data-go=safes]'); await tap('[data-do="odds:big"]'); ok('safe shows its odds', (await p.textContent('#pop')).includes('14%')); await tap('#pop [data-do=close]');
await tap('[data-go="open:big"]'); await tap('[data-do=crack]'); ok('safe opens and shows its contents', await until("document.querySelectorAll('.loot').length >= 3") && (await sv('safes.big')) === 0); await tap('.open [data-go=home]'); await tap('[data-go=shop]');
await tap('header [data-go=home]'); await tap('[data-do=soon]'); ok('friends say soon', await until("document.querySelector('#toast.on')?.textContent.includes('soon')"));
await tap('[data-do=menu]'); await tap('[data-go=langs]'); await tap('[data-do="lang:ru"]'); ok('language switches', (await p.textContent('.playb').catch(() => '')) === 'ИГРАТЬ' || (await sv('lang')) === 'ru'); await p.evaluate("dbg.ui.acts.lang('en'); dbg.ui.go('home')");
{ const x = port ? W * 0.45 : W * 0.5, y = port ? H * 0.5 : H * 0.45; await (touch ? p.touchscreen.tap(x, y) : p.mouse.click(x, y)); } ok('tapping the hero opens their page', await until("dbg.ui.at === 'fighter'")); await p.evaluate("dbg.ui.go('home')");
await p.evaluate("dbg.save.heroes.barney.own = true"); await tap('[data-go^=fighters]'); await tap('[data-go="fighter:barney"]'); await tap('[data-do=select]'); ok('fighter selected', (await sv('hero')) === 'barney'); await p.evaluate("dbg.save.hero = 'marta'; dbg.ui.draw()");
await tap('[data-go=modes]'); await tap('[data-do="mode:knock"]'); ok('mode selected', (await sv('mode')) === 'knock'); await p.evaluate("dbg.save.mode = 'gold'; dbg.ui.draw()");
// First battle shows the controls once.
await tap('[data-do=play]'); await tap('[data-do=fight]'); await p.waitForFunction('dbg.battle?.ready', null, { timeout: 60000 }); await p.waitForTimeout(400); await p.evaluate(() => { dbg.battle.bots.length = 0; });
ok('no menu over the battle', await p.evaluate(() => document.getElementById('ui').hidden && document.getElementById('leave').hidden));
const st = () => p.evaluate(() => { const m = dbg.battle.me; return { x: m.x, z: m.z }; }), a = await st();
if (!touch) {
  await p.keyboard.down('KeyW'); await p.waitForTimeout(1300); await p.keyboard.up('KeyW'); ok('W moves up', (await st()).z < a.z - 0.4);
  await p.mouse.move(700, 200); await p.mouse.down(); ok('click fires', await until('dbg.battle.me.ammo < 2.5')); await p.mouse.up();
  await p.evaluate(() => { dbg.battle.me.charge = 1; }); await p.keyboard.down('Space'); await p.waitForTimeout(300); await p.keyboard.up('Space'); ok('Space casts super', await until('dbg.battle.me.charge < 1'));
} else {
  const cdp = await ctx.newCDPSession(p), LW = port ? H : W, LH = port ? W : H;
  // Points are given on the wide game screen and turned when the phone is upright.
  const T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => (port ? { x: W - y, y: x, id } : { x, y, id })) });
  const L = [LW * 0.2, LH * 0.7], R = [LW * 0.72, LH * 0.5];
  await T('touchStart', [[...L, 1]]); await T('touchMove', [[L[0], L[1] - 60, 1]]); await p.waitForTimeout(1300); ok('left stick moves up', (await st()).z < a.z - 0.4);
  await T('touchStart', [[L[0], L[1] - 60, 1], [...R, 2]]); await T('touchMove', [[L[0], L[1] - 60, 1], [R[0] + 40, R[1] - 40, 2]]); await shot('fight.png');
  await T('touchEnd', []); ok('right stick fires on release', await until('dbg.battle.me.ammo < 2.5'));
  await p.evaluate(() => { dbg.battle.me.charge = 1; }); const s = await p.locator('.stick.super').boundingBox(); await p.touchscreen.tap(s.x + s.width / 2, s.y + s.height / 2); ok('super button casts', await until('dbg.battle.me.charge < 1'));
}
await p.evaluate(() => { const w = dbg.battle.world; w.units[0].gold = 11; w.hold = { team: 0, left: 0.5 }; }); ok('result opens', await p.waitForSelector('.end', { timeout: 20000 }).then(() => true, () => false)); await shot('end.png');
ok('ingots awarded', (await sv('heroes.marta.ingots')) === 25); await tap('.end [data-go=home]'); ok('back home', await p.isVisible('.playb'));
await p.reload(); await p.waitForFunction('window.ready', null, { timeout: 90000 }); ok('progress survives reload', (await sv('heroes.marta.ingots')) === 25);
await b.close(); process.exit(bad ? 1 : 0);
