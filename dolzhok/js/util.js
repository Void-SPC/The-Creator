'use strict';
// Сборщик геометрии, общие униформы и правки шейдеров. Арифметика и случайность лежат в map.js.
const HI = TIER === 'hi', MIN = TIER === 'min', HP = Math.PI / 2; // hi — компьютер, lo — обычный телефон, min — слабый телефон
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

const G = {
  uTime: { value: 0 }, uFogA: { value: new THREE.Color() }, uFogB: { value: new THREE.Color() }, uFogD: { value: .02 },
  uSun: { value: V3(0, 1, 0) }, uGlow: { value: V3(-.4, .1, -.9).normalize() }, uFade: { value: new THREE.Vector4() },
  uTrail: { value: null }, uWind: { value: .6 }, uNight: { value: 0 }, uShine: { value: 1 }, uCover: { value: 1 }, uHero: { value: V3() },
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
if (!MIN) THREE.ShaderChunk.fog_pars_vertex = `#ifdef USE_FOG
varying vec3 vFogW;
#endif`;
if (!MIN) THREE.ShaderChunk.fog_vertex = `#ifdef USE_FOG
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

// Слабый телефон: туман считается в вершинах, а не в каждом пикселе
if (MIN) { THREE.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying float vFogF;uniform float uFogD;\n#endif'; THREE.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n{float d=length(mvPosition.xyz)*uFogD*.95;vFogF=1.-exp(-d*sqrt(d));}\n#endif'; THREE.ShaderChunk.fog_pars_fragment = '#ifdef USE_FOG\nvarying float vFogF;uniform vec3 uFogA;\n#endif'; THREE.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=mix(gl_FragColor.rgb,uFogA,vFogF);\n#endif'; }
let patchId = 0; const _pm = new Map();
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
      .replace('#include <opaque_fragment>', fEnd + '\n#include <opaque_fragment>\n#include <fog_fragment>').replace(/#include <fog_fragment>(?![\s\S]*#include <fog_fragment>)/, '');
  };
  return m;
}
// Деревья между камерой и героем растворяются
const FADE = `if(uFade.z>0.&&vViewPosition.z<3.4){float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));if(ig>smoothstep(1.6,3.4,vViewPosition.z))discard;}
if(uFade.z>0.&&vViewPosition.z<uFade.w+.15){float fd=distance(gl_FragCoord.xy,uFade.xy)/uFade.z;
 float ig=fract(52.9829189*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
 if(ig>smoothstep(.7,1.2,fd))discard;}`;

// Универсальный материал «вершинные цвета + снег сверху»
function propMaterial({ sway = 0, fade = false, side = THREE.FrontSide } = {}) {
  const id = 'prop' + sway + fade + side; if (_pm.has(id)) return _pm.get(id);
  if (MIN) { const q = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side }), { vPars: 'attribute vec3 aAux;varying float vEm;uniform vec3 uHero;\n', vBegin: `vEm=aAux.x;vColor.rgb=mix(vColor.rgb,vec3(.86,.9,.98),aAux.z*smoothstep(.3,.75,objectNormal.y));` + (fade ? `{vec2 o=instanceMatrix[3].xz,c=cameraPosition.xz,d=uHero.xz-c;float L=length(d);float t=clamp(dot(o-c,d)/(L*L),0.,1.);if(uHero.y>.5&&distance(o,c+d*t)<1.5&&t<.93)transformed.y*=.12;}` : ''), fPars: 'varying float vEm;\n', fEmis: 'totalEmissiveRadiance+=vColor.rgb*vEm;', key: id }); _pm.set(id, q); return q; }
  const mt = patch(HI ? new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0, side }) : new THREE.MeshLambertMaterial({ vertexColors: true, side }), {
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
    fPars: 'varying vec3 vAux;varying vec3 vWN;varying vec3 vWP;uniform vec4 uFade;uniform float uCover;\nfloat gSnow;\n',
    fColor: `${fade ? FADE : ''}
      gSnow=vAux.z*smoothstep(.25,.7,normalize(vWN).y*(gl_FrontFacing?1.:-1.)+(vn(vWP.xz*3.+vWP.y*2.)-.5)*.5);
      diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.86,.9,.98),gSnow*uCover);`,
    fRough: 'roughnessFactor=mix(vAux.y,.92,gSnow);',
    fEmis: 'totalEmissiveRadiance+=vColor.rgb*vAux.x*(1.-gSnow);', key: id,
  });
  _pm.set(id, mt); return mt;
}

// Невидимая сетка, которая только отбрасывает тень
function shadowOnly(geo) {
  const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  m.castShadow = true; return m;
}
