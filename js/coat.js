'use strict';
// Главный герой — пустое пальто. Ткань колышется в вершинном шейдере, мех — оболочками.
function makeCoat(scene) {
  const root = new THREE.Group(), tilt = new THREE.Group(); root.add(tilt); scene.add(root);
  const u = { uLean: { value: V3() }, uPh: { value: 0 }, uPuff: { value: 0 }, uWarm: { value: 0 } };
  const D = `uniform vec3 uLean;uniform float uPh,uPuff,uWarm;
    void coatD(inout vec3 p){float k=clamp(1.-p.y/1.12,0.,1.);p.xz+=uLean.xz*k*k*.55;float a=atan(p.x,p.z);
     p.xz*=1.+.045*k*sin(a*5.+uPh*1.7)+uPuff*.42*sin(3.14*clamp(p.y/1.15,0.,1.));p.x+=sin(uPh+p.y*3.)*.022*k;p.y+=.018*k*sin(a*3.-uPh*1.3);}\n`;
  const cloth = (body) => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .93, side: THREE.DoubleSide }), { uni: u,
    vPars: 'attribute vec3 aAux;varying vec3 vO,vAux;\n' + D, vBegin: 'vO=position;vAux=aAux;' + (body ? 'coatD(transformed);' : ''), fPars: 'varying vec3 vO,vAux;uniform float uWarm;\n',
    fColor: `float wv=vn(vO.xy*vec2(230.,90.)+vO.z*200.)*.5+vn(vO.zy*vec2(230.,90.)+vO.x*160.)*.5;diffuseColor.rgb*=.80+.42*wv;diffuseColor.rgb*=.86+.25*vn(vO.xy*9.+vO.z*7.);if(!gl_FrontFacing)diffuseColor.rgb*=.35;`,
    fRough: 'roughnessFactor=vAux.y;',
    fEmis: `{float rm=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);totalEmissiveRadiance+=mix(diffuseColor.rgb,vec3(1.,.72,.62),.35)*rm*.42*uShine;totalEmissiveRadiance+=vColor.rgb*vAux.x;}` });
  const RED = 0x8f2236, prof = [[.455, .06], [.462, .08], [.44, .2], [.40, .36], [.355, .52], [.318, .66], [.300, .78], [.298, .88], [.285, .97], [.235, 1.04], [.165, 1.09], [.135, 1.13]];
  const curve = new THREE.SplineCurve(prof.map(p => new THREE.Vector2(...p))), P = curve.getPoints(70);
  const Rb = y => { for (let i = 1; i < P.length; i++) if (P[i].y >= y) return lerp(P[i - 1].x, P[i].x, clamp((y - P[i - 1].y) / (P[i].y - P[i - 1].y || 1))); return .13; };
  const fold = (a, y) => 1 + Math.pow(clamp(1 - y / 1.0), 1.3) * (.075 * Math.sin(a * 9 + 1) + .04 * Math.sin(a * 5 + 2)) * (1 - .85 * Math.exp(-a * a * 9));
  const surf = (a, y, o = 0) => { const r = Rb(y) * fold(a, y) + o; return [Math.sin(a) * r * 1.06, y, Math.cos(a) * r * .9]; };
  const b = new Builder();
  { const g = new THREE.LatheGeometry(P, 128), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)); let q = surf(a, y, a > -.045 && a < .5 ? .012 * smooth(1.1, .9, y) : 0); p.setXYZ(i, ...q); } g.computeVertexNormals();
    { const n = g.attributes.normal, H = P.length; for (let i = 0; i < H; i++) { const j = 128 * H + i, v = V3().fromBufferAttribute(n, i).add(V3().fromBufferAttribute(n, j)).normalize(); n.setXYZ(i, v.x, v.y, v.z); n.setXYZ(j, v.x, v.y, v.z); } }
    b.add(g, { c: RED, ro: .95, fn: (p, n, c) => { const a = Math.atan2(p.x, p.z); const f = Math.sin(a * 9 + 1); c.multiplyScalar(1 - .22 * Math.pow(clamp(1 - p.y), 1.2) * (1 - f)); } }); }
  // застёжка: деревянные клеванты и петли, карманы с меховой кромкой
  for (let i = 0; i < 4; i++) { const y = .93 - i * .17, A = surf(-.13, y, .022), B = surf(.16, y, .024), C = surf(.02, y, .034); b.add(tube([A, [(A[0] + C[0]) / 2, y + .012, C[2]], C, [(B[0] + C[0]) / 2, y + .012, C[2]], B], .0065, 20, 6), { c: 0xe8cf9c }); b.add(tube([A, [(A[0] + C[0]) / 2, y - .012, C[2]], C, [(B[0] + C[0]) / 2, y - .012, C[2]], B], .0065, 20, 6), { c: 0xe8cf9c }); b.add(new THREE.CapsuleGeometry(.0135, .055, 6, 12), { c: 0xb9824a, ro: .4, m: mat([C[0], y, C[2] + .008], [0, 0, 1.45]) }); }
  for (const s of [-1, 1]) { const a = s * .72, g = new THREE.PlaneGeometry(1, 1, 12, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const uu = p.getX(i), v = p.getY(i), e = Math.max(Math.abs(uu), Math.abs(v)) * 2; p.setXYZ(i, ...surf(a + uu * .46, .42 + v * .17, .018 * (1 - Math.pow(e, 8)) + .003)); } g.computeVertexNormals(); b.add(g, { c: 0x8f1f33 }); }
  const body = new THREE.Mesh(b.build(), cloth(true)); body.castShadow = body.receiveShadow = true; tilt.add(body);

  const FU = { uni: u, vPars: D, vBegin: 'coatD(transformed);' }, FC = { root: 0x9a8478, tip: 0xfff4e4 };
  const band = (y0, y1, bulge, seg = 110, rows = 12) => { const g = new THREE.BufferGeometry(), p = [], I = []; for (let i = 0; i <= rows; i++) { const v = i / rows, ang = v * Math.PI; for (let j = 0; j <= seg; j++) { const a = j / seg * TAU - Math.PI; p.push(...surf(a, lerp(y0, y1, .5 - .5 * Math.cos(ang)), Math.sin(ang) * bulge)); } } for (let i = 0; i < rows; i++) for (let j = 0; j < seg; j++) { const q = i * (seg + 1) + j; I.push(q, q + 1, q + seg + 1, q + 1, q + seg + 2, q + seg + 1); } g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(I); g.computeVertexNormals(); return g; };
  tilt.add(furMesh(band(.05, .17, .035), { len: .062, dens: 135, shells: 20, ...FC, ...FU }));
  { const g = new THREE.TorusGeometry(.17, .058, 14, 64); g.rotateX(Math.PI / 2); g.scale(1.08, 1.05, .95); g.translate(0, 1.09, 0); tilt.add(furMesh(g, { len: .07, dens: 125, shells: 20, ...FC, ...FU })); }

  // капюшон
  const head = new THREE.Group(); head.position.set(0, 1.12, 0); tilt.add(head);
  const HY = .205, hoodP = [[.222, .175], [.252, .12], [.272, .04], [.272, -.05], [.245, -.14], [.185, -.225], [.10, -.285], [.03, -.33], [0, -.345]].reverse();
  const hood = (k) => { const c = new THREE.SplineCurve(hoodP.map(p => new THREE.Vector2(p[0] * k, p[1] * k))).getPoints(40); const g = new THREE.LatheGeometry(c, 72); g.rotateX(Math.PI / 2); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { let x = p.getX(i), y = p.getY(i) * 1.1, z = p.getZ(i); const back = smooth(-.12, -.34, z); y += .06 * back - .05 * back * back; if (y > 0) y += .035 * Math.exp(-x * x * 90) * smooth(.2, .0, z); z += .03 * y; p.setXYZ(i, x, y + HY, z); } g.computeVertexNormals(); return g; };
  const hb = new Builder(); hb.add(hood(1), { c: RED, ro: .95 }); const hm = new THREE.Mesh(hb.build(), cloth(false)); hm.castShadow = true; head.add(hm);
  const inside = new THREE.Mesh(hood(.95), patch(new THREE.MeshBasicMaterial({ color: 0x2a1426, side: THREE.DoubleSide }), { uni: u, vPars: 'varying vec3 vO;\n', vBegin: 'vO=position;', fPars: 'varying vec3 vO;uniform float uWarm;\n', fColor: 'float dd=length(vO-vec3(0.,.19,.02));diffuseColor.rgb+=vec3(1.,.45,.16)*(.16+uWarm)*exp(-dd*7.);' })); head.add(inside);
  { const g = new THREE.TorusGeometry(.222, .046, 16, 90); g.scale(1, 1.1, 1.15); g.translate(0, HY, .172); head.add(furMesh(g, { len: .095, dens: 112, shells: 26, droop: .25, ...FC })); }
  const eyeM = patch(new THREE.MeshBasicMaterial({ color: 0xffffff }), { fColor: 'diffuseColor.rgb=vec3(3.2,2.1,1.05);' }), eyes = [-1, 1].map(s => { const e = new THREE.Mesh(ball(.027, 16, 12), eyeM); e.position.set(s * .078, HY - .005, .115); e.scale.set(1, 1.45, .6); head.add(e); return e; });
  const gl = glowSprite(0xff9a4a, .5, .3); gl.position.set(0, HY, .13); head.add(gl);
  // глазки тех, кто однажды заберётся внутрь
  const extra = new THREE.Group(); extra.visible = false; head.add(extra);

  // рукава
  const sleeve = s => { const piv = new THREE.Group(); piv.position.set(s * .245, 1.0, 0); const q = new Builder(), L = .50, pr = []; for (let i = 0; i <= 30; i++) { const t = i / 30; pr.push(new THREE.Vector2(lerp(.112, .088, t) * (1 + .05 * Math.sin(t * 22) * t) * Math.pow(smooth(-.12, .12, t), .8), -t * L)); }
    const g = new THREE.LatheGeometry(pr.reverse(), 36), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const t = -p.getY(i) / L; p.setZ(i, p.getZ(i) + .07 * t * t); } g.computeVertexNormals(); q.add(g, { c: RED, ro: .95 }); q.add(new THREE.SphereGeometry(.1, 24, 16), { c: RED, ro: .95, m: mat([0, -.015, 0]) }); q.add(cyl(.082, .082, .004, 24), { c: 0x140a14, m: mat([0, -L + .012, .068]) });
    const m = new THREE.Mesh(q.build(), cloth(false)); m.castShadow = true; piv.add(m); const c = new THREE.TorusGeometry(.088, .034, 12, 44); c.rotateX(Math.PI / 2); c.scale(1, 1.3, 1); c.translate(0, -L + .02, .066); piv.add(furMesh(c, { len: .055, dens: 140, shells: 16, ...FC })); tilt.add(piv); return piv; };
  const sl = [sleeve(-1), sleeve(1)];
  const light = new THREE.PointLight(0xffa860, 1.6, 6, 1.6); scene.add(light); // живёт отдельно от пальто: число ламп в сцене не должно меняться

  const S = { root, light, pos: root.position, yaw: 0, vel: V3(), hug: 0, warm: 0, puff: 0, ph: 0, blink: 2, hop: 0, lookY: 0, u, speed: 0, drink: 0,
    fill(cols) { while (extra.children.length) extra.remove(extra.children[0]); cols.forEach((c, i) => { const a = i / cols.length * TAU + .5, r = i % 2 ? .125 : .105, m = patch(new THREE.MeshBasicMaterial(), { uni: { uC: { value: new THREE.Color(...c).multiplyScalar(2) } }, fPars: 'uniform vec3 uC;\n', fColor: 'diffuseColor.rgb=uC;' }); for (const s of [-1, 1]) { const e = new THREE.Mesh(ball(.0125, 10, 8), m); e.position.set(Math.cos(a) * r + s * .021, HY + Math.sin(a) * r * 1.15, .09); e.scale.y = 1.35; e.userData.b = Math.random() * 5; extra.add(e); } }); extra.visible = cols.length > 0; },
    update(dt, t) {
      const sp = Math.hypot(this.vel.x, this.vel.z); this.speed = damp(this.speed, sp, 6, dt); this.ph += dt * (1.6 + this.speed * 1.9);
      const f = V3(Math.sin(this.yaw), 0, Math.cos(this.yaw)), fwd = this.vel.dot(f), side = this.vel.x * f.z - this.vel.z * f.x, L = u.uLean.value;
      L.x = damp(L.x, clamp(-side * .16, -.5, .5), 5, dt); L.z = damp(L.z, clamp(-fwd * .125, -.6, .6), 5, dt); u.uPh.value = this.ph; u.uPuff.value = damp(u.uPuff.value, this.puff, 2, dt); u.uWarm.value = damp(u.uWarm.value, this.warm, 3, dt);
      const bob = Math.abs(Math.sin(this.ph * 1.35)) * .055 * clamp(this.speed / 3); root.rotation.y = this.yaw; tilt.position.y = .02 + bob + this.hop; tilt.rotation.x = damp(tilt.rotation.x, clamp(fwd * .035, -.2, .2), 5, dt); tilt.rotation.z = Math.sin(this.ph * 1.35) * .035 * clamp(this.speed / 3) + Math.sin(t * .9) * .008; tilt.scale.y = 1 + Math.sin(t * 1.7) * .006 - bob * .35;
      head.rotation.y = damp(head.rotation.y, this.lookY, 4, dt); head.rotation.x = -.03 + Math.sin(t * .8) * .03 - this.speed * .015 + this.drink * .15; head.rotation.z = Math.sin(t * .55) * .04;
      this.hugA = damp(this.hugA || 0, this.hug, 6, dt); const sw = Math.sin(this.ph * 1.35) * .35 * clamp(this.speed / 3);
      sl.forEach((q, i) => { const s = i ? 1 : -1; q.rotation.set(-.12 + sw * s - this.hugA * 1.35 - (i ? this.drink * 1.5 : 0) + this.speed * .05, -s * this.hugA * .25 - (i ? this.drink * .5 : 0), s * (.24 + .03 * Math.sin(t * 1.1 + i) + this.speed * .035 + this.hugA * .25 + u.uPuff.value * .3)); });
      this.blink -= dt; if (this.blink < -.14) this.blink = 1.5 + Math.random() * 4; const bl = this.blink < 0 ? .12 : 1; eyes.forEach(e => { e.scale.y = 1.45 * (this.hug > .5 ? .3 : bl); });
      for (const e of extra.children) e.scale.y = Math.sin(t * .7 + Math.floor(e.userData.b * 9)) > .97 ? .15 : 1.35;
      light.position.set(root.position.x + f.x * .75, root.position.y + .95, root.position.z + f.z * .75); light.intensity = 1.3 + 3 * u.uWarm.value + .15 * Math.sin(t * 5.3);
    } };
  S.head = head; return S;
}
