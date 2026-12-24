import * as THREE from 'three';
import { MAP_H, MAP_W, type MapDef, type Tile } from '../sim/maps.ts';
import { propGeometry } from '../models/library.ts';
import type { PropId } from '../models/props.ts';
import { noise } from '../models/sdf.ts';
import { toonMaterial } from './material.ts';
import { block, train, type BlockId } from './blocks.ts';
import { BoxKit, signTexture, townhouse, waterTower } from './kit.ts';

export const MOODS = {
  noon: { sky: '#f3c98f', sun: '#fff1d4', sunI: 2.9, dir: [-5, 11, 4], hemiA: '#cfe8ff', hemiB: '#d99a62', hemiI: 0.95, ground: '#ffffff', env: 0.55, lit: 0, water: ['#2aa6b8', '#8fe6dc'] },
  sunset: { sky: '#e8926a', sun: '#ffc487', sunI: 3.0, dir: [-8, 8, 3], hemiA: '#ffc9c0', hemiB: '#b0644e', hemiI: 0.9, ground: '#ffdccb', env: 0.5, lit: 0.5, water: ['#a0607a', '#ffd0a0'] },
  snow: { sky: '#cfe4f5', sun: '#fff4e6', sunI: 2.5, dir: [-5, 11, 4], hemiA: '#d8ecff', hemiB: '#9fb4d0', hemiI: 1.0, ground: '#ffffff', env: 0.5, lit: 0.6, water: ['#3a8fc8', '#d8f4ff'] },
  dusk: { sky: '#4a4a8a', sun: '#d6dcff', sunI: 2.7, dir: [5, 11, 4], hemiA: '#8f9ce8', hemiB: '#7a5a78', hemiI: 1.15, ground: '#a6b6ff', env: 0.42, lit: 1, water: ['#27508f', '#9fd0ff'] },
} as const;

// Everything painted on the ground covers this rectangle, in tiles.
const Q2 = Math.PI / 2;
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
  private readonly loot: Set<number>;
  private readonly storms = { uS: { value: 0 }, uTime: { value: 0 } };
  private stormMesh?: THREE.Mesh;
  private readonly tiles: Tile[];
  private readonly mat = toonMaterial();

  constructor(def: MapDef, tiles: Tile[], hq: boolean, loot: Set<number> = new Set()) {
    this.loot = loot; this.def = def; this.tiles = tiles.slice();
    this.mood = MOODS[def.mood];
    const m = this.mood;
    this.sun = new THREE.DirectionalLight(m.sun, m.sunI);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.setScalar(hq ? 2048 : 1024);
    Object.assign(this.sun.shadow.camera, { left: -15, right: 15, top: 13, bottom: -13, near: 1, far: 50 });
    this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03; this.sun.shadow.radius = 2.5;
    this.group.add(this.sun, this.sun.target, new THREE.HemisphereLight(m.hemiA, m.hemiB, m.hemiI));
    this.mat.u.uRim.value.multiplyScalar(0.4);
    this.ground(hq); this.water(); this.plantGrass(hq); this.surroundings();
  }
  private t(x: number, z: number): Tile { return x < 0 || z < 0 || x >= MAP_W || z >= MAP_H ? '.' : this.tiles[z * MAP_W + x]; }
  /** River and rails run on past the arena edge. */
  private ext(x: number, z: number): Tile { const t = this.t(Math.max(0, Math.min(MAP_W - 1, x)), z); return t === 'W' || t === 'R' ? t : '.'; }

  async load() {
    const look = this.def.mood, R = Math.random, Q = Math.PI / 2, walls: Partial<Record<BlockId, { m: THREE.Matrix4; tile: number }[]>> = {}, sets: Partial<Record<PropId, { m: THREE.Matrix4; tile: number }[]>> = {};
    const at = (x: number, z: number, ry: number, s: number, sy = s) => new THREE.Matrix4().compose(new THREE.Vector3(x, 0, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, ry, 0)), new THREE.Vector3(s, sy, s));
    const wall = (id: BlockId, x: number, z: number, ry = 0, tile = -1, sy = 1) => (walls[id] ??= []).push({ tile, m: at(x, z, ry, 1, sy) }), put = (id: PropId, x: number, z: number, ry: number, s: number) => (sets[id] ??= []).push({ tile: -1, m: at(x, z, ry, s) });
    for (let z = 0; z < MAP_H; z++) for (let x = 0; x < MAP_W; x++) {
      const i = z * MAP_W + x, t = this.tiles[i], cx = x + 0.5, cz = z + 0.5;
      if (t === '#') wall('rock', cx, cz, 0, i); else if (t === 'K') wall('cactus', cx, cz, (x & 1) * Math.PI, i); else if (t === 'C') wall(this.loot.has(i) ? 'loot' : 'crate', cx, cz, 0, i); else if (t === 'T') wall('barrel', cx, cz, 0, i);
      else if (t === 'F') wall('fence', cx, cz, this.t(x - 1, z) === 'F' || this.t(x + 1, z) === 'F' ? 0 : Q, i);
    }
    // One unbroken rim of taller blocks: the edge of the arena is impossible to miss.
    for (let z = -1; z <= MAP_H; z++) for (const x of [-1, MAP_W]) if (this.ext(0, z) === '.') wall('rim', x + 0.5, z + 0.5, 0, -1, 0.9 + ((z * 7 + x) & 3) * 0.06);
    for (let x = 0; x < MAP_W; x++) for (const z of [-1, MAP_H]) wall('rim', x + 0.5, z + 0.5, 0, -1, 0.9 + ((x * 5 + z) & 3) * 0.06);
    for (let i = 0; i < 34; i++) {
      const s = R() < 0.5, x = s ? (R() < 0.5 ? -2.2 - R() * 6 : MAP_W + 2.2 + R() * 6) : R() * MAP_W, z = s ? R() * MAP_H : R() < 0.5 ? -2.2 - R() : MAP_H + 2 + R() * 4;
      if (this.ext(0, Math.floor(z)) !== '.' || this.ext(0, Math.floor(z + 1)) !== '.' || this.ext(0, Math.floor(z - 1)) !== '.') continue;
      wall((['cactus', 'rock', 'barrel', 'crate', 'cactus'] as BlockId[])[i % 5], x, z, R() * 6);
    }
    if (this.mood.lit >= 0.5) for (const z of [3.5, 9, 22, 27.5]) for (const s of [0, 1]) put('lantern', s ? MAP_W + 1.3 : -1.3, z, s ? Math.PI : 0, 1.35);
    if (this.tiles.includes('X')) put('mine', MAP_W / 2, MAP_H / 2, 0, 1);
    for (const [id, list] of Object.entries(walls) as [BlockId, { m: THREE.Matrix4; tile: number }[]][]) this.place(block(id, look), list, true);

    await Promise.all((Object.keys(sets) as PropId[]).map(async (id) => {
      this.place(await propGeometry(id), sets[id]!, id !== 'mine'); }));
    if (this.def.train) {
      const m = new THREE.Mesh(train(), this.mat); m.castShadow = m.receiveShadow = true; this.train.add(m);
      this.train.position.set(-99, 0.06, MAP_H / 2); this.group.add(this.train);
    }
    const tw = await propGeometry('tumbleweed');
    for (let i = 0; i < 3; i++) { const o = new THREE.Mesh(tw, this.mat); o.castShadow = true; o.position.set(-14 - i * 13, 0.35, 5 + i * 9); o.scale.setScalar(0.9 + i * 0.15); this.group.add(o); this.weeds.push({ o, v: 1.8 + i * 0.5, z: o.position.z }); }
  }

  private place(g: THREE.BufferGeometry, list: { m: THREE.Matrix4; tile: number }[], shadow: boolean) {
    const mesh = new THREE.InstancedMesh(g, this.mat, list.length);
    list.forEach((e, i) => { mesh.setMatrixAt(i, e.m); if (e.tile >= 0) this.spots.set(e.tile, [...(this.spots.get(e.tile) ?? []), { mesh, i, m: e.m }]); });
    mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.frustumCulled = false; this.group.add(mesh);
  }

  /** Last Gun: a wall of sand that has eaten `s` tiles from each edge. */
  storm(s: number, dt: number) {
    if (!this.stormMesh) {
      const k = (MAP_W / MAP_H).toFixed(4);
      this.stormMesh = new THREE.Mesh(new THREE.PlaneGeometry(MAP_W + 40, MAP_H + 40).rotateX(-Q2).translate(MAP_W / 2, 1.15, MAP_H / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, depthTest: false, uniforms: { ...this.storms, uC: { value: new THREE.Color(this.def.mood === 'snow' ? '#a9c8e8' : '#c9772e') } },
        vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
        fragmentShader: `varying vec2 p; uniform float uS, uTime; uniform vec3 uC; void main(){ vec2 q = vec2(p.x < ${(MAP_W / 2).toFixed(1)} ? p.x : ${MAP_W}.0 - p.x, p.y < ${(MAP_H / 2).toFixed(1)} ? p.y : ${MAP_H}.0 - p.y); float d = min(q.x - uS * ${k}, q.y - uS) + 0.12 * sin(p.x * 2.1 + uTime * 2.0) + 0.12 * sin(p.y * 2.7 - uTime * 2.6);
          float w = 0.5 + 0.5 * sin(p.x * 1.3 + p.y * 2.2 + uTime * 3.0 + 1.6 * sin(p.y * 0.9 - uTime)); float a = smoothstep(0.12, -0.35, d) * (0.42 + 0.14 * w); float e = smoothstep(0.22, 0.0, abs(d)); gl_FragColor = vec4(mix(uC, vec3(1.0, 0.93, 0.7), e * 0.8 + w * 0.12), max(a, e * 0.85));
          #include <colorspace_fragment>
        }` })); this.stormMesh.renderOrder = 8; this.group.add(this.stormMesh);
    }
    this.storms.uS.value += (s - this.storms.uS.value) * Math.min(1, dt * 4); this.storms.uTime.value += dt; this.stormMesh.visible = s > 0;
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

  private ground(hq: boolean) {
    const snow = this.def.mood === 'snow', px = hq ? 28 : 18, w = GW * px, h = GH * px, cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d')!, img = g.createImageData(w, h), d = img.data;
    // Low-res occupancy, blurred: gives contact shading beside every solid tile.
    const q = 4, ow = GW * q, oh = GH * q; let occ = new Float32Array(ow * oh);
    for (let j = 0; j < oh; j++) for (let i = 0; i < ow; i++) { const t = this.t(Math.floor(i / q) + X0, Math.floor(j / q) + Z0); occ[j * ow + i] = t === '#' || t === 'K' || t === 'C' || t === 'T' ? 1 : t === 'b' ? 0.75 : 0; }
    for (let k = 0; k < 2; k++) { const o = new Float32Array(occ.length); for (let j = 1; j < oh - 1; j++) for (let i = 1; i < ow - 1; i++) { let s = 0; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) s += occ[(j + a) * ow + i + b]; o[j * ow + i] = s / 9; } occ = o; }
    const cz = MAP_H / 2, cx = MAP_W / 2;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const x = i / px + X0, z = j / px + Z0;
      const n1 = noise(x * 0.35, 3.1, z * 0.35), n2 = noise(x * 1.3, 7.7, z * 1.3), n3 = this.def.train ? noise(x * 5, 1.3, z * 5) : 0, n4 = n3;
      let r = snow ? 176 : 236, gg = snow ? 200 : 184, b = snow ? 230 : 122;
      const v = n1 * 9 + n2 * 5; r += v; gg += v * 0.95; b += v * 0.8;
      const path = Math.max(0, 1 - Math.abs(x - cx + Math.sin(z * 0.35) * 1.6) / 2.6) + Math.max(0, 1 - Math.hypot(x - cx, z - cz) / 5);
      if (path > 0) { const k = Math.min(1, path) * 0.5; r += ((snow ? 200 : 248) - r) * k; gg += ((snow ? 218 : 208) - gg) * k; b += ((snow ? 240 : 150) - b) * k; }
      const patch = snow ? 0 : Math.max(0, n1 - 0.22) * 1.2; r += (206 - r) * patch; gg += (150 - gg) * patch; b += (92 - b) * patch;
      // Faint chessboard so distances can be judged at a glance.
      if (x > 0 && z > 0 && x < MAP_W && z < MAP_H && ((Math.floor(x) + Math.floor(z)) & 1)) { r *= 0.955; gg *= 0.945; b *= 0.935; }
      const ou = Math.min(ow - 1.01, Math.max(0, (i / px) * q - 0.5)), ov = Math.min(oh - 1.01, Math.max(0, (j / px) * q - 0.5)), oi = ou | 0, oj = ov | 0, fu = ou - oi, fv = ov - oj, k0 = oj * ow + oi;
      const o = (occ[k0] * (1 - fu) + occ[k0 + 1] * fu) * (1 - fv) + (occ[k0 + ow] * (1 - fu) + occ[k0 + ow + 1] * fu) * fv;
      if (o > 0) { r *= 1 - 0.3 * o; gg *= 1 - 0.36 * o; b *= 1 - 0.32 * o; }
      if (this.def.train) { const e = Math.abs(z - cz) + n2 * 0.12; if (e < 1.05) { const k = Math.min(1, (1.05 - e) * 4) * 0.75, s = 128 + n3 * 26 + n4 * 34; r += (s * 1.08 - r) * k; gg += (s * 0.93 - gg) * k; b += (s * 0.84 - b) * k; } }
      const p = (j * w + i) * 4; d[p] = r; d[p + 1] = gg; d[p + 2] = b; d[p + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // Pebbles and cracks, each with its own little shadow.
    for (let i = 0; i < 260; i++) {
      const x = Math.random() * w, y = Math.random() * h, s = 0.8 + Math.random() ** 3 * 3.2;
      g.globalAlpha = 0.25; g.fillStyle = '#6b3a24'; g.beginPath(); g.ellipse(x + s * 0.5, y + s * 0.45, s * 1.15, s * 0.85, 0, 0, 7); g.fill();
      g.globalAlpha = 0.8; g.fillStyle = (snow ? ['#ffffff', '#b8cce0', '#e8f2fc'] : ['#d99b68', '#c98558', '#f0cb98'])[i % 3]; g.beginPath(); g.ellipse(x, y, s, s * 0.75, 0, 0, 7); g.fill();
    }
    g.globalAlpha = 0.16; g.strokeStyle = '#7a4426'; g.lineWidth = 1.4;
    for (let i = 0; i < (snow ? 0 : 26); i++) { let x = Math.random() * w, y = Math.random() * h, a = Math.random() * 6.3; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) { a += Math.random() - 0.5; x += Math.cos(a) * 9; y += Math.sin(a) * 9; g.lineTo(x, y); } g.stroke(); }
    // Wagon ruts and hoofprints.
    g.globalAlpha = 0.09; g.strokeStyle = '#7a4426'; g.lineWidth = 3;
    for (const off of [-0.55, 0.55]) { g.beginPath(); for (let z = -10; z < GH - 10; z += 0.4) g.lineTo((cx - Math.sin(z * 0.35) * 1.6 + off - X0) * px, (z - Z0) * px); g.stroke(); }
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
    const mat = new THREE.MeshStandardMaterial({ map: tex, color: this.mood.ground, roughness: 1, envMapIntensity: 0.3 });
    const geo = new THREE.PlaneGeometry(GW, GH).rotateX(-Math.PI / 2).translate(X0 + GW / 2, 0, Z0 + GH / 2);
    const m = new THREE.Mesh(geo, mat); m.receiveShadow = true; this.group.add(m);
    const far = new THREE.Mesh(new THREE.PlaneGeometry(240, 240).rotateX(-Math.PI / 2).translate(10, -0.06, 10), new THREE.MeshStandardMaterial({ color: new THREE.Color(snow ? '#b6cde6' : '#e8b274').multiply(new THREE.Color(this.mood.ground)), roughness: 1, envMapIntensity: 0.3 }));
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
    const snow = this.def.mood === 'snow', P: number[] = [], C: number[] = [], I: number[] = [], lo = new THREE.Color(snow ? '#2f7f78' : '#2f8a3a'), mid = new THREE.Color(snow ? '#5fb8a0' : '#62c23e'), hi = new THREE.Color(snow ? '#ffffff' : '#c8ee5a'), col = new THREE.Color();
    // Fat curved leaves packed into a tuft; four tufts fill a tile edge to edge.
    for (let b = 0; b < 9; b++) {
      const a = b * 2.4, r = Math.sqrt(b / 9) * 0.2, x = Math.cos(a) * r, z = Math.sin(a) * r, H = 0.98 - r * 1.1 + ((b * 7) % 3) * 0.05, w = 0.115, ox = Math.cos(a) * 0.3 * (r * 4), oz = Math.sin(a) * 0.3 * (r * 4), sx = Math.cos(a * 1.7), sz = Math.sin(a * 1.7), base = P.length / 3, tone = 0.92 + (b % 3) * 0.06;
      for (let s = 0; s <= 4; s++) {
        const t = s / 4, ww = w * [0.75, 1, 0.95, 0.65, 0.04][s], cx = x + ox * t * t, cz = z + oz * t * t;
        P.push(cx - sx * ww, H * t, cz - sz * ww, cx + sx * ww, H * t, cz + sz * ww);
        if (t < 0.6) col.lerpColors(lo, mid, t / 0.6); else col.lerpColors(mid, hi, (t - 0.6) / 0.4);
        C.push(col.r * tone, col.g * tone, col.b * tone, col.r * 0.84, col.g * 0.84, col.b * 0.84);
        if (s) { const q = base + s * 2; I.push(q - 2, q - 1, q, q - 1, q + 1, q); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); g.setIndex(I);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, i) => (i % 3 === 1 ? 0.95 : i % 3 === 2 ? 0.3 : 0)), 3));
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.9, envMapIntensity: 0.3, transparent: true });
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, this.grassU);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform vec3 uHero; varying float vNear;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          vec2 w0 = (instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz; float k = position.y * position.y;
          float s0 = sin(uTime * 1.7 + w0.x * 0.8 + w0.y * 0.5) * 0.09 + sin(uTime * 3.3 + w0.x * 2.0) * 0.03;
          vec2 away = w0 - uHero.xy; float dd = length(away); vNear = smoothstep(3.2, 2.0, dd) * uHero.z;
          transformed.xz += (vec2(s0, s0 * 0.5) + normalize(away + 0.001) * smoothstep(0.9, 0.1, dd) * 0.5) * k; transformed.y *= 1.0 - 0.3 * smoothstep(0.8, 0.1, dd);`)
        .replace('#include <defaultnormal_vertex>', 'vec3 transformedNormal = normalize(normalMatrix * vec3(0.0, 1.0, 0.25));');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vNear;')
        .replace('#include <opaque_fragment>', 'diffuseColor.a = mix(1.0, 0.34, vNear);\n#include <opaque_fragment>')
        .replace('#include <normal_fragment_begin>', 'float faceDirection = 1.0; vec3 normal = normalize(vNormal); vec3 nonPerturbedNormal = normal;');
    };
    const per = 5, mesh = (this.grass = new THREE.InstancedMesh(g, mat, at.length * per)), o = new THREE.Object3D();
    let n = 0; const spot = [[0.26, 0.26], [0.74, 0.24], [0.5, 0.5], [0.25, 0.75], [0.76, 0.76]];
    for (const i of at) { const list: number[] = []; for (const [px, pz] of spot) { o.position.set((i % MAP_W) + px, 0, Math.floor(i / MAP_W) + pz); o.rotation.y = Math.random() * 6; o.scale.setScalar(0.98 + Math.random() * 0.16); o.updateMatrix(); mesh.setMatrixAt(n, o.matrix); list.push(n++); } this.grassAt.set(i, list); }
    mesh.castShadow = hq; mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 3; this.group.add(mesh);
  }

  private surroundings() {
    const k = new BoxKit(), lit = this.mood.lit;
    const houses: [string, number, number, string, string, string][] = [['SALOON', 5.2, 4.2, '#c46a45', '#f0dcb4', '#7a2a1c'], ['BANK', 4.2, 3.8, '#6f9a94', '#f0dcb4', '#24513a'], ['SHERIFF', 3.8, 3.1, '#d9a05a', '#7a4426', '#26477a'], ['GUNS', 3.8, 3.4, '#a85a4a', '#e8c890', '#3a2a24'], ['HOTEL', 4.8, 4.4, '#8a78a8', '#f0dcb4', '#4a2a5c'], ['STORE', 4.0, 3.2, '#b8935a', '#6d3f1c', '#8f3a24']];
    const place = (i: number, x: number, z: number, ry: number) => {
      const [name, w, h, wall, trim, sign] = houses[i % houses.length];
      k.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z);
      townhouse(k, w, h, wall, trim, lit);
      const s = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.72, w * 0.18), new THREE.MeshStandardMaterial({ map: signTexture(name, sign), roughness: 0.8 }));
      s.position.set(0, h - 0.5, 0.1).applyMatrix4(k.base); s.rotation.y = ry; this.group.add(s);
    };
    const ok = (z: number) => [-3, -2, -1, 0, 1, 2, 3].every((o) => this.ext(0, Math.floor(z + o)) === '.');
    let i = this.def.id.length;
    for (const z of [3, 9, 22, 28]) { if (ok(z)) place(i++, -5.4, z, Math.PI / 2); if (ok(z)) place(i++, MAP_W + 5.4, z, -Math.PI / 2); }
    for (const x of [1.5, 7.6, 13.6, 19.8]) place(i++, x, -4.6, 0);
    k.base = new THREE.Matrix4().setPosition(-4.2, 0, 33.5); waterTower(k);
    k.base = new THREE.Matrix4().setPosition(MAP_W + 4.4, 0, -3); waterTower(k);
    const m = new THREE.Mesh(k.build(), this.mat); m.castShadow = m.receiveShadow = true; this.group.add(m);
  }

  dispose() {
    this.group.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh && !(m as unknown as THREE.InstancedMesh).isInstancedMesh && m.material !== this.mat) { m.geometry.dispose(); const mt = m.material as THREE.MeshStandardMaterial; mt.map?.dispose(); mt.dispose(); } if ((m as unknown as THREE.InstancedMesh).isInstancedMesh) (m as unknown as THREE.InstancedMesh).dispose(); });
    this.group.traverse((o) => { const m = o as THREE.InstancedMesh; if (m.isInstancedMesh) m.dispose(); });
    this.sun.shadow.map?.dispose(); this.mat.dispose();
  }
}
