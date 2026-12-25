'use strict';
// Скульптор: лепит персонажей из полей расстояний (SDF), превращает в сетки со скелетом
// и складывает в js/models-hi.js (компьютер) и js/models-lo.js (телефон).  node tools/bake.js
const fs = require('fs'), path = require('path');
const V = (x, y, z) => [x, y, z], hyp = Math.hypot, cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t, ss = (a, b, x) => { const t = cl((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const hs = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function n3(x, y, z) { const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), L = mix; return L(L(L(hs(i, j, k), hs(i + 1, j, k), u), L(hs(i, j + 1, k), hs(i + 1, j + 1, k), u), v), L(L(hs(i, j, k + 1), hs(i + 1, j, k + 1), u), L(hs(i, j + 1, k + 1), hs(i + 1, j + 1, k + 1), u), v), w); }
const hex = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];

// ── примитивы. o: {c цвет, r шероховатость, b кость, k мягкость, sub вычитание, dis смещение, col функция цвета}
const cone = (a, b, r1, r2, o) => { const ba = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l2 = ba[0] ** 2 + ba[1] ** 2 + ba[2] ** 2 || 1e-9, m = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; return { ...o, m, R: Math.sqrt(l2) / 2 + Math.max(r1, r2), f: (x, y, z) => { const px = x - a[0], py = y - a[1], pz = z - a[2], t = cl((px * ba[0] + py * ba[1] + pz * ba[2]) / l2); return hyp(px - ba[0] * t, py - ba[1] * t, pz - ba[2] * t) - mix(r1, r2, t); } }; };
const ell = (c, r, o, rot = [0, 0, 0]) => { const [cx, sx, cy, sy, cz, sz] = [Math.cos(rot[0]), Math.sin(rot[0]), Math.cos(rot[1]), Math.sin(rot[1]), Math.cos(rot[2]), Math.sin(rot[2])]; return { ...o, m: c, R: Math.max(...r), f: (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; let a = cz * x + sz * y, b = -sz * x + cz * y; x = a; y = b; a = cy * x - sy * z; b = sy * x + cy * z; x = a; z = b; a = cx * y + sx * z; b = -sx * y + cx * z; y = a; z = b; const k0 = hyp(x / r[0], y / r[1], z / r[2]), k1 = hyp(x / r[0] ** 2, y / r[1] ** 2, z / r[2] ** 2); return k1 < 1e-9 ? -Math.min(...r) : k0 * (k0 - 1) / k1; } }; };
const tor = (c, R, r, o, sx = 1, sz = 1, tilt = 0) => { const ct = Math.cos(tilt), st = Math.sin(tilt); return { ...o, m: c, R: R * Math.max(sx, sz) + r, f: (x, y, z) => { x -= c[0]; y -= c[1]; z -= c[2]; const Y = ct * y + st * z, Z = -st * y + ct * z; const q = hyp(x / sx, Z / sz) - R; return hyp(q, Y) - r; } }; };

function model(prims, bones) {
  const ev = (x, y, z, out) => {
    let d = 1e3, cr = 1, cg = 1, cb = 1, ro = .8; const W = out && (out.w = {});
    for (const p of prims) {
      const bd = hyp(x - p.m[0], y - p.m[1], z - p.m[2]) - p.R; const k = p.k || .004; if (bd > Math.max(d, 0) + k * 1.5 + .05 && !out) continue; if (out && bd > .22) continue;
      let q = p.f(x, y, z); if (p.dis && q < .06) q += p.dis(x, y, z, q);
      if (p.sub) { const h = cl(.5 - .5 * (d + q) / k); d = mix(d, -q, h) + k * h * (1 - h); if (out && p.c != null) { const c = hex(p.c), t = h; cr = mix(cr, c[0], t); cg = mix(cg, c[1], t); cb = mix(cb, c[2], t); if (p.r != null) ro = mix(ro, p.r, t); } }
      else { const h = d > 900 ? 1 : cl(.5 + .5 * (d - q) / k); d = (d > 900 ? q : mix(d, q, h)) - k * h * (1 - h); if (out) { const c = p.col ? p.col(x, y, z) : hex(p.c), hc = d > 900 ? 1 : ss(.25, .75, h); cr = mix(cr, c[0], hc); cg = mix(cg, c[1], hc); cb = mix(cb, c[2], hc); ro = mix(ro, c[3] ?? p.r ?? .85, hc); const e = Math.exp(-Math.max(q, -.02) / (p.s || .03)); const B = Array.isArray(p.b) ? p.b : [p.b || 0]; for (const b of B) W[b] = (W[b] || 0) + e / B.length; } }
    }
    if (out) { out.c = [cr, cg, cb]; out.r = ro; } return d;
  }; return { ev, prims, bones };
}
function mesh(M, cell, soft = 0) {
  let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (const p of M.prims) if (!p.sub) for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], p.m[i] - p.R - .03); hi[i] = Math.max(hi[i], p.m[i] + p.R + .03); }
  const N = [0, 1, 2].map(i => Math.ceil((hi[i] - lo[i]) / cell / 8) * 8 + 1), [nx, ny, nz] = N, F = new Float32Array(nx * ny * nz).fill(1), at = (i, j, k) => (k * ny + j) * nx + i, B = 8, dg = B * cell * .5 * 1.75;
  for (let K = 0; K < nz; K += B) for (let J = 0; J < ny; J += B) for (let I = 0; I < nx; I += B) { const c = M.ev(lo[0] + (I + 4) * cell, lo[1] + (J + 4) * cell, lo[2] + (K + 4) * cell); const skip = Math.abs(c) > dg + .035; for (let k = K; k < Math.min(K + B, nz); k++) for (let j = J; j < Math.min(J + B, ny); j++) for (let i = I; i < Math.min(I + B, nx); i++) F[at(i, j, k)] = skip ? c : M.ev(lo[0] + i * cell, lo[1] + j * cell, lo[2] + k * cell); }
  const id = new Int32Array(F.length).fill(-1), P = [], T = [], ED = []; for (let a = 0; a < 8; a++) for (const b of [1, 2, 4]) if (!(a & b)) ED.push([a, a | b]);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) { let s = 0; const v = []; for (let q = 0; q < 8; q++) { const f = F[at(i + (q & 1), j + (q >> 1 & 1), k + (q >> 2))]; v.push(f); if (f < 0) s++; } if (!s || s === 8) continue; let x = 0, y = 0, z = 0, c = 0; for (const [a, b] of ED) if (v[a] < 0 !== v[b] < 0) { const t = v[a] / (v[a] - v[b]); x += mix(a & 1, b & 1, t); y += mix(a >> 1 & 1, b >> 1 & 1, t); z += mix(a >> 2, b >> 2, t); c++; } id[at(i, j, k)] = P.length; P.push([lo[0] + (i + x / c) * cell, lo[1] + (j + y / c) * cell, lo[2] + (k + z / c) * cell]); }
  const qd = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; f ? T.push(a, b, c, a, c, d) : T.push(a, c, b, a, d, c); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) { const s = F[at(i, j, k)] < 0; if (s !== F[at(i + 1, j, k)] < 0) qd(id[at(i, j - 1, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i, j - 1, k)], s); if (s !== F[at(i, j + 1, k)] < 0) qd(id[at(i - 1, j, k - 1)], id[at(i, j, k - 1)], id[at(i, j, k)], id[at(i - 1, j, k)], !s); if (s !== F[at(i, j, k + 1)] < 0) qd(id[at(i - 1, j - 1, k)], id[at(i, j - 1, k)], id[at(i, j, k)], id[at(i - 1, j, k)], s); }
  // подтягиваем вершины к поверхности, берём точные нормали поля
  const out = { P: [], N: [], C: [], R: [], B: [], W: [], T };
  const e = Math.max(.0016, cell * .35); for (const p of P) { let g; for (let it = 0; it < 2; it++) { const d = M.ev(...p); g = [M.ev(p[0] + e, p[1], p[2]) - M.ev(p[0] - e, p[1], p[2]), M.ev(p[0], p[1] + e, p[2]) - M.ev(p[0], p[1] - e, p[2]), M.ev(p[0], p[1], p[2] + e) - M.ev(p[0], p[1], p[2] - e)]; const l = hyp(...g) || 1; g = g.map(v => v / l); const m = cl(d, -cell * .5, cell * .5); if (it === 0) for (let i = 0; i < 3; i++) p[i] -= g[i] * m; }
    const o = {}; M.ev(p[0], p[1], p[2], o); let ao = 1; for (const h of [.03, .08]) ao -= cl((h - M.ev(p[0] + g[0] * h, p[1] + g[1] * h, p[2] + g[2] * h)) / h) * .3; const w = Object.entries(o.w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((a, b) => a + b[1], 0) || 1; while (w.length < 4) w.push([0, 0]);
    out.P.push(...p); out.N.push(...g); out.C.push(...o.c.map(v => cl(v * ao))); out.R.push(o.r); out.B.push(...w.map(q => +q[0])); out.W.push(...w.map(q => q[1] / s)); }
  return out;
}
function pack(m) { // квантуем: позиция 16 бит, остальное 8
  const n = m.P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.P.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }); const big = n > 65535, buf = Buffer.alloc(n * 6 + n * 3 + n * 4 + n * 8 + m.T.length * (big ? 4 : 2)); let o = 0;
  m.P.forEach((v, i) => { buf.writeUInt16LE(Math.round((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3]) * 65535), o); o += 2; }); m.T.forEach(v => { big ? buf.writeUInt32LE(v, o) : buf.writeUInt16LE(v, o); o += big ? 4 : 2; });
  m.N.forEach(v => { buf.writeInt8(Math.round(cl(v, -1, 1) * 127), o++); }); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) buf[o++] = Math.round(m.C[i * 3 + k] * 255); buf[o++] = Math.round(cl(m.R[i]) * 255); } m.B.forEach(v => buf[o++] = v); for (let i = 0; i < n; i++) { let s = 255; for (let k = 3; k > 0; k--) { const v = Math.round(m.W[i * 4 + k] * 255); buf[o + k] = v; s -= v; } buf[o] = s; o += 4; }
  return { n, t: m.T.length, lo, hi, d: buf.toString('base64') };
}

// ═════ ДВОРНИК
const HB = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, legL: 11, shinL: 12, footL: 13, legR: 14, shinR: 15, footR: 16 };
const HJ = [[0, .95, 0, -1], [0, 1.08, 0, 0], [0, 1.27, -.005, 1], [0, 1.49, -.015, 2], [0, 1.565, 0, 3], [.185, 1.435, -.015, 2], [.335, 1.20, -.02, 5], [.465, .985, .02, 6], [-.185, 1.435, -.015, 2], [-.335, 1.20, -.02, 8], [-.465, .985, .02, 9], [.10, .92, 0, 0], [.115, .50, .015, 11], [.12, .10, -.03, 12], [-.10, .92, 0, 0], [-.115, .50, .015, 14], [-.12, .10, -.03, 15]];
const puff = (dir, freq, a) => (x, y, z) => { const t = (x * dir[0] + y * dir[1] + z * dir[2]) * freq; return a * (1 - Math.pow(Math.abs(Math.sin(t)), .55)) - a * .5 - (n3(x * 26, y * 26, z * 26) - .5) * a * .9; };
const crum = (a, f = 17) => (x, y, z) => { const n = n3(x * f, y * f * 1.7, z * f), m = n3(x * f * 2.3 + 5, y * f * 3.1, z * f * 2.3); return -a * (1 - Math.abs(n * 2 - 1)) * 1.1 - a * .4 * m + a * .6; };
function heroBody(lod) {
  const navy = 0x27324a, P = [], pantC = 0x3f4038, felt = 0x4b4946, mit = 0x5a3b26;
  const vest = (x, y, z) => { // оранжевый жилет со светоотражающими полосами
    const str = (Math.abs(y - 1.05) < .022 || Math.abs(y - 1.19) < .022) || (Math.abs(Math.abs(x) - .105) < .02 && y > 1.19); if (Math.abs(x) < .006 && z > 0) return [.12, .12, .13, .5]; return str ? [.93, .95, .92, .22] : [.96, .33, .05, .72]; };
  P.push(ell([0, .99, 0], [.182, .15, .137], { c: navy, b: HB.hips, k: .05, dis: puff([0, 1, 0], 38, .010) }));
  P.push(ell([0, 1.13, .008], [.182, .19, .142], { c: navy, b: HB.spine, k: .05, dis: crum(.005) })); P.push(ell([0, 1.33, -.005], [.197, .19, .137], { c: navy, b: HB.chest, k: .05, dis: crum(.005) }));
  for (const s of [1, -1]) { const L = s > 0, A = L ? HB.armL : HB.armR, F = A + 1, H = A + 2, T = L ? HB.legL : HB.legR;
    P.push(ell([s * .165, 1.435, -.012], [.085, .075, .085], { c: navy, b: [A, HB.chest], k: .05 }));
    P.push(cone([s * .185, 1.43, -.015], [s * .335, 1.20, -.02], .079, .068, { c: navy, b: A, k: .03, dis: puff([s * .54, -.84, 0], 44, .011) })); P.push(cone([s * .335, 1.20, -.02], [s * .455, 1.0, .015], .067, .054, { c: navy, b: F, k: .03, dis: puff([s * .54, -.84, 0], 44, .010) }));
    P.push(tor([s * .452, 1.005, .013], .043, .017, { c: 0x1a1d26, b: F, k: .008 }, 1, 1)); 
    P.push(ell([s * .487, .935, .03], [.041, .062, .052], { c: mit, b: H, k: .018, dis: crum(.003, 30) }, [0, 0, s * .45])); P.push(cone([s * .505, .895, .03], [s * .515, .862, .042], .043, .034, { c: mit, b: H, k: .02 })); P.push(cone([s * .465, .945, .06], [s * .462, .895, .092], .021, .018, { c: mit, b: H, k: .012 })); P.push(tor([s * .463, .975, .022], .040, .020, { c: 0xcdbfa4, b: H, k: .008, dis: crum(.007, 60) }));
    P.push(cone([s * .095, .93, 0], [s * .115, .50, .012], .098, .073, { c: pantC, b: T, k: .035, dis: crum(.008, 13) })); P.push(cone([s * .115, .50, .012], [s * .12, .30, -.01], .074, .080, { c: pantC, b: T + 1, k: .03, dis: crum(.008, 13) }));
    P.push(cone([s * .118, .385, -.008], [s * .12, .10, -.025], .083, .066, { c: felt, b: T + 1, k: .006, dis: crum(.004, 22) })); P.push(tor([s * .118, .385, -.008], .076, .012, { c: 0x5b5853, b: T + 1, k: .01 })); P.push(ell([s * .125, .072, .055], [.062, .062, .135], { c: felt, b: T + 2, k: .04 }));
    P.push(ell([s * .125, .030, .05], [.071, .036, .152], { c: 0x141416, r: .35, b: T + 2, k: .006 })); P.push(ell([s * .12, .035, -.06], [.066, .045, .062], { c: 0x141416, r: .35, b: T + 2, k: .02 })); }
  // подол куртки, жилет, мех воротника
  P.push(cone([0, .90, 0], [0, .955, 0], .172, .17, { c: navy, b: HB.hips, k: .012, dis: (x, y, z) => .055 * Math.abs(z) * 0 + (y < .845 ? (.845 - y) * 2.5 : 0) + crum(.006)(x, y, z) }));
  P.push({ ...ell([0, 1.19, 0], [.207, .245, .155], { col: vest, c: 0xff5a10, k: .004, b: [HB.spine, HB.chest], dis: (x, y, z) => crum(.007, 11)(x, y, z) + (y < 1.0 ? (1.0 - y) * 3 : 0) }) }); P.push(ell([0, 1.345, -.004], [.202, .165, .146], { col: vest, c: 0xff5a10, k: .012, b: HB.chest, dis: crum(.006, 12) }));
  P.push(tor([0, 1.505, -.008], .092, .036, { c: 0xb79b78, r: .97, b: [HB.chest, HB.neck], k: .008, dis: (x, y, z) => -.014 * n3(x * 75, y * 55, z * 75) - .012 * n3(x * 150, y * 100, z * 150) + .008 }, 1.08, 1, -.18));
  // карманы, рация
  for (const s of [1, -1]) P.push(ell([s * .105, 1.06, .142], [.052, .042, .016], { c: 0xc93f06, b: HB.spine, k: .006 })); P.push(cone([.115, 1.335, .137], [.115, 1.385, .132], .020, .020, { c: 0x111214, r: .4, b: HB.chest, k: .003 })); P.push(cone([.128, 1.39, .13], [.128, 1.47, .122], .005, .004, { c: 0x111214, r: .4, b: HB.chest, k: .003 }));
  return model(P, HJ);
}
function heroHead() {
  const skin = 0xc98f74, sk2 = 0xb8745c, P = [], b = HB.head, o = { c: skin, r: .55, b, k: .022 };
  const sc = (x, y, z) => { // кожа: румянец на носу и щеках, щетина
    let c = hex(skin), y0 = y - 1.655; const red = Math.exp(-((x / .022) ** 2 + ((y0 + .018) / .02) ** 2 + ((z - .125) / .03) ** 2)) + .75 * Math.exp(-(((Math.abs(x) - .05) / .024) ** 2 + ((y0 + .022) / .022) ** 2)) * ss(.03, .07, z); c = c.map((v, i) => mix(v, [.80, .33, .28][i], cl(red * .75))); const st = ss(-.022, -.05, y0) * ss(-.03, .03, z) * (.22 + .26 * n3(x * 400, y * 400, z * 400)); c = c.map((v, i) => mix(v, [.33, .27, .25][i], cl(st))); const n = n3(x * 60, y * 60, z * 60) - .5; return [...c.map(v => v * (1 + n * .14)), .55]; }; o.col = sc;
  P.push(cone([0, 1.49, -.012], [0, 1.60, .0], .060, .056, { ...o, b: [HB.neck, HB.head], k: .03 }));
  P.push(ell([0, 1.695, -.012], [.077, .092, .098], o)); P.push(ell([0, 1.655, .035], [.066, .078, .066], o)); P.push(ell([0, 1.588, .055], [.043, .030, .043], { ...o, k: .035 })); P.push(ell([0, 1.574, .083], [.022, .018, .018], { ...o, k: .022 }));
  for (const s of [1, -1]) { P.push(ell([s * .043, 1.640, .066], [.027, .021, .024], { ...o, k: .02 })); P.push(ell([s * .052, 1.598, .03], [.022, .036, .038], { ...o, k: .025 })); P.push(ell([s * .032, 1.697, .083], [.029, .0095, .015], { ...o, k: .014 }, [0, s * -.25, s * -.10])); }
  for (const s of [1, -1]) P.push(ell([s * .032, 1.671, .098], [.021, .0145, .017], { sub: true, k: .013, c: 0x8d4f43 }));
  // глаза и веки
  for (const s of [1, -1]) { P.push(ell([s * .031, 1.671, .078], [.0142, .0142, .0142], { b, k: .0012, r: .08, c: 0xffffff, col: (x, y, z) => { const d = hyp(x - s * .0305, y - 1.6705) * (z > .08 ? 1 : 9); return d < .0032 ? [.02, .02, .02, .05] : d < .0068 ? [.24, .37, .42, .08] : [.82, .77, .73, .15]; } })); P.push(ell([s * .031, 1.6795, .0795], [.0195, .0078, .0152], { ...o, k: .004, col: (x, y, z) => [.66, .41, .34, .5] }, [.25, 0, s * -.12])); P.push(ell([s * .031, 1.6585, .0785], [.0185, .0068, .0140], { ...o, k: .006, col: () => [.63, .39, .37, .5] }, [-.2, 0, 0])); P.push(ell([s * .032, 1.7015, .0975], [.0245, .0062, .0080], { b, c: 0x3a2a20, r: .95, k: .004, dis: (x, y, z) => -.004 * n3(x * 420, y * 160, z * 200) + .001 }, [0, s * .25, s * -.17])); }
  // нос-картошка, губы, усы
  P.push(cone([0, 1.688, .092], [0, 1.644, .119], .0105, .0145, { ...o, k: .014 })); P.push(ell([0, 1.638, .121], [.0165, .0145, .0160], { ...o, k: .009 })); for (const s of [1, -1]) { P.push(ell([s * .0145, 1.635, .112], [.0098, .0088, .0105], { ...o, k: .006 })); P.push(ell([s * .0075, 1.6265, .119], [.0042, .003, .005], { sub: true, k: .003, c: 0x4a221c })); }
  P.push(ell([0, 1.6015, .0985], [.0235, .0058, .0095], { b, c: 0x9e5248, r: .4, k: .006 })); P.push(ell([0, 1.5905, .0965], [.0205, .0066, .0095], { b, c: 0xa85a4f, r: .4, k: .006 })); P.push(ell([0, 1.5965, .108], [.021, .0014, .008], { sub: true, k: .002, c: 0x3a1512 }));
  for (const s of [1, -1]) { const w = { b, c: 0x4a3526, r: .95, k: .006, dis: (x, y, z) => -.005 * n3(x * 330, y * 90, z * 200) + .001 }; P.push(cone([s * .004, 1.6135, .114], [s * .026, 1.6085, .103], .0085, .0075, w)); P.push(cone([s * .026, 1.6085, .103], [s * .039, 1.591, .086], .0072, .0030, w)); P.push(ell([s * .083, 1.652, -.005], [.010, .030, .019], { ...o, k: .008 }, [0, s * .35, 0])); }
  P.push(ell([0, 1.705, -.026], [.081, .088, .094], { b, c: 0x3f2d22, r: .95, k: .004, dis: (x, y, z) => (z > .035 - (y - 1.70) * .2 ? (z - (.035 - (y - 1.70) * .2)) * 1.6 : 0) + (y < 1.63 ? (1.63 - y) * 1.5 : 0) - .006 * n3(x * 160, y * 70, z * 160) }));
  return model(P, HJ);
}
function hat() { // ушанка, начало координат — центр головы
  const P = [], fur = (a = 1) => (x, y, z) => -.013 * a * n3(x * 62, y * 44, z * 62) - .006 * a * n3(x * 125, y * 80, z * 125) + .008, F = { c: 0x7a5a3e, r: .97, b: 0, k: .012, col: (x, y, z) => { const n = n3(x * 110, y * 75, z * 110); return [mix(.29, .62, n), mix(.20, .47, n), mix(.13, .33, n), .97]; } }, C = { c: 0x2b2f2a, r: .8, b: 0, k: .02, dis: crum(.004, 25) };
  P.push(ell([0, .078, -.012], [.098, .083, .112], C)); P.push(ell([0, .055, .085], [.075, .040, .030], { ...F, dis: fur() }, [-.25, 0, 0])); P.push(tor([0, .040, -.012], .096, .026, { ...F, dis: fur() }, .93, 1.12, .06));
  for (const s of [1, -1]) { P.push(ell([s * .099, -.010, -.008], [.024, .076, .050], { ...F, dis: fur() }, [0, 0, s * .10])); P.push(cone([s * .108, -.078, .0], [s * .112, -.135, .008], .0035, .0035, { c: 0x1c1c1c, b: 0, k: .002 })); }
  P.push(ell([0, .068, .117], [.013, .013, .004], { c: 0xb0202a, r: .25, b: 0, k: .001 })); P.push(ell([0, -.005, -.105], [.07, .05, .025], { ...F, dis: fur() })); P.push(ell([0, .0, -.005], [.079, .085, .094], { sub: true, k: .006, c: 0x1c1410 })); return model(P, [[0, 0, 0, -1]]);
}

// ═════ ПОДСНЕЖНИК
const MB = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, armL: 6, foreL: 7, handL: 8, finL: 9, armR: 10, foreR: 11, handR: 12, finR: 13, legL: 14, shinL: 15, footL: 16, legR: 17, shinR: 18, footR: 19 };
const MJ = [[0, 1.05, 0, -1], [0, 1.28, 0, 0], [0, 1.62, 0, 1], [0, 1.93, .06, 2], [0, 2.10, .14, 3], [0, 2.09, .13, 4], [.30, 1.84, 0, 2], [.72, 1.38, -.03, 6], [1.08, .86, .03, 7], [1.16, .72, .05, 8], [-.30, 1.84, 0, 2], [-.72, 1.38, -.03, 10], [-1.08, .86, .03, 11], [-1.16, .72, .05, 12], [.15, 1.0, 0, 0], [.19, .54, .06, 14], [.20, .09, -.04, 15], [-.15, 1.0, 0, 0], [-.19, .54, .06, 17], [-.20, .09, -.04, 18]];
const mskin = (x, y, z) => { const n = n3(x * 7, y * 7, z * 7), m = n3(x * 38, y * 38, z * 38), v = Math.pow(1 - Math.abs(n3(x * 11 + 4, y * 9, z * 11) * 2 - 1), 9); let c = [mix(.36, .60, n), mix(.44, .66, n), mix(.53, .74, n)]; c = c.map((q, i) => mix(q, [.23, .20, .40][i], v * .7) * (.82 + .32 * m)); return [...c, mix(.35, .62, m)]; };
const sinew = a => (x, y, z) => -a * (1 - Math.abs(n3(x * 24, y * 9, z * 24) * 2 - 1)) + a * .5 - a * .25 * n3(x * 70, y * 70, z * 70);
function monBody() {
  const P = [], S = { c: 0x8899aa, col: mskin, k: .045 }; const hair = (a, b, r, bone) => P.push(cone(a, b, r, .003, { b: bone, k: .012, r: .7, c: 0xffffff, s: .05, col: (x, y, z) => { const t = cl((a[1] - y) / (a[1] - b[1] + .001)); return [mix(.42, .87, t), mix(.45, .92, t), mix(.52, .98, t), mix(.95, .25, t)]; }, dis: (x, y, z) => -.006 * n3(x * 120, y * 24, z * 120) }));
  P.push(ell([0, 1.04, 0], [.17, .13, .125], { ...S, b: 0 })); P.push(cone([0, 1.08, -.01], [0, 1.42, .0], .105, .125, { ...S, b: 1, dis: sinew(.012) }));
  P.push(ell([0, 1.66, .01], [.255, .285, .19], { ...S, b: 2, k: .07, dis: (x, y, z) => .017 * Math.sin((y + Math.abs(x) * .55) * 62) * ss(.02, .10, Math.abs(x)) * ss(1.92, 1.80, y) * (z > -.05 ? 1 : .4) })); P.push(ell([0, 1.40, .12], [.12, .12, .07], { sub: true, k: .10 }));
  for (let i = 0; i < 11; i++) { const y = 1.06 + i * .085, z = -.11 - .085 * Math.sin((i / 10) * Math.PI); P.push(ell([0, y, z], [.022, .030, .034], { ...S, b: y < 1.18 ? 0 : y < 1.5 ? 1 : 2, k: .02 })); }
  P.push(cone([0, 1.85, 0], [0, 2.08, .10], .10, .085, { ...S, b: [2, 3], dis: sinew(.014) }));
  for (const s of [1, -1]) { const A = s > 0 ? 6 : 10, T = s > 0 ? 14 : 17; P.push(ell([s * .15, 1.87, -.03], [.17, .06, .08], { ...S, b: 2, k: .06 }, [0, 0, s * -.10])); P.push(ell([s * .30, 1.83, 0], [.100, .095, .092], { ...S, b: [A, 2], k: .05 }));
    P.push(cone([s * .32, 1.81, 0], [s * .71, 1.39, -.03], .072, .047, { ...S, b: A, dis: sinew(.012) })); P.push(ell([s * .46, 1.665, .012], [.054, .125, .057], { ...S, b: A, k: .04 }, [0, 0, s * .75])); P.push(ell([s * .72, 1.38, -.035], [.052, .055, .058], { ...S, b: [A, A + 1], k: .025 })); P.push(cone([s * .72, 1.38, -.03], [s * 1.07, .88, .03], .053, .034, { ...S, b: A + 1, k: .03, dis: sinew(.012) })); P.push(ell([s * .81, 1.25, -.015], [.050, .15, .054], { ...S, b: A + 1, k: .04 }, [0, 0, s * .60]));
    P.push(ell([s * 1.105, .82, .035], [.040, .085, .066], { ...S, b: A + 2, k: .03 }, [0, 0, s * .45])); for (let f = 0; f < 5; f++) { const th = f === 4, z0 = th ? .095 : -.030 + f * .036, a = th ? [s * 1.07, .84, .09] : [s * 1.135, .755, z0 + .02], k1 = th ? [s * 1.055, .76, .155] : [s * 1.185, .645 - (f % 3) * .012, z0 * 1.5 + .025], k2 = th ? [s * 1.075, .69, .185] : [s * 1.175, .535 - (f % 3) * .02, z0 * 1.7 + .045], tip = th ? [s * 1.10, .62, .20] : [s * 1.135, .43 - (f % 3) * .02, z0 * 1.8 + .075]; P.push(cone(a, k1, .020, .0165, { ...S, b: A + 3, k: .012 })); P.push(ell(k1, [.021, .021, .021], { ...S, b: A + 3, k: .008 })); P.push(cone(k1, k2, .0165, .014, { ...S, b: A + 3, k: .008 })); P.push(cone(k2, tip, .0135, .0015, { c: 0x1d1a22, r: .2, b: A + 3, k: .004 })); }
    P.push(cone([s * .14, 1.02, 0], [s * .19, .55, .05], .092, .056, { ...S, b: T, dis: sinew(.012) })); P.push(ell([s * .19, .54, .065], [.056, .060, .058], { ...S, b: [T, T + 1], k: .02 })); P.push(cone([s * .19, .54, .05], [s * .20, .10, -.03], .054, .033, { ...S, b: T + 1, dis: sinew(.010) })); P.push(ell([s * .20, .33, -.02], [.045, .12, .052], { ...S, b: T + 1, k: .04 })); P.push(ell([s * .20, .05, .05], [.055, .042, .13], { ...S, b: T + 2, k: .03 })); for (let f = 0; f < 4; f++) P.push(cone([s * .20 + (f - 1.5) * .030, .042, .14], [s * .20 + (f - 1.5) * .042, .012, .235], .018, .002, { c: 0x1d1a22, r: .2, b: T + 2, k: .008 }));
    for (let i = 0; i < 13; i++) { const t = i / 13, a = [s * mix(.36, .70, t), mix(1.80, 1.42, t) - .02, -.045], L = .16 + hs(i, s, 1) * .2; hair(a, [a[0] + s * .02, a[1] - L, a[2] - .05 - hs(i, 3, s) * .06], .022, A); } for (let i = 0; i < 10; i++) { const t = i / 10, a = [s * mix(.75, 1.02, t), mix(1.34, .95, t), -.03], L = .10 + hs(i, s, 7) * .15; hair(a, [a[0], a[1] - L, a[2] - .05], .016, A + 1); } }
  for (let i = 0; i < 46; i++) { const u = hs(i, 1, 2) * 2 - 1, t = hs(i, 5, 9), a = [u * .25 * (1 - t * .35), 1.97 - t * .42, -.10 - .06 * (1 - u * u)], L = .16 + hs(i, 8, 1) * .24; hair(a, [a[0] * 1.15, a[1] - L, a[2] - .09], .026, 2); } for (let i = 0; i < 22; i++) { const a0 = i / 22 * 6.283, a = [Math.cos(a0) * .10, 1.97 + .03 * Math.sin(i * 3), .035 + Math.sin(a0) * .10]; hair(a, [a[0] * 1.9, a[1] - .15 - hs(i, 2, 2) * .12, a[2] + Math.sin(a0) * .08], .022, a0 < 3.1 ? 3 : 2); }
  // рваный жилет того самого дворника
  P.push(ell([0, 1.60, .01], [.272, .29, .212], { c: 0xd0521a, b: 2, k: .003, col: (x, y, z) => { const g = n3(x * 20, y * 20, z * 20), st = Math.abs(y - 1.50) < .024 || Math.abs(Math.abs(x) - .14) < .022 && y > 1.5; return st ? [.62 * (.6 + g * .5), .64 * (.6 + g * .5), .60 * (.6 + g * .5), .35] : [.62 * (.55 + g * .6), .24 * (.5 + g * .6), .07, .85]; }, dis: (x, y, z) => { const tear = n3(x * 9 + 3, y * 7, z * 9); return crum(.012, 9)(x, y, z) + (tear > .58 ? (tear - .58) * .5 : 0) + (Math.abs(x) < .075 + .05 * n3(y * 12, 1, 1) && z > 0 ? .06 : 0) + (y < 1.40 + .10 * n3(x * 14, 2, z * 14) ? .07 : 0) + (y > 1.80 ? (y - 1.80) * 1.2 : 0); } }));
  return model(P, MJ);
}
function monHead(jaw) { // голова отдельно от челюсти: пасть открывается на полэкрана
  const P = [], b = jaw ? 5 : 4, S = { c: 0x8899aa, col: mskin, k: .035, b }, tooth = (a, c, r) => P.push(cone(a, c, r, .0012, { b, k: .003, c: 0xe8dcc0, r: .18, col: (x, y, z) => { const t = cl(hyp(x - a[0], y - a[1], z - a[2]) / hyp(c[0] - a[0], c[1] - a[1], c[2] - a[2])); return [mix(.52, .90, t), mix(.40, .85, t), mix(.26, .72, t), .16]; } }));
  const gum = { c: 0x5a2030, r: .22, b, k: .012 };
  if (!jaw) {
    P.push(ell([0, 2.255, .10], [.150, .135, .175], S)); P.push(ell([0, 2.20, .22], [.150, .065, .115], { ...S, k: .05 })); P.push(ell([0, 2.235, .305], [.050, .030, .04], { ...S, k: .04 }));
    for (const s of [1, -1]) { P.push(ell([s * .072, 2.300, .215], [.066, .022, .045], { ...S, k: .025 }, [0, 0, s * .28])); P.push(ell([s * .125, 2.215, .175], [.045, .035, .085], { ...S, k: .03 })); P.push(ell([s * .070, 2.258, .262], [.040, .033, .042], { sub: true, k: .020, c: 0x171226, r: .4 })); P.push(ell([s * .016, 2.236, .345], [.007, .012, .012], { sub: true, k: .006, c: 0x171226 })); P.push(cone([s * .145, 2.28, .05], [s * .245, 2.36, -.05], .030, .006, { ...S, k: .025 })); }
    P.push(ell([0, 2.125, .19], [.135, .035, .145], { sub: true, k: .02, c: 0x3a0f1c, r: .2 })); P.push(tor([0, 2.158, .195], .108, .020, gum, 1.12, 1.15));
    for (let i = 0; i < 19; i++) { const a = -.35 + i / 18 * 3.84, L = .038 + hs(i, 4, 4) * .042 + (i === 5 || i === 13 ? .03 : 0), x = Math.cos(a) * .122, z = .195 + Math.sin(a) * .126; tooth([x, 2.158, z], [x * .98, 2.146 - L, z + .008], .0125); }
    P.push(cone([0, 2.37, .14], [0, 2.41, .175], .030, .014, { ...S, k: .025 })); // основание стебля
    for (let i = 0; i < 26; i++) { const a0 = 3.3 + i / 26 * 2.9, x = Math.cos(a0) * .13, z = .09 + Math.sin(a0) * .14, L = .14 + hs(i, 1, 3) * .16; P.push(cone([x, 2.30 - hs(i, 3, 1) * .06, z], [x * 1.35, 2.24 - L, z - .06], .020, .002, { b, k: .012, r: .5, c: 0xffffff, col: (x, y, z) => { const t = cl((2.30 - y) / .28); return [mix(.42, .87, t), mix(.45, .92, t), mix(.52, .98, t), mix(.9, .25, t)]; } })); }
  } else {
    P.push(cone([.128, 2.13, .07], [.098, 2.055, .24], .030, .030, { ...S, k: .03 })); P.push(cone([-.128, 2.13, .07], [-.098, 2.055, .24], .030, .030, { ...S, k: .03 })); P.push(cone([.098, 2.055, .24], [-.098, 2.055, .24], .034, .034, { ...S, k: .04 })); P.push(ell([0, 2.045, .20], [.105, .022, .115], { ...S, k: .03 })); P.push(ell([0, 2.05, .285], [.05, .03, .03], { ...S, k: .03 })); P.push(tor([0, 2.082, .185], .100, .016, gum, 1.05, 1.02));
    for (let i = 0; i < 17; i++) { const a = -.15 + i / 16 * 3.44, L = .032 + hs(i, 9, 2) * .040, x = Math.cos(a) * .106, z = .185 + Math.sin(a) * .104; tooth([x, 2.082, z], [x * .98, 2.092 + L, z + .006], .0115); }
    P.push(cone([0, 2.085, .09], [0, 2.095, .22], .036, .026, { b, c: 0x8a2f45, r: .15, k: .02, dis: (x) => .008 * Math.exp(-x * x * 9000) })); P.push(ell([0, 2.098, .23], [.036, .013, .036], { b, c: 0x8a2f45, r: .15, k: .015 }));
  }
  return model(P, MJ);
}

const parts = { heroBody: [heroBody, .0095, .021], heroHead: [heroHead, .0036, .0088], hat: [hat, .0058, .013], monBody: [monBody, .0115, .025], monHead: [() => monHead(false), .0062, .0135], monJaw: [() => monHead(true), .0062, .0125] };
const only = process.argv[2]; // для параллельной сборки: node bake.js heroBody
const tmp = path.join(require('os').tmpdir(), 'bake-' + 'podsnezhnik'); fs.mkdirSync(tmp, { recursive: true });
if (only && only !== 'join') { const [f, hi, lo] = parts[only], M = f(); for (const [q, c] of [['hi', hi], ['lo', lo]]) { const m = mesh(M, c), p = pack(m); p.bones = M.bones; fs.writeFileSync(path.join(tmp, only + '.' + q), JSON.stringify(p)); console.log(only, q, p.n, 'вершин', p.t / 3, 'треугольников'); } }
else for (const q of ['hi', 'lo']) { const o = {}; for (const k in parts) o[k] = JSON.parse(fs.readFileSync(path.join(tmp, k + '.' + q))); fs.writeFileSync(path.join(__dirname, '../js/models-' + q + '.js'), '// Собрано tools/bake.js, руками не править\nwindow.MODELS=' + JSON.stringify(o) + ';\n'); }
