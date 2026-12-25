'use strict';
// Скульптор: поля расстояний (SDF) → сетка со скелетом, цветом и масками перекраски.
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
    let d = 1e3, cr = 1, cg = 1, cb = 1, ro = .8, m1 = 0, m2 = 0, gl = 0; const W = out && (out.w = {});
    for (const p of prims) {
      const bd = hyp(x - p.m[0], y - p.m[1], z - p.m[2]) - p.R; const k = p.k || .004; if (bd > Math.max(d, 0) + k * 1.5 + .05 && !out) continue; if (out && bd > .22) continue;
      let q = p.f(x, y, z); if (p.dis && q < .06) q += p.dis(x, y, z, q);
      if (p.sub) { const h = cl(.5 - .5 * (d + q) / k); d = mix(d, -q, h) + k * h * (1 - h); if (out && p.c != null) { const c = hex(p.c), t = h; cr = mix(cr, c[0], t); cg = mix(cg, c[1], t); cb = mix(cb, c[2], t); if (p.r != null) ro = mix(ro, p.r, t); m1 *= 1 - t; m2 *= 1 - t; gl = mix(gl, p.g || 0, t); } }
      else { const h = d > 900 ? 1 : cl(.5 + .5 * (d - q) / k); d = (d > 900 ? q : mix(d, q, h)) - k * h * (1 - h); if (out) { const c = p.col ? p.col(x, y, z) : hex(p.c), hc = d > 900 ? 1 : ss(.25, .75, h); cr = mix(cr, c[0], hc); cg = mix(cg, c[1], hc); cb = mix(cb, c[2], hc); ro = mix(ro, c[3] ?? p.r ?? .85, hc); const mk = c[4] ?? p.m0 ?? 0; m1 = mix(m1, mk === 1 ? 1 : 0, hc); m2 = mix(m2, mk === 2 ? 1 : 0, hc); gl = mix(gl, c[5] ?? p.g ?? 0, hc); const e = Math.exp(-Math.max(q, -.02) / (p.s || .03)); const B = Array.isArray(p.b) ? p.b : [p.b || 0]; for (const b of B) W[b] = (W[b] || 0) + e / B.length; } }
    }
    if (out) { out.c = [cr, cg, cb]; out.r = ro; out.m = [m1, m2, gl, 0]; } return d;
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
  const out = { P: [], N: [], C: [], R: [], M: [], B: [], W: [], T };
  const e = Math.max(.0016, cell * .35); for (const p of P) { let g; for (let it = 0; it < 2; it++) { const d = M.ev(...p); g = [M.ev(p[0] + e, p[1], p[2]) - M.ev(p[0] - e, p[1], p[2]), M.ev(p[0], p[1] + e, p[2]) - M.ev(p[0], p[1] - e, p[2]), M.ev(p[0], p[1], p[2] + e) - M.ev(p[0], p[1], p[2] - e)]; const l = hyp(...g) || 1; g = g.map(v => v / l); const m = cl(d, -cell * .5, cell * .5); if (it === 0) for (let i = 0; i < 3; i++) p[i] -= g[i] * m; }
    const o = {}; M.ev(p[0], p[1], p[2], o); let ao = 1; for (const h of [.03, .08]) ao -= cl((h - M.ev(p[0] + g[0] * h, p[1] + g[1] * h, p[2] + g[2] * h)) / h) * .3; const w = Object.entries(o.w).sort((a, b) => b[1] - a[1]).slice(0, 4), s = w.reduce((a, b) => a + b[1], 0) || 1; while (w.length < 4) w.push([0, 0]);
    out.P.push(...p); out.N.push(...g); out.C.push(...o.c.map(v => cl(v * ao))); out.R.push(o.r); out.M.push(...o.m); out.B.push(...w.map(q => +q[0])); out.W.push(...w.map(q => q[1] / s)); }
  return out;
}
function pack(m) { // квантуем: позиция 16 бит, остальное 8
  const n = m.P.length / 3, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; m.P.forEach((v, i) => { lo[i % 3] = Math.min(lo[i % 3], v); hi[i % 3] = Math.max(hi[i % 3], v); }); const big = n > 65535, buf = Buffer.alloc(n * 6 + n * 3 + n * 4 + n * 12 + m.T.length * (big ? 4 : 2)); let o = 0;
  m.P.forEach((v, i) => { buf.writeUInt16LE(Math.round((v - lo[i % 3]) / (hi[i % 3] - lo[i % 3]) * 65535), o); o += 2; }); m.T.forEach(v => { big ? buf.writeUInt32LE(v, o) : buf.writeUInt16LE(v, o); o += big ? 4 : 2; });
  m.N.forEach(v => { buf.writeInt8(Math.round(cl(v, -1, 1) * 127), o++); }); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) buf[o++] = Math.round(m.C[i * 3 + k] * 255); buf[o++] = Math.round(cl(m.R[i]) * 255); } m.M.forEach(v => buf[o++] = Math.round(cl(v) * 255)); m.B.forEach(v => buf[o++] = v); for (let i = 0; i < n; i++) { let s = 255; for (let k = 3; k > 0; k--) { const v = Math.round(m.W[i * 4 + k] * 255); buf[o + k] = v; s -= v; } buf[o] = s; o += 4; }
  return { n, t: m.T.length, lo, hi, d: buf.toString('base64') };
}

// ── скелет человека и складки
const HB = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, legL: 11, shinL: 12, footL: 13, legR: 14, shinR: 15, footR: 16 };
const HJ = [[0, .95, 0, -1], [0, 1.08, 0, 0], [0, 1.27, -.005, 1], [0, 1.49, -.015, 2], [0, 1.565, 0, 3], [.185, 1.435, -.015, 2], [.335, 1.20, -.02, 5], [.465, .985, .02, 6], [-.185, 1.435, -.015, 2], [-.335, 1.20, -.02, 8], [-.465, .985, .02, 9], [.10, .92, 0, 0], [.115, .50, .015, 11], [.12, .10, -.03, 12], [-.10, .92, 0, 0], [-.115, .50, .015, 14], [-.12, .10, -.03, 15]];
const puff = (dir, freq, a) => (x, y, z) => { const t = (x * dir[0] + y * dir[1] + z * dir[2]) * freq; return a * (1 - Math.pow(Math.abs(Math.sin(t)), .55)) - a * .5 - (n3(x * 26, y * 26, z * 26) - .5) * a * .9; };
const crum = (a, f = 17) => (x, y, z) => { const n = n3(x * f, y * f * 1.7, z * f), m = n3(x * f * 2.3 + 5, y * f * 3.1, z * f * 2.3); return -a * (1 - Math.abs(n * 2 - 1)) * 1.1 - a * .4 * m + a * .6; };
// тело вращения из ломаной в плоскости (радиус, высота)
const rev = (c, pts, th, o) => ({ ...o, m: [c[0], c[1] + (Math.min(...pts.map(p => p[1])) + Math.max(...pts.map(p => p[1]))) / 2, c[2]], R: Math.hypot(Math.max(...pts.map(p => p[0])), (Math.max(...pts.map(p => p[1])) - Math.min(...pts.map(p => p[1]))) / 2) + th, f: (x, y, z) => { const r = hyp(x - c[0], z - c[2]); y -= c[1]; let d = 9; for (let i = 0; i < pts.length - 1; i++) { const [a, b] = [pts[i], pts[i + 1]], u = b[0] - a[0], v = b[1] - a[1], t = cl(((r - a[0]) * u + (y - a[1]) * v) / (u * u + v * v)); d = Math.min(d, hyp(r - a[0] - u * t, y - a[1] - v * t)); } return d - th; } });
const furry = (a, f = 60) => (x, y, z) => -a * n3(x * f, y * f * .6, z * f) - a * .5 * n3(x * f * 2.1, y * f * 1.2, z * f * 2.1) + a * .6;
// ── скелет зверя
const MB = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, armL: 6, foreL: 7, handL: 8, finL: 9, armR: 10, foreR: 11, handR: 12, finR: 13, legL: 14, shinL: 15, footL: 16, legR: 17, shinR: 18, footR: 19 };
const MJ = [[0, 1.05, 0, -1], [0, 1.28, 0, 0], [0, 1.62, 0, 1], [0, 1.93, .06, 2], [0, 2.10, .14, 3], [0, 2.09, .13, 4], [.30, 1.84, 0, 2], [.72, 1.38, -.03, 6], [1.08, .86, .03, 7], [1.16, .72, .05, 8], [-.30, 1.84, 0, 2], [-.72, 1.38, -.03, 10], [-1.08, .86, .03, 11], [-1.16, .72, .05, 12], [.15, 1.0, 0, 0], [.19, .54, .06, 14], [.20, .09, -.04, 15], [-.15, 1.0, 0, 0], [-.19, .54, .06, 17], [-.20, .09, -.04, 18]];
module.exports = { fs, path, hyp, cl, mix, ss, hs, n3, hex, cone, ell, tor, rev, model, mesh, pack, HB, HJ, puff, crum, furry, MB, MJ };
