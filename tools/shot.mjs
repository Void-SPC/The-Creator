// node tools/shot.mjs <out.png> <url path> [w] [h]  — needs `npm run dev`
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');
const [out, path, w = 1400, h = 800] = process.argv.slice(2);
const b = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const p = await b.newPage({ viewport: { width: +w, height: +h } });
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); }); p.on('pageerror', (e) => console.log('PAGE', e.message));
await p.goto('http://localhost:5173' + path);
await p.waitForFunction('window.ready', null, { timeout: 90000 }).catch(() => console.log('timeout'));
await p.waitForTimeout(300); await p.screenshot({ path: out }); await b.close();
