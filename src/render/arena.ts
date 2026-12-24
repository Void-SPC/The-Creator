import * as THREE from 'three';
import { MAP_H, MAP_W, type MapDef, type Tile } from '../sim/maps.ts';
import { propGeometry } from '../models/library.ts';
import type { PropId } from '../models/props.ts';
import { noise } from '../models/sdf.ts';
import { toonMaterial } from './material.ts';
import { BoxKit, signTexture, townhouse, waterTower } from './kit.ts';

export const MOODS = {
  noon: { sky: '#f3c98f', sun: '#fff1d4', sunI: 2.9, dir: [-5, 11, 4], hemiA: '#cfe8ff', hemiB: '#d99a62', hemiI: 0.95, ground: '#ffffff', env: 0.55, lit: 0, water: ['#2aa6b8', '#8fe6dc'] },
  sunset: { sky: '#e8926a', sun: '#ffc487', sunI: 3.0, dir: [-8, 8, 3], hemiA: '#ffc9c0', hemiB: '#b0644e', hemiI: 0.9, ground: '#ffdccb', env: 0.5, lit: 0.5, water: ['#a0607a', '#ffd0a0'] },
  dusk: { sky: '#3d3a6b', sun: '#b9c4ff', sunI: 2.1, dir: [5, 11, 4], hemiA: '#8f9ce8', hemiB: '#7a5a78', hemiI: 1.15, ground: '#b9b0e0', env: 0.42, lit: 1, water: ['#27508f', '#9fd0ff'] },
} as const;

// Everything painted on the ground covers this rectangle, in tiles.
const X0 = -12, Z0 = -10, GW = MAP_W + 24, GH = MAP_H + 20;

export class Arena {
  readonly group = new THREE.Group();
  readonly sun: THREE.DirectionalLight;
  readonly mood: (typeof MOODS)[MapDef['mood']];
  readonly train = new THREE.Group();
  private readonly spots = new Map<number, { mesh: THREE.InstancedMesh; i: number; m: THREE.Matrix4 }[]>();
  private readonly grassU = { uTime: { value: 0 }, uHero: { value: new THREE.Vector3(0, 0, 0) } };
  private readonly grassAt = new Map<number, number[]>();
  private grass?: THREE.InstancedMesh;
  private readonly waterU = { uTime: { value: 0 } };
  private weeds: { o: THREE.Object3D; v: number; z: number }[] = [];
  private readonly def: MapDef;
  private readonly tiles: Tile[];
  private readonly mat = toonMaterial();

  constructor(def: MapDef, tiles: Tile[], hq: boolean) {
    this.def = def; this.tiles = tiles.slice();
    this.mood = MOODS[def.mood];
    const m = this.mood;
    this.sun = new THREE.DirectionalLight(m.sun, m.sunI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(hq ? 2048 : 1024);
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 50 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2.5;
    this.group.add(this.sun, this.sun.target, new THREE.HemisphereLight(m.hemiA, m.hemiB, m.hemiI));
    this.mat.u.uRim.value.multiplyScalar(0.4);
    this.ground(); this.water(); this.plantGrass(hq); this.surroundings();
  }
  private t(x: number, z: number): Tile { return x < 0 || z < 0 || x >= MAP_W || z >= MAP_H ? '.' : this.tiles[z * MAP_W + x]; }
  /** River and rails run on past the arena edge. */
  private ext(x: number, z: number): Tile { const t = this.t(Math.max(0, Math.min(MAP_W - 1, x)), z); return t === 'W' || t === 'R' ? t : '.'; }

  async load() {
    const sets: Partial<Record<PropId, { m: THREE.Matrix4; tile: number }[]>> = {};
    const put = (id: PropId, x: number, z: number, ry: number, s: number, tile = -1, y = 0, sy = s) =>
      (sets[id] ??= []).push({ tile, m: new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, sy, s)) });
    const R = Math.random, Q = Math.PI / 2;
    for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
      const i = z * MAP_W + x, t = this.tiles[i], cx = x + 0.5, cz = z + 0.5;
      if (t === '#') put(('rock' + ((x * 7 + z * 3) % 3)) as PropId, cx, cz, Math.floor(R() * 4) * Q + (R() - 0.5) * 0.3, 1.08, i, 0, 0.95 + R() * 0.25);
      else if (t === 'K') put(R() < 0.55 ? 'cactus0' : 'cactus1', cx, cz, R() * 6, 1.0 + R() * 0.12, i);
      else if (t === 'C') put('crate', cx, cz, Math.floor(R() * 4) * Q + (R() - 0.5) * 0.08, 1.05, i);
      else if (t === 'T') put('barrel', cx, cz, R() * 6, 1.05, i);
      else if (t === 'F') put('fence', cx, cz, this.t(x - 1, z) === 'F' || this.t(x + 1, z) === 'F' ? 0 : Q, 1, i);
    }
    // Rim of boulders around the arena, open where the train or river passes.
    for (let z = -1.2; z < MAP_H + 1.6; z += 1.25) for (const s of [0, 1]) {
      const e = this.ext(0, Math.floor(z)), e2 = this.ext(0, Math.floor(z + 0.7)), e3 = this.ext(0, Math.floor(z - 0.7));
      if (e !== '.' || e2 !== '.' || e3 !== '.') continue;
      put(('rock' + Math.floor(R() * 3)) as PropId, s ? MAP_W + 0.8 + R() * 0.3 : -0.8 - R() * 0.3, z, R() * 6, 1.35 + R() * 0.45);
    }
    for (let x = -1; x < MAP_W + 1.5; x += 1.3) { put(('rock' + Math.floor(R() * 3)) as PropId, x, -0.85 - R() * 0.3, R() * 6, 1.4 + R() * 0.4); put(('rock' + Math.floor(R() * 3)) as PropId, x, MAP_H + 0.9 + R() * 0.3, R() * 6, 1.3, -1, 0, 0.8 + R() * 0.2); }
    for (let i = 0; i < 46; i++) {
      const side = R() < 0.5, x = side ? (R() < 0.5 ? -2.6 - R() * 5 : MAP_W + 2.6 + R() * 5) : R() * MAP_W, z = side ? R() * MAP_H : R() < 0.5 ? -2.4 - R() : MAP_H + 2 + R() * 4;
      if (this.ext(0, Math.floor(z)) !== '.' || this.ext(0, Math.floor(z + 1)) !== '.' || this.ext(0, Math.floor(z - 1)) !== '.') continue;
      put((['cactus0', 'cactus1', 'rock1', 'skull', 'barrel', 'crate'] as PropId[])[Math.floor(R() * 6)], x, z, R() * 6, 0.9 + R() * 0.5);
    }
    for (let i = 0; i < 7; i++) { const x = R() * MAP_W, z = R() * MAP_H; if (this.t(Math.floor(x), Math.floor(z)) === '.') put('skull', x, z, R() * 6, 0.85); }
    if (this.mood.lit >= 0.5) for (const z of [3.5, 9, 22, 27.5]) for (const s of [0, 1]) put('lantern', s ? MAP_W + 0.1 : -0.1, z, s ? Math.PI : 0, 1.25);
    for (const [x, z, s] of [[-19, -12, 1], [40, -14, 1.2], [4, -24, 1.3], [22, -27, 1.1], [-22, 14, 1], [44, 18, 1], [-20, 38, 1], [42, 42, 1]]) put('mesa', x, z, R() * 6, s);
    put('mine', MAP_W / 2, MAP_H / 2, 0, 1);

    await Promise.all((Object.keys(sets) as PropId[]).map(async (id) => {
      const list = sets[id]!, mesh = new THREE.InstancedMesh(await propGeometry(id), this.mat, list.length);
      list.forEach((e, i) => { mesh.setMatrixAt(i, e.m); if (e.tile >= 0) this.spots.set(e.tile, [...(this.spots.get(e.tile) ?? []), { mesh, i, m: e.m }]); });
      mesh.castShadow = id !== 'mine'; mesh.receiveShadow = true; mesh.frustumCulled = false;
      this.group.add(mesh);
    }));
    if (this.def.train) {
      const loco = new THREE.Mesh(await propGeometry('loco'), this.mat); loco.position.x = -2.95; this.train.add(loco);
      const wg = await propGeometry('wagon');
      for (const x of [-7.4, -10.9]) { const w = new THREE.Mesh(wg, this.mat); w.position.x = x; this.train.add(w); }
      this.train.traverse((o) => { o.castShadow = o.receiveShadow = true; });
      this.train.position.set(-99, 0.06, MAP_H / 2); this.group.add(this.train);
    }
    const tw = await propGeometry('tumbleweed');
    for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(tw, this.mat); o.castShadow = true; o.position.set(-14 - i * 13, 0.35, 5 + i * 9); o.scale.setScalar(0.9 + i * 0.15); this.group.add(o); this.weeds.push({ o, v: 1.8 + i * 0.5, z: o.position.z }); }
  }

  setTile(x: number, z: number, t: Tile) {
    const i = Math.floor(z) * MAP_W + Math.floor(x), was = this.tiles[i];
    this.tiles[i] = t;
    for (const s of this.spots.get(i) ?? []) { s.mesh.setMatrixAt(s.i, t === '.' ? new THREE.Matrix4().makeScale(0, 0, 0) : s.m); s.mesh.instanceMatrix.needsUpdate = true; }
    if (was === 'b' && t === '.' && this.grass) { for (const k of this.grassAt.get(i) ?? []) this.grass.setMatrixAt(k, new THREE.Matrix4().makeScale(0, 0, 0)); this.grass.instanceMatrix.needsUpdate = true; }
  }

  update(dt: number, heroX: number, heroZ: number, inBush: boolean, trainX: number) {
    this.grassU.uTime.value += dt; this.waterU.uTime.value += dt;
    const h = this.grassU.uHero.value; h.x = heroX; h.y = heroZ; h.z += ((inBush ? 1 : 0) - h.z) * Math.min(1, dt * 10);
    if (this.def.train) this.train.position.x = trainX;
    for (const w of this.weeds) {
      const p = w.o.position; p.x += w.v * dt; w.o.rotation.z -= (w.v * dt) / 0.32; p.y = 0.3 + Math.abs(Math.sin(p.x * 0.9)) * 0.35;
      if (p.x > MAP_W + 14) { p.x = -14 - Math.random() * 12; p.z = Math.random() * MAP_H; }
    }
  }

  // ---------------------------------------------------------------- ground

  private ground() {
    const px = 30, w = GW * px, h = GH * px, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d')!, img = g.createImageData(w, h), d = img.data;
    // Low-res occupancy, blurred: gives contact shading beside every solid tile.
    const q = 4, ow = GW * q, oh = GH * q; let occ = new Float32Array(ow * oh);
    for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) { const t = this.t(Math.floor(i / q) + X0, Math.floor(j / q) + Z0); occ[j * ow + i] = t === '#' || t === 'K' || t === 'C' || t === 'T' ? 1 : t === 'b' ? 0.75 : 0; }
    for (let k = 0; k < 2; k++) { const o = new Float32Array(occ.length); for (let j = 1; j < oh - 1; j++) for (let i = 1; i < ow - 1; i++) { let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) s += occ[(j + a) * ow + i + b]; o[j * ow + i] = s / 9; } occ = o; }
    const cz = MAP_H / 2, cx = MAP_W / 2;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = i / px + X0, z = j / px + Z0;
      const n1 = noise(x * 0.35, 3.1, z * 0.35), n2 = noise(x * 1.3, 7.7, z * 1.3), n3 = noise(x * 5, 1.3, z * 5), n4 = noise(x * 11, 9, z * 11);
      let r = 232, gg = 178, b = 116;
      const v = n1 * 13 + n2 * 7 + n3 * 5 + n4 * 4; r += v; gg += v * 0.95; b += v * 0.8;
      const path = Math.max(0, 1 - Math.abs(x - cx + Math.sin(z * 0.35) * 1.6) / 2.6) + Math.max(0, 1 - Math.hypot(x - cx, z - cz) / 5);
      if (path > 0) { const k = Math.min(1, path) * 0.5; r += (246 - r) * k; gg += (205 - gg) * k; b += (150 - b) * k; }
      const patch = Math.max(0, n1 - 0.22) * 2.2; r += (206 - r) * patch; gg += (150 - gg) * patch; b += (92 - b) * patch;
      // Faint chessboard so distances can be judged at a glance.
      if (x > 0 && z > 0 && x < MAP_W && z < MAP_H && ((Math.floor(x) + Math.floor(z)) & 1)) { r *= 0.975; gg *= 0.968; b *= 0.955; }
      const ou = Math.min(ow - 1.01, Math.max(0, (i / px) * q - 0.5)), ov = Math.min(oh - 1.01, Math.max(0, (j / px) * q - 0.5)), oi = ou | 0, oj = ov | 0, fu = ou - oi, fv = ov - oj, k0 = oj * ow + oi;
      const o = (occ[k0] * (1 - fu) + occ[k0 + 1] * fu) * (1 - fv) + (occ[k0 + ow] * (1 - fu) + occ[k0 + ow + 1] * fu) * fv;
      if (o > 0) { r *= 1 - 0.3 * o; gg *= 1 - 0.36 * o; b *= 1 - 0.32 * o; }
      if (this.def.train) { const e = Math.abs(z - cz) + n2 * 0.12; if (e < 1.05) { const k = Math.min(1, (1.05 - e) * 4) * 0.75, s = 128 + n3 * 26 + n4 * 34; r += (s * 1.08 - r) * k; gg += (s * 0.93 - gg) * k; b += (s * 0.84 - b) * k; } }
      const p = (j * w + i) * 4; d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // Pebbles and cracks, each with its own little shadow.
    for (let i = 0; i < 900; i++) {
      const x = Math.random() * w, y = Math.random() * h, s = 0.8 + Math.random() ** 3 * 3.2;
      g.globalAlpha = 0.25; g.fillStyle = '#6b3a24'; g.beginPath(); g.ellipse(x + s * 0.5, y + s * 0.45, s * 1.15, s * 0.85, 0, 0, 7); g.fill();
      g.globalAlpha = 0.8; g.fillStyle = ['#d99b68', '#c98558', '#f0cb98'][i % 3]; g.beginPath(); g.ellipse(x, y, s, s * 0.75, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 0.16; g.strokeStyle = '#7a4426'; g.lineWidth = 1.4;
    for (let i = 0; i < 70; i++) { let x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { a += Math.random() - 0.5; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
    // Wagon ruts and hoofprints.
    g.globalAlpha = 0.13; g.strokeStyle = '#7a4426'; g.lineWidth = 3;
    for (const off of [-0.55, 0.55]) { g.beginPath(); for (let z = -10; z < GH - 10; z += 0.4) g.lineTo((cx - Math.sin(z * 0.35) * 1.6 + off - X0) * px, (z - Z0) * px); g.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: this.mood.ground, roughness: 1, envMapIntensity: 0.3 });
    const geo = new THREE.PlaneGeometry(GW, GH).rotateX(-Math.PI / 2).translate(X0 + GW / 2, 0, Z0 + GH / 2);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; this.group.add(m);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2).translate(10, -0.06, 10), new THREE.MeshStandardMaterial({ color: new THREE.Color('#e8b274').multiply(new THREE.Color(this.mood.ground)), roughness: 1, envMapIntensity: 0.3 }));
    this.group.add(far);
    if (this.def.train) {
      const k = new BoxKit();
      for (let x = X0 - 6; x < MAP_W + 18; x += 0.62) k.box(x, 0.02, cz, 0.24, 0.07, 1.75, '#7a4a2a', { ry: (Math.random() - 0.5) * 0.06, vary: 0.35 });
      for (const s of [-0.62, 0.62]) { k.box(cx, 0.08, cz + s, 90, 0.06, 0.09, '#9aa3b2', { metal: 0.85, rough: 0.35 }); k.box(cx, 0.115, cz + s, 90, 0.02, 0.05, '#dfe6ee', { metal: 0.9, rough: 0.25 }); }
      const r = new THREE.Mesh(k.build(), this.mat); r.receiveShadow = true; this.group.add(r);
    }
  }

  private water() {
    if (!this.tiles.includes('W')) return;
    const q = 6, w = GW * q, h = GH * q, a = new Uint8Array(w * h);
    let f = new Float32Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) f[j * w + i] = this.ext(Math.floor(i / q) + X0, Math.floor(j / q) + Z0) === 'W' ? 1 : 0;
    for (let k = 0; k < 2; k++) { const o = f.slice(); for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) { let s = 0; for (let y = -1; y <= 1; y++) for (let x = -1; x <= 1; x++) s += f[(j + y) * w + i + x]; o[j * w + i] = s / 9; } f = o; }
    f.forEach((v, i) => (a[i] = v * 255));
    const tex = new THREE.DataTexture(a, w, h, THREE.RedFormat); tex.magFilter = tex.minFilter = THREE.LinearFilter; tex.needsUpdate = true;
    const mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { uMask: { value: tex }, uTime: this.waterU.uTime, uA: { value: new THREE.Color(this.mood.water[0]) }, uB: { value: new THREE.Color(this.mood.water[1]) }, uBank: { value: new THREE.Color('#8a5a3c').multiply(new THREE.Color(this.mood.ground)) } },
      vertexShader: 'varying vec2 vP; void main(){ vP = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 vP; uniform sampler2D uMask; uniform float uTime; uniform vec3 uA, uB, uBank;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5); }
        vec2 cell(vec2 p){ vec2 i = floor(p), f = fract(p); float a = 9.0, b = 9.0; for (int y=-1;y<=1;y++) for (int x=-1;x<=1;x++){ vec2 g = vec2(x,y); vec2 o = vec2(h(i+g), h(i+g+7.3)); o = 0.5 + 0.4 * sin(uTime * 0.9 + 6.28 * o); float d = length(g + o - f); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return vec2(a, b); }
        void main(){
          vec2 uv = (vP - vec2(${X0.toFixed(1)}, ${Z0.toFixed(1)})) / vec2(${GW.toFixed(1)}, ${GH.toFixed(1)});
          float m = texture2D(uMask, uv).r + 0.03 * sin(vP.x * 5.0 + uTime) + 0.03 * sin(vP.x * 2.3 - vP.y * 4.0);
          if (m < 0.36) discard;
          vec2 c = cell(vP * vec2(0.9, 1.5) + vec2(-uTime * 0.7, 0.0)); float web = smoothstep(0.16, 0.03, c.y - c.x);
          vec3 col = mix(uB, uA, smoothstep(0.5, 0.95, m)); col = mix(col, uB, web * 0.4);
          float foam = smoothstep(0.065, 0.02, abs(m - 0.56 - 0.03 * sin(uTime * 1.6 + vP.x * 2.0))); col = mix(col, vec3(1.0), foam * 0.75);
          col = mix(uBank * 0.75, col, smoothstep(0.46, 0.5, m));
          gl_FragColor = vec4(col, smoothstep(0.36, 0.42, m));
          #include <colorspace_fragment>
        }`,
    });
    const s = new THREE.Mesh(new THREE.PlaneGeometry(GW, GH).rotateX(-Math.PI / 2).translate(X0 + GW / 2, 0.012, Z0 + GH / 2), mat); s.renderOrder = 1; this.group.add(s);
    // Plank bridges over every gap in the river.
    const k = new BoxKit();
    for (let z = 0; z < MAP_H; z++) if (this.t(0, z) === 'W' && this.t(0, z - 1) !== 'W') {
      let z1 = z; while (this.t(0, z1 + 1) === 'W') z1++;
      for (let x = 0; x < MAP_W; x++) if (this.t(x, z) !== 'W') {
        for (let p = z - 0.35; p < z1 + 1.35; p += 0.25) k.box(x + 0.5, 0.045, p + 0.12, 1.02, 0.07, 0.22, '#b07842', { vary: 0.3, ry: (Math.random() - 0.5) * 0.03 });
        for (const [s2, dx] of [[-1, 0.02], [1, 0.98]]) if (this.t(x + s2, z) === 'W') { k.box(x + dx, 0.12, (z + z1 + 1) / 2, 0.1, 0.14, z1 - z + 1.7, '#7a4a28'); for (const e of [z - 0.3, z1 + 1.3]) k.box(x + dx, 0.3, e, 0.15, 0.6, 0.15, '#7a4a28'); }
      }
    }
    const b = new THREE.Mesh(k.build(), this.mat); b.receiveShadow = b.castShadow = true; this.group.add(b);
  }

  private plantGrass(hq: boolean) {
    const at: number[] = []; this.tiles.forEach((t, i) => { if (t === 'b') at.push(i); });
    if (!at.length) return;
    const P: number[] = [], C: number[] = [], I: number[] = [], lo = new THREE.Color('#4f7a4a'), mid = new THREE.Color('#8fb35a'), hi = new THREE.Color('#e9e08a'), col = new THREE.Color();
    for (let b = 0; b < 13; b++) {
      const a = b * 2.4, r = Math.sqrt(b / 13) * 0.24, x = Math.cos(a) * r, z = Math.sin(a) * r, H = 0.72 + ((b * 7) % 5) * 0.075, w = 0.062, ox = Math.cos(a) * 0.26, oz = Math.sin(a) * 0.26, sx = Math.cos(a * 1.7), sz = Math.sin(a * 1.7);
      const base = P.length / 3;
      for (let s = 0; s <= 4; s++) {
        const t = s / 4, ww = w * (1 - t * t) + 0.004, cx = x + ox * t * t, cz = z + oz * t * t;
        P.push(cx - sx * ww, H * t, cz - sz * ww, cx + sx * ww, H * t, cz + sz * ww);
        if (t < 0.55) col.lerpColors(lo, mid, t / 0.55); else col.lerpColors(mid, hi, (t - 0.55) / 0.45);
        C.push(col.r, col.g, col.b, col.r * 0.92, col.g * 0.92, col.b * 0.92);
        if (s) { const q = base + s * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 0.95 : i % 3 === 2 ? 0.3 : 0)), 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.3 });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.grassU);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uHero; varying float vNear;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec2 w0 = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz; float k = position.y * position.y;
          float s0 = sin(uTime * 1.7 + w0.x * 0.8 + w0.y * 0.5) * 0.09 + sin(uTime * 3.3 + w0.x * 2.0) * 0.03;
          vec2 away = w0 - uHero.xy; float dd = length(away); vNear = smoothstep(2.4, 1.2, dd) * uHero.z;
          transformed.xz += (vec2(s0, s0 * 0.5) + normalize(away + 0.001) * smoothstep(0.9, 0.1, dd) * 0.5) * k; transformed.y *= 1.0 - 0.3 * smoothstep(0.8, 0.1, dd);`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(normalMatrix * vec3(0.0, 1.0, 0.25));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;')
        .replace('#include <clipping_planes_fragment>', '#include <clipping_planes_fragment>\nif (vNear > 0.01) { vec2 q = mod(floor(gl_FragCoord.xy), 2.0); if ((q.x + q.y * 2.0 + 0.5) / 4.0 < vNear * 0.62) discard; }')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const per = hq ? 7 : 4, mesh = (this.grass = new THREE.InstancedMesh(g, mat, at.length * per)), o = new THREE.Object3D();
    let n = 0;
    for (const i of at) { const list: number[] = []; for (let k = 0; k < per; k++) { o.position.set((i % MAP_W) + ((k % 3) + 0.2 + Math.random() * 0.6) / 3, 0, Math.floor(i / MAP_W) + (Math.floor(k / 3) + 0.2 + Math.random() * 0.6) / (hq ? 2.6 : 2)); o.rotation.y = Math.random() * 6; o.scale.setScalar((hq ? 1.05 : 1.25) + Math.random() * 0.4); o.updateMatrix(); mesh.setMatrixAt(n, o.matrix); list.push(n++); } this.grassAt.set(i, list); }
    mesh.castShadow = hq; mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
  }

  private surroundings() {
    const k = new BoxKit(), lit = this.mood.lit;
    const houses: [string, number, number, string, string, string][] = [['САЛУН', 5.2, 4.2, '#c46a45', '#f0dcb4', '#7a2a1c'], ['БАНК', 4.2, 3.8, '#6f9a94', '#f0dcb4', '#24513a'], ['ШЕРИФ', 3.8, 3.1, '#d9a05a', '#7a4426', '#26477a'], ['ОРУЖИЕ', 3.8, 3.4, '#a85a4a', '#e8c890', '#3a2a24'], ['ОТЕЛЬ', 4.8, 4.4, '#8a78a8', '#f0dcb4', '#4a2a5c'], ['ЛАВКА', 4.0, 3.2, '#b8935a', '#6d3f1c', '#8f3a24']];
    const place = (i: number, x: number, z: number, ry: number) => {
      const [name, w, h, wall, trim, sign] = houses[i % houses.length];
      k.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
      townhouse(k, w, h, wall, trim, lit);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.72, w * 0.18), new THREE.MeshStandardMaterial({ map: signTexture(name, sign), roughness: 0.8 }));
      s.position.set(0, h - 0.5, 0.1).applyMatrix4(k.base); s.rotation.y = ry; this.group.add(s);
    };
    const ok = (z: number) => [-3, -2, -1, 0, 1, 2, 3].every((o) => this.ext(0, Math.floor(z + o)) === '.');
    let i = this.def.id.length;
    for (const z of [3, 9, 22, 28]) { if (ok(z)) place(i++, -4.6, z, Math.PI / 2); if (ok(z)) place(i++, MAP_W + 4.6, z, -Math.PI / 2); }
    for (const x of [1.5, 7.6, 13.6, 19.8]) place(i++, x, -4.6, 0);
    k.base = new THREE.Matrix4().setPosition(-4.2, 0, 33.5); waterTower(k);
    k.base = new THREE.Matrix4().setPosition(MAP_W + 4.4, 0, -3); waterTower(k);
    const m = new THREE.Mesh(k.build(), this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m);
  }

  dispose() {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && m.material !== this.mat) { m.geometry.dispose(); const mt = m.material as THREE.MeshStandardMaterial; mt.map?.dispose(); mt.dispose(); } if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose(); });
    this.sun.shadow.map?.dispose(); this.mat.dispose();
  }
}
