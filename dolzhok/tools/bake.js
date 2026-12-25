'use strict';
// node tools/bake.js <имя>  →  models/<имя>-lo.js (компьютер и обычный телефон) и <имя>-min.js (слабый телефон);  sh tools/bake.sh собирает всё
const { fs, path, mesh, pack } = require('./sculpt.js'), H = require('./heroes.js'), B = require('./beast.js');
const n = process.argv[2], dir = path.join(__dirname, '../models');
const save = (q, o) => { let t = 0; for (const k in o) t += o[k].t / 3; fs.writeFileSync(path.join(dir, n + '-' + q + '.js'), '// Собрано tools/bake.js, руками не править\n(window.MODELS=window.MODELS||{})[' + JSON.stringify(n) + ']=' + JSON.stringify(o) + ';\n'); console.log(n, q, t, 'треугольников'); };
if (n === 'snow') { // Подснежник: берём сетки прошлой игры и добавляем пустые маски цвета
  const P = path.join(__dirname, '../../podsnezhnik'), fix = p => { const u = Buffer.from(p.d, 'base64'), v = p.n, at = v * 6 + p.t * (v > 65535 ? 4 : 2) + v * 3 + v * 4; return { ...p, d: Buffer.concat([u.subarray(0, at), Buffer.alloc(v * 4), u.subarray(at)]).toString('base64') }; };
  global.window = {}; eval(fs.readFileSync(P + '/js/models-lo.js', 'utf8')); const M = window.MODELS; save('lo', { body: fix(M.monBody), head: fix(M.monHead), jaw: fix(M.monJaw) });
  const src = fs.readFileSync(P + '/tools/bake.js', 'utf8').split('const only =')[0], S = new Function('require', '__dirname', src + ';return { parts, pack, mesh };')(require, P + '/tools'), o = {};
  for (const [k, f, c] of [['body', 'monBody', .062], ['head', 'monHead', .034], ['jaw', 'monJaw', .032]]) { const p = S.pack(S.mesh(S.parts[f][0](), c)); p.bones = M[f].bones; o[k] = fix(p); } save('min', o);
} else {
  const parts = n === 'beast' ? { body: [B.beastBody, .029, .068], head: [() => B.beastHead(false), .018, .046], jaw: [() => B.beastHead(true), .018, .046] } : n === 'ushanka' ? { hat: [H.hat, .014, .032] } : { body: [H[n][0], .0225, .050], head: [H[n][1], n === 'ron' || n === 'pel' ? .0135 : .0102, n === 'ron' || n === 'pel' ? .031 : .0235] };
  for (const [i, q] of ['lo', 'min'].entries()) { const o = {}; for (const k in parts) { const M = parts[k][0](), p = pack(mesh(M, parts[k][i + 1])); p.bones = M.bones; o[k] = p; } save(q, o); }
}
