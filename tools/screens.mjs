// Photographs menu screens: node tools/screens.mjs <outprefix> <w> <h> <lang> <screen,screen:arg,...> [touch]
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, w, h, lang, list, touch] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await (await b.newContext({ viewport: { width: +w, height: +h }, hasTouch: !!touch, isMobile: !!touch, deviceScaleFactor: +(process.env.DPR ?? 1) })).newPage();
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); }); p.on('pageerror', (e) => console.log('PAGE', e.stack));
await p.goto('http://localhost:5173/'); await p.waitForFunction('window.ready', null, { timeout: 110000 });
await p.evaluate(async (l) => { const { setLang } = await import('/src/text.ts'); setLang(l); const s = dbg.save; s.lang = l; Object.assign(s, { coins: 1240, gems: 86, points: 310, top: 1280, xp: 760, safes: { small: 3, big: 1, ultra: 1 }, luck: 11, name: '' }); for (const i of ['harry', 'doc', 'tuz']) s.heroes[i].own = true; s.heroes.marta.ingots = 740; s.heroes.barney.ingots = 540; s.heroes.marta.level = 4; s.road = [0, 1, 2, 3, 4, 5]; dbg.ui.draw(true); }, lang);
for (const x of list.split(',')) {
  const [n, a] = x.split(':');
  await p.evaluate(([n, a]) => { if (n === 'side') dbg.ui.acts.menu(); else if (n === 'stats') dbg.ui.acts.stats(); else if (n === 'end') dbg.ui.result({ mode: 'gold', map: 'canyon', res: +a, sec: 90, kills: 4, damage: 9000, picked: 5, supers: 2, seats: [['marta', 0], ['barney', 0], ['doc', 0], ['tuz', 1], ['sova', 1], ['bolt', 1]].map(([b, t], i) => ({ b, t, n: 'Player ' + i, l: 3, s: 0, star: i === 1 })) }, { ingots: +a * 35, coins: 38, points: 10, xp: 40, quests: [], streak: 3, safe: a > 0 ? 'small' : undefined }); else if (n === 'loot') { dbg.save.safes[a] = 2; dbg.ui.go('open', a); setTimeout(() => dbg.ui.acts.crack(), 600); } else dbg.ui.go(n, a); }, [n, a]);
  await p.waitForTimeout(+(process.env.WAIT ?? 3500)); await p.screenshot({ path: `${out}${n}${a ?? ''}.png` });
  const over = await p.evaluate(() => { const R = (e) => e.getBoundingClientRect(), bad = []; document.querySelectorAll('#ui button, #ui h1, #ui h2, #pop button').forEach((e) => { if (e.scrollWidth > e.clientWidth + 6 && !e.closest('.home .passb')) bad.push(e.textContent.trim().slice(0, 30)); const r = R(e); if (!e.closest('.body,.lane,.side') && r.width && (r.left < -4 || r.right > innerWidth + 4 || r.top < -4 || r.bottom > innerHeight + 4)) bad.push('OUT ' + e.textContent.trim().slice(0, 30)); }); return bad; });
  if (over.length) console.log(lang, n, JSON.stringify(over));
}
await b.close();
