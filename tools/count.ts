import { buildBrawler, BONES } from '../src/models/brawlers.ts';
import { mesh } from '../src/models/mesher.ts';
import { BRAWLER_IDS } from '../src/sim/brawlers.ts';
for (const id of BRAWLER_IDS) for (const c of [0.055, 0.034, 0.0125]) { const t = performance.now(); const m = buildBrawler(id); const r = mesh(m.sculpt.parts, c, BONES); console.log(id, c, 'parts', m.sculpt.parts.length, 'tris', r.tris, (performance.now() - t).toFixed(0) + 'ms'); }
