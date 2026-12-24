'use strict';
// Рисунок → пушистое существо.
// 1) штрихи растеризуются в маску, замкнутые контуры заливаются
// 2) решаем уравнение Пуассона внутри маски — получается «надутый» объём
// 3) surface nets строит гладкую сетку, в шейдере она обрастает мехом и учится ходить
const GN = 64, BRUSH = .058;

function strokePath(g, pts, k) {
  g.beginPath(); g.moveTo(pts[0] * k, pts[1] * k);
  if (pts.length < 6) { for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i] * k, pts[i + 1] * k); if (pts.length === 2) g.lineTo(pts[0] * k + .01, pts[1] * k); }
  else { let i = 2; for (; i < pts.length - 2; i += 2) g.quadraticCurveTo(pts[i] * k, pts[i + 1] * k, (pts[i] + pts[i + 2]) / 2 * k, (pts[i + 1] + pts[i + 3]) / 2 * k); g.lineTo(pts[i] * k, pts[i + 1] * k); }
  g.stroke();
}
function raster(strokes, n, w) {
  const c = document.createElement('canvas'); c.width = c.height = n; const g = c.getContext('2d', { willReadFrequently: true });
  g.lineCap = g.lineJoin = 'round'; g.lineWidth = w * n; g.strokeStyle = '#fff'; for (const s of strokes) strokePath(g, s, n);
  const d = g.getImageData(0, 0, n, n).data, o = new Float32Array(n * n); for (let i = 0; i < o.length; i++) o[i] = d[i * 4 + 3] / 255; return o;
}
const boxOf = s => { let a = 9, b = 9, c = -9, d = -9; for (let i = 0; i < s.length; i += 2) { a = Math.min(a, s[i]); c = Math.max(c, s[i]); b = Math.min(b, s[i + 1]); d = Math.max(d, s[i + 1]); } return { x0: a, y0: b, x1: c, y1: d, w: c - a, h: d - b, cx: (a + c) / 2, cy: (b + d) / 2 }; };

function fillMask(line, n) {
  const dil = (m, r) => { const o = new Uint8Array(n * n); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (m[y * n + x]) for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (i * i + j * j <= r * r + 1 && X >= 0 && Y >= 0 && X < n && Y < n) o[Y * n + X] = 1; } return o; };
  const L = Uint8Array.from(line, v => v > .42 ? 1 : 0), D = dil(L, 2), out = new Uint8Array(n * n), st = [];
  for (let i = 0; i < n; i++) st.push(i, i * n, (n - 1) * n + i, i * n + n - 1);
  while (st.length) { const q = st.pop(); if (out[q] || D[q]) continue; out[q] = 1; const x = q % n, y = (q / n) | 0; if (x) st.push(q - 1); if (x < n - 1) st.push(q + 1); if (y) st.push(q - n); if (y < n - 1) st.push(q + n); }
  const I = new Uint8Array(n * n); for (let i = 0; i < I.length; i++) I[i] = !out[i] && !D[i] ? 1 : 0;
  const ID = dil(I, 3), M = new Uint8Array(n * n); for (let i = 0; i < M.length; i++) M[i] = L[i] || (ID[i] && !out[i]) ? 1 : 0; return M;
}

function buildGuestShape(strokes, userEyes) {
  const n = GN, line = raster(strokes, n, BRUSH), M = fillMask(line, n);
  let x0 = n, x1 = 0, y0 = n, y1 = 0, cnt = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (M[y * n + x]) { cnt++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  if (cnt < 12) return null;
  // расстояние до края (внутри и снаружи)
  const dist = inside => { const d = new Float32Array(n * n).fill(1e3); for (let i = 0; i < d.length; i++) if (!!M[i] !== inside) d[i] = 0; const r = (i, x, y, dx, dy, c) => { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < n && Y < n) d[i] = Math.min(d[i], d[Y * n + X] + c); else if (inside) d[i] = Math.min(d[i], c); };
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = y * n + x; r(i, x, y, -1, 0, 1); r(i, x, y, 0, -1, 1); r(i, x, y, -1, -1, 1.414); r(i, x, y, 1, -1, 1.414); }
    for (let y = n - 1; y >= 0; y--) for (let x = n - 1; x >= 0; x--) { const i = y * n + x; r(i, x, y, 1, 0, 1); r(i, x, y, 0, 1, 1); r(i, x, y, 1, 1, 1.414); r(i, x, y, -1, 1, 1.414); } return d; };
  const din = dist(true), dout = dist(false);
  // Пуассон
  let u = new Float32Array(n * n); const im = []; for (let i = 0; i < M.length; i++) if (M[i]) im.push(i);
  for (let it = 0; it < 420; it++) for (const i of im) { const x = i % n, y = (i / n) | 0; const s = (x ? u[i - 1] : 0) + (x < n - 1 ? u[i + 1] : 0) + (y ? u[i - n] : 0) + (y < n - 1 ? u[i + n] : 0); u[i] += 1.5 * ((s + 4) / 4 - u[i]); }
  const th = i => { const h = Math.sqrt(u[i]); return h < 5 ? h : 5 + (h - 5) * .62; }; // толстых слегка сплющиваем
  let zm = 0; for (const i of im) zm = Math.max(zm, th(i));
  // поле f(x,y,z)
  const px = 2, W = x1 - x0 + 1 + px * 2, H = y1 - y0 + 1 + px * 2, Z = Math.ceil(zm) * 2 + 5, zc = (Z - 1) / 2, F = new Float32Array(W * H * Z);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const X = x + x0 - px, Y = y + y0 - px, ok = X >= 0 && Y >= 0 && X < n && Y < n, i = Y * n + X; let b; if (ok && M[i]) { const h = th(i); b = h * h; } else { const d = ok ? dout[i] : 3; b = -d * d * .8; } for (let z = 0; z < Z; z++) F[(z * H + y) * W + x] = b - (z - zc) * (z - zc); }
  // surface nets
  const V = [], idx = new Int32Array(W * H * Z).fill(-1), I = [], at = (x, y, z) => F[(z * H + y) * W + x];
  for (let z = 0; z < Z - 1; z++) for (let y = 0; y < H - 1; y++) for (let x = 0; x < W - 1; x++) {
    let sx = 0, sy = 0, sz = 0, c = 0; const E = (ax, ay, az, bx, by, bz) => { const p = at(x + ax, y + ay, z + az), q = at(x + bx, y + by, z + bz); if (p > 0 !== q > 0) { const t = p / (p - q); sx += lerp(ax, bx, t); sy += lerp(ay, by, t); sz += lerp(az, bz, t); c++; } };
    E(0,0,0,1,0,0);E(0,1,0,1,1,0);E(0,0,1,1,0,1);E(0,1,1,1,1,1);E(0,0,0,0,1,0);E(1,0,0,1,1,0);E(0,0,1,0,1,1);E(1,0,1,1,1,1);E(0,0,0,0,0,1);E(1,0,0,1,0,1);E(0,1,0,0,1,1);E(1,1,0,1,1,1);
    if (c) { idx[(z * H + y) * W + x] = V.length / 3; V.push(x + sx / c, y + sy / c, z + sz / c); } }
  const quad = (a, b, c, d, f) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (f) I.push(a, b, c, a, c, d); else I.push(a, c, b, a, d, c); }, id = (x, y, z) => idx[(z * H + y) * W + x];
  for (let z = 1; z < Z - 1; z++) for (let y = 1; y < H - 1; y++) for (let x = 1; x < W - 1; x++) { const s = at(x, y, z) > 0;
    if (s !== at(x + 1, y, z) > 0) quad(id(x, y - 1, z - 1), id(x, y, z - 1), id(x, y, z), id(x, y - 1, z), !s);
    if (s !== at(x, y + 1, z) > 0) quad(id(x - 1, y, z - 1), id(x, y, z - 1), id(x, y, z), id(x - 1, y, z), s);
    if (s !== at(x, y, z + 1) > 0) quad(id(x - 1, y - 1, z), id(x, y - 1, z), id(x, y, z), id(x - 1, y, z), !s); }
  // сглаживание
  const nv = V.length / 3; { const nb = Array.from({ length: nv }, () => new Set()); for (let i = 0; i < I.length; i += 3) { const a = I[i], b = I[i + 1], c = I[i + 2]; nb[a].add(b).add(c); nb[b].add(a).add(c); nb[c].add(a).add(b); } for (let it = 0; it < 4; it++) { const k = it % 2 ? -.42 : .5, o = V.slice(); for (let i = 0; i < nv; i++) { let a = 0, b = 0, c = 0; for (const j of nb[i]) { a += o[j * 3]; b += o[j * 3 + 1]; c += o[j * 3 + 2]; } const m = nb[i].size || 1; V[i * 3] += k * (a / m - o[i * 3]); V[i * 3 + 1] += k * (b / m - o[i * 3 + 1]); V[i * 3 + 2] += k * (c / m - o[i * 3 + 2]); } } }

  // масштаб в метрах
  const rawH = (y1 - y0 + 1) / n, rawW = (x1 - x0 + 1) / n; let S = 1.75 / n; const hh = rawH * 1.75, ww = rawW * 1.75; if (Math.max(hh, ww) < .72) S *= .72 / Math.max(hh, ww); S *= Math.min(1, 1.4 / hh, 1.3 / ww);
  const Hm = (y1 - y0 + 1) * S, cx = (x0 + x1) / 2; const wx = X => (X - cx) * S, wy = Y => (y1 + .5 - Y) * S; // координаты сетки → метры
  // ноги: связные куски нижней трети
  let lab, feet, good, hop, lf; for (lf of [.30, .20, .13]) { lab = new Int16Array(n * n).fill(-1); feet = []; const lim = Math.ceil(y1 - (y1 - y0) * lf);
    for (let y = lim; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * n + x; if (!M[i] || lab[i] >= 0) continue; const k = feet.length, st = [i]; let b = 0, a = n, c = 0; lab[i] = k; while (st.length) { const q = st.pop(), X = q % n, Y = (q / n) | 0; b = Math.max(b, Y); a = Math.min(a, X); c = Math.max(c, X); for (const [e, f] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const A = X + e, B = Y + f, j = B * n + A; if (A >= 0 && A < n && B >= lim && B < n && M[j] && lab[j] < 0) { lab[j] = k; st.push(j); } } } feet.push({ b, a, c, ok: b > y1 - (y1 - y0) * Math.min(.16, lf * .6) }); }
    good = feet.filter(f => f.ok); hop = good.length < 2 || good.some(f => f.c - f.a > (x1 - x0) * .62); if (!hop) break; }
  let on = 0; [...feet].sort((a, b) => a.a - b.a).forEach(f => f.i = f.ok ? on++ : 0);
  const P = new Float32Array(nv * 3), UV = new Float32Array(nv * 2), LG = new Float32Array(nv * 3);
  for (let i = 0; i < nv; i++) { const X = V[i * 3] + x0 - px, Y = V[i * 3 + 1] + y0 - px, zz = V[i * 3 + 2] - zc; P[i * 3] = wx(X); P[i * 3 + 1] = wy(Y); P[i * 3 + 2] = zz * S; UV[i * 2] = (X + .5) / n; UV[i * 2 + 1] = 1 - (Y + .5) / n;
    let l = -1; for (let r = 0; r < 3 && l < 0; r++) for (let q = -r; q <= r && l < 0; q++) for (let w = -r; w <= r && l < 0; w++) { const A = Math.round(X) + q, B = Math.round(Y) + w; if (A >= 0 && B >= 0 && A < n && B < n) l = lab[B * n + A]; }
    const f = l >= 0 ? feet[l] : null; LG[i * 3] = f ? (f.i % 2) * Math.PI + f.i * .25 : 0; LG[i * 3 + 1] = f && f.ok && !hop ? smooth(lf + .02, .03, wy(Y) / Hm) : 0; const di = M[Math.round(clamp(Y, 0, n - 1)) * n + Math.round(clamp(X, 0, n - 1))] ? din[Math.round(Y) * n + Math.round(X)] : 0; LG[i * 3 + 2] = smooth(5, 1, di) * smooth(.35, .8, wy(Y) / Hm); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.BufferAttribute(UV, 2)); g.setAttribute('aLeg', new THREE.BufferAttribute(LG, 3)); g.setIndex(I); g.computeVertexNormals();
  { const N = g.attributes.normal; let s = 0; for (let i = 0; i < nv; i++) s += N.getZ(i) * P[i * 3 + 2]; if (s < 0) { for (let i = 0; i < I.length; i += 3) { const q = I[i]; I[i] = I[i + 1]; I[i + 1] = q; } g.setIndex(I); g.computeVertexNormals(); } }

  // внутренние штрихи: маленькие становятся глазами, остальные — узором на меху
  const depth = (x, y) => { const X = clamp(Math.round(x * n - .5), 0, n - 1), Y = clamp(Math.round(y * n - .5), 0, n - 1); return M[Y * n + X] ? din[Y * n + X] : 0; };
  const hAt = (x, y) => { const X = clamp(x * n - .5, 0, n - 1.01), Y = clamp(y * n - .5, 0, n - 1.01), i = Math.floor(X), j = Math.floor(Y), f = X - i, k = Y - j, q = (a, b) => M[b * n + a] ? th(b * n + a) : 0; return lerp(lerp(q(i, j), q(i + 1, j), f), lerp(q(i, j + 1), q(i + 1, j + 1), f), k) * S; };
  const eyes = [], marks = []; let auto = false;
  for (const s of strokes) { let deep = 0; for (let i = 0; i < s.length; i += 2) if (depth(s[i], s[i + 1]) > 3.4) deep++; if (deep < s.length / 2 * .55) continue; const b = boxOf(s), m = Math.max(b.w, b.h), dot = m < .045 || Math.hypot(s[0] - s[s.length - 2], s[1] - s[s.length - 1]) < m * .5; if (dot && m < .13 && b.w < b.h * 2.2 + .03 && b.h < b.w * 2.6 + .03 && eyes.length < 8) eyes.push({ x: b.cx, y: b.cy, r: clamp(.020 + m * .34, .020, .05) }); else marks.push(s); }
  for (const e of userEyes || []) if (depth(e.x, e.y) > 0 && eyes.length < 8) eyes.push({ x: e.x, y: e.y, r: .026 });
  if (!eyes.length) { let best = -1, bi = 0; for (const i of im) { const y = (i / n) | 0, s = Math.min(din[i], 6.5) + 5.5 * (1 - (y - y0) / (y1 - y0 + 1)); if (s > best) { best = s; bi = i; } } auto = true; const X = (bi % n + .5) / n, Y = (((bi / n) | 0) + .5) / n, D = din[bi] / n, sp = clamp(D * .55, .022, .062); for (const s of [-1, 1]) eyes.push({ x: X + s * sp, y: Y, r: clamp(D * .26, .014, .03) }); }
  const E = eyes.map(e => ({ x: wx(e.x * n - .5), y: wy(e.y * n - .5), z: hAt(e.x, e.y), r: Math.max(.026, e.r * n * S) }));

  const mc = document.createElement('canvas'); mc.width = mc.height = 256; const mg = mc.getContext('2d'); mg.fillStyle = '#000'; mg.fillRect(0, 0, 256, 256); mg.lineCap = mg.lineJoin = 'round'; mg.lineWidth = 8.5; mg.strokeStyle = '#f00'; for (const s of marks) strokePath(mg, s, 256);
  if (auto || eyes.length === 2) { mg.globalCompositeOperation = 'lighter'; const [a, b] = eyes, d = Math.hypot(a.x - b.x, a.y - b.y); for (const e of [a, b]) { const o = e === (a.x < b.x ? a : b) ? -1 : 1, X = (e.x + o * d * .42) * 256, Y = (e.y + d * .5) * 256, r = d * 256 * .36 + 2, q = mg.createRadialGradient(X, Y, 0, X, Y, r); q.addColorStop(0, 'rgba(0,255,0,.85)'); q.addColorStop(1, 'rgba(0,255,0,0)'); mg.fillStyle = q; mg.fillRect(X - r, Y - r, r * 2, r * 2); } }
  const tex = new THREE.CanvasTexture(mc);

  // песенка: верхний контур рисунка по восьми столбцам
  const mel = []; for (let c = 0; c < 8; c++) { const a = Math.floor(x0 + (x1 - x0 + 1) * c / 8), b = Math.max(a + 1, Math.floor(x0 + (x1 - x0 + 1) * (c + 1) / 8)); let t = 1e3; for (let x = a; x < b; x++) for (let y = y0; y <= y1; y++) if (M[y * n + x]) { t = Math.min(t, y); break; } mel.push(t > 900 ? -1 : Math.round((1 - (t - y0) / (y1 - y0 + 1)) * 7)); }
  return { g, H: Hm, W: (x1 - x0 + 1) * S, T: zm * S, eyes: E, tex, hop, mel, tris: I.length / 3 };
}

class Guest {
  constructor(scene, data) { // data: {s:strokes, e:eyes, tea, name}
    const sh = buildGuestShape(data.s, data.e); if (!sh) throw new Error('empty');
    this.data = data; this.sh = sh; const T = TEAS[data.tea], root = this.root = new THREE.Group(); scene.add(root); this.pos = root.position;
    this.u = { uH: { value: sh.H }, uSq: { value: 0 }, uBend: { value: new THREE.Vector2() }, uW: { value: 0 }, uWA: { value: 0 }, uMark: { value: sh.tex }, uGl: { value: 0 }, uDis: { value: 0 }, uTp: { value: V3() } };
    const D = `attribute vec3 aLeg;varying vec2 vMk;uniform float uH,uSq,uW,uWA,uDis;uniform vec2 uBend;uniform vec3 uTp;
      void gD(inout vec3 p){float h=clamp(position.y/uH,0.,1.);
       p.z+=sin(uW+aLeg.x)*aLeg.y*uWA*.16;p.y+=max(0.,cos(uW+aLeg.x))*aLeg.y*uWA*.10;
       p.x+=sin(uTime*2.1+position.y*5.)*.02*aLeg.z;p.z+=cos(uTime*1.7+position.x*5.)*.018*aLeg.z;
       p.y*=1.+uSq;p.xz*=1.-uSq*.55;p.x+=uBend.x*h*h*uH;p.z+=uBend.y*h*h*uH;
       if(uDis>0.){float n=.5+.5*sin(position.x*5.+position.y*6.+position.z*3.);float k=smoothstep(n*.5,n*.5+.5,uDis);vec3 q=p;float a=k*7.+n*6.;q+=vec3(cos(a),.6,sin(a))*k*(1.-k)*1.3;p=mix(q,uTp,k*k*(3.-2.*k));}}\n`;
    const L = clamp(.05 + sh.T * .13, .05, .085);
    this.fur = furMesh(sh.g, { len: L, dens: 96, shells: 18, root: T.root, tip: T.tip, droop: .55, key: 'guestfur', uni: this.u, vPars: D, vBegin: 'vMk=uv;gD(transformed);', fPars: 'varying vec2 vMk;uniform sampler2D uMark;uniform float uGl;uniform vec4 uFade;\n',
      fColor: 'if(uFade.z>0.&&vViewPosition.z<2.6){float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(ig>smoothstep(1.4,2.6,vViewPosition.z))discard;}vec4 mk=texture2D(uMark,vMk);diffuseColor.rgb=mix(diffuseColor.rgb,uRoot*.42,mk.r*.92);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.42,.42),mk.g*.62);diffuseColor.rgb*=1.+.18*(vn(vR.xy*9.)-.5);', fEmis: 'totalEmissiveRadiance+=uTip*uGl*(.25+.75*vS);' });
    root.add(this.fur); this.shadow = shadowOnly(sh.g); root.add(this.shadow); setFurQuality(furQ);
    this.eyeG = new THREE.Group(); root.add(this.eyeG); const em = patch(new THREE.MeshStandardMaterial({ color: 0x14101c, roughness: .08 }), { key: 'guesteye', fEmis: '{vec3 n2=normalize(normal);float a=smoothstep(.955,.975,dot(n2,normalize(vec3(-.35,.5,.8))));float b=smoothstep(.97,.985,dot(n2,normalize(vec3(.4,-.35,.85))));totalEmissiveRadiance+=vec3(1.)*(a*1.3+b*.45);}' });
    this.eyes = sh.eyes.map(e => { const m = new THREE.Mesh(ball(e.r, 18, 14), em); m.scale.z = .62; m.userData = { ...e, z: e.z + L * .72 }; this.eyeG.add(m); return m; });
    this.yaw = 0; this.vel = V3(); this.v = 0; this.ph = Math.random() * 6; this.blink = Math.random() * 3; this.st = 'idle'; this.t = 0; this.next = 1 + Math.random() * 3; this.tx = 0; this.tz = 0; this.vy = 0; this.y = 0; this.sq = 0; this.sqv = 0; this.seat = null; this.glow = 0; this.act = 0;
    this.speedK = clamp(1.15 - sh.H * .15, .8, 1.15);
  }
  bump(v) { this.sqv += v; }
  jump(v = 2.6) { if (this.y <= .001) { this.vy = v; this.bump(-1.6); } }
  update(dt, t, env) {
    const { cam, beat, player, idx, home } = env, p = this.pos, u = this.u; let gx = this.tx, gz = this.tz, want = 0;
    if (this.seat) { gx = this.seat.x; gz = this.seat.z; } else if (this.st === 'follow') { gx = env.fx; gz = env.fz; }
    else if (this.st === 'idle') { const hd = Math.hypot(home.x - p.x, home.z - p.z); if (hd > 6 && this.next > .2) { this.next = 1; this.tx = home.x + Math.cos(idx * 2) * 1.8; this.tz = home.z + Math.sin(idx * 2) * 1.2; this.rush = true; } else if (hd < 3) this.rush = false; this.next -= dt; if (this.next < 0) { this.next = 3 + Math.random() * 6; const r = Math.random(); if (r < .22) this.jump(2.4); else if (r < .36) this.act = 1.2; else { const a = Math.random() * TAU, q = 1.2 + Math.random() * 2.6; this.tx = home.x + Math.cos(a) * q; this.tz = home.z + Math.sin(a) * q; } } gx = this.tx; gz = this.tz; }
    const dx = gx - p.x, dz = gz - p.z, d = Math.hypot(dx, dz), arrive = this.seat ? .05 : this.st === 'follow' ? .5 : .3;
    if (d > arrive && this.st !== 'hold') want = Math.min(this.st === 'follow' ? 1.2 + d * 1.5 : this.seat ? 2.2 : this.rush ? 4.2 : 1.15, 6.4) * this.speedK * (this.seat ? clamp(d * 2.5, .3, 1) : 1);
    this.v = damp(this.v, want, 6, dt); const f = this.v * dt / (d || 1); if (d > .001) { p.x += dx * Math.min(f, 1); p.z += dz * Math.min(f, 1); }
    if (!this.seat) for (const c of env.cols) { const ex = p.x - c.x, ez = p.z - c.z, q = Math.hypot(ex, ez), m = c.r + .28; if (q < m && q > .001) { p.x += ex / q * (m - q) + ez / q * .01; p.z += ez / q * (m - q) - ex / q * .01; } }
    // прыжки и пружинка
    const seated = this.seat && d < .5, base = seated ? this.seat.y : groundH(p.x, p.z) - .05; this.base = this.base === undefined ? base : damp(this.base, base, 9, dt);
    if (this.sh.hop && this.v > .3 && this.y <= 0) { this.vy = 1.5 + this.v * .28; this.sqv -= .8; }
    this.vy -= 11 * dt; this.y += this.vy * dt; if (this.y <= 0) { if (this.vy < -1) { this.sqv += this.vy * .8; env.land(this); } this.y = 0; this.vy = 0; }
    this.sqv += (-this.sq * 130 - this.sqv * 9) * dt; this.sq = clamp(this.sq + this.sqv * dt, -.4, .35); p.y = this.base + this.y;
    u.uSq.value = this.sq + Math.sin(t * 2 + this.ph) * .012 + (this.v < .4 ? beat * .035 : 0);
    this.ph += dt * (2 + this.v * 4.2); u.uW.value = this.ph; u.uWA.value = damp(u.uWA.value, clamp(this.v / 1.6), 8, dt);
    // рисунок всегда читается: разворачиваемся к камере, чуть доворачивая по ходу
    const cy = Math.atan2(cam.x - p.x, cam.z - p.z); let side = 0; if (this.v > .25) side = clamp(Math.sin(angDiff(cy, Math.atan2(dx, dz))) * .75, -.75, .75); this.yaw += angDiff(this.yaw, cy + side) * (1 - Math.exp(-5 * dt)); this.act = Math.max(0, this.act - dt);
    this.root.rotation.y = this.yaw + (this.act > 0 ? smooth(0, 1, 1 - this.act / 1.2) * TAU : 0);
    const wob = Math.sin(this.ph) * .07 * u.uWA.value; u.uBend.value.set(damp(u.uBend.value.x, -side * .12 + wob + Math.sin(t * .8 + idx) * .03, 6, dt), damp(u.uBend.value.y, .04 * Math.sin(t * .6 + idx * 2), 6, dt));
    this.glow = damp(this.glow, 0, 1.2, dt); u.uGl.value = .13 + this.glow + .05 * G.uNight.value;
    this.blink -= dt; if (this.blink < -.13) this.blink = 1.2 + Math.random() * 4.5; const bl = this.blink < 0 || this.happy > 0 ? .14 : 1; this.happy = Math.max(0, (this.happy || 0) - dt);
    const H = this.sh.H, s = u.uSq.value, B = u.uBend.value; for (const e of this.eyes) { const q = e.userData, h = clamp(q.y / H); e.position.set(q.x * (1 - s * .55) + B.x * h * h * H, q.y * (1 + s), q.z * (1 - s * .55) + B.y * h * h * H); e.scale.y = bl; }
    this.eyeG.visible = u.uDis.value < .06; this.shadow.visible = u.uDis.value < .3;
    // следы
    this.trk = (this.trk || 0) + this.v * dt; if (this.trk > .34 && this.y <= 0.02 && !seated) { this.trk = 0; this.ft = -(this.ft || 1); const w = clamp(this.sh.W * .22, .08, .3), nx = dz / (d || 1), nz = -dx / (d || 1); env.trails.stamp(p.x + nx * this.ft * w, p.z + nz * this.ft * w, clamp(this.sh.W * .13, .09, .2), .85); }
  }
  head(o = V3()) { return o.set(this.pos.x, this.pos.y + this.sh.H + .12, this.pos.z); }
  dispose(scene) { scene.remove(this.root); this.fur.geometry.dispose(); this.fur.material.dispose(); this.sh.tex.dispose(); FURS.splice(FURS.indexOf(this.fur), 1); }
}

// Готовые каракули — если рисовать не хочется
function doodle(R) {
  const el = (x, y, a, b, p = 0, n = 26) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n * TAU + p; o.push(x + Math.cos(t) * a, y + Math.sin(t) * b); } return o; }, j = k => (R() - .5) * k, K = Math.floor(R() * 6);
  if (K === 0) return [[.28,.82,.27,.55,.26,.36,.30,.14,.40,.29,.50,.30,.60,.29,.70,.14,.74,.36,.73,.55,.72,.82,.62,.82,.60,.70,.40,.70,.38,.82,.28,.82], [.72,.62,.84,.58,.88,.44+j(.1),.82,.34], [.46,.52,.50,.55,.54,.52]];                          // кот
  if (K === 1) { const w = .2 + R() * .07; return [el(.5, .56, w, .24), [.5 - .1, .33, .36, .2, .25, .17, .22, .06], [.6, .33, .64, .2, .75, .17, .78, .06], [.36, .2, .32, .08], [.64, .2, .68, .08], [.41, .78, .41, .93], [.59, .78, .59, .93]]; }        // с рогами
  if (K === 2) return [[.16,.62,.18,.46,.30,.36,.48,.34,.62,.30,.68,.16,.80,.12,.88,.20,.84,.32,.78,.44,.76,.62,.16,.62], [.24,.60,.24,.9], [.36,.6,.36,.9], [.58,.6,.58,.9], [.70,.6,.70,.9], [.16,.5,.07,.42 + j(.1)]];                                             // длинный
  if (K === 3) return [el(.5, .62, .3, .26), [.38, .38, .33, .1, .42, .07, .46, .37], [.56, .37, .6, .07, .68, .1, .63, .39], [.4, .72, .5, .77, .6, .72]];                                                                                                        // заяц-шар
  if (K === 4) return [el(.5, .3, .17, .17), [.42, .46, .34, .66, .30, .88, .70, .88, .66, .66, .58, .46, .42, .46], [.36, .6, .2, .5, .13, .34 + j(.1)], [.64, .6, .8, .5, .87, .34 + j(.1)], [.5, .13, .5, .04]];                                                    // машет
  return [[.5,.08,.62,.22,.60,.34,.76,.46,.72,.62,.80,.86,.66,.80,.58,.90,.5,.80,.42,.90,.34,.80,.20,.86,.28,.62,.24,.46,.40,.34,.38,.22,.5,.08]];                                                                                                               // привидение-ёлка
}

// ───── приглашение: гость целиком помещается в короткую строку
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
function simplify(s, eps) { if (s.length <= 4) return s; const k = [0, s.length / 2 - 1], st = [[0, s.length / 2 - 1]]; while (st.length) { const [a, b] = st.pop(); let m = 0, mi = -1; const ax = s[a * 2], ay = s[a * 2 + 1], dx = s[b * 2] - ax, dy = s[b * 2 + 1] - ay, L = dx * dx + dy * dy; for (let i = a + 1; i < b; i++) { const px = s[i * 2] - ax, py = s[i * 2 + 1] - ay, t = L ? clamp((px * dx + py * dy) / L) : 0, d = Math.hypot(px - t * dx, py - t * dy); if (d > m) { m = d; mi = i; } } if (m > eps) { k.push(mi); st.push([a, mi], [mi, b]); } } return k.sort((a, b) => a - b).flatMap(i => [s[i * 2], s[i * 2 + 1]]); }
function encodeGuest(d) { const q = v => { const k = clamp(Math.round(v * 4095), 0, 4095); return B64[k >> 6] + B64[k & 63]; }; return TEA_IDS.indexOf(d.tea) + d.s.map(s => simplify(s, .005).map(q).join('')).join('.') + '!' + (d.e || []).map(e => q(e.x) + q(e.y)).join('') + '!' + encodeURIComponent(d.name || ''); }
function decodeGuest(str) {
  try { str = String(str).trim(); const m = str.match(/([0-4])([\w.\-]+)!([\w\-]*)!([^\s!]*)/); if (!m || str.length > 20000) return null; const rd = t => { const o = []; for (let i = 0; i + 1 < t.length; i += 2) o.push((B64.indexOf(t[i]) * 64 + B64.indexOf(t[i + 1])) / 4095); return o; };
    const s = m[2].split('.').map(rd).filter(a => a.length >= 2 && a.length % 2 === 0).slice(0, 80), ev = rd(m[3]), e = []; for (let i = 0; i + 1 < ev.length && e.length < 8; i += 2) e.push({ x: ev[i], y: ev[i + 1] });
    return s.length ? { s, e, tea: TEA_IDS[+m[1]], name: decodeURIComponent(m[4]).slice(0, 24) } : null; } catch { return null; }
}
