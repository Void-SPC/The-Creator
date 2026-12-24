import * as THREE from 'three';
import { BRAWLERS, BRAWLER_IDS, type BrawlerId } from '../sim/brawlers.ts';
import { CELL, brawlerGeometry, propGeometry } from '../models/library.ts';
import type { PropId } from '../models/props.ts';
import { Character } from './character.ts';
import { Fx, PUFF } from './fx.ts';
import { BoxKit, signTexture, townhouse, waterTower } from './kit.ts';
import { skyEnv, toonMaterial } from './material.ts';

/** The menu diorama: sunset over Powder Gulch, the chosen hero in full detail on a stage. */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(30, 1, 0.1, 400);
  private readonly fx = new Fx();
  private readonly heroes = new Map<BrawlerId, Character>();
  private cur: BrawlerId | null = null;
  private yaw = 0.25; private spin = 0; private t = 0; private act = 3;
  private readonly r: THREE.WebGLRenderer;
  private readonly fine: number;
  private readonly spot: THREE.PointLight;
  focus: [number, number] = [0, 0];

  constructor(r: THREE.WebGLRenderer, lite: boolean) {
    this.r = r; this.fine = lite ? CELL.heroLite : CELL.hero;
    const s = this.scene;
    s.environment = skyEnv(r, '#5aa7c9', '#ffd9a8', '#b8684a'); s.environmentIntensity = 0.6; s.fog = new THREE.Fog('#f3a276', 30, 130);
    const sun = new THREE.DirectionalLight('#ffd9a0', 3.0); sun.position.set(-5, 7, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.02; Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 6, bottom: -4, near: 1, far: 30 });
    const back = new THREE.DirectionalLight('#ff7a5a', 2.2); back.position.set(6, 4, -9);
    this.spot = new THREE.PointLight('#ffffff', 6, 8, 1.6); this.spot.position.set(-1.6, 1.5, -1.6);
    s.add(sun, back, this.spot, new THREE.HemisphereLight('#9fd6e8', '#c9774e', 1.0), this.fx.group);
    const sky = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { t: { value: 0 } },
      vertexShader: 'varying vec3 p; void main(){ p = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 p; uniform float t;
        float h(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7))) * 43758.5); } float n(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ float y = p.y; vec3 c = mix(vec3(1.0,0.80,0.45), vec3(0.98,0.52,0.36), smoothstep(-0.02,0.13,y)); c = mix(c, vec3(0.52,0.46,0.56), smoothstep(0.1,0.3,y)); c = mix(c, vec3(0.10,0.38,0.47), smoothstep(0.22,0.55,y));
          vec3 d = normalize(vec3(0.27,0.085,-1.0)); float s = dot(normalize(p), d); c = mix(c, vec3(1.0,0.95,0.75), smoothstep(0.9965,0.9972,s)); c += vec3(1.0,0.55,0.2) * pow(max(s,0.0), 90.0) * 0.5;
          vec2 q = vec2(atan(p.x,-p.z)*3.0 + t*0.004, y*16.0); float k = n(q*vec2(1.0,1.0)) * 0.6 + n(q*vec2(2.6,2.2)+4.0) * 0.4; float b = smoothstep(0.55,0.72,k) * smoothstep(0.03,0.1,y) * smoothstep(0.5,0.2,y); c = mix(c, vec3(1.0,0.86,0.72), b*0.55);
          gl_FragColor = vec4(c,1.0);
          #include <colorspace_fragment>
        }`,
    })); s.add(sky); sky.onBeforeRender = () => { (sky.material as THREE.ShaderMaterial).uniforms.t.value = this.t; };
    const g = new THREE.Mesh(new THREE.PlaneGeometry(400, 400).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#dc9159', roughness: 1, envMapIntensity: 0.3 })); g.position.y = -0.36; g.receiveShadow = true; s.add(g);
    const mat = toonMaterial(); mat.u.uRim.value.multiplyScalar(0.5);
    const k = new BoxKit();
    // Round plank stage with a rope-bound edge.
    for (let i = -9; i <= 9; i++) { const x = i * 0.2, w = Math.sqrt(Math.max(0, 1.9 * 1.9 - x * x)); if (w > 0.2) k.box(x, -0.05, 0, 0.19, 0.1, w * 2, '#b87a45', { vary: 0.3 }); }
    for (let i = 0; i < 28; i++) { const a = (i / 28) * Math.PI * 2; k.box(Math.sin(a) * 1.88, -0.19, Math.cos(a) * 1.88, 0.44, 0.34, 0.1, '#8a4f2a', { ry: a, vary: 0.25 }); }
    for (const [x, z, ry, w, h, c, t] of [[-7.5, -6, 0.75, 5.2, 4.2, '#b5563c', '#f0dcb4'], [-4.6, -13, 0.4, 4.6, 3.6, '#6f9a94', '#f0dcb4'], [8.4, -7, -0.75, 4.8, 4.4, '#8a6a9a', '#f0dcb4'], [6.8, -14.5, -0.35, 4.2, 3.4, '#c98a4b', '#7a4426']] as [number, number, number, number, number, string, string][]) {
      k.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, -0.36, z); townhouse(k, w, h, c, t, 0.9);
      const name = c === '#b5563c' ? 'САЛУН' : c === '#6f9a94' ? 'БАНК' : c === '#8a6a9a' ? 'ОТЕЛЬ' : 'ШЕРИФ';
      const sg = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.72, w * 0.18), new THREE.MeshStandardMaterial({ map: signTexture(name, '#4a2030'), roughness: 0.8 })); sg.position.set(0, h - 0.5, 0.1).applyMatrix4(k.base); sg.rotation.y = ry; s.add(sg);
    }
    k.base = new THREE.Matrix4().setPosition(12.5, -0.36, -17); waterTower(k);
    const town = new THREE.Mesh(k.build(), mat); town.castShadow = town.receiveShadow = true; s.add(town);
    const put = async (id: PropId, x: number, z: number, ry: number, sc: number, y = -0.36) => { const m = new THREE.Mesh(await propGeometry(id), mat); m.position.set(x, y, z); m.rotation.y = ry; m.scale.setScalar(sc); m.castShadow = m.receiveShadow = true; s.add(m); };
    const P: [PropId, number, number, number, number][] = [['cactus0', -3.5, -2.2, 0.4, 1.25], ['cactus1', 3.3, -1.3, 1, 0.95], ['barrel', 2.75, -2.6, 2.4, 1], ['crate', 3.7, -3.2, 0.3, 1.05], ['rock1', -2.7, -0.4, 1, 0.7], ['skull', 2.35, 0.75, -0.5, 1], ['lantern', -2.35, -1.5, 0, 1.25], ['rock0', -5.2, -3.6, 1, 1.5], ['mesa', -34, -78, 0, 2.6], ['mesa', 30, -92, 2, 3.2], ['mesa', 62, -80, 1, 2.6], ['mesa', -70, -88, 1, 3.4], ['mesa', 2, -120, 1, 2.2]];
    for (const [id, x, z, ry, sc] of P) void put(id, x, z, ry, sc);
  }

  async show(id: BrawlerId, onDetail?: (tris: number) => void) {
    this.cur = id;
    for (const [k, c] of this.heroes) c.root.visible = k === id;
    let h = this.heroes.get(id);
    if (!h) {
      const g = await brawlerGeometry(id, CELL.battle); h = this.heroes.get(id);
      if (!h) { h = new Character(id, g); h.mat.u.uRim.value.set('#ff9a6a').multiplyScalar(0.5); this.heroes.set(id, h); this.scene.add(h.root); h.root.visible = this.cur === id; }
      this.enter(id);
    } else this.enter(id);
    const fine = await brawlerGeometry(id, this.fine); h.swap(fine);
    if (this.cur === id) onDetail?.(fine.index!.count / 3);
  }
  private enter(id: BrawlerId) {
    if (this.cur !== id) return;
    this.yaw = 0.3; this.act = 2.5; this.heroes.get(id)!.jump(); this.spot.color.set(BRAWLERS[id].color);
    this.fx.burst(12, 0, 0.1, 0, 2.4, () => ({ color: '#ffdcb0', a: 0.8, cell: PUFF, s0: 0.25, s1: 0.8, life: 0.6, drag: 3 }));
  }
  drag(dx: number) { this.spin = dx * 0.5; this.yaw += dx * 0.01; }
  poke() { const h = this.cur && this.heroes.get(this.cur); if (!h) return; if (Math.random() < 0.5) h.jump(); this.shoot(h); }
  private shoot(h: Character) {
    h.fire(); this.act = 3 + Math.random() * 3;
    if (!h.rig.hold.throws) { const v = new THREE.Vector3(); h.root.updateMatrixWorld(true); h.muzzle(v); this.fx.flash(v.x, v.y, v.z, Math.sin(this.yaw), Math.cos(this.yaw), 0.6); }
  }
  resize(tall: boolean) {
    this.camera.aspect = innerWidth / innerHeight; this.camera.updateProjectionMatrix();
    this.focus = tall ? [0, 0.055] : [0.02, 0.03];
  }
  frame(dt: number) {
    this.t += dt; this.yaw += this.spin * dt; this.spin *= Math.exp(-4 * dt);
    const h = this.cur && this.heroes.get(this.cur);
    if (h) {
      h.update(dt, { vx: 0, vz: 0, face: this.yaw, mood: 'idle' });
      if ((this.act -= dt) < 0) this.shoot(h);
      if (this.cur === 'fitil' && Math.random() < dt * 14) { const v = h.anchor('tail', new THREE.Vector3()); this.fx.add({ x: v.x + 0.17, y: v.y + 0.3, z: v.z, vy: 0.7, color: '#ffb52e', s0: 0.12, s1: 0, life: 0.4, add: true }); }
      if (this.cur === 'bolt' && Math.random() < dt * 5) { const v = h.anchor('tail', new THREE.Vector3()); this.fx.add({ x: v.x, y: v.y + 0.25, z: v.z, vy: 0.8, color: '#fff0e0', a: 0.7, cell: PUFF, s0: 0.12, s1: 0.5, life: 0.9 }); }
    }
    if (Math.random() < dt * 5) this.fx.add({ x: Math.random() * 12 - 6, y: Math.random() * 2.5, z: Math.random() * 5 - 4, vx: 0.5, vy: 0.1, color: '#ffdf9a', s0: 0.06, s1: 0.02, life: 3, add: true });
    this.fx.update(dt);
    const a = this.camera.aspect, d = a < 0.8 ? 8.6 : a < 1.25 ? 7 : 5.9, sway = Math.sin(this.t * 0.25) * 0.12;
    this.camera.position.set(sway, 1.25, d); this.camera.lookAt(sway * 0.3, 0.88, 0);
    this.camera.setViewOffset(innerWidth, innerHeight, this.focus[0] * innerWidth, this.focus[1] * innerHeight, innerWidth, innerHeight);
    this.r.render(this.scene, this.camera);
  }
}

/** Head-and-shoulders portraits, rendered once from the battle meshes. */
export async function portraits(r: THREE.WebGLRenderer, done: (id: BrawlerId, url: string) => void) {
  const N = 220, s = new THREE.Scene(); s.environment = skyEnv(r); s.environmentIntensity = 0.7;
  const sun = new THREE.DirectionalLight('#fff0d8', 3); sun.position.set(-3, 5, 6); const rim = new THREE.DirectionalLight('#ffffff', 2); rim.position.set(4, 3, -5); s.add(sun, rim, new THREE.HemisphereLight('#dff0ff', '#e0a070', 1));
  const cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30), rt = new THREE.WebGLRenderTarget(N, N, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace;
  for (const id of BRAWLER_IDS) {
    const c = new Character(id, await brawlerGeometry(id, CELL.battle)); c.snap(0.35); s.add(c.root);
    for (let i = 0; i < 20; i++) c.update(1 / 30, { vx: 0, vz: 0, face: 0.35, mood: 'idle' });
    const low = id === 'fitil' || id === 'doc' || id === 'harry'; cam.position.set(0, low ? 1.05 : 1.35, low ? 4.1 : 3.3); cam.lookAt(0, low ? 0.88 : 1.24, 0);
    const old = r.getClearAlpha(), bg = new THREE.Color(); r.getClearColor(bg); r.setClearColor(0, 0); r.setRenderTarget(rt); r.clear(); r.render(s, cam);
    const px = new Uint8Array(N * N * 4); r.readRenderTargetPixels(rt, 0, 0, N, N, px); r.setRenderTarget(null); r.setClearColor(bg, old);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d')!, im = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (j * N + i) * 4, b = ((N - 1 - j) * N + i) * 4, al = px[a + 3] / 255 || 1; for (let q = 0; q < 3; q++) im.data[b + q] = Math.min(255, enc(px[a + q] / 255 / al) * 255); im.data[b + 3] = px[a + 3]; }
    x.putImageData(im, 0, 0); done(id, cv.toDataURL('image/png'));
    s.remove(c.root); c.dispose();
  }
  rt.dispose();
}
const enc = (v: number) => v;
