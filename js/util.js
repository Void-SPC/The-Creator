'use strict';
// Общие мелочи: случайность, шум, сборщик геометрии, общие униформы и патчи шейдеров.
const TAU = Math.PI * 2;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };
const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
const angDiff = (a, b) => { let d = (b - a) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
function rng(seed) {
  return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const hash2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function noise2(x, y) {
  const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j;
  f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g);
  return lerp(lerp(hash2(i, j), hash2(i + 1, j), f), lerp(hash2(i, j + 1), hash2(i + 1, j + 1), f), g);
}
const fbm = (x, y, o = 4) => { let s = 0, a = .5; for (let i = 0; i < o; i++) { s += a * (noise2(x, y) * 2 - 1); x = x * 2.03 + 17; y = y * 2.03 + 9; a *= .5; } return s; };

const V3 = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
function mat(p = [0, 0, 0], r = [0, 0, 0], s = 1) {
  const S = Array.isArray(s) ? V3(...s) : V3(s, s, s);
  return new THREE.Matrix4().compose(V3(...p), new THREE.Quaternion().setFromEuler(new THREE.Euler(...r)), S);
}

// Склеивает много деталей в одну геометрию. aux = (свечение, шероховатость, сколько снега ложится сверху)
class Builder {
  constructor() { this.P = []; this.N = []; this.C = []; this.A = []; this.I = []; }
  add(geo, { c = 0xffffff, em = 0, ro = .75, sn = 0, m = null, fn = null } = {}) {
    if (m) geo.applyMatrix4(m);
    const p = geo.attributes.position, n = geo.attributes.normal, base = this.P.length / 3;
    const col = new THREE.Color(c), out = new THREE.Color(), v = V3(), nn = V3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i); nn.fromBufferAttribute(n, i); out.copy(col);
      const a = [em, ro, sn]; if (fn) fn(v, nn, out, a);
      this.P.push(v.x, v.y, v.z); this.N.push(nn.x, nn.y, nn.z); this.C.push(out.r, out.g, out.b); this.A.push(...a);
    }
    if (geo.index) { const ix = geo.index.array; for (let i = 0; i < ix.length; i++) this.I.push(ix[i] + base); }
    else for (let i = 0; i < p.count; i++) this.I.push(base + i);
    return this;
  }
  build() {
    const g = new THREE.BufferGeometry(), f = (a, k) => new THREE.Float32BufferAttribute(a, k);
    g.setAttribute('position', f(this.P, 3)); g.setAttribute('normal', f(this.N, 3));
    g.setAttribute('color', f(this.C, 3)); g.setAttribute('aAux', f(this.A, 3)); g.setIndex(this.I);
    return g;
  }
}

// Коробка с большими скруглениями в плоскости XY (R) и мягкой кромкой (r)
function rbox(w, h, d, R = .1, r = .05, sx = 10, sy = 8, sz = 6) {
  R = Math.min(R, w / 2 - .001, h / 2 - .001); r = Math.min(r, R, d / 2 - .0005);
  const g = new THREE.BoxGeometry(w, h, d, sx, sy, sz), p = g.attributes.position, n = g.attributes.normal;
  const hx = w / 2 - R, hy = h / 2 - R, hz = d / 2 - r, q = R - r;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const kx = clamp(x, -hx, hx), ky = clamp(y, -hy, hy), dx = x - kx, dy = y - ky, L = Math.hypot(dx, dy);
    let cx = x, cy = y; if (L > q) { cx = kx + dx / L * q; cy = ky + dy / L * q; }
    const cz = clamp(z, -hz, hz); let nx = x - cx, ny = y - cy, nz = z - cz; const l = Math.hypot(nx, ny, nz);
    if (l > 1e-6) { nx /= l; ny /= l; nz /= l; p.setXYZ(i, cx + nx * r, cy + ny * r, cz + nz * r); n.setXYZ(i, nx, ny, nz); }
  }
  return g;
}
const tube = (pts, r, seg = 16, rad = 6, closed = false) =>
  new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(a => V3(...a)), closed), seg, r, rad, closed);
const lathe = (pts, seg = 28) => new THREE.LatheGeometry(pts.map(a => new THREE.Vector2(a[0], a[1])), seg);
const ball = (r, a = 14, b = 10) => new THREE.SphereGeometry(r, a, b);
const cyl = (a, b, h, s = 14, hs = 1) => new THREE.CylinderGeometry(a, b, h, s, hs);

const TRAIL = 128; // сторона квадрата (м), в котором снег помнит следы
const G = {
  uTime: { value: 0 }, uFogA: { value: new THREE.Color() }, uFogB: { value: new THREE.Color() }, uFogD: { value: .02 },
  uSun: { value: V3(0, 1, 0) }, uGlow: { value: V3(-.4, .1, -.9).normalize() }, uFade: { value: new THREE.Vector4() },
  uTrail: { value: null }, uWind: { value: .6 }, uNight: { value: 0 }, uShine: { value: 1 },
};

const NOISE = `
float h11(float n){return fract(sin(n)*43758.5453);}
float h21(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float h31(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.x+p.y)*p.z);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(h21(i),h21(i+vec2(1,0)),f.x),mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.;a*=.5;}return s;}
`;
// Туман: холодный от заката, тёплый в сторону заката, гуще в низинах
THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vFogW;
#endif`;
THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
vFogW=transpose(mat3(viewMatrix))*mvPosition.xyz;
#endif`;
const FOGFN = `
uniform vec3 uFogA,uFogB,uGlow;uniform float uFogD;
vec3 applyFog(vec3 c,vec3 w){float d=length(w);vec3 v=w/max(d,.001);
 float hg=exp(-max(cameraPosition.y+w.y,0.)*.10);
 float f=1.-exp(-pow(d*uFogD*(.55+.75*hg),1.35));
 float k=pow(max(dot(v,uGlow)*.5+.5,0.),3.);
 return mix(c,mix(uFogA,uFogB,k),clamp(f,0.,1.));}
`;
THREE.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG
varying vec3 vFogW;
${FOGFN}
#endif`;
THREE.ShaderChunk.fog_fragment = `#ifdef USE_FOG
gl_FragColor.rgb=applyFog(gl_FragColor.rgb,vFogW);
#endif`;

let patchId = 0;
// Любой материал игры проходит через patch: получает общие униформы и свои вставки
function patch(m, { uni = {}, vPars = '', vBegin = '', vNormal = '', fPars = '', fColor = '', fNormal = '', fRough = '', fEmis = '', fEnd = '', key = 'k' + (patchId++) } = {}) {
  m.fog = true; m.customProgramCacheKey = () => key;
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, G, uni);
    s.vertexShader = 'uniform float uTime,uWind;\n' + NOISE + vPars + '\n' + s.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + vNormal)
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n' + vBegin);
    s.fragmentShader = 'uniform float uTime,uNight,uShine;\n' + NOISE + fPars + '\n' + s.fragmentShader
      .replace('#include <color_fragment>', '#include <color_fragment>\n' + fColor)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + fNormal)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + fRough)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + fEmis)
      .replace('#include <opaque_fragment>', fEnd + '\n#include <opaque_fragment>');
  };
  return m;
}
// Деревья между камерой и пальто растворяются
const FADE = `if(uFade.z>0.&&vViewPosition.z<3.4){float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(ig>smoothstep(1.6,3.4,vViewPosition.z))discard;}
if(uFade.z>0.&&vViewPosition.z<uFade.w+.15){float fd=distance(gl_FragCoord.xy,uFade.xy)/uFade.z;
 float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 if(ig>smoothstep(.7,1.2,fd))discard;}`;

// Универсальный материал «вершинные цвета + снег сверху»
function propMaterial({ sway = 0, fade = false, side = THREE.FrontSide } = {}) {
  return patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side }), {
    vPars: 'attribute vec3 aAux;varying vec3 vAux;varying vec3 vWN;varying vec3 vWP;\n',
    vBegin: `vAux=aAux;
      mat4 mm=modelMatrix;
      #ifdef USE_INSTANCING
      mm=modelMatrix*instanceMatrix;
      #endif
      ${sway ? `{float k=position.y*position.y*${sway.toFixed(5)};float ph=mm[3].x*.7+mm[3].z*.5;
       transformed.x+=k*(sin(uTime*.9+ph)+.4*sin(uTime*2.3+ph*2.+position.y))*uWind;
       transformed.y+=.012*sin(uTime*1.7+ph+position.x*3.)*length(position.xz)*uWind;}` : ''}
      vWP=(mm*vec4(transformed,1.)).xyz; vWN=normalize(mat3(mm)*objectNormal);`,
    fPars: 'varying vec3 vAux;varying vec3 vWN;varying vec3 vWP;uniform vec4 uFade;\nfloat gSnow;\n',
    fColor: `${fade ? FADE : ''}
      gSnow=vAux.z*smoothstep(.25,.7,normalize(vWN).y*(gl_FrontFacing?1.:-1.)+(vn(vWP.xz*3.+vWP.y*2.)-.5)*.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.98),gSnow);`,
    fRough: 'roughnessFactor=mix(vAux.y,.92,gSnow);',
    fEmis: 'totalEmissiveRadiance+=vColor.rgb*vAux.x*(1.-gSnow);',
  });
}

// Мех слоями-оболочками: одна геометрия рисуется N раз, каждый слой чуть дальше и реже
const FUR_V = 'uniform float uShells,uLen,uDroop;varying float vS;varying vec3 vR;\n';
const FUR_DISP = `vR=position;vS=float(gl_InstanceID)/uShells;
 transformed+=normalize(objectNormal)*uLen*vS+vec3(sin(uTime*1.3+position.x*4.+position.y*3.)*.22*uWind,-uDroop,0.)*uLen*vS*vS;\n`;
const FUR_F = 'uniform float uDens;uniform vec3 uRoot,uTip;varying float vS;varying vec3 vR;\n';
const FUR_CLIP = `{vec3 q=vR*uDens;vec3 ce=floor(q);float hh=h31(ce);vec3 ff=fract(q)-.5-(vec3(h31(ce+7.),h31(ce+13.),h31(ce+29.))-.5)*.45;
 float lim=.35+.65*hh;if(vS>0.&&(vS>lim||length(ff)>.66*(1.-.75*vS/lim)))discard;}\n`;
function furMesh(geo, { len = .06, dens = 70, shells = 16, root = 0x8a7a72, tip = 0xfff6ea, droop = .5, uni = {}, vPars = '', vBegin = '', fPars = '', fColor = '', fEmis = '', key } = {}) {
  const g = new THREE.InstancedBufferGeometry(); for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  g.setIndex(geo.index); g.instanceCount = shells;
  const u = { uShells: { value: shells }, uLen: { value: len }, uDroop: { value: droop }, uDens: { value: dens },
    uRoot: { value: new THREE.Color(root) }, uTip: { value: new THREE.Color(tip) }, ...uni };
  const m = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), {
    key, uni: u, vPars: FUR_V + vPars, vBegin: FUR_DISP + vBegin, fPars: FUR_F + fPars,
    fColor: FUR_CLIP + 'diffuseColor.rgb=mix(uRoot,uTip,smoothstep(0.,.8,vS))*mix(.62,1.,vS);\n' + fColor,
    fEmis: `{float rm=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),2.5);totalEmissiveRadiance+=diffuseColor.rgb*rm*(.10+.25*vS)*uShine;}\n` + fEmis,
  });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.userData = { u, shells };
  FURS.push(mesh); return mesh;
}
const FURS = [];
let furQ = 1;
function setFurQuality(q) { furQ = q; for (const f of FURS) { const n = Math.max(6, Math.round(f.userData.shells * q)); f.geometry.instanceCount = n; f.userData.u.uShells.value = n; } }
// Невидимая сетка, которая только отбрасывает тень
function shadowOnly(geo) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.castShadow = true; return m;
}
