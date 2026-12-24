import * as THREE from 'three';
import { BRAWLERS, type BrawlerId } from '../sim/brawlers.ts';
import { brawlerGeometry, propGeometry } from '../models/library.ts';
import type { PropId } from '../models/props.ts';
import { screen } from '../screen.ts';
import { block, type BlockId } from './blocks.ts';
import { Character, type Mood } from './character.ts';
import { Fx, PUFF, STAR } from './fx.ts';
import { BoxKit, signTexture, townhouse, waterTower } from './kit.ts';
import { skyEnv, toonMaterial } from './material.ts';

export interface Cast { id: BrawlerId; skin: number }
export type Scene = 'home' | 'plain' | 'end';

/**
 * Everything in 3D outside a battle: the main street behind the home screen, the plain
 * backdrop of the fighter page and the podium where the gang celebrates or sulks.
 */
export class Stage {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(28, 1, 0.1, 400);
  private readonly fx = new Fx();
  private readonly town = new THREE.Group();
  private readonly plain: THREE.Mesh;
  private readonly heroes = new Map<string, Character>();
  private cast: { c: Character; x: number; z: number; mood: Mood }[] = [];
  private kind: Scene = 'home';
  private ticket = 0;
  private yaw = 0.12; private spin = 0; private t = 0; private act = 5;
  private readonly spot: THREE.PointLight;
  private readonly bulbs: THREE.InstancedMesh;
  private readonly r: THREE.WebGLRenderer;
  /** Mesh fineness: rough first, then the detailed sculpt when it is ready. */
  cells: [number, number] = [0.044, 0.02];

  constructor(r: THREE.WebGLRenderer) {
    this.r = r;
    const s = this.scene, town = this.town;
    s.environment = skyEnv(r, '#5a62c8', '#ffcf9a', '#6a3a78'); s.environmentIntensity = 0.62; s.fog = new THREE.Fog('#7a3f8f', 24, 95);
    const key = new THREE.DirectionalLight('#fff0dc', 2.7); key.position.set(-4, 6.5, 8); key.castShadow = true; key.shadow.mapSize.set(1024, 1024); key.shadow.bias = -0.0005; key.shadow.normalBias = 0.02; Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -3, near: 1, far: 26 });
    const back = new THREE.DirectionalLight('#ff9a5a', 2.6); back.position.set(3, 5, -8);
    this.spot = new THREE.PointLight('#ffffff', 5, 8, 1.6); this.spot.position.set(-1.6, 1.4, -1.6);
    s.add(key, back, this.spot, new THREE.HemisphereLight('#b8b4ff', '#c9708e', 1.0), this.fx.group, town);

    const quad = (fragment: string) => new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, fog: false, uniforms: { t: { value: 0 }, a: { value: 2 } }, vertexShader: 'varying vec2 p; void main(){ p = uv; gl_Position = vec4(position.xy, 0.9999, 1.0); }', fragmentShader: `varying vec2 p; uniform float t, a; ${fragment}` }));
    const sky = quad(`float h(vec2 q){ return fract(sin(dot(q, vec2(127.1,311.7))) * 43758.5); } float n(vec2 q){ vec2 i=floor(q), f=fract(q); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ float y = p.y; vec3 c = mix(vec3(1.0,0.60,0.36), vec3(0.86,0.30,0.50), smoothstep(0.42,0.62,y)); c = mix(c, vec3(0.36,0.20,0.62), smoothstep(0.55,0.84,y)); c = mix(c, vec3(0.13,0.12,0.40), smoothstep(0.78,1.05,y));
        vec2 m = vec2((p.x - 0.80) * a, y - 0.83); float d = length(m); c = mix(c, vec3(1.0,0.95,0.80), smoothstep(0.082,0.079,d)); c = mix(c, vec3(0.95,0.85,0.70), smoothstep(0.02,0.016,length(m - vec2(0.025,0.02))) * 0.6 + smoothstep(0.014,0.011,length(m + vec2(0.03,0.01))) * 0.6); c += vec3(0.9,0.6,0.5) * exp(-d * 9.0) * 0.35;
        vec2 g = vec2(p.x * a, y) * 46.0; float s = h(floor(g)); float st = step(0.965, s) * smoothstep(0.18, 0.02, length(fract(g) - 0.5)) * smoothstep(0.62,0.85,y) * (0.6 + 0.4 * sin(t * 2.0 + s * 900.0)); c += st;
        float k = n(vec2(p.x * a * 3.0 + t * 0.012, y * 13.0)) * 0.65 + n(vec2(p.x * a * 8.0 + t * 0.02, y * 28.0)) * 0.35; c = mix(c, vec3(1.0,0.62,0.55), smoothstep(0.56,0.74,k) * smoothstep(0.5,0.62,y) * smoothstep(0.9,0.68,y) * 0.55);
        gl_FragColor = vec4(c, 1.0);\n#include <colorspace_fragment>\n}`);
    this.plain = quad(`void main(){ vec2 q = vec2((p.x - 0.5) * a, p.y - 0.46); float d = length(q), an = atan(q.y, q.x); vec3 c = mix(vec3(0.16,0.86,0.80), vec3(0.03,0.42,0.56), smoothstep(0.0,0.55,d)); c = mix(c, vec3(0.03,0.20,0.36), smoothstep(0.45,1.15,d)); c += 0.05 * smoothstep(0.0,0.08,sin(an * 14.0 + t * 0.15)) * smoothstep(0.1,0.5,d); gl_FragColor = vec4(c * c, 1.0);\n#include <colorspace_fragment>\n}`);
    for (const q of [sky, this.plain]) { q.frustumCulled = false; q.renderOrder = -10; q.onBeforeRender = () => { const u = (q.material as THREE.ShaderMaterial).uniforms; u.t.value = this.t; u.a.value = screen.w / screen.h; }; }
    town.add(sky, saloonSign()); s.add(this.plain);

    const floor = new THREE.Mesh(new THREE.PlaneGeometry(300, 300).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: road(), roughness: 1, envMapIntensity: 0.35 })); floor.receiveShadow = true; town.add(floor);
    const shade = new THREE.Mesh(new THREE.PlaneGeometry(12, 12).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ opacity: 0.32, color: '#04203a' })); shade.receiveShadow = true; shade.position.y = 0.002; s.add(shade);

    const mat = toonMaterial(); mat.u.uRim.value.set('#ff9a7a').multiplyScalar(0.25);
    const k = new BoxKit(); saloon(k);
    for (const [x, z, ry, w, h, c, tr] of [[-9.6, -6.5, 0.55, 5.0, 4.0, '#4f7fa8', '#f0dcb4'], [9.6, -6.5, -0.55, 5.0, 4.2, '#8a5a9a', '#f0dcb4'], [-14.6, -13, 0.35, 5, 4.6, '#a8605a', '#e8c890'], [14.4, -13, -0.35, 5, 4.4, '#5a8a80', '#e8c890']] as [number, number, number, number, number, string, string][]) { k.base = new THREE.Matrix4().makeRotationY(ry).setPosition(x, 0, z); townhouse(k, w, h, c, tr, 1.1); }
    k.base = new THREE.Matrix4().setPosition(6.9, 0, -15); waterTower(k);
    // Rows of poles carrying the lights.
    k.base = new THREE.Matrix4(); for (const x of [-4.4, 4.4]) { k.block(x, 1.7, -1.4, 0.16, 3.4, 0.16, '#5a3044', '#8a5060', 0.04); k.block(x, 3.4, -1.4, 0.34, 0.12, 0.34, '#e8a82a', '#ffe58a', 0.04); }
    // Gold crates and barrels in the foreground corners.
    const m = new THREE.Mesh(k.build(), mat); m.castShadow = m.receiveShadow = true; town.add(m);
    const prop = (id: BlockId, x: number, z: number, ry: number, sc: number, y = 0) => { const o = new THREE.Mesh(block(id, 'sunset'), mat); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(sc); o.castShadow = o.receiveShadow = true; town.add(o); };
    prop('crate', -3.35, -1.9, 0.3, 0.9); prop('crate', -4.3, -2.3, -0.2, 0.95); prop('crate', -3.85, -2.1, 0.7, 0.75, 0.9); prop('barrel', 3.4, -1.8, 0.4, 0.95); prop('barrel', 4.35, -2.3, 1.4, 0.95); prop('cactus', -6.1, -3.0, 0.2, 1.35); prop('cactus', 6.4, -3.2, 0.5, 1.5); prop('crate', 5.4, -3.1, 0.2, 1.0);
    const put = async (id: PropId, x: number, y: number, z: number, ry: number, sc: number) => { const o = new THREE.Mesh(await propGeometry(id), mat); o.position.set(x, y, z); o.rotation.y = ry; o.scale.setScalar(sc); town.add(o); };
    for (const [x, y, z, sc] of [[-3.35, 0.95, -1.75, 0.55], [-3.05, 0.1, -1.1, 0.7], [-4.2, 0.98, -2.0, 0.5], [3.0, 0.1, -1.0, 0.6]]) void put('nugget', x, y, z, x * 3, sc);
    const mesaM = new THREE.MeshBasicMaterial({ color: '#6a2f78' }), mesaF = new THREE.MeshBasicMaterial({ color: '#9a4488' });
    for (const [x, w, h, z] of [[-38, 13, 11, -70], [-22, 8, 7, -74], [30, 15, 13, -72], [48, 10, 9, -76], [-60, 18, 10, -80], [66, 18, 11, -80]]) for (const [mm, dz, q] of [[mesaF, 4, 1.25], [mesaM, 0, 1]] as const) { const o = new THREE.Mesh(new THREE.CylinderGeometry(w * 0.42 * q, w * 0.62 * q, h * 1.6 / q, 9), mm); o.position.set(x, h * 0.55, z - dz); (mm as THREE.MeshBasicMaterial).fog = false; town.add(o); }

    // Two garlands of warm bulbs from the poles to the saloon.
    const pts: THREE.Vector3[] = []; for (const [a, b, sag] of [[[-4.4, 3.35, -1.4], [4.4, 3.35, -1.4], 0.55], [[-4.4, 3.35, -1.4], [-3.2, 4.0, -6.2], 0.4], [[4.4, 3.35, -1.4], [3.2, 4.0, -6.2], 0.4]] as [number[], number[], number][]) for (let i = 0; i <= 14; i++) { const q = i / 14; pts.push(new THREE.Vector3(a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q - Math.sin(q * Math.PI) * sag, a[2] + (b[2] - a[2]) * q)); }
    this.bulbs = new THREE.InstancedMesh(new THREE.SphereGeometry(0.075, 10, 8), new THREE.MeshBasicMaterial({ fog: false }), pts.length); const cols = ['#ffd24a', '#ff7a4a', '#5ee0c8', '#ff9ad0'];
    pts.forEach((p, i) => { this.bulbs.setMatrixAt(i, new THREE.Matrix4().setPosition(p)); this.bulbs.setColorAt(i, new THREE.Color(cols[i % 4])); }); town.add(this.bulbs);
    for (let q = 0; q < 3; q++) town.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts.slice(q * 15, q * 15 + 15).map((p) => p.clone().setY(p.y + 0.08))), new THREE.LineBasicMaterial({ color: '#3a1a34' })));
  }

  private async hero(c: Cast): Promise<Character> {
    const key = c.id + c.skin; let h = this.heroes.get(key);
    if (!h) { const g = await brawlerGeometry(c.id, this.cells[0]); h = this.heroes.get(key); if (!h) { h = new Character(c.id, g, c.skin); h.mat.u.uRim.value.set('#ffb08a').multiplyScalar(0.45); h.root.visible = false; this.heroes.set(key, h); this.scene.add(h.root); } }
    void brawlerGeometry(c.id, this.cells[1]).then((g) => h!.swap(g)); return h;
  }
  /** Put fighters on stage. A single fighter greets the player with their victory dance. */
  async show(cast: Cast[], kind: Scene, mood: Mood = 'idle') {
    const mine = ++this.ticket; this.kind = kind; this.town.visible = kind !== 'plain'; this.plain.visible = kind === 'plain';
    const list = await Promise.all(cast.map((c) => this.hero(c))); if (mine !== this.ticket) return;
    for (const h of this.heroes.values()) h.root.visible = false;
    const seat = [[0, 0.25], [-1.72, -0.35], [1.72, -0.35]];
    this.cast = list.map((c, i) => ({ c, x: seat[i][0], z: seat[i][1], mood }));
    this.yaw = 0.12; this.spin = 0; this.act = 5; this.spot.color.set(BRAWLERS[cast[0].id].color);
    for (const a of this.cast) { a.c.root.visible = true; a.c.root.position.set(a.x, 0, a.z); if (mood === 'idle') a.c.celebrate(); }
    this.fx.burst(10, 0, 0.1, 0.2, 2.4, () => ({ color: '#ffdcc0', a: 0.7, cell: PUFF, s0: 0.25, s1: 0.8, life: 0.6, drag: 3 }));
  }
  /** Where a fighter's name goes, in app pixels. */
  head(i: number): [number, number] { const a = this.cast[i]; if (!a) return [0, 0]; const v = new THREE.Vector3(a.x, { marta: 2.25, barney: 2.35, fitil: 2.05, harry: 1.95, doc: 2.2, tuz: 2.2, sova: 2.15, bolt: 2.25 }[a.c.id], a.z).project(this.camera); return [(v.x * 0.5 + 0.5) * screen.w, (0.5 - v.y * 0.5) * screen.h]; }
  /** Moves the fighter up when cards cover the bottom of the screen. */
  lift = 0;
  greet() { this.cast[0]?.c.celebrate(); this.act = 6; }
  drag(dx: number) { this.spin = dx * 0.5; this.yaw += dx * 0.01; }
  poke() { const h = this.cast[0]?.c; if (!h) return; if (Math.random() < 0.6) h.celebrate(); else this.shoot(h); this.act = 5; }
  private shoot(h: Character) { h.fire(); if (!h.rig.hold.throws) { const v = new THREE.Vector3(); h.root.updateMatrixWorld(true); h.muzzle(v); this.fx.flash(v.x, v.y, v.z, Math.sin(this.yaw), Math.cos(this.yaw), 0.5); } }
  resize() { this.camera.aspect = screen.w / screen.h; this.camera.updateProjectionMatrix(); }

  frame(dt: number) {
    this.t += dt; this.yaw += this.spin * dt; this.spin *= Math.exp(-4 * dt);
    const col = new THREE.Color(), v = new THREE.Vector3();
    this.cast.forEach((a, i) => {
      const h = a.c; h.update(dt, { vx: 0, vz: 0, face: i ? (a.x < 0 ? 0.22 : -0.22) : this.yaw, mood: a.mood });
      if (h.id === 'fitil' && Math.random() < dt * 14) { h.anchor('tail', v); this.fx.add({ x: v.x + 0.17, y: v.y + 0.3, z: v.z, vy: 0.7, color: '#ffb52e', s0: 0.12, s1: 0, life: 0.4, add: true }); }
      if (h.id === 'bolt' && Math.random() < dt * 5) { h.anchor('tail', v); this.fx.add({ x: v.x, y: v.y + 0.25, z: v.z, vy: 0.8, color: '#fff0e0', a: 0.7, cell: PUFF, s0: 0.12, s1: 0.5, life: 0.9 }); }
      if (a.mood === 'win' && Math.random() < dt * 9) this.fx.add({ x: a.x + (Math.random() - 0.5) * 2.4, y: 3.6, z: a.z + Math.random() - 0.4, vx: Math.random() - 0.5, vy: -0.6, grav: 0.9, color: ['#ffd24a', '#ff6a5a', '#5ee0c8', '#c08aff'][Math.floor(Math.random() * 4)], cell: STAR, s0: 0.2, s1: 0.12, spin: 4, life: 2.6 });
    });
    if (this.cast.length && (this.act -= dt) < 0 && this.cast[0].mood === 'idle') { this.act = 4 + Math.random() * 4; this.shoot(this.cast[0].c); }
    if (this.town.visible) {
      if (Math.random() < dt * 5) this.fx.add({ x: Math.random() * 12 - 6, y: Math.random() * 2.5, z: Math.random() * 5 - 4, vx: 0.4, vy: 0.12, color: '#ffdf9a', s0: 0.07, s1: 0.02, life: 3, add: true });
      const c4 = ['#ffd24a', '#ff7a4a', '#5ee0c8', '#ff9ad0']; for (let i = 0; i < this.bulbs.count; i++) this.bulbs.setColorAt(i, col.set(c4[i % 4]).multiplyScalar(0.8 + 0.45 * Math.sin(this.t * 2.2 + i * 1.7))); this.bulbs.instanceColor!.needsUpdate = true;
    }
    this.fx.update(dt);
    const wide = this.kind === 'end', d = this.kind === 'plain' ? 6.0 : wide ? 8.0 : 7.8, sway = Math.sin(this.t * 0.25) * 0.1, y = this.kind === 'plain' ? 0.95 - this.lift : wide ? 1.15 : 0.95;
    this.camera.position.set(sway, this.kind === 'home' ? 0.6 : 1.3 - this.lift, d); this.camera.lookAt(sway * 0.3, y + (wide ? 0.05 : 0), 0);
    this.r.render(this.scene, this.camera);
  }
}

/** Sandy main street fading from warm lamplight to violet dusk. */
function road() {
  const c = document.createElement('canvas'); c.width = c.height = 1024; const x = c.getContext('2d')!;
  x.fillStyle = '#8a4a86'; x.fillRect(0, 0, 1024, 1024);
  const g = x.createRadialGradient(512, 505, 4, 512, 505, 75); g.addColorStop(0, '#ffc98a'); g.addColorStop(0.35, '#e8946f'); g.addColorStop(1, '#8a4a8600'); x.fillStyle = g; x.fillRect(0, 0, 1024, 1024);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

function saloon(k: BoxKit) {
  k.base = new THREE.Matrix4().setPosition(0, 0, -7);
  const wall = '#c8503e', dark = '#7a2a3a', trim = '#ffe2ac', gold = { metal: 0.4, rough: 0.4, top: '#ffe58a' };
  k.block(0, 2.2, -1.5, 8.6, 4.4, 3, wall, wall, 0.06); for (let i = 0; i < 9; i++) k.box(0, 0.35 + i * 0.48, 0.02, 8.6, 0.05, 0.04, '#a83c34', { vary: 0 });
  // Stepped false front with the big sign.
  k.block(0, 4.7, -0.1, 6.6, 1.5, 0.3, wall, trim, 0.05); k.block(0, 5.6, -0.1, 4.2, 0.7, 0.3, wall, trim, 0.05); k.block(0, 5.98, -0.05, 4.6, 0.16, 0.5, trim, '#fff6dc', 0.05); k.block(0, 5.4, -0.05, 7.0, 0.14, 0.46, trim, '#fff6dc', 0.05); k.block(0, 4.1, 0.1, 9.0, 0.2, 0.6, trim, '#fff6dc', 0.06);
  // Porch.
  k.block(0, 0.12, 0.9, 8.8, 0.24, 2.0, '#8a4a5a', '#c9806a', 0.05); k.block(0, 2.72, 0.95, 9.0, 0.16, 2.1, dark, '#a8404a', 0.05, { rx: 0.12 });
  for (const x of [-4.2, -1.75, 1.75, 4.2]) { k.block(x, 1.4, 1.8, 0.2, 2.5, 0.2, trim, '#fff6dc', 0.05); k.block(x, 0.36, 1.8, 0.32, 0.3, 0.32, dark, trim, 0.05); k.block(x, 2.5, 1.8, 0.34, 0.16, 0.34, '#e8a82a', '#ffe58a', 0.04, gold); }
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) k.box(s * (2.0 + i * 0.3), 0.62, 1.8, 0.07, 0.6, 0.07, trim); for (const s of [-1, 1]) k.block(s * 3.0, 0.94, 1.8, 2.4, 0.1, 0.14, trim, '#fff6dc', 0.03);
  // Door and windows full of lamplight.
  k.box(0, 1.35, 0.04, 1.7, 2.3, 0.06, '#ffc85a', { glow: 1.0, vary: 0 }); for (const s of [-1, 1]) { k.block(s * 0.42, 1.12, 0.14, 0.74, 1.1, 0.08, '#a8583a', '#e0905a', 0.03, { ry: s * 0.25 }); for (let i = 0; i < 4; i++) k.box(s * 0.42, 0.78 + i * 0.22, 0.2, 0.56, 0.05, 0.03, '#7a3a2a', { ry: s * 0.25, vary: 0 }); k.block(s * 0.94, 1.35, 0.1, 0.16, 2.5, 0.16, trim, '#fff6dc', 0.03); } k.block(0, 2.55, 0.1, 2.04, 0.18, 0.2, trim, '#fff6dc', 0.04);
  const win = (x: number, y: number, w: number, h: number) => { k.block(x, y, 0.04, w + 0.24, h + 0.24, 0.1, trim, '#fff6dc', 0.04); k.box(x, y, 0.08, w, h, 0.06, '#ffd06a', { glow: 0.9, vary: 0 }); k.box(x, y, 0.13, 0.07, h, 0.03, trim, { vary: 0 }); k.box(x, y, 0.13, w, 0.07, 0.03, trim, { vary: 0 }); };
  for (const s of [-1, 1]) { win(s * 2.95, 1.55, 1.35, 1.25); win(s * 3.1, 3.4, 0.9, 0.85); win(s * 1.05, 3.4, 0.9, 0.85); }
  k.block(0, 4.75, 0.12, 5.0, 0.92, 0.12, '#4a1a3a', '#4a1a3a', 0.05); k.block(0, 4.75, 0.08, 5.24, 1.14, 0.1, '#e8a82a', '#ffe58a', 0.05, gold);
  for (const s of [-1, 1]) k.geo(new THREE.SphereGeometry(0.17, 14, 10), s * 1.75, 2.28, 2.0, '#ffe08a', { glow: 1.3 });
}
function saloonSign() { const m = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.86), new THREE.MeshBasicMaterial({ map: signTexture('SALOON', '#4a1a3a', '#ffd86a') })); m.position.set(0, 4.75, -6.8); return m; }

// ---------------------------------------------------------------- pictures

/** Cut-out pictures of fighters for cards, drawn on demand from the battle meshes and kept. */
export class Pictures {
  private readonly urls = new Map<string, Promise<string>>();
  private readonly scene = new THREE.Scene();
  private readonly cam = new THREE.PerspectiveCamera(24, 1, 0.1, 30);
  private readonly rt = new THREE.WebGLRenderTarget(256, 256, { samples: 4 });
  private readonly r: THREE.WebGLRenderer;
  cell = 0.044;
  constructor(r: THREE.WebGLRenderer) {
    this.r = r; const s = this.scene; s.environment = skyEnv(r); s.environmentIntensity = 0.7; this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    const sun = new THREE.DirectionalLight('#fff0d8', 3), rim = new THREE.DirectionalLight('#ffffff', 2); sun.position.set(-3, 5, 6); rim.position.set(4, 3, -5); s.add(sun, rim, new THREE.HemisphereLight('#dff0ff', '#e0a070', 1));
  }
  get(id: BrawlerId, skin: number, body = false): Promise<string> { const k = `${id}${skin}${+body}`; let p = this.urls.get(k); if (!p) this.urls.set(k, (p = this.draw(id, skin, body))); return p; }
  private async draw(id: BrawlerId, skin: number, body: boolean) {
    const N = 256, r = this.r, c = new Character(id, await brawlerGeometry(id, this.cell), skin); c.snap(0.35); this.scene.add(c.root);
    for (let i = 0; i < 20; i++) c.update(1 / 30, { vx: 0, vz: 0, face: 0.35, mood: 'idle' });
    const low = id === 'fitil' || id === 'doc' || id === 'harry';
    if (body) { const f = low ? 4.2 : 4.7; this.cam.position.set(0, 1.15, f); this.cam.lookAt(0, low ? 0.8 : 0.9, 0); } else { this.cam.position.set(0, low ? 1.05 : 1.35, low ? 4.1 : 3.3); this.cam.lookAt(0, low ? 0.88 : 1.24, 0); }
    const old = r.getClearAlpha(), bg = new THREE.Color(); r.getClearColor(bg); r.setClearColor(0, 0); r.setRenderTarget(this.rt); r.clear(); r.render(this.scene, this.cam);
    const px = new Uint8Array(N * N * 4); r.readRenderTargetPixels(this.rt, 0, 0, N, N, px); r.setRenderTarget(null); r.setClearColor(bg, old);
    const cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d')!, im = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const a = (j * N + i) * 4, b = ((N - 1 - j) * N + i) * 4, al = px[a + 3] / 255 || 1; for (let q = 0; q < 3; q++) im.data[b + q] = Math.min(255, px[a + q] / al); im.data[b + 3] = px[a + 3]; }
    x.putImageData(im, 0, 0); this.scene.remove(c.root); c.dispose(); return cv.toDataURL('image/png');
  }
}
