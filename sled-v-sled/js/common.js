'use strict';
// Ели, берёзы, частицы и сияния — общие с «Пальто ждёт гостей»
// Без постобработки (телефон) тон и гамма считаются прямо в шейдере
const OUT = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n';
// ───── деревья
function spruceGeo(R, H, whorls, per, na, nc) {
  const b = new Builder(), green = new THREE.Color(THEME.tree.green), dark = new THREE.Color(THEME.tree.dark), tipc = new THREE.Color(THEME.tree.tip), snow = new THREE.Color(THEME.tree.top);
  b.add(cyl(.02, H * .032, H * .96, 7, 5), { c: 0x4a3830, sn: .3, m: mat([0, H * .48, 0]) });
  for (let w = 0; w < whorls; w++) {
    const t = w / (whorls - 1), y = H * (.10 + .84 * Math.pow(t, .92)), L = H * .30 * Math.pow(1 - t, .8) * (.9 + R() * .2) + .12;
    const n = Math.max(4, Math.round(per * (1 - t * .55))), off = R() * TAU;
    for (let k = 0; k < n; k++) {
      const a = off + (k + (R() - .5) * .45) / n * TAU, len = L * (.82 + R() * .34), wid = len * (.42 + R() * .16) + .1, dr = (.62 + .34 * (1 - t)) * (.8 + R() * .4);
      const g = new THREE.BufferGeometry(), P = [], C = [], I = [], sn = .45 + R() * .55;
      for (let side = 0; side < 2; side++) for (let i = 0; i <= na; i++) for (let j = 0; j <= nc; j++) {
        const s = i / na, v = j / nc * 2 - 1, av = Math.abs(v), edge = av === 1, jag = edge ? (i % 2 ? 1.12 : .62) : 1;
        const pr = Math.pow(Math.sin(Math.min(1, s * 1.02 + .07) * Math.PI * .93), .7) * (1 - s * .35);
        const x = s * len * (edge ? 1.0 + .06 * (i % 2) : 1), z = v * wid * .5 * pr * jag;
        let yy = -dr * len * Math.pow(s, 1.5) * .75 + len * .10 * s * s * s - av * av * wid * .24 * pr;
        const puff = (1 - av * av) * pr * sn * (.10 + len * .045);
        yy += side ? puff : -(.05 + len * .07) * pr * (1 - av * av);
        P.push(x, yy, z);
        const c = new THREE.Color();
        if (side) { c.copy(green).lerp(tipc, s * .6 * (edge ? 1 : .5)); c.lerp(snow, edge ? .12 * sn : clamp(sn * (1.25 - av * .55))); } else c.copy(dark).lerp(green, s * .8);
        C.push(c.r, c.g, c.b);
      }
      const W = nc + 1, S = (na + 1) * W;
      for (let i = 0; i < na; i++) for (let j = 0; j < nc; j++) { const q = i * W + j; I.push(q, q + W, q + 1, q + 1, q + W, q + W + 1); const u = q + S; I.push(u, u + 1, u + W, u + 1, u + W + 1, u + W); }
      g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setIndex(I); g.computeVertexNormals();
      // проверка ориентации: верх должен смотреть вверх
      const nr = g.attributes.normal; let up = 0; for (let i = S; i < S * 2; i++) up += nr.getY(i);
      if (up < 0) { for (let i = 0; i < I.length; i += 3) { const q = I[i]; I[i] = I[i + 1]; I[i + 1] = q; } g.setIndex(I); g.computeVertexNormals(); }
      let vi = 0;
      b.add(g, { ro: .9, sn: 0, m: mat([0, y, 0], [0, a, (R() - .5) * .1]), fn: (p, nn, c) => { const o = vi++ * 3; c.setRGB(C[o], C[o + 1], C[o + 2]);
        // мягкие «объёмные» нормали кроны
        nn.lerp(V3(p.x, len * .55, p.z).normalize(), .45).normalize(); const ao = .55 + .45 * clamp(Math.hypot(p.x, p.z) / (L * .85)); c.multiplyScalar(ao); } });
    }
  }
  b.add(ball(.07 + H * .006, 8, 6), { c: THEME.tree.top, m: mat([0, H * .965, 0], [0, 0, 0], [1, 1.6, 1]) });
  return b.build();
}
function birchGeo(R, H) {
  const b = new Builder(), lean = (R() - .5) * 1.2, pts = [];
  for (let i = 0; i <= 6; i++) pts.push([lean * Math.pow(i / 6, 2) + Math.sin(i * 1.3) * .06, H * i / 6, Math.cos(i * 1.1) * .06]);
  const curve = new THREE.CatmullRomCurve3(pts.map(p => V3(...p))), tg = new THREE.TubeGeometry(curve, 60, 1, 10);
  { const p = tg.attributes.position, c = V3(); for (let i = 0; i <= 60; i++) { curve.getPointAt(i / 60, c); const r = lerp(.15, .03, Math.pow(i / 60, .8)) * (H / 8) + (i < 3 ? .05 : 0);
    for (let j = 0; j <= 10; j++) { const k = i * 11 + j; p.setXYZ(k, c.x + (p.getX(k) - c.x) * r, c.y + (p.getY(k) - c.y) * r, c.z + (p.getZ(k) - c.z) * r); } } }
  b.add(tg, { c: 0xe8e2dc, ro: .8, fn: (p, n, c) => { const m = noise2(p.y * 7.3 + R() * .3, Math.atan2(n.z, n.x) * 1.4 + p.y * .3); if (m > .68) c.setHex(0x2c2628); else if (p.y < .5) c.lerp(new THREE.Color(0x5b4d4a), .6 * (1 - p.y * 2)); } });
  const twig = (o, dir, len, r, d) => {
    const e = o.clone().addScaledVector(dir, len), midp = o.clone().lerp(e, .5); midp.y += len * .08; if (d > 0) e.y -= len * .12 * d;
    const seg = d ? 3 : 5; b.add(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(o, midp, e), seg, r, d ? 3 : 4), { c: d ? 0xbfa9b0 : 0x6b5a5c, ro: .9, sn: .75 });
    if (d < 2) { const n = d ? 4 : 5; for (let i = 0; i < n; i++) { const t = .3 + .7 * i / n, q = new THREE.QuadraticBezierCurve3(o, midp, e).getPoint(t);
      const nd = dir.clone().add(V3(R() - .5, (R() - .5) * .7 - .08, R() - .5).multiplyScalar(1.5)).normalize(); twig(q, nd, len * (.34 + R() * .2), r * .55, d + 1); } }
  };
  for (let i = 0; i < 11; i++) { const t = .38 + .6 * i / 11, a = i * 2.4 + R(); twig(curve.getPointAt(t), V3(Math.cos(a), .75 + R() * .4, Math.sin(a)).normalize(), H * .27 * (1.15 - t * .7), .028 * (1.3 - t), 0); }
  return b.build();
}

function glowSprite(color, s, k = 1) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k }, uS: { value: s } },
    vertexShader: 'varying vec2 vU;uniform float uS;void main(){vU=position.xy*2.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*uS;p.z+=uS*.12;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec2 vU;uniform vec3 uC;uniform float uK;void main(){float d=length(vU);float a=pow(max(1.-d,0.),2.4);gl_FragColor=vec4(uC*a*uK,1.);' + OUT + '}' });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.userData.u = m.uniforms; q.frustumCulled = false; return q;
}
// ───── частицы: пар и искры
class Puffs {
  constructor(scene, max, additive) {
    this.max = max; this.L = []; const g = this.g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
    this.a = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.c = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4); this.a.usage = this.c.usage = THREE.DynamicDrawUsage;
    g.setAttribute('aP', this.a); g.setAttribute('aC', this.c); g.instanceCount = 0;
    const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { uTime: G.uTime },
      vertexShader: 'attribute vec4 aP,aC;varying vec2 vU;varying vec4 vC;varying float vI;void main(){vU=position.xy;vC=aC;vI=fract(float(gl_InstanceID)*.37);vec4 v=viewMatrix*vec4(aP.xyz,1.);v.xy+=position.xy*aP.w;gl_Position=projectionMatrix*v;}',
      fragmentShader: NOISE + 'varying vec2 vU;varying vec4 vC;varying float vI;uniform float uTime;void main(){float d=length(vU);' + (additive ? 'float a=pow(max(1.-d,0.),2.)+exp(-d*9.)*1.5;gl_FragColor=vec4(vC.rgb*a*vC.a,1.);' + OUT : 'float n=vn(vU*2.2+vI*40.+uTime*.25)*.7+vn(vU*5.+vI*9.-uTime*.3)*.3;float a=smoothstep(1.,.1,d+(n-.5)*.7)*smoothstep(1.,.75,d)*vC.a;gl_FragColor=vec4(vC.rgb,a);' + OUT) + '}' });
    const q = new THREE.Mesh(g, m); q.frustumCulled = false; q.renderOrder = additive ? 12 : 10; scene.add(q);
  }
  // p: {x,y,z,vx,vy,vz,s0,s1,a,life,c:[r,g,b],drag,fn}
  emit(p) { if (this.L.length < this.max) { p.t = 0; this.L.push(p); } }
  update(dt) {
    const A = this.a.array, C = this.c.array; let n = 0;
    for (let i = this.L.length - 1; i >= 0; i--) { const p = this.L[i]; p.t += dt; if (p.t >= p.life) { this.L[i] = this.L[this.L.length - 1]; this.L.pop(); } }
    for (const p of this.L) { const k = p.t / p.life, d = Math.exp(-(p.drag || 0) * dt); p.vx *= d; p.vy = p.vy * d - (p.g || 0) * dt; p.vz *= d; if (p.fn) p.fn(p, dt, k); p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
      A.set([p.x, p.y, p.z, lerp(p.s0, p.s1, Math.sqrt(k))], n * 4); C.set([p.c[0], p.c[1], p.c[2], p.a * smooth(0, .15, k) * (1 - smooth(.45, 1, k))], n * 4); n++; }
    this.g.instanceCount = n; this.a.needsUpdate = this.c.needsUpdate = true;
  }
}

function canvasTex(w, h, fn) { const c = document.createElement('canvas'); c.width = w; c.height = h; fn(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = HI ? 8 : 2; return t; }
