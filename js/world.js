'use strict';
// Лес: рельеф, небо, деревья, четыре особых места, снегопад, частицы.
const SPOTS = {
  rowan: { x: -23, z: -9, r: 5 }, star: { x: 23, z: -15, r: 11 },
  honey: { x: 17, z: 20, r: 4.5 }, sleep: { x: -18, z: 21, r: 7.5 },
};
const POND_Y = -.42, BOUND = 44;
const colliders = []; // {x,z,r}

function terrainH(x, z) {
  const r = Math.hypot(x, z), flat = smooth(5, 19, r);
  let h = fbm(x * .042 + 3, z * .042 + 8) * 3.1 * flat + fbm(x * .19, z * .19, 3) * (.16 + .5 * flat);
  h += smooth(42, 110, r) * (13 + 9 * fbm(x * .02 + 40, z * .02, 2));
  for (const k in SPOTS) { const s = SPOTS[k], d = Math.hypot(x - s.x, z - s.z);
    if (k === 'star') { const e = d + 1.6 * fbm(x * .3, z * .3, 2); h = lerp(h, POND_Y + .22, 1 - smooth(9, 15, e)); h = lerp(h, POND_Y - .5, 1 - smooth(6.6, 9, e)); }
    else h = lerp(h, .1, .8 * (1 - smooth(s.r * .6, s.r * 1.7, d))); }
  return h;
}
const onPond = (x, z) => Math.hypot(x - SPOTS.star.x, z - SPOTS.star.z) < 9.5 && terrainH(x, z) < POND_Y;
const groundH = (x, z) => { const h = terrainH(x, z); return h < POND_Y && Math.hypot(x - SPOTS.star.x, z - SPOTS.star.z) < 13 ? POND_Y : h; };

const TRAIL_F = `uniform sampler2D uTrail;
vec4 trailAt(vec2 p){vec2 u=p/${TRAIL.toFixed(1)}+.5;return texture2D(uTrail,u);}
float trailH(vec2 p){vec4 t=trailAt(p);return -t.r*.15+t.g*.05;}
`;
function makeTerrain() {
  const N = 330, g = new THREE.PlaneGeometry(2, 2, N, N), p = g.attributes.position, n = g.attributes.normal;
  const w = u => 125 * (.36 * u + .64 * u * u * u);
  for (let i = 0; i < p.count; i++) {
    const x = w(p.getX(i)), z = w(-p.getY(i)), e = .25;
    p.setXYZ(i, x, terrainH(x, z), z);
    const nn = V3(terrainH(x - e, z) - terrainH(x + e, z), 2 * e, terrainH(x, z - e) - terrainH(x, z + e)).normalize();
    n.setXYZ(i, nn.x, nn.y, nn.z);
  }
  const m = patch(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .88 }), {
    vPars: 'varying vec3 vWP;varying vec3 vWN;\n' + TRAIL_F,
    vBegin: 'vWP=position;vWN=normal;transformed.y+=trailH(position.xz);',
    fPars: 'varying vec3 vWP;varying vec3 vWN;\n' + TRAIL_F + `
      float snowBump(vec2 p){float w=vn(p*vec2(.9,2.3)+vn(p*.5)*2.);return trailH(p)+w*.045+vn(p*7.)*.008+vn(p*23.)*.0022;}`,
    fColor: `float tr=trailAt(vWP.xz).r;
      diffuseColor.rgb=mix(vec3(.84,.885,.97),vec3(.93,.93,.97),vn(vWP.xz*.35));
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.60,.69,.90),tr*.55);`,
    fNormal: `{vec2 q=vWP.xz;float dist=length(vViewPosition);float e=.05+dist*.002;float b=snowBump(q);
      vec2 gr=vec2(snowBump(q+vec2(e,0.))-b,snowBump(q+vec2(0.,e))-b)/e;gr*=exp(-dist*.018);
      vec3 wn=normalize(normalize(vWN)-vec3(gr.x,0.,gr.y));
      normal=normalize((viewMatrix*vec4(wn,0.)).xyz);}`,
    fEmis: `{vec2 c=vWP.xz*26.;vec2 id=floor(c);float s=h21(id);vec3 V=normalize(cameraPosition-vWP);float dist=length(vViewPosition);
      float tw=pow(.5+.5*sin(s*417.+dot(V,vec3(31.,23.,29.))*(2.+s*3.)),36.);
      float sp=step(.86,s)*tw*smoothstep(.5,.1,length(fract(c)-.5))*exp(-dist*.09);
      totalEmissiveRadiance+=sp*vec3(1.,.93,.86)*2.2*uShine;}`,
  });
  const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; return mesh;
}

// Текстура следов: в неё допечатываются мягкие кисти, снег в шейдере проседает по ней
class Trails {
  constructor(R, size) {
    this.R = R; this.rt = new THREE.WebGLRenderTarget(size, size, { depthBuffer: false, generateMipmaps: false });
    this.cam = new THREE.OrthographicCamera(-TRAIL / 2, TRAIL / 2, TRAIL / 2, -TRAIL / 2, -1, 1);
    this.scene = new THREE.Scene(); this.max = 64; this.n = 0; this.clear = true;
    this.mat = new THREE.ShaderMaterial({
      depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor,
      vertexShader: 'varying vec2 vU;varying float vK;void main(){vU=position.xy*2.;vK=instanceMatrix[2].z;vec4 q=instanceMatrix*vec4(position.xy,0.,1.);gl_Position=projectionMatrix*vec4(q.xy,0.,1.);}',
      fragmentShader: 'varying vec2 vU;varying float vK;void main(){float d=length(vU);gl_FragColor=vec4((1.-smoothstep(.42,.72,d))*vK,smoothstep(.55,.75,d)*(1.-smoothstep(.75,1.,d))*vK,0.,1.);}',
    });
    this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), this.mat, this.max); this.mesh.frustumCulled = false;
    this.scene.add(this.mesh); G.uTrail.value = this.rt.texture; this.m4 = new THREE.Matrix4();
  }
  stamp(x, z, r, k = 1) {
    if (this.n >= this.max) return;
    // v текстуры растёт вместе с z
    this.m4.makeScale(r * 2.6, r * 2.6, k); this.m4.setPosition(x, z, 0); this.mesh.setMatrixAt(this.n++, this.m4);
  }
  flush() {
    if (!this.n && !this.clear) return;
    const R = this.R, ac = R.autoClear; this.mesh.count = this.n; this.mesh.instanceMatrix.needsUpdate = true;
    R.setRenderTarget(this.rt); R.autoClear = false; if (this.clear) { R.setClearColor(0, 1); R.clear(); this.clear = false; }
    if (this.n) R.render(this.scene, this.cam);
    R.setRenderTarget(null); R.autoClear = ac; this.n = 0;
  }
}

function makeSky() {
  const uni = { uTop: { value: new THREE.Color() }, uMid: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGlowC: { value: new THREE.Color() },
    uStars: { value: 0 }, uAur: { value: 0 }, uMoon: { value: V3(.42, .5, -.76).normalize() }, uMoonK: { value: 1 }, uTime: G.uTime, uGlow: G.uGlow, uFogA: G.uFogA, uFogB: G.uFogB };
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: uni,
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(viewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: NOISE + `varying vec3 vD;uniform vec3 uTop,uMid,uHor,uGlowC,uGlow,uMoon,uFogA,uFogB;uniform float uStars,uAur,uMoonK,uTime;
    float ridge(float a,float s,float h){float n=fb(vec2(a*s,s*3.7))*h;float t=a*s*26.;float i=floor(t),f=fract(t)-.5;float th=(.5+.5*h21(vec2(i,s)))*.028;return n+max(0.,th*(1.-abs(f)*2.2));}
    void main(){vec3 d=normalize(vD);float y=max(d.y,0.);
      float k=pow(max(dot(normalize(vec3(d.x,d.y*1.8,d.z)),normalize(vec3(uGlow.x,0.,uGlow.z))),0.),3.);
      vec3 c=mix(uHor,uMid,smoothstep(0.,.32,y));c=mix(c,uTop,smoothstep(.22,.85,y));
      c+=uGlowC*k*exp(-y*4.2);
      vec2 cu=d.xz/(y+.16);float cl=fb(cu*vec2(.7,1.6)+uTime*.006);cl=smoothstep(.5,.85,cl)*smoothstep(.02,.22,y)*(1.-smoothstep(.5,.9,y));
      c=mix(c,mix(uMid*1.25,uGlowC*1.3+uHor*.7,k),cl*.5);
      // звёзды
      vec2 g=vec2(atan(d.x,d.z)*36.,asin(d.y)*42.);vec2 id=floor(g);float s=h21(id);vec2 o=vec2(h21(id+3.),h21(id+9.))*.6+.2;
      float st=step(.72,s)*smoothstep(.10*s,0.,length((fract(g)-o)*vec2(max(cos(asin(d.y)),.2),1.)))*(.55+.45*sin(uTime*(1.+s*2.)+s*90.));
      c+=st*uStars*vec3(1.,.95,.9)*smoothstep(.05,.3,y)*(1.-cl)*(.6+2.*fract(s*31.));
      // северное сияние
      if(uAur>.001){vec3 a=vec3(0.);for(int i=0;i<14;i++){float f=float(i)/14.;float hh=.32+f*.55;vec2 q=d.xz/(d.y+.12)*hh;
        float wv=fb(q*1.15+vec2(uTime*.018,-uTime*.011));float band=exp(-pow((wv-.47)*17.,2.));
        float ray=.45+.55*vn(vec2(q.x*13.+wv*9.,uTime*.16));a+=band*ray*mix(vec3(.16,1.,.62),vec3(.72,.32,1.),f)*(1.-f)*.2;}
        c+=a*uAur*smoothstep(.03,.25,d.y);}
      // луна
      float md=distance(d,uMoon);float disc=1.-smoothstep(.052,.056,md);float cr=fb((d.xy-uMoon.xy)*34.+4.);
      c=mix(c,vec3(1.35,1.27,1.12)*(.72+.42*cr),disc*uMoonK);c+=(exp(-md*7.)*.22+exp(-md*2.2)*.09)*vec3(.95,.85,.9)*uMoonK;
      // дальние гряды леса
      float az=atan(d.x,-d.z);float cc=abs(az)>2.7?1.:0.;float az2=mix(az,abs(az),smoothstep(2.6,3.1,abs(az)));
      vec3 fg=mix(uFogA,uFogB,pow(max(dot(d,uGlow)*.5+.5,0.),3.));
      float r1=ridge(az2+9.,2.1,.22),r2=ridge(az2+20.,3.3,.15);
      c=mix(c,mix(c,fg*.86,.55),smoothstep(.003,-.003,d.y-r1));c=mix(c,fg*.8,smoothstep(.003,-.003,d.y-r2)*.8);
      c=mix(c,fg,1.-smoothstep(-.02,.09,d.y));
      gl_FragColor=vec4(c,1.);}` });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); mesh.frustumCulled = false; mesh.renderOrder = -10; mesh.userData.u = uni; return mesh;
}

// ───── деревья
function spruceGeo(R, H, whorls, per, na, nc) {
  const b = new Builder(), green = new THREE.Color(0x24483f), dark = new THREE.Color(0x122a2b), tipc = new THREE.Color(0x5d8a78), snow = new THREE.Color(0xe9eefb);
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
  b.add(ball(.07 + H * .006, 8, 6), { c: 0xe9eefb, m: mat([0, H * .965, 0], [0, 0, 0], [1, 1.6, 1]) });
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

function makeForest(scene, R) {
  const pts = [], add = (x, z, r, k) => { for (const p of pts) if (Math.hypot(p.x - x, p.z - z) < (p.r + r)) return false; pts.push({ x, z, r, k }); return true; };
  const free = (x, z, pad) => {
    if (Math.hypot(x - .5, z) < 9.5 + pad) return false;
    if (x > 1 && x < 7 && z < 0 && z > -26) return false;      // просвет к закату
    for (const k in SPOTS) { const s = SPOTS[k]; if (Math.hypot(x - s.x, z - s.z) < s.r + pad) return false;
      const t = clamp((x * s.x + z * s.z) / (s.x * s.x + s.z * s.z)), dx = x - s.x * t, dz = z - s.z * t, w = Math.sin(t * 9) * 1.5, l = Math.hypot(s.x, s.z);
      if (Math.abs((dx * -s.z + dz * s.x) / l - w) < 1.7 + pad * .5 && t > 0 && t < 1) return false; }
    return true;
  };
  let guard = 0; while (pts.length < 330 && guard++ < 9000) { const a = R() * TAU, r = 9 + Math.sqrt(R()) * 47, x = Math.cos(a) * r, z = Math.sin(a) * r; if (free(x, z, .6)) add(x, z, .9 + R() * .9, R() < .2 ? 'b' : 's'); }
  const inner = pts.length;
  guard = 0; while (pts.length < inner + 950 && guard++ < 20000) { const a = R() * TAU, r = 54 + Math.sqrt(R()) * 64; add(Math.cos(a) * r, Math.sin(a) * r, 1.2, 'f'); }

  const lo = matchMedia('(pointer: coarse)').matches, na = lo ? 4 : 7, nc = lo ? 2 : 4;
  const geos = { s: [spruceGeo(R, 7, 16, 13, na, nc), spruceGeo(R, 5.4, 13, 12, na, nc), spruceGeo(R, 8.6, 19, 13, na, nc)], m: [spruceGeo(R, 7, 14, 10, 4, 2), spruceGeo(R, 8.6, 16, 10, 4, 2)], f: [spruceGeo(R, 8, 10, 7, 3, 2), spruceGeo(R, 10, 11, 7, 3, 2)], b: [birchGeo(R, 8.5), birchGeo(R, 7)] };
  const near = propMaterial({ sway: .0016, fade: true, side: THREE.DoubleSide }), far = propMaterial({ side: THREE.DoubleSide });
  const groups = {}, m4 = new THREE.Matrix4();
  for (const p of pts) {
    if (p.k === 's' && Math.hypot(p.x, p.z) > 36) p.k = 'm';
    const v = Math.floor(R() * geos[p.k].length), sec = Math.floor((Math.atan2(p.z, p.x) + Math.PI) / TAU * 9.999), key = p.k + v + '_' + sec;
    const s = (p.k === 'f' ? 1 : .62) + R() * .55; (groups[key] ||= { g: geos[p.k][v], k: p.k, l: [] }).l.push([p.x, terrainH(p.x, p.z) - .12, p.z, s, R() * TAU]);
    if (p.k !== 'f') colliders.push({ x: p.x, z: p.z, r: .3 * s + .08 });
  }
  const shadowL = [];
  for (const k in groups) { const q = groups[k], im = new THREE.InstancedMesh(q.g, q.k === 'f' ? far : near, q.l.length);
    q.l.forEach((a, i) => { m4.compose(V3(a[0], a[1], a[2]), new THREE.Quaternion().setFromEuler(new THREE.Euler((R() - .5) * .06, a[4], (R() - .5) * .06)), V3(a[3], a[3] * (.92 + R() * .2), a[3])); im.setMatrixAt(i, m4); if (q.k === 's' || q.k === 'm') shadowL.push(m4.clone()); });
    im.computeBoundingSphere(); im.receiveShadow = q.k !== 'f'; if (q.k === 'b') im.castShadow = true; scene.add(im); }
  // тени елей — от упрощённой модели
  const sg = spruceGeo(R, 7, 7, 7, 3, 2), sm = new THREE.InstancedMesh(sg, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }), shadowL.length);
  shadowL.forEach((m, i) => sm.setMatrixAt(i, m)); sm.castShadow = true; sm.frustumCulled = false; scene.add(sm);

  // мелочи: камни, пеньки, кустики, брёвна
  const b = new Builder(), rock = () => { const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, s = R() * 50; for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i), k = .8 + .5 * noise2(v.x * 1.4 + s, v.y * 1.4 + v.z * 1.1); p.setXYZ(i, v.x * k, v.y * k * .7, v.z * k); } g.computeVertexNormals(); const n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i).normalize(), q = V3().fromBufferAttribute(n, i).lerp(v, .65).normalize(); n.setXYZ(i, q.x, q.y, q.z); } return g; };
  let c = 0; guard = 0;
  while (c < 110 && guard++ < 3000) {
    const a = R() * TAU, r = 7 + R() * 36, x = Math.cos(a) * r, z = Math.sin(a) * r; if (!free(x, z, -.6) || pts.some(p => Math.hypot(p.x - x, p.z - z) < 1)) continue;
    const y = terrainH(x, z), k = R(); c++;
    if (k < .33) { const s = .25 + R() * .5; b.add(rock(), { c: 0x71707f, ro: .9, sn: 1, m: mat([x, y, z], [0, R() * 6, 0], s) }); if (s > .4) colliders.push({ x, z, r: s }); }
    else if (k < .45) { const h = .35 + R() * .3; b.add(cyl(.24, .31, h, 14, 3), { c: 0x5d463c, sn: 0, m: mat([x, y + h / 2 - .05, z]) }); b.add(ball(.27, 16, 8), { c: 0xe9eefb, m: mat([x, y + h - .05, z], [0, 0, 0], [1, .55, 1]) }); colliders.push({ x, z, r: .4 }); }
    else for (let i = 0; i < 9; i++) { const q = R() * TAU, l = .5 + R() * .6, d = [Math.cos(q) * l * .5, l, Math.sin(q) * l * .5], e = [x + d[0], y + d[1], z + d[2]];
      b.add(tube([[x, y - .05, z], [x + d[0] * .4, y + l * .6, z + d[2] * .4], e], .011, 4, 4), { c: 0x6d4f50, sn: .5 });
      if (k > .72) for (let j = 0; j < 3; j++) b.add(ball(.032, 7, 5), { c: 0xc8344a, ro: .35, sn: .6, m: mat([e[0] + (R() - .5) * .14, e[1] - R() * .12, e[2] + (R() - .5) * .14]) });
      else b.add(ball(.045, 7, 5), { c: 0xe9eefb, m: mat(e) }); }
  }
  const mesh = new THREE.Mesh(b.build(), propMaterial({ fade: true })); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
}

// ───── особые места
function glowSprite(color, s, k = 1) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: k }, uS: { value: s } },
    vertexShader: 'varying vec2 vU;uniform float uS;void main(){vU=position.xy*2.;vec4 p=modelViewMatrix*vec4(0.,0.,0.,1.);p.xy+=position.xy*uS;p.z+=uS*.12;gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec2 vU;uniform vec3 uC;uniform float uK;void main(){float d=length(vU);float a=pow(max(1.-d,0.),2.4);gl_FragColor=vec4(uC*a*uK,1.);}' });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.userData.u = m.uniforms; q.frustumCulled = false; return q;
}
function beam(color, h = 9, w = 1.1) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uC: { value: new THREE.Color(color) }, uK: { value: 1 }, uTime: G.uTime },
    vertexShader: `varying vec2 vU;void main(){vU=uv;vec3 o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;vec3 r=normalize(cross(vec3(0.,1.,0.),cameraPosition-o));gl_Position=projectionMatrix*viewMatrix*vec4(o+r*position.x*${w.toFixed(2)}+vec3(0.,(position.y+.5)*${h.toFixed(2)},0.),1.);}`,
    fragmentShader: NOISE + 'varying vec2 vU;uniform vec3 uC;uniform float uK,uTime;void main(){float x=abs(vU.x-.5)*2.;float a=pow(1.-x,2.5)*pow(1.-vU.y,1.6)*smoothstep(0.,.06,vU.y);a*=.6+.6*vn(vec2(vU.x*5.,vU.y*5.-uTime*.5));gl_FragColor=vec4(uC*a*uK*.55,1.);}' });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), m); q.frustumCulled = false; q.userData.u = m.uniforms; return q;
}
function starGeo(r, k, d) { const s = new THREE.Shape(); for (let i = 0; i <= 10; i++) { const a = i / 10 * TAU + Math.PI / 2, q = i % 2 ? r * k : r; s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * q, Math.sin(a) * q); }
  return new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: r * .12, bevelThickness: r * .16, bevelSegments: 4 }); }

function makeSpots(scene, R) {
  const mt = propMaterial(), out = {}, put = (b, s, o = 0) => { const m = new THREE.Mesh(b.build(), mt); m.position.set(s.x, terrainH(s.x, s.z) + o, s.z); m.castShadow = m.receiveShadow = true; scene.add(m); return m; };
  // Рябина со снегирями
  { const s = SPOTS.rowan, b = new Builder(), clusters = [];
    const br = (o, d, l, r, k) => { const e = o.clone().addScaledVector(d, l), c = o.clone().lerp(e, .5); c.y += l * .12; const q = new THREE.QuadraticBezierCurve3(o, c, e);
      b.add(new THREE.TubeGeometry(q, 8, r, 7), { c: 0x6a5048, sn: .8 }); if (k < 3) for (let i = 0; i < 4 - (k > 1); i++) { const p = q.getPoint(.4 + .6 * (i + 1) / 4), a = R() * TAU; br(p, d.clone().multiplyScalar(.7).add(V3(Math.cos(a) * .8, .22 + R() * .3, Math.sin(a) * .8)).normalize(), l * .58, r * .6, k + 1); } else if (R() < .55) clusters.push(e); };
    b.add(cyl(.10, .2, 1.5, 12, 3), { c: 0x6a5048, m: mat([0, .7, 0]) });
    for (let i = 0; i < 5; i++) { const a = i / 5 * TAU; br(V3(0, 1.3 + i * .07, 0), V3(Math.cos(a) * .8, 1, Math.sin(a) * .8).normalize(), 1.5, .06, 0); }
    for (const c of clusters) { for (let i = 0; i < 11; i++) { const a = R() * TAU, r = Math.sqrt(R()) * .13; b.add(ball(.034, 8, 6), { c: 0xe0303a, em: .25, ro: .3, m: mat([c.x + Math.cos(a) * r, c.y - .1 - R() * .08, c.z + Math.sin(a) * r]) }); } b.add(ball(.12, 10, 6), { c: 0xe9eefb, m: mat([c.x, c.y - .035, c.z], [0, 0, 0], [1.1, .5, 1.1]) }); }
    out.rowan = { m: put(b, s) }; colliders.push({ x: s.x, z: s.z, r: .45 });
    out.birds = clusters.filter((_, i) => i % 9 === 0).slice(0, 6).map((c, i) => { const q = new Builder();
      q.add(ball(.11, 14, 10), { c: 0xd9483f, fn: (p, n, c) => { if (n.z < -.1) c.setHex(0x70798c); if (n.y > .75) c.setHex(0x24242c); }, m: mat([0, .1, 0], [0, 0, 0], [1, 1.02, 1.1]) });
      q.add(ball(.068, 12, 8), { c: 0x23232b, m: mat([0, .215, .05]) }); q.add(new THREE.ConeGeometry(.02, .045, 6), { c: 0x3a3a42, m: mat([0, .205, .125], [1.57, 0, 0]) });
      q.add(rbox(.05, .15, .012, .01, .005, 2, 2, 2), { c: 0x23232b, m: mat([0, .07, -.15], [1.0, 0, 0]) }); for (const e of [-1, 1]) q.add(ball(.011, 6, 5), { c: 0xffffff, em: .4, m: mat([e * .05, .235, .09]) });
      const m = new THREE.Mesh(q.build(), mt); m.castShadow = true; const home = c.clone().add(out.rowan.m.position); home.y += .02; m.position.copy(home); m.rotation.y = R() * TAU; scene.add(m); return { m, home, t: 0, a: R() * TAU, st: 0, i }; });
  }
  // Замёрзший пруд с упавшей звездой
  { const s = SPOTS.star, ice = patch(new THREE.MeshStandardMaterial({ color: 0x4f7ea3, roughness: .16, transparent: true, opacity: .9 }), {
      vPars: 'varying vec3 vWP;\n', vBegin: 'vWP=(modelMatrix*vec4(position,1.)).xyz;', fPars: `varying vec3 vWP;\n${TRAIL_F}\n`,
      fColor: `vec2 ic=vWP.xz-vec2(${s.x.toFixed(1)},${s.z.toFixed(1)});vec2 wq=vWP.xz+vec2(fb(vWP.xz*1.3),fb(vWP.xz*1.3+9.))*1.1;
        vec2 e1=abs(fract(wq*.42)-.5);float ck=max(smoothstep(.488,.499,max(e1.x,0.)),smoothstep(.49,.499,e1.y))*step(.3,vn(vWP.xz*.8));
        float sn=smoothstep(.52,.72,fb(vWP.xz*.42+3.))*.85;float gl=exp(-length(ic)*.62);
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.10,.22,.38),fb(vWP.xz*.8)*.8);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.8,.9,1.),max(ck*.6,sn));
        diffuseColor.rgb+=trailAt(vWP.xz).r*.08;`,
      fRough: 'roughnessFactor=mix(.12,.9,sn);', fEmis: 'totalEmissiveRadiance+=vec3(.35,.75,1.)*gl*(.45+ck*2.)*uStarK;' });
    ice.userData = {}; out.starK = { value: 1 }; const ob = ice.onBeforeCompile; ice.onBeforeCompile = q => { ob(q); q.uniforms.uStarK = out.starK; q.fragmentShader = 'uniform float uStarK;\n' + q.fragmentShader; };
    const im = new THREE.Mesh(new THREE.CircleGeometry(12.5, 48).rotateX(-Math.PI / 2), ice); im.position.set(s.x, POND_Y, s.z); im.receiveShadow = true; scene.add(im);
    const b = new Builder(); b.add(starGeo(.42, .52, .12), { c: 0xbfeaff, em: 2.2, ro: .3 }); const m = new THREE.Mesh(b.build(), mt); m.position.set(s.x, POND_Y + .14, s.z); m.rotation.set(-1.15, .2, .35); scene.add(m); out.star = { m };
    const rk = new Builder(); for (let i = 0; i < 26; i++) { const a = i / 26 * TAU + R() * .2, q = 10.4 + R() * 1.6, px = Math.cos(a) * q, pz = Math.sin(a) * q, y = terrainH(s.x + px, s.z + pz) - POND_Y;
      for (let j = 0; j < 7; j++) { const h = .7 + R() * .8, x = px + R() * .7, z = pz + R() * .7; rk.add(tube([[x, y - .1, z], [x + .03, y + h * .6, z], [x + .12 * (R() - .3), y + h, z + .05]], .009, 4, 4), { c: 0xb99c74 }); if (R() < .6) rk.add(cyl(.026, .026, .16, 7), { c: 0x6c4636, sn: .6, m: mat([x + .06, y + h, z]) }); } }
    const rm = new THREE.Mesh(rk.build(), mt); rm.position.set(s.x, POND_Y, s.z); rm.castShadow = true; scene.add(rm); }
  // Улей, в котором спит лето
  { const s = SPOTS.honey, b = new Builder();
    b.add(cyl(.5, .6, .5, 22, 3), { c: 0x6b4f40, sn: .4, m: mat([0, .2, 0]) });
    const pr = []; for (let i = 0; i <= 40; i++) { const t = i / 40; pr.push([.52 * Math.pow(1 - Math.pow(t, 2.4), .5) * (1 + .055 * Math.abs(Math.sin(t * Math.PI * 7))) + .001, .45 + t * 1.0]); }
    b.add(lathe(pr, 40), { c: 0xd9a54c, ro: .95, sn: 0, fn: (p, n, c) => c.offsetHSL(0, 0, (hash2(Math.atan2(p.z, p.x) * 30 | 0, p.y * 40 | 0) - .5) * .08) });
    b.add(ball(.47, 28, 12), { c: 0xeef1fb, m: mat([0, 1.17, 0], [0, 0, .06], [1, .78, 1]) });
    b.add(ball(.13, 18, 12), { c: 0xffb43c, em: 4, m: mat([0, .68, .47], [0, 0, 0], [1, 1.1, .35]) }); b.add(new THREE.TorusGeometry(.14, .03, 8, 24), { c: 0x9c6d2c, m: mat([0, .68, .5], [0, 0, 0], [1, 1.1, 1]) });
    for (let i = 0; i < 3; i++) b.add(tube([[-.35 + i * .33, .5, .5], [-.34 + i * .33, .38, .56], [-.35 + i * .33, .2 + .06 * i, .6]], .026, 8, 7), { c: 0xffa52b, em: .9, ro: .15 });
    out.honey = { m: put(b, s) }; out.honey.m.rotation.y = Math.atan2(-s.x, -s.z); colliders.push({ x: s.x, z: s.z, r: .8 }); }
  // Кто-то большой спит под снегом
  { const s = SPOTS.sleep, g = new THREE.SphereGeometry(1, 90, 60, 0, TAU, 0, Math.PI * .56), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = V3().fromBufferAttribute(p, i); const k = 1 + .10 * fbm(v.x * 2 + 5, v.z * 2 + v.y); p.setXYZ(i, v.x * 3.5 * k, v.y * 2.5 * k - .1, v.z * 3.1 * k); } g.computeVertexNormals();
    const br = { value: 0 }; out.breath = br;
    const m = patch(new THREE.MeshStandardMaterial({ color: 0xe4eafa, roughness: .9 }), { uni: { uBr: br }, vPars: 'uniform float uBr;varying vec3 vO;\n', vBegin: 'vO=position;transformed*=1.+uBr*.035;transformed.y*=1.+uBr*.04;',
      fPars: 'varying vec3 vO;\n', fColor: `{float ey=1e3;for(int i=0;i<2;i++){float sx=i==0?-1.:1.;vec2 q=vec2(vO.x-sx*.75,vO.y-1.28);float a=.16*(1.-pow(q.x/.36,2.));ey=min(ey,abs(q.x)<.36?abs(q.y+a):1e3);}
        float mk=step(0.,vO.z)*(1.-smoothstep(.028,.05,ey));vec2 n=(vO.xy-vec2(0.,.92))/vec2(.2,.13);mk=max(mk,step(0.,vO.z)*(1.-smoothstep(.85,1.,length(n))));
        float bl=0.;for(int i=0;i<2;i++){float sx=i==0?-1.:1.;bl+=exp(-dot((vO.xy-vec2(sx*1.3,.88))*vec2(3.,4.5),(vO.xy-vec2(sx*1.3,.88))*vec2(3.,4.5)));}
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(1.,.62,.70),bl*.5*step(0.,vO.z));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.12,.10,.20),mk);}` });
    const gr = new THREE.Group(); gr.position.set(s.x, terrainH(s.x, s.z), s.z); gr.rotation.y = Math.atan2(-s.x, -s.z); const mm = new THREE.Mesh(g, m); mm.castShadow = mm.receiveShadow = true; gr.add(mm);
    const er = new THREE.Mesh(spruceGeo(R, 2, 8, 8, 4, 2), propMaterial({ side: THREE.DoubleSide })); er.position.set(-1.55, 1.85, 0); er.rotation.z = .3; const er2 = er.clone(); er2.position.x = 1.55; er2.rotation.z = -.3; gr.add(er, er2);
    const b = new Builder(); for (let i = 0; i < 13; i++) { const a = -.9 + i / 12 * 1.8 + (R() - .5) * .1, q = 3.5 + R() * .7, x = Math.sin(a) * q, z = Math.cos(a) * q, h = .16 + R() * .26, r = .08 + R() * .1;
      b.add(cyl(r * .22, r * .3, h, 9, 3), { c: 0xe6d9ff, em: .35, m: mat([x, h / 2, z], [0, 0, (R() - .5) * .2]) }); b.add(lathe([[0, r * .75], [r * .5, r * .66], [r * .9, r * .3], [r, 0], [r * .7, r * .04], [0, r * .12]].reverse(), 18), { c: 0xb07cff, em: 1.25, ro: .4, m: mat([x, h - .02, z]) }); }
    const ms = new THREE.Mesh(b.build(), mt); ms.castShadow = true; gr.add(ms); scene.add(gr); out.sleep = { m: gr }; colliders.push({ x: s.x, z: s.z, r: 3.5 }); }
  return out;
}

// ───── снегопад на GPU
function makeSnow(n) {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new Float32Array(n * 4); for (let i = 0; i < a.length; i++) a[i] = Math.random(); g.setAttribute('aR', new THREE.InstancedBufferAttribute(a, 4)); g.instanceCount = n;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uTime: G.uTime, uFogA: G.uFogA, uFogB: G.uFogB, uGlow: G.uGlow, uFogD: G.uFogD, uB: { value: 1 } },
    vertexShader: `attribute vec4 aR;varying vec2 vU;varying float vA;varying vec3 vW;uniform float uTime;
      void main(){vU=position.xy;vec3 B=vec3(30.,15.,30.);vec3 p=aR.xyz*B;p.y-=uTime*(.45+aR.w*.55);p.x+=sin(uTime*.5+aR.w*40.)*.6+uTime*.18;p.z+=cos(uTime*.4+aR.x*40.)*.5;
      vec3 o=cameraPosition-B*.5;p=mod(p-o,B)+o;vW=p-cameraPosition;float d=length(vW);float s=.010+.018*aR.w*aR.w;float blur=smoothstep(3.,.6,d);s*=1.+blur*2.2;
      vA=(.85-.68*blur)*smoothstep(15.,9.,d)*smoothstep(.25,.7,d);vec4 v=viewMatrix*vec4(p,1.);v.xy+=position.xy*s;gl_Position=projectionMatrix*v;}`,
    fragmentShader: FOGFN + `varying vec2 vU;varying float vA;varying vec3 vW;uniform float uB;void main(){float d=length(vU);float a=smoothstep(1.,.15,d)*vA;if(a<.01)discard;gl_FragColor=vec4(applyFog(vec3(.95,.96,1.)*uB,vW),a);}` });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 20; mesh.userData.u = m.uniforms; return mesh;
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
      fragmentShader: NOISE + 'varying vec2 vU;varying vec4 vC;varying float vI;uniform float uTime;void main(){float d=length(vU);' + (additive ? 'float a=pow(max(1.-d,0.),2.)+exp(-d*9.)*1.5;gl_FragColor=vec4(vC.rgb*a*vC.a,1.);' : 'float n=vn(vU*2.2+vI*40.+uTime*.25)*.7+vn(vU*5.+vI*9.-uTime*.3)*.3;float a=smoothstep(1.,.1,d+(n-.5)*.7)*vC.a;gl_FragColor=vec4(vC.rgb,a);') + '}' });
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
