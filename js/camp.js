'use strict';
// Поляна: белый дом на колёсах, навес, гирлянда, столик и всё чайное.
const TABLE = { x: 2.9, z: 1.0, y: .70 };
const TEAS = {
  linden: { col: 0xffeeda, root: 0xd9b8a4, tip: 0xfff8ee, glow: [1, .9, .78] },
  rowan: { col: 0xff8f86, root: 0xc2465a, tip: 0xffb3a2, glow: [1, .42, .36] },
  star: { col: 0x9fdcff, root: 0x5488cc, tip: 0xc9efff, glow: [.42, .78, 1] },
  honey: { col: 0xffcf70, root: 0xc98432, tip: 0xffdf95, glow: [1, .7, .22] },
  sleep: { col: 0xcaa6ff, root: 0x8660c0, tip: 0xdfc6ff, glow: [.7, .45, 1] },
};
const TEA_IDS = Object.keys(TEAS);

function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
function windowTex(w, h, kind) {
  return canvasTex(w, h, (g) => {
    const gr = g.createRadialGradient(w * .55, h * .3, 5, w * .5, h * .5, w * .75); gr.addColorStop(0, '#ffe6ae'); gr.addColorStop(.45, '#f7b566'); gr.addColorStop(1, '#8e4a30'); g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = 'rgba(120,58,34,.28)'; for (let i = 0; i < 14; i++) g.fillRect(i * w / 14, 0, 2, h);          // доски стены
    if (kind !== 'door') {
      g.fillStyle = '#7b4128'; g.fillRect(w * .12, h * .42, w * .5, h * .035);                                  // полка
      const it = ['#8b2f35', '#d9c08a', '#466b62', '#b1562f', '#e8d6b4', '#5b4a78']; let x = w * .14; for (let i = 0; i < 9; i++) { const bw = w * (.018 + (i * 7 % 5) * .006), bh = h * (.13 + (i * 5 % 4) * .025); g.fillStyle = it[i % 6]; g.fillRect(x, h * .42 - bh, bw, bh); x += bw + 2; }
      g.fillStyle = '#fff2c8'; g.beginPath(); g.moveTo(w * .66, h * .32); g.lineTo(w * .82, h * .32); g.lineTo(w * .78, h * .15); g.lineTo(w * .70, h * .15); g.fill();
      g.strokeStyle = '#7b4128'; g.lineWidth = 3; g.beginPath(); g.moveTo(w * .74, 0); g.lineTo(w * .74, h * .15); g.stroke();
      g.fillStyle = '#3c5a48'; for (let i = 0; i < 9; i++) { g.beginPath(); g.ellipse(w * .76 + Math.cos(i * .8 + 3) * w * .045, h * .74 - Math.abs(Math.sin(i * .8)) * h * .13, w * .02, h * .06, i, 0, TAU); g.fill(); }
      g.fillStyle = '#b35b3a'; g.fillRect(w * .72, h * .78, w * .08, h * .14);
      for (const s of [0, 1]) { g.save(); if (s) { g.translate(w, 0); g.scale(-1, 1); } g.beginPath(); g.moveTo(0, 0); g.lineTo(w * .36, 0); g.quadraticCurveTo(w * .22, h * .5, w * .10, h * .66); g.lineTo(w * .13, h); g.lineTo(0, h); const q = g.createLinearGradient(0, 0, w * .3, 0); for (let i = 0; i <= 8; i++) q.addColorStop(i / 8, i % 2 ? '#fff0dc' : '#e6b995'); g.fillStyle = q; g.fill(); g.restore(); }
    } else { g.fillStyle = 'rgba(255,244,214,.6)'; g.beginPath(); g.arc(w * .5, h * .4, w * .16, 0, TAU); g.fill(); }
    g.fillStyle = 'rgba(230,240,255,.75)'; for (let i = 0; i < 60; i++) { const a = i / 60 * w; g.beginPath(); g.arc(a, h, h * (.03 + .06 * hash2(i, 3)), 0, TAU); g.fill(); }  // иней снизу
  });
}

function makeCamp(scene) {
  const out = {}, camp = new THREE.Group(); scene.add(camp);
  const van = new THREE.Group(); van.position.set(-1.2, terrainH(-1.2, -2.4) + .02, -2.4); camp.add(van);
  // Корпус: ~14 тысяч вершин, чтобы бока были по-настоящему округлыми
  const body = new THREE.Mesh(rbox(5.3, 2.2, 2.15, .72, .16, 90, 48, 34), patch(new THREE.MeshStandardMaterial({ color: 0xf6f3ec, roughness: .42 }), {
    vPars: 'varying vec3 vO,vNo;\n', vBegin: 'vO=position;vNo=normal;', fPars: 'varying vec3 vO,vNo;\n',
    fColor: `float w=.05*sin(vO.x*1.2);float yb=vO.y+w+.34;float band=smoothstep(.155,.147,abs(yb));float th=smoothstep(.016,.011,abs(yb-.215))+smoothstep(.016,.011,abs(yb+.215));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.30,.56,.52),band);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.72,.14,.18),clamp(th,0.,1.));
      float dirt=smoothstep(-.75,-1.1,vO.y);diffuseColor.rgb*=1.-dirt*.35;
      float fr=smoothstep(.35,.95,vNo.y+(vn(vO.xz*4.)-.5)*.5)+smoothstep(.55,.8,vn(vO.xy*vec2(2.,1.)+9.))*smoothstep(-.7,-1.1,vO.y)*.6;diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.98),clamp(fr,0.,1.));`,
    fNormal: `{float rib=vO.y<-.66?cos(vO.y*70.)*.22:0.;normal=normalize(normal+(viewMatrix*vec4(0.,rib*(1.-abs(vNo.y)),0.,0.)).xyz);}` }));
  body.position.y = 1.66; body.castShadow = body.receiveShadow = true; van.add(body);

  const b = new Builder(), Z = 1.075, CR = 0xd9d5cc, chrome = { c: 0xb9bdc6, ro: .22 };
  const frame = (x, y, w, h, R) => { b.add(rbox(w + .13, h + .13, .07, R + .06, .03, 20, 20, 3), { c: 0xb6322f, ro: .4, sn: 0, m: mat([x, y, Z]) }); b.add(rbox(w + .2, .05, .13, .02, .02, 6, 3, 4), { c: 0xffffff, sn: 1, m: mat([x, y - h / 2 - .06, Z + .03]) });
    b.add(ball(.08, 22, 8), { c: 0xe9eefb, m: mat([x, y - h / 2 - .035, Z + .05], [0, 0, 0], [(w + .15) / .16, .55, .9]) }); };
  frame(1.12, 1.92, 1.55, .78, .18); frame(-2.0, 1.92, .62, .62, .16);
  b.add(rbox(1.5, .025, .02, .01, .008, 4, 2, 2), { c: 0xf3eee4, m: mat([1.12, 1.92, Z + .05]) }); b.add(rbox(.025, .76, .02, .01, .008, 2, 4, 2), { c: 0xf3eee4, m: mat([1.12, 1.92, Z + .05]) });
  // дверь
  b.add(rbox(.88, 1.72, .06, .2, .025, 18, 26, 3), { c: 0xb6322f, ro: .4, m: mat([-.82, 1.5, Z - .005]) }); b.add(rbox(.78, 1.62, .07, .16, .03, 18, 26, 3), { c: 0xf4efe6, ro: .45, m: mat([-.82, 1.5, Z + .012]) });
  b.add(new THREE.TorusGeometry(.215, .03, 10, 36), { c: 0x3f837b, ro: .4, m: mat([-.82, 1.86, Z + .05]) }); b.add(ball(.035), { ...chrome, m: mat([-.53, 1.38, Z + .08]) });
  b.add(rbox(.5, .035, .02, .012, .01, 4, 2, 2), { c: 0x3f837b, m: mat([-.82, .93, Z + .05]) }); b.add(rbox(.5, .035, .02, .012, .01, 4, 2, 2), { c: 0x3f837b, m: mat([-.82, 1.12, Z + .05]) });
  // венок на двери
  for (let i = 0; i < 90; i++) { const a = i * 2.399, q = .155 + (hash2(i, 1) - .5) * .07; b.add(new THREE.ConeGeometry(.018, .11, 5), { c: i % 3 ? 0x2f5c4a : 0x4d7f63, sn: .5, m: mat([-.82 + Math.cos(a) * q, 1.36 + Math.sin(a) * q, Z + .075 + hash2(i, 5) * .03], [0, 0, a + (hash2(i, 2) - .5) * 1.6]) }); if (i % 9 === 0) b.add(ball(.022, 9, 7), { c: 0xd22f3c, em: .15, ro: .25, m: mat([-.82 + Math.cos(a) * .155, 1.36 + Math.sin(a) * .155, Z + .12]) }); }
  // ступеньки
  for (let i = 0; i < 2; i++) { b.add(rbox(.8 + i * .15, .07, .34, .03, .02, 8, 3, 6), { c: 0x8a5e44, sn: .9, m: mat([-.82, .47 - i * .22, Z + .2 + i * .3]) }); for (const s of [-1, 1]) b.add(rbox(.06, .22, .28, .02, .015, 2, 3, 3), { c: 0x6b4634, m: mat([-.82 + s * .34, .36 - i * .22, Z + .2 + i * .3]) }); }
  // колёса, арки, шасси
  for (const x of [-.0, .98].map(v => v - .02)) for (const s of [1]) { b.add(new THREE.TorusGeometry(.27, .105, 16, 40), { c: 0x26262c, ro: .85, sn: .5, m: mat([x + .28, .36, Z - .12]) }); b.add(lathe([[0, .06], [.07, .06], [.1, .035], [.18, .03], [.2, .0], [.2, -.05]].reverse(), 32), { c: 0xf1efe9, ro: .25, m: mat([x + .28, .36, Z - .08], [Math.PI / 2, 0, 0]) }); b.add(ball(.05), { ...chrome, m: mat([x + .28, .36, Z - .02]) }); }
  b.add(rbox(2.3, .1, .16, .045, .04, 16, 4, 5), { c: 0x3f837b, ro: .4, sn: 1, m: mat([.76, .82, Z]) });
  b.add(rbox(4.6, .16, 1.7, .05, .04, 6, 3, 4), { c: 0x3c3c44, m: mat([0, .53, 0]) });
  b.add(tube([[2.4, .53, .4], [3.2, .5, .06], [3.55, .5, 0]], .04, 12, 8), chrome); b.add(tube([[2.4, .53, -.4], [3.2, .5, -.06], [3.55, .5, 0]], .04, 12, 8), chrome); b.add(ball(.07), { ...chrome, sn: 1, m: mat([3.58, .52, 0]) }); b.add(cyl(.035, .035, .5, 8), { ...chrome, m: mat([3.3, .27, 0]) });
  for (const z of [.7, -.7]) b.add(ball(.1, 18, 12), { c: 0xff4a3a, em: .9, ro: .3, m: mat([-2.63, 1.2, z], [0, 0, 0], [.35, 1.2, 1]) });
  // снежная шапка на крыше
  { const g = rbox(4.75, .5, 2.0, .24, .2, 70, 8, 34), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); let dy = y > 0 ? .13 * fbm(x * .9 + 2, z * 1.1, 3) : -.17 * Math.max(0, noise2(x * 2.1 + (z > 0 ? 0 : 9), 3) - .35) * smooth(.6, 1, Math.abs(z)); dy -= .34 * Math.pow(Math.abs(x) / 2.4, 6); p.setY(i, y + dy); } g.computeVertexNormals(); b.add(g, { c: 0xe9eefb, ro: .92, m: mat([0, 2.84, 0]) }); }
  // труба
  b.add(cyl(.1, .1, .9, 18), { c: 0x55565f, ro: .5, m: mat([-1.5, 3.15, -.3]) }); b.add(new THREE.ConeGeometry(.2, .16, 20), { c: 0x55565f, sn: 1, ro: .5, m: mat([-1.5, 3.72, -.3]) }); for (let i = 0; i < 3; i++) b.add(cyl(.01, .01, .12, 5), { c: 0x55565f, m: mat([-1.5 + Math.cos(i * 2.1) * .08, 3.63, -.3 + Math.sin(i * 2.1) * .08]) });
  // сосульки
  for (let i = 0; i < 34; i++) { const x = -2.0 + i * .123 + hash2(i, 8) * .05, h = .06 + hash2(i, 4) * .19; b.add(new THREE.ConeGeometry(.017, h, 6), { c: 0xcfe6fb, ro: .1, m: mat([x, 2.60 - h / 2, 1.02], [Math.PI, 0, 0]) }); }
  // лыжи и санки у борта
  for (const s of [0, 1]) b.add(tube([[2.32 + s * .13, .15, 1.32], [2.3 + s * .14, 1.2, 1.17], [2.3 + s * .15, 1.95, 1.12], [2.3 + s * .15, 2.08, 1.2]], .02, 16, 6), { c: s ? 0xd8a13e : 0xc98f34, ro: .4, m: mat([0, 0, 0], [0, 0, 0], [1, 1, 1]) });
  // дрова
  for (let r = 0; r < 4; r++) for (let i = 0; i < 7 - r; i++) { const x = 1.55 + r * .1 + i * .2, y = .13 + r * .17; b.add(cyl(.098, .098, .5, 12), { c: 0x6f4d3c, sn: r === 3 || i === 0 ? .9 : .2, fn: (p, n, c) => { if (Math.abs(n.z) > .9) c.setHex(0xdcae7c); }, m: mat([x - 4.6 + 1.1, y, 1.35], [Math.PI / 2, 0, 0]) }); }
  // навес: полосатая ткань
  { const g = new THREE.PlaneGeometry(2.6, 1.9, 40, 16), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / 2.6 + .5, v = .5 - p.getY(i) / 1.9; p.setXYZ(i, -.02 + u * 2.6, 2.62 - v * .42 - .09 * Math.sin(v * Math.PI) - .035 * Math.sin(u * Math.PI * 4) * v, 1.02 + v * 1.8); } g.computeVertexNormals();
    const stripe = (p, n, c) => c.setHex(Math.floor((p.x + .02) / .2167) % 2 ? 0xf4ede0 : 0xb6322f); b.add(g.clone(), { fn: stripe, sn: .0, ro: .9 });
    const top = g.clone(), q = top.attributes.position; for (let i = 0; i < q.count; i++) { const u = (q.getX(i) + .02) / 2.6, v = (q.getZ(i) - 1.02) / 1.8, e = Math.pow(Math.max(0, Math.sin(clamp(u) * Math.PI)), .3) * Math.pow(Math.max(0, Math.sin(clamp(v * .96 + .02) * Math.PI)), .3); q.setY(i, q.getY(i) + e * (.07 + .06 * noise2(u * 6, v * 5)) - .008); } top.computeVertexNormals(); b.add(top, { c: 0xe9eefb, ro: .92 });
    for (let i = 0; i < 12; i++) { const s = new THREE.Shape(); s.moveTo(-.108, 0); s.lineTo(.108, 0); s.lineTo(.108, -.08); s.absarc(0, -.08, .108, 0, Math.PI, true); b.add(new THREE.ExtrudeGeometry(s, { depth: .012, bevelEnabled: false }), { c: i % 2 ? 0xf4ede0 : 0xb6322f, ro: .9, m: mat([.088 + i * .2167, 2.2 - .035 * Math.sin((i + .5) / 12 * Math.PI * 4), 2.82]) }); }
    for (const x of [.03, 2.55]) b.add(cyl(.025, .025, 2.25, 9), { c: 0xeeeae2, m: mat([x, 1.1, 2.79]) }); }
  const pm = propMaterial({ side: THREE.DoubleSide }), detail = new THREE.Mesh(b.build(), pm); detail.castShadow = detail.receiveShadow = true; van.add(detail);

  // светящиеся окна
  const win = (w, h, x, y, z, tex, round) => { const mm = patch(new THREE.MeshBasicMaterial({ map: tex }), { fPars: 'uniform float uWin;\n', uni: { uWin: out.win ||= { value: 1.5 } }, fColor: 'diffuseColor.rgb*=uWin;' });
    const g = round ? new THREE.CircleGeometry(w, 40) : rbox(w, h, .02, .16, .005, 20, 14, 1); if (!round) { const p = g.attributes.position, u = g.attributes.uv; for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / w + .5, p.getY(i) / h + .5); }
    const q = new THREE.Mesh(g, mm); q.position.set(x, y, z); van.add(q); return q; };
  win(1.55, .78, 1.12, 1.92, Z + .035, windowTex(768, 384)); win(.62, .62, -2.0, 1.92, Z + .035, windowTex(384, 384)); win(.21, 0, -.82, 1.86, Z + .055, windowTex(256, 256, 'door'), true);

  // ───── столик
  const t = new Builder(), ty = terrainH(TABLE.x, TABLE.z), TB = new THREE.Group(); TB.position.set(TABLE.x, ty, TABLE.z); camp.add(TB);
  const cloth = canvasTex(256, 256, (g, w) => { g.fillStyle = '#f6efe2'; g.fillRect(0, 0, w, w); g.fillStyle = 'rgba(74,132,125,.55)'; for (let i = 0; i < 4; i++) { g.fillRect(i * 64, 0, 32, w); g.fillRect(0, i * 64, w, 32); } g.strokeStyle = 'rgba(182,50,47,.8)'; g.lineWidth = 2; for (let i = 0; i < 4; i++) { g.strokeRect(i * 64 + 46, -4, 4, w + 8); g.strokeRect(-4, i * 64 + 46, w + 8, 4); } g.globalAlpha = .07; g.fillStyle = '#000'; for (let i = 0; i < w; i += 2) { g.fillRect(i, 0, 1, w); g.fillRect(0, i, w, 1); } });
  cloth.wrapS = cloth.wrapT = THREE.RepeatWrapping;
  { const NR = 34, NA = 120, P = [], U = [], I = [], R0 = .66, R1 = .94; for (let i = 0; i <= NR; i++) for (let j = 0; j <= NA; j++) { const s = i / NR * R1, a = j / NA * TAU; let r = s, y = 0; if (s > R0) { const d = s - R0, k = d / (R1 - R0); r = R0 + .035 * smooth(0, .3, k) + .05 * k * Math.sin(a * 11 + Math.sin(a * 3)) + .02 * k; y = -d * .96 + .012 * Math.exp(-d * 40); } P.push(Math.cos(a) * r, TABLE.y + y, Math.sin(a) * r); const sq = 1 + .18 * k4(a) * smooth(R0, R1, s); U.push(Math.cos(a) * s * 1.7 * sq, Math.sin(a) * s * 1.7 * sq); }
    function k4(a) { return Math.pow(Math.abs(Math.sin(2 * a)), 2) * 0; }
    for (let i = 0; i < NR; i++) for (let j = 0; j < NA; j++) { const q = i * (NA + 1) + j; I.push(q, q + 1, q + NA + 1, q + 1, q + NA + 2, q + NA + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals();
    const m = new THREE.Mesh(g, patch(new THREE.MeshStandardMaterial({ map: cloth, roughness: .95, side: THREE.DoubleSide }))); m.castShadow = m.receiveShadow = true; TB.add(m); }
  const wood = { c: 0x8a5e44, ro: .7 }; t.add(cyl(.62, .62, .035, 48), { ...wood, m: mat([0, TABLE.y - .025, 0]) }); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .7; t.add(tube([[Math.cos(a) * .3, TABLE.y - .04, Math.sin(a) * .3], [Math.cos(a) * .36, .35, Math.sin(a) * .36], [Math.cos(a) * .48, -.04, Math.sin(a) * .48]], .03, 10, 9), wood); }
  const Y = TABLE.y + .006;
  // чайник
  { const T = [-.17, Y, -.16], en = { c: 0x2f6f8f, ro: .18 }, S = 1.08, dot = (p, n, c) => { const a = Math.atan2(p.z - T[2], p.x - T[0]); if (p.y > T[1] + .045 && p.y < T[1] + .155) { const q = (a / TAU * 11 + (Math.floor((p.y - Y) / .037) % 2) * .5); const f = q - Math.floor(q) - .5, h = ((p.y - Y) / .037) % 1 - .5; if (f * f * 1.4 + h * h < .07) c.setHex(0xf8f4ea); } if (p.y < T[1] + .02) c.setHex(0xf8f4ea); };
    t.add(lathe([[0, .0], [.085, 0], [.105, .012], [.135, .06], [.138, .1], [.115, .15], [.078, .178], [.072, .184]].map(p => [p[0] * S, p[1] * S]).reduce((a, p, i, q) => { if (i) for (let k = 1; k <= 12; k++) a.push([lerp(q[i - 1][0], p[0], k / 12), lerp(q[i - 1][1], p[1], k / 12)]); else a.push(p); return a; }, []), 220), { ...en, fn: dot, m: mat(T) });
    t.add(lathe([[.082, .19], [.07, .206], [.035, .222], [.012, .226], [.012, .238], [.024, .246], [.022, .262], [0, .27]].map(p => [p[0] * S, p[1] * S]), 40), { ...en, m: mat(T) });
    const sp = tube([[.11, .05, 0], [.18, .075, 0], [.205, .14, 0], [.255, .185, 0]], .024, 24, 14); t.add(sp, { ...en, m: mat(T, [0, -.75, 0], S) }); t.add(tube([[-.11, .15, 0], [-.19, .165, 0], [-.215, .1, 0], [-.18, .05, 0], [-.12, .045, 0]], .013, 28, 10), { c: 0xf8f4ea, ro: .25, m: mat(T, [0, -.75, 0], S) }); }
  // чашки
  out.cups = []; const cup = (x, z, tea, s = 1) => { const w = { c: 0xfaf6ee, ro: .2 }; t.add(lathe([[0, 0], [.05, 0], [.085, .012], [.092, .018], [.084, .017], [.05, .008], [0, .008]].map(p => [p[0] * s, p[1] * s]), 36), { ...w, m: mat([x, Y, z]) });
    t.add(lathe([[.028, .01], [.034, .013], [.05, .035], [.056, .07], [.0585, .075], [.054, .072], [.047, .036], [.03, .018], [0, .016]].map(p => [p[0] * s, p[1] * s]), 40), { ...w, fn: (p, n, c) => { if (Math.abs(p.y - Y - .056 * s) < .006 * s) c.setHex(0xb6322f); }, m: mat([x, Y, z]) });
    t.add(new THREE.TorusGeometry(.021 * s, .0055 * s, 8, 18), { ...w, m: mat([x + .066 * s, Y + .046 * s, z], [0, .5, 0], [1, 1.1, 1]) }); t.add(cyl(.0505 * s, .0505 * s, .002, 32), { c: tea, em: .55, ro: .08, m: mat([x, Y + .062 * s, z]) }); out.cups.push(V3(TABLE.x + x, ty + Y + .07 * s, TABLE.z + z)); };
  cup(.05, .30, 0xc9722c, 1.35); for (const [x, z] of [[.42, .16], [-.42, .15], [.4, -.24], [-.46, -.14], [.08, -.46]]) cup(x, z, 0xb0602a);
  // варенье, печенье, лимон, хвоя
  t.add(lathe([[0, 0], [.045, 0], [.05, .01], [.05, .07], [.042, .08], [.042, .09], [0, .09]], 28), { c: 0xb4142e, em: .28, ro: .1, m: mat([.24, Y, -.03]) }); t.add(ball(.052, 24, 10), { c: 0xf6efe2, fn: (p, n, c) => { if ((Math.floor(p.x * 60) + Math.floor(p.z * 60)) % 2) c.setHex(0x3f837b); }, m: mat([.24, Y + .088, -.03], [0, 0, 0], [1.05, .4, 1.05]) });
  t.add(lathe([[0, 0], [.08, 0], [.13, .018], [.133, .022], [.08, .01], [0, .009]], 40), { c: 0xf3ead8, ro: .25, m: mat([-.21, Y, .17]) }); for (let i = 0; i < 6; i++) { const a = i * 1.05; t.add(starGeo(.036, .6, .009), { c: 0xb8743c, ro: .8, fn: (p, n, c) => { if (n.y > .9 && hash2(p.x * 300 | 0, p.z * 300 | 0) > .55) c.setHex(0xfff4e4); }, m: mat([-.21 + Math.cos(a) * .06 * (i < 5 ? 1 : 0), Y + .018 + (i === 5 ? .014 : 0), .17 + Math.sin(a) * .06 * (i < 5 ? 1 : 0)], [-Math.PI / 2 + .15, 0, a]) }); }
  for (let i = 0; i < 3; i++) t.add(cyl(.03, .03, .006, 26), { c: 0xffd84f, em: .12, ro: .3, fn: (p, n, c) => { if (Math.abs(n.y) < .5) c.setHex(0xf0b92a); }, m: mat([.24 + i * .035, Y + .006 + i * .005, .2 - i * .01], [.08 * i, 0, .1]) });
  for (let i = 0; i < 60; i++) { const s = i / 60, a = (i % 2 ? 1 : -1) * .9; t.add(new THREE.ConeGeometry(.004, .055, 4), { c: i % 3 ? 0x2f5c4a : 0x568a6c, m: mat([.10 + s * .24, Y + .012 + hash2(i, 2) * .012, -.29 - s * .05], [Math.PI / 2, 0, -Math.PI / 2 + a]) }); } for (let i = 0; i < 4; i++) t.add(ball(.013, 9, 7), { c: 0xd22f3c, ro: .25, m: mat([.12 + i * .03, Y + .016, -.29 + (i % 2) * .025]) });
  // фонарь
  { const L = [-.02, Y, .02], mt = { c: 0x32343c, ro: .4 }; t.add(cyl(.07, .078, .03, 24), { ...mt, m: mat([L[0], L[1] + .015, L[2]]) }); t.add(cyl(.05, .07, .025, 24), { ...mt, m: mat([L[0], L[1] + .245, L[2]]) }); t.add(cyl(.02, .045, .035, 16), { ...mt, m: mat([L[0], L[1] + .275, L[2]]) }); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .4; t.add(cyl(.004, .004, .21, 6), { ...mt, m: mat([L[0] + Math.cos(a) * .062, L[1] + .135, L[2] + Math.sin(a) * .062]) }); } t.add(tube([[-.05, .26, 0], [-.055, .33, 0], [0, .37, 0], [.055, .33, 0], [.05, .26, 0]], .005, 18, 6), { ...mt, m: mat(L) }); t.add(ball(.026, 14, 12), { c: 0xffb14a, em: 9, m: mat([L[0], L[1] + .105, L[2]], [0, 0, 0], [1, 1.9, 1]) }); t.add(cyl(.03, .03, .05, 14), { c: 0xf5ead2, em: .5, m: mat([L[0], L[1] + .05, L[2]]) }); out.lantern = V3(TABLE.x + L[0], ty + L[1] + .12, TABLE.z + L[2]); }
  const tm = new THREE.Mesh(t.build(), propMaterial()); tm.receiveShadow = true; tm.castShadow = true; TB.add(tm);

  // пеньки-стулья: пустое место для каждого
  out.seats = []; const st = new Builder(); [180, 221, 139, 262, 98, 303].forEach((d, i) => { const a = d * Math.PI / 180, r = 1.85, x = TABLE.x + Math.sin(a) * r, z = TABLE.z + Math.cos(a) * r, y = terrainH(x, z), h = .36; out.seats.push({ x, z, y: y + h });
    st.add(cyl(.25, .28, h + .1, 22, 4), { c: 0x6a4a3a, fn: (p, n, c) => { if (n.y > .9) c.setHex(0xd9b083); else c.multiplyScalar(.8 + .4 * hash2(Math.atan2(n.z, n.x) * 9 | 0, 1)); }, m: mat([x, y + h / 2 - .05, z]) }); const cu = [0xb6322f, 0x3f837b, 0xd8a13e, 0x5a6a9f, 0xc77b86, 0x8a6aa8][i]; st.add(rbox(.44, .44, .09, .16, .045, 16, 16, 6), { c: cu, ro: 1, m: mat([x, y + h + .035, z], [-Math.PI / 2, 0, a]) }); colliders.push({ x, z, r: .3, seat: 1 }); });
  // столб для гирлянды, почтовый ящик
  const px = 5.6, pz = -.7, py = terrainH(px, pz); st.add(cyl(.05, .07, 3.3, 10, 3), { c: 0x6a4a3a, sn: .4, m: mat([px, py + 1.6, pz]) }); st.add(ball(.1), { c: 0xe9eefb, m: mat([px, py + 3.28, pz], [0, 0, 0], [1, .7, 1]) }); colliders.push({ x: px, z: pz, r: .25 });
  const sm = new THREE.Mesh(st.build(), propMaterial()); sm.castShadow = sm.receiveShadow = true; camp.add(sm);
  // гирлянда
  const vy = van.position.y, nodes = [[-3.6, vy + 2.62, -1.28], [-2.3, vy + 2.62, -1.27], [-1.2, vy + 2.66, -1.25], [-1.17, vy + 2.32, .44], [1.35, vy + 2.32, .44], [px, py + 3.2, pz]], bulbs = [], wire = new Builder();
  for (let i = 0; i < nodes.length - 1; i++) { const A = V3(...nodes[i]), B = V3(...nodes[i + 1]), L = A.distanceTo(B), pts = [], n = 14; for (let k = 0; k <= n; k++) { const q = A.clone().lerp(B, k / n); q.y -= Math.sin(k / n * Math.PI) * L * .10; pts.push(q); } const cv = new THREE.CatmullRomCurve3(pts); wire.add(new THREE.TubeGeometry(cv, 30, .007, 4), { c: 0x25262e }); const c = Math.round(L / .24); for (let k = 0; k < c; k++) { const p = cv.getPoint((k + .5) / c); p.y -= .04; bulbs.push(p); } }
  camp.add(new THREE.Mesh(wire.build(), propMaterial()));
  const bm = patch(new THREE.MeshBasicMaterial({ color: 0xffffff })), im = new THREE.InstancedMesh(ball(.032, 10, 8), bm, bulbs.length); bulbs.forEach((p, i) => { im.setMatrixAt(i, new THREE.Matrix4().makeTranslation(p.x, p.y, p.z)); im.setColorAt(i, new THREE.Color(.3, .3, .35)); }); im.frustumCulled = false; camp.add(im);
  const colr = new THREE.Color(); out.lit = 0; let shown = 0;
  out.updateBulbs = (t, order, dt) => { shown = damp(shown, order.length, 1.2, dt); for (let i = 0; i < bulbs.length; i++) { const k = i % 5, on = clamp(shown - k), g = TEAS[order[k] || 'linden'].glow, tw = .75 + .25 * Math.sin(t * 1.4 + i * 1.9); colr.setRGB(.16 + g[0] * 4.2 * on * tw, .17 + g[1] * 3.6 * on * tw, .22 + g[2] * 3.6 * on * tw); im.setColorAt(i, colr); } im.instanceColor.needsUpdate = true; };

  out.chimney = V3(van.position.x - 1.5, vy + 3.8, -2.7);
  for (let i = 0; i < 6; i++) colliders.push({ x: -3.4 + i * .88, z: -2.4, r: 1.3 }); colliders.push({ x: TABLE.x, z: TABLE.z, r: .85 }); colliders.push({ x: -3.6, z: -1.05, r: .5 });
  return out;
}
