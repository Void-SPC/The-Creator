'use strict';
// Распаковка моделей и скелет. Все кости в покое без поворота, поэтому поза задаётся направлениями.
function unpackModel(m) {
  const bin = atob(m.d), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i);
  const n = m.n, g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), q = new Uint16Array(u.buffer, 0, n * 3); for (let i = 0; i < n * 3; i++) P[i] = m.lo[i % 3] + q[i] / 65535 * (m.hi[i % 3] - m.lo[i % 3]);
  let o = n * 6; const big = n > 65535, ix = big ? new Uint32Array(u.slice(o, o + m.t * 4).buffer) : new Uint16Array(u.slice(o, o + m.t * 2).buffer); o += m.t * (big ? 4 : 2);
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(u.buffer, o, n * 3), 3, true)); o += n * 3;
  g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(u.buffer, o, n * 4), 4, true)); o += n * 4; g.setAttribute('aMask', new THREE.BufferAttribute(new Uint8Array(u.buffer, o, n * 4), 4, true)); o += n * 4; g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(u.buffer, o, n * 4), 4)); o += n * 4; g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(u.buffer, o, n * 4), 4, true));
  g.setIndex(new THREE.BufferAttribute(ix, 1)); g.computeBoundingSphere(); return g;
}
// Цвет и шероховатость лежат в вершинах, мелкая фактура ткани и кожи — в шейдере
function fleshMaterial(kind0, uni = {}) {
  const kind2 = kind0, kind = kind0 === 'hat' ? 'cloth' : kind0;
  const M = HI ? new THREE.MeshStandardMaterial({ roughness: 1 }) : new THREE.MeshLambertMaterial();
  if (MIN) return patch(M, { uni, vPars: 'attribute vec4 aCol,aMask;varying vec3 vC;varying float vE;uniform vec3 uC1,uC2;\n', vBegin: 'vC=aCol.rgb*aCol.rgb;vE=aMask.z;vC*=mix(vec3(1.),uC1,aMask.x)*mix(vec3(1.),uC2,aMask.y);', fPars: 'varying vec3 vC;varying float vE;\n', fColor: 'diffuseColor.rgb=vC;', fEmis: 'totalEmissiveRadiance+=vC*(vE*2.4+.05);', key: 'fleshmin' });
  return patch(M, { uni: { uFrost: { value: 0 }, uHurt: { value: 0 }, uC1: { value: new THREE.Color(1, 1, 1) }, uC2: { value: new THREE.Color(1, 1, 1) }, ...uni }, vPars: 'attribute vec4 aCol,aMask;varying vec4 vC;varying vec3 vO,vM;\n', vBegin: 'vC=aCol;vM=aMask.xyz;vO=position;',
    fPars: 'varying vec4 vC;varying vec3 vO,vM;uniform float uFrost,uHurt;uniform vec3 uC1,uC2;\n',
    fColor: `diffuseColor.rgb=diffuse*vC.rgb*vC.rgb*mix(vec3(1.),uC1,vM.x)*mix(vec3(1.),uC2,vM.y);float gG=vM.z;
      ${HI ? (kind === 'cloth' ? 'float wv=vn(vO.xy*vec2(420.,420.)+vO.z*300.);diffuseColor.rgb*=.86+.28*wv;' : 'diffuseColor.rgb*=.80+.4*vn(vO.xy*90.+vO.z*70.);') : ''}
      {float fz=smoothstep(1.-uFrost,1.08-uFrost*.9,.25+.75*vn(vO.xy*9.+vO.z*6.));diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.82,.88,.97),uFrost>0.?fz:0.);}`,
    fRough: 'roughnessFactor=clamp(vC.a,.06,1.);', fEmis: `{float rm=pow(1.-max(dot(normal,normalize(vViewPosition)),0.),3.);totalEmissiveRadiance+=diffuseColor.rgb*rm*.22*uShine+vec3(.5,.02,.02)*uHurt*rm+vC.rgb*vC.rgb*gG*2.6;}`,
    fNormal: HI ? `{float e=.0035;vec3 q=vO*${kind === 'cloth' ? '150.' : '70.'};float a=vn(q.xy+q.z),b=vn(q.xy+q.z+vec2(.6,0.)),c=vn(q.xy+q.z+vec2(0.,.6));normal=normalize(normal+vec3(a-b,a-c,0.)*${kind === 'cloth' ? '.35' : '.30'}*exp(-length(vViewPosition)*.25));}` : '', key: 'flesh' + kind });
}
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _v = V3(), _m = new THREE.Matrix4();
class Rig {
  constructor(models, kind, names) {
    const J = models[0].bones; this.J = J; this.bones = J.map(() => new THREE.Bone()); this.root = new THREE.Group(); this.names = names;
    J.forEach((j, i) => { const p = j[3]; if (p < 0) { this.bones[i].position.set(j[0], j[1], j[2]); this.root.add(this.bones[i]); } else { this.bones[i].position.set(j[0] - J[p][0], j[1] - J[p][1], j[2] - J[p][2]); this.bones[p].add(this.bones[i]); } });
    this.root.updateMatrixWorld(true); const sk = new THREE.Skeleton(this.bones); this.mats = [];
    this.meshes = models.map((m, i) => { const mt = fleshMaterial(kind[i], this.uni ||= { uFrost: { value: 0 }, uHurt: { value: 0 }, uC1: { value: new THREE.Color(1, 1, 1) }, uC2: { value: new THREE.Color(1, 1, 1) } }); const s = new THREE.SkinnedMesh(unpackModel(m), mt); s.bind(sk, new THREE.Matrix4()); s.frustumCulled = false; s.castShadow = HI; s.receiveShadow = HI; this.root.add(s); return s; });
    this.W = this.bones.map(() => new THREE.Quaternion()); this.pos = J.map(j => V3(j[0], j[1], j[2])); this.want = this.bones.map(() => new THREE.Quaternion());
  }
  b(n) { return this.bones[this.names[n]]; }
  rest(a, b, o = V3()) { const A = this.J[this.names[a]], B = this.J[this.names[b]]; return o.set(B[0] - A[0], B[1] - A[1], B[2] - A[2]); }
  // поворот кости в пространстве модели
  setW(n, q) { this.W[this.names[n]].copy(q); }
  rot(n, x, y, z, parent) { const i = this.names[n], p = this.J[i][3]; _q.setFromEuler(new THREE.Euler(x, y, z)); this.W[i].copy(p < 0 ? _q2.identity() : this.W[p]).multiply(_q); }
  fk() { // локальные повороты и позиции суставов в модели
    for (let i = 0; i < this.J.length; i++) { const p = this.J[i][3]; if (p < 0) { this.pos[i].copy(this.bones[i].position); this.bones[i].quaternion.copy(this.W[i]); } else { this.pos[i].copy(this.bones[i].position).applyQuaternion(this.W[p]).add(this.pos[p]); this.bones[i].quaternion.copy(this.W[p]).invert().multiply(this.W[i]); } } }
  jp(n) { const i = this.names[n], p = this.J[i][3]; return p < 0 ? this.pos[i].copy(this.bones[i].position) : this.pos[i].copy(this.bones[i].position).applyQuaternion(this.W[p]).add(this.pos[p]); }
  // двухкостная обратная кинематика: a→b→c тянется к точке T, локоть смотрит в сторону pole
  ik(a, b, c, T, pole, twist = 0) {
    const A = this.jp(a).clone(), r1 = this.rest(a, b), r2 = this.rest(b, c), l1 = r1.length(), l2 = r2.length(), d = T.clone().sub(A); let L = d.length(); const mx = (l1 + l2) * .995; if (L > mx) { d.multiplyScalar(mx / L); L = mx; } L = Math.max(L, Math.abs(l1 - l2) + .02); d.normalize();
    const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1), sa = Math.sqrt(1 - ca * ca), pl = pole.clone().addScaledVector(d, -pole.dot(d)).normalize(), e = d.clone().multiplyScalar(ca).addScaledVector(pl, sa), k = A.clone().addScaledVector(e, l1), f = A.clone().addScaledVector(d, L).sub(k).normalize();
    this.aim(a, r1, e, pl); this.aim(b, r2, f, pl); this.pos[this.names[b]].copy(k);
  }
  aim(n, rest, dir) { this.W[this.names[n]].setFromUnitVectors(rest.clone().normalize(), dir); }
}
const HB = { hips: 0, spine: 1, chest: 2, neck: 3, head: 4, armL: 5, foreL: 6, handL: 7, armR: 8, foreR: 9, handR: 10, legL: 11, shinL: 12, footL: 13, legR: 14, shinR: 15, footR: 16 };
const MB = { pelvis: 0, spine: 1, chest: 2, neck: 3, head: 4, jaw: 5, armL: 6, foreL: 7, handL: 8, finL: 9, armR: 10, foreR: 11, handR: 12, finR: 13, legL: 14, shinL: 15, footL: 16, legR: 17, shinR: 18, footR: 19 };
