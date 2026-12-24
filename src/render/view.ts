import * as THREE from 'three';
import { BRAWLERS } from '../sim/brawlers.ts';
import { MAP_H, MAP_W, blocksShot } from '../sim/maps.ts';
import { AMMO, World, type Ev, type LobKind, type Shot, type Unit } from '../sim/world.ts';
import { brawlerGeometry, propGeometry } from '../models/library.ts';
import { screen } from '../screen.ts';
import { Arena } from './arena.ts';
import { safe } from './blocks.ts';
import { Character } from './character.ts';
import { Fx, GLOW, PUFF, RING, STAR } from './fx.ts';
import { skyEnv, toonMaterial } from './material.ts';

export const TEAM_COLORS = { me: '#86d98a', ally: '#74b8e6', foe: '#e97766' };
export interface AimHint { x: number; z: number; super: boolean }
interface Actor { c: Character; ring: THREE.Mesh; bubble: THREE.Mesh; seen: number; dust: number; x: number; z: number; hpShown: number }
interface Float { x: number; y: number; z: number; t: number; text: string; color: string; size: number; dx: number }

const V = new THREE.Vector3(), V2 = new THREE.Vector3();

export class BattleView {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.5, 160);
  readonly fx = new Fx();
  readonly arena: Arena;
  private readonly actors = new Map<number, Actor>();
  private readonly mat = toonMaterial();
  private readonly pools = new Map<string, { free: THREE.Object3D[]; used: Map<number, THREE.Object3D> }>();
  private readonly streaks: THREE.InstancedMesh;
  private readonly make: Record<string, () => THREE.Object3D> = {};
  private readonly floats: Float[] = [];
  private readonly aimMesh: Record<'line' | 'fan' | 'disc', THREE.Mesh>;
  private readonly look = new THREE.Vector3(MAP_W / 2, 0, MAP_H - 5);
  private readonly zoneT = new Map<number, number>();
  private rope: { from: number; to: number; t: number }[] = [];
  private dist = 17;
  private t = 0;
  private outro = 0;
  private arcs: { id: number; x: number; y: number; z: number; tx: number; ty: number; tz: number; t: number; life: number; w: number; s: number }[] = []; private arcId = 0;
  me: number;
  private readonly world: World;
  private readonly r: THREE.WebGLRenderer;
  private readonly over: CanvasRenderingContext2D;
  private readonly cell: number;

  constructor(r: THREE.WebGLRenderer, over: CanvasRenderingContext2D, world: World, me: number, hq: boolean, cell: number) {
    this.r = r; this.over = over; this.world = world; this.me = me; this.cell = cell;
    this.arena = new Arena(world.cfg.map, world.tiles, hq);
    const m = this.arena.mood;
    this.scene.background = new THREE.Color(m.sky);
    this.scene.fog = new THREE.Fog(m.sky, 26, 62);
    this.scene.environment = skyEnv(r, m.hemiA, '#ffe9c4', m.hemiB); this.scene.environmentIntensity = m.env;
    this.scene.add(this.arena.group, this.fx.group);

    // Bullets: one flat glowing quad each, head at +Z, tail fading behind.
    const sg = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, -0.5);
    this.streaks = new THREE.InstancedMesh(sg, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.NormalBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 q; varying vec3 c; void main(){ q = vec2(position.x * 2.0, -position.z); c = instanceColor; gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0); }',
      fragmentShader: `varying vec2 q; varying vec3 c; void main(){ float w = mix(1.0, 0.25, smoothstep(0.1, 1.0, q.y)); float head = smoothstep(0.0, 0.1, q.y);
        float a = smoothstep(w, w * 0.45, abs(q.x)) * (1.0 - smoothstep(0.25, 1.0, q.y)) * head; float core = smoothstep(w * 0.5, w * 0.2, abs(q.x)) * (1.0 - smoothstep(0.1, 0.55, q.y));
        gl_FragColor = vec4(mix(c, vec3(1.0, 1.0, 0.92), core), a);
        #include <colorspace_fragment>
      }`,
    }), 400);
    this.streaks.setColorAt(0, new THREE.Color()); this.streaks.frustumCulled = false; this.streaks.renderOrder = 7; this.scene.add(this.streaks);

    const aimMat = () => new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide });
    this.aimMesh = {
      line: new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(0, 0, 0.5), aimMat()),
      fan: new THREE.Mesh(new THREE.BufferGeometry(), aimMat()),
      disc: new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), aimMat()),
    };
    for (const a of Object.values(this.aimMesh)) { a.visible = false; a.renderOrder = 3; a.position.y = 0.05; this.scene.add(a); }
  }

  async load(progress: (k: number) => void) {
    const props = ['nugget', 'dynamite', 'keg', 'flask', 'elixir', 'gear', 'coin', 'card', 'turret'] as const;
    let done = 0; const total = this.world.units.length + props.length + 1, tick = <T,>(v: T) => { progress(++done / total); return v; };
    const jobs = props.map(async (p) => { const g = tick(await propGeometry(p)); this.make[p] = () => { const m = new THREE.Mesh(g, this.mat); m.castShadow = true; return m; }; });
    const bubble = new THREE.SphereGeometry(1, 32, 20), ring = new THREE.RingGeometry(0.4, 0.5, 48).rotateX(-Math.PI / 2);
    const actors = this.world.units.map(async (u, i) => {
      const c = new Character(u.brawler, await brawlerGeometry(u.brawler, this.cell, this.world.cfg.seats[i].skin ?? 0), this.world.cfg.seats[i].skin ?? 0); tick(0); c.fade(1);
      const color = u.id === this.me ? TEAM_COLORS.me : u.team === this.myTeam ? TEAM_COLORS.ally : TEAM_COLORS.foe;
      c.mat.u.uRim.value.set(color).multiplyScalar(0.75); c.snap(u.face); c.root.scale.multiplyScalar(1.14);
      const heavy = ['barney', 'harry', 'dillo', 'tonk'].includes(u.brawler);
      c.onStep = (side, hard) => { const x = c.root.position.x - Math.cos(u.face) * side * 0.18, z = c.root.position.z + Math.sin(u.face) * side * 0.18; this.fx.dust(x, z, heavy ? 1.7 : 0.75 + hard * 2.5); if (heavy && u.id === this.me && u.brawler !== 'dillo') this.fx.shake = Math.max(this.fx.shake, 0.13); };
      const rg = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.85, depthWrite: false })); rg.position.y = 0.035; rg.renderOrder = 2;
      const bb = new THREE.Mesh(bubble, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { c: { value: new THREE.Color(color) }, a: { value: 1 } }, vertexShader: 'varying float f; void main(){ vec4 v = modelViewMatrix * vec4(position,1.0); f = 1.0 - abs(dot(normalize(normalMatrix * normal), normalize(-v.xyz))); gl_Position = projectionMatrix * v; }', fragmentShader: 'varying float f; uniform vec3 c; uniform float a; void main(){ gl_FragColor = vec4(mix(c, vec3(1.0), f * 0.5), (0.1 + pow(f, 2.5) * 0.8) * a);\n#include <colorspace_fragment>\n}' }));
      this.scene.add(c.root, rg, bb);
      this.actors.set(u.id, { c, ring: rg, bubble: bb, seen: 1, dust: 0, x: u.x, z: u.z, hpShown: u.hp });
    });
    for (const [n, ours] of [['safe0', this.myTeam === 0], ['safe1', this.myTeam === 1]] as const) this.make[n] = () => { const m = new THREE.Mesh(safe(ours), this.mat); m.castShadow = m.receiveShadow = true; return m; };
    this.make.arc = () => { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1, 14, 1).rotateX(-Math.PI / 2).translate(0, 0, 0), new THREE.MeshBasicMaterial({ color: '#d8fbff', transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })); m.renderOrder = 8; return m; };
    this.make.note = () => {
      const g = new THREE.Group(), mt = new THREE.MeshStandardMaterial({ color: '#7a5ab8', roughness: 0.3, emissive: '#5a3a98', emissiveIntensity: 0.5 }), add = (geo: THREE.BufferGeometry, x: number, y: number, rz = 0) => { const m = new THREE.Mesh(geo, mt); m.position.set(x, y, 0); m.rotation.z = rz; m.castShadow = true; g.add(m); };
      const head = new THREE.SphereGeometry(0.13, 18, 12).scale(1.25, 0.9, 0.7), stem = new THREE.CapsuleGeometry(0.026, 0.42, 4, 10); add(head, -0.17, -0.18, 0.3); add(head, 0.2, -0.1, 0.3); add(stem, -0.04, 0.06); add(stem, 0.33, 0.14); add(new THREE.CapsuleGeometry(0.05, 0.36, 4, 10), 0.145, 0.32, Math.PI / 2 + 0.21); return g;
    };
    this.make.lasso = () => { const m = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.035, 10, 32).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#e8c07a', roughness: 0.8 })); m.castShadow = true; return m; };
    this.make.rope = () => new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshStandardMaterial({ color: '#d9ac62', roughness: 0.8 }));
    this.make.eagle = () => {
      const g = new THREE.Group(), mt = new THREE.MeshBasicMaterial({ color: '#c9a2ff', transparent: true, opacity: 0.75, depthWrite: false, side: THREE.DoubleSide });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.3, 20, 14).scale(0.8, 0.7, 1.7), mt), head = new THREE.Mesh(new THREE.SphereGeometry(0.24, 20, 14).translate(0, 0.06, 0.55), mt); g.add(body, head);
      for (const s of [-1, 1]) {
        const sh = new THREE.Shape(); sh.moveTo(0, 0.35); sh.quadraticCurveTo(0.7, 0.75, 1.35, 0.15); for (let i = 0; i < 5; i++) { const x = 1.35 - i * 0.24; sh.lineTo(x - 0.05, -0.35 - Math.sin(i) * 0.1); sh.lineTo(x - 0.17, -0.12); } sh.lineTo(0, -0.35);
        const w = new THREE.Mesh(new THREE.ShapeGeometry(sh, 10).rotateX(Math.PI / 2), mt); w.scale.x = s; w.name = 'w' + s; g.add(w);
        const e = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), new THREE.MeshBasicMaterial({ color: '#ffe98a' })); e.position.set(s * 0.1, 0.17, 0.72); g.add(e);
      }
      return g;
    };
    this.make.zone = () => { const m = new THREE.Mesh(new THREE.CircleGeometry(1, 56).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { t: { value: 0 }, c: { value: new THREE.Color('#5fe08a') } }, vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }', fragmentShader: 'varying vec2 p; uniform float t; uniform vec3 c; void main(){ float r = length(p); float w = 0.5 + 0.5 * sin(r * 14.0 - t * 4.0 + sin(atan(p.y, p.x) * 5.0 + t)); float a = 0.28 + 0.16 * w + 0.6 * smoothstep(0.9, 0.97, r); gl_FragColor = vec4(mix(c, vec3(1.0), w * 0.25), a * smoothstep(1.0, 0.98, r));\n#include <colorspace_fragment>\n}' })); m.renderOrder = 3; return m; };
    this.make.mark = () => { const g = new THREE.Group(); const a = new THREE.Mesh(new THREE.RingGeometry(0.93, 1, 56).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.9, depthWrite: false })), b = new THREE.Mesh(new THREE.CircleGeometry(1, 48).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.25, depthWrite: false })); a.renderOrder = b.renderOrder = 3; g.add(a, b); return g; };
    await Promise.all([...jobs, ...actors, this.arena.load().then(tick)]);
    const u = this.hero; this.look.set(u.x, 0, u.z - 1);
    this.resize();
    this.r.compile(this.scene, this.camera);
  }

  get hero(): Unit { return this.world.unit(this.me)!; }
  private get myTeam() { return this.world.unit(this.me)?.team ?? 0; }

  resize() {
    const w = screen.w, h = screen.h; this.camera.aspect = w / h;
    const half = Math.tan((this.camera.fov * Math.PI) / 360);
    this.dist = Math.max(15.8, 14 / (2 * half * this.camera.aspect));
    const f = this.scene.fog as THREE.Fog; f.near = this.dist + 11; f.far = this.dist + 47;
    this.camera.updateProjectionMatrix();
  }

  /** Cursor (in pixels) to an aim offset from the hero. */
  groundAim(px: number, py: number): [number, number] {
    V.set((px / screen.w) * 2 - 1, 1 - (py / screen.h) * 2, 0.5).unproject(this.camera).sub(this.camera.position);
    const k = (0.45 - this.camera.position.y) / V.y, u = this.hero;
    return [this.camera.position.x + V.x * k - u.x, this.camera.position.z + V.z * k - u.z];
  }

  // ---------------------------------------------------------------- events

  onEvents(evs: Ev[]) {
    const fx = this.fx, w = this.world;
    for (const e of evs) {
      switch (e.t) {
        case 'shot': {
          const a = this.actors.get(e.unit), big = e.kind === 'pellet' ? 1.5 : e.kind === 'rifle' ? 1.6 : 1;
          if (e.kind === 'turret') { fx.flash(e.x, 0.62, e.z, e.dx, e.dz, 0.6); break; }
          if (!a) break;
          a.c.snap(Math.atan2(e.dx, e.dz)); a.c.fire();
          if (e.kind === 'note') { fx.add({ x: e.x + e.dx * 0.8, y: 0.8, z: e.z + e.dz * 0.8, color: '#c8a8f0', s0: 0.4, s1: 1.5, life: 0.3, cell: RING, add: true }); break; }
          if (e.kind === 'zap') { fx.flash(e.x + e.dx * 0.7, 0.78, e.z + e.dz * 0.7, e.dx, e.dz, 0.9, '#8ae8f0'); break; }
          if (a.c.rig.hold.throws) break;
          V.set(e.x + e.dx * 0.5, 0.75, e.z + e.dz * 0.5);
          if (e.kind === 'bullet' || e.kind === 'pellet' || e.kind === 'rifle') fx.flash(V.x, V.y, V.z, e.dx, e.dz, big);
          else if (e.kind === 'gear') for (let i = 0; i < 4; i++) fx.add({ x: V.x, y: V.y, z: V.z, vx: e.dx * 2 + Math.random() - 0.5, vz: e.dz * 2 + Math.random() - 0.5, vy: 1, color: '#ffffff', a: 0.7, cell: PUFF, s0: 0.2, s1: 0.6, life: 0.4, drag: 3 });
          if (e.unit === this.me && (e.kind === 'pellet' || e.kind === 'rifle')) fx.shake = Math.max(fx.shake, 0.25);
          break;
        }
        case 'hit': {
          const a = this.actors.get(e.target);
          if (a) { a.c.mat.u.uFlash.value = 0.75; fx.burst(4, e.x, 0.85, e.z, 3, () => ({ color: '#ffffff', s0: 0.2, s1: 0, life: 0.2, add: true, cell: STAR })); }
          const mine = e.by === this.me, me = e.target === this.me;
          if (mine) this.float(e.x, e.z, String(e.dmg), '#ffffff', e.dmg > 900 ? 1.2 : 0.95, e.target);
          if (me && e.dmg > 500) fx.shake = Math.max(fx.shake, 0.35);
          break;
        }
        case 'heal':
          if (e.target === this.me || e.amount > 200) { if (e.target === this.me) this.float(e.x, e.z, '+' + e.amount, '#7dff8a', 0.85, -e.target); for (let i = 0; i < 4; i++) fx.add({ x: e.x + Math.random() * 0.8 - 0.4, y: 0.4, z: e.z + Math.random() * 0.6 - 0.3, vy: 1.8, color: '#8dffa0', s0: 0.24, s1: 0.05, life: 0.6, add: true, cell: STAR }); }
          break;
        case 'spark': if (e.kind !== 'eagle') fx.spark(e.x, e.z, e.kind === 'gear' ? '#fff0b0' : '#ffd98a'); break;
        case 'boom':
          if (e.kind === 'quake' || e.kind === 'slam') {
            const R0 = e.radius, near = Math.max(0, 1 - Math.hypot(this.hero.x - e.x, this.hero.z - e.z) / 12); fx.shake = Math.max(fx.shake, (e.kind === 'slam' ? 0.5 : 0.3) * near);
            fx.add({ x: e.x, y: 0.05, z: e.z, color: '#f6dcae', s0: 0.6, s1: R0 * 2.2, life: 0.35, flat: true, cell: RING, add: true }); fx.add({ x: e.x, y: 0.024, z: e.z, color: '#6a4a38', a: 0.3, s0: R0 * 1.7, s1: R0 * 1.7, life: 1.6, flat: true });
            for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283, q = R0 * 2.6; fx.add({ x: e.x + Math.cos(a) * 0.5, y: 0.15, z: e.z + Math.sin(a) * 0.5, vx: Math.cos(a) * q, vz: Math.sin(a) * q, vy: 0.8, drag: 4.5, color: '#ead0a4', a: 0.75, cell: PUFF, s0: 0.25, s1: 0.8, life: 0.45 + Math.random() * 0.2, spin: 1 }); }
            fx.debris(5, e.x, e.z, ['#c9a47a', '#a67e5a', '#e6cba0'], 0.13, 2.6);
            if (e.kind === 'quake') { const u = w.units.find((o) => o.brawler === 'dillo' && Math.hypot(o.x - e.x, o.z - e.z) < 0.6); if (u) this.actors.get(u.id)?.c.fire(); }
          }
          else if (e.kind === 'storm') { fx.add({ x: e.x, y: 0.05, z: e.z, color: '#9ad8f0', s0: 0.5, s1: e.radius * 2.2, life: 0.45, flat: true, cell: RING, add: true }); fx.burst(10, e.x, 1.6, e.z, 2.4, () => ({ color: '#8a94b8', a: 0.8, cell: PUFF, s0: 0.5, s1: 1.4, life: 0.8, drag: 3 })); }
          else if (e.kind === 'strike') { this.arcs.push({ id: --this.arcId, x: e.x + 0.4, y: 7, z: e.z - 1.5, tx: e.x, ty: 0.1, tz: e.z, t: 0.22, life: 0.22, w: 0.75, s: Math.random() * 99 }); fx.add({ x: e.x, y: 0.4, z: e.z, color: '#bdf4ff', s0: 2.2, s1: 0.6, life: 0.18, add: true }); fx.spark(e.x, e.z, '#d8fbff', 7); }
          else if (e.kind === 'elixir') fx.explosion(e.x, e.z, 1.6, 'magic');
          else if (e.kind === 'bottle') { fx.explosion(e.x, e.z, e.radius * 0.85, 'pink'); fx.debris(6, e.x, e.z, ['#ff9acb', '#ffe3f0'], 0.1, 3); }
          else { fx.explosion(e.x, e.z, e.radius); const u = this.hero; fx.shake = Math.max(fx.shake, (e.kind === 'keg' ? 1 : e.kind === 'barrel' ? 0.75 : 0.4) * Math.max(0, 1 - Math.hypot(u.x - e.x, u.z - e.z) / 14)); }
          break;
        case 'break':
          this.arena.setTile(e.x, e.z, '.');
          fx.debris(e.tile === 'b' ? 5 : 9, e.x, e.z, e.tile === '#' ? ['#d17a4c', '#a85a3a', '#f0a868'] : e.tile === 'K' || e.tile === 'b' ? ['#4aa35c', '#8fd06a'] : e.tile === 'T' ? ['#d8432f', '#5a6070'] : ['#c98a4b', '#9a5f2c', '#e0a868']);
          for (let i = 0; i < 4; i++) fx.dust(e.x + Math.random() - 0.5, e.z + Math.random() - 0.5, 2);
          break;
        case 'regrow': this.arena.setTile(e.x, e.z, 'T'); for (let i = 0; i < 6; i++) fx.dust(e.x + Math.random() - 0.5, e.z + Math.random() - 0.5, 1.8); break;
        case 'death': {
          const a = this.actors.get(e.unit), color = BRAWLERS[w.unit(e.unit)!.brawler].color;
          if (a) a.c.root.visible = false;
          fx.burst(14, e.x, 0.7, e.z, 3.2, (i) => ({ color: i % 3 ? '#fff4e0' : color, cell: PUFF, s0: 0.55, s1: 0.1, life: 0.35 + Math.random() * 0.35, drag: 3, spin: 2 }));
          fx.add({ x: e.x, y: 0.05, z: e.z, color, s0: 0.5, s1: 3.2, life: 0.4, flat: true, cell: RING, add: true });
          fx.debris(7, e.x, e.z, [color, '#fff4e0', '#5a4640'], 0.16, 3.5);
          if (e.unit === this.me) fx.shake = 0.8;
          break;
        }
        case 'spawn': {
          const u = w.unit(e.unit)!, a = this.actors.get(e.unit);
          if (a) { a.c.root.visible = true; a.c.snap(u.face); a.c.jump(); a.x = u.x; a.z = u.z; a.hpShown = u.hp; }
          fx.add({ x: e.x, y: 0.05, z: e.z, color: '#ffe9a8', s0: 2.8, s1: 0.4, life: 0.5, flat: true, cell: RING, add: true });
          if (e.unit === this.me) this.look.set(u.x, 0, u.z);
          break;
        }
        case 'mine': fx.burst(12, w.mine.x, 0.3, w.mine.z, 3, () => ({ color: '#ffd23c', s0: 0.28, s1: 0, life: 0.6, grav: 9, add: true, cell: STAR, vy: 4 + Math.random() * 3 })); for (let i = 0; i < 5; i++) fx.dust(w.mine.x + Math.random() - 0.5, w.mine.z + Math.random() - 0.5, 2); break;
        case 'pickup': fx.burst(8, e.x, 0.6, e.z, 2, () => ({ color: '#ffe066', s0: 0.22, s1: 0, life: 0.45, add: true, cell: STAR, vy: 3, grav: 4 })); break;
        case 'super': { const a = this.actors.get(e.unit), u = w.unit(e.unit)!; a?.c.special(); fx.add({ x: u.x, y: 0.05, z: u.z, color: '#ffd84a', s0: 0.6, s1: 3.6, life: 0.45, flat: true, cell: RING, add: true }); fx.add({ x: u.x, y: 1, z: u.z, color: '#ffd84a', s0: 3, s1: 0.5, life: 0.25, add: true }); break; }
        case 'charged': if (e.unit === this.me) { const u = this.hero; fx.burst(12, u.x, 1, u.z, 2.4, () => ({ color: '#ffe066', s0: 0.26, s1: 0, life: 0.6, add: true, cell: STAR })); } break;
        case 'smoke': fx.burst(26, e.x, 0.5, e.z, 3.4, (i) => ({ color: i % 4 ? '#6a5a78' : '#c2355f', a: 0.92, cell: PUFF, s0: 0.5, s1: 1.4, life: 0.7 + Math.random() * 0.6, drag: 3.2, spin: 1 })); break;
        case 'deflect': fx.spark(e.x, e.z, '#ffe58a', 8); break;
        case 'turret': if (e.gone) fx.explosion(e.x, e.z, 0.9); else for (let i = 0; i < 8; i++) fx.dust(e.x + Math.random() - 0.5, e.z + Math.random() - 0.5, 2); break;
        case 'arc': this.arcs.push({ id: --this.arcId, x: e.x, y: 0.8, z: e.z, tx: e.tx, ty: 0.8, tz: e.tz, t: 0.24, life: 0.24, w: 0.42, s: Math.random() * 99 }); fx.spark(e.tx, e.tz, '#bdf4ff', 5); break;
        case 'leap': { const u = w.unit(e.unit)!; for (let i = 0; i < 8; i++) fx.dust(u.x + Math.random() - 0.5, u.z + Math.random() - 0.5, 2); break; }
        case 'lassoed': this.rope.push({ from: e.by, to: e.unit, t: 0.8 }); break;
        case 'end': this.outro = 0.001; break;
      }
    }
  }
  private float(x: number, z: number, text: string, color: string, size: number, key: number) {
    // Rapid hits on the same target stack up into one growing number.
    const f = this.floats.find((o) => o.t < 0.28 && o.color === color && Math.hypot(o.x - x, o.z - z) < 0.9 && /^\d+$/.test(o.text));
    if (f && /^\d+$/.test(text)) { f.text = String(+f.text + +text); f.t = 0; f.size = Math.min(1.6, f.size + 0.06); return; }
    void key; this.floats.push({ x, y: 1.9, z, t: 0, text, color, size, dx: (Math.random() - 0.5) * 0.5 });
  }

  // ---------------------------------------------------------------- frame

  private sync<T extends { id: number }>(kind: string, list: T[], f: (o: THREE.Object3D, e: T) => void) {
    let p = this.pools.get(kind); if (!p) this.pools.set(kind, (p = { free: [], used: new Map() }));
    const live = new Set<number>();
    for (const e of list) {
      live.add(e.id);
      let o = p.used.get(e.id);
      if (!o) { if (!this.make[kind]) continue; o = p.free.pop() ?? this.make[kind](); o.visible = true; p.used.set(e.id, o); if (!o.parent) this.scene.add(o); }
      f(o, e);
    }
    for (const [id, o] of p.used) if (!live.has(id)) { o.visible = false; p.used.delete(id); p.free.push(o); }
  }

  frame(dt: number, ahead: number, aim: AimHint | null) {
    this.t += dt;
    const w = this.world, me = this.hero, fx = this.fx, t = this.t;
    for (const u of w.units) {
      const a = this.actors.get(u.id)!;
      const tx = u.x + u.vx * ahead, tz = u.z + u.vz * ahead, far = Math.hypot(tx - a.x, tz - a.z) > 1.5, k = far ? 1 : 1 - Math.exp(-40 * dt);
      a.x += (tx - a.x) * k; a.z += (tz - a.z) * k;
      const vis = u.alive && w.visibleTo(u, me.team), fade = !vis ? 0 : u.bush || u.smoke > 0 ? 0.5 : 1;
      a.seen += (fade - a.seen) * Math.min(1, dt * 14);
      const show = u.alive && a.seen > 0.06;
      a.c.root.visible = a.ring.visible = show; a.c.fade(a.seen > 0.985 ? 1 : a.seen); a.c.mesh.castShadow = a.seen > 0.6;
      a.bubble.visible = show && (u.shield > 0 || u.fortress > 0);
      if (!show) continue;
      a.c.root.position.set(a.x, 0, a.z);
      const won = this.outro > 0 && w.over ? (w.over.winner === u.team ? 'win' : w.over.winner === -1 ? 'idle' : 'lose') : 'fight';
      a.c.update(dt, { vx: this.outro ? 0 : u.vx, vz: this.outro ? 0 : u.vz, face: this.outro && u.id === this.me ? 0 : u.face, mood: won, stun: u.stun > 0, dash: !!u.dash, closed: u.fortress > 0, ball: u.roll > 0, air: u.leap ? Math.min(0.999, Math.max(0.001, (u.leap.t + ahead) / u.leap.time)) : 0 });
      a.ring.position.x = a.x; a.ring.position.z = a.z;
      const full = u.charge >= 1; a.ring.scale.setScalar(full ? 1.12 + Math.sin(t * 6) * 0.06 : 1);
      (a.ring.material as THREE.MeshBasicMaterial).opacity = 0.85 * a.seen;
      if (a.bubble.visible) { a.bubble.position.set(a.x, 0.8, a.z); a.bubble.scale.setScalar(u.fortress > 0 ? 1.12 : 0.98); const m = a.bubble.material as THREE.ShaderMaterial; m.uniforms.a.value = u.fortress > 0 ? 1.1 : Math.min(1, u.shield * 2) * 0.8; if (u.fortress > 0) m.uniforms.c.value.set('#ffcf4a'); }
      const sp = Math.hypot(u.vx, u.vz);
      if ((u.dash || u.roll > 0) && (a.dust -= dt * sp) < 0) { a.dust = 0.3; fx.dust(a.x - (u.vx / (sp || 1)) * 0.2, a.z - (u.vz / (sp || 1)) * 0.2, 2.4); }
      if (u.haste > 0 && sp > 1 && Math.random() < dt * 12) fx.add({ x: a.x, y: 0.2 + Math.random(), z: a.z, color: '#d8b8f8', s0: 0.22, s1: 0, life: 0.4, add: true, cell: STAR });
      if (u.brawler === 'iskra' && Math.random() < dt * 5) { a.c.anchor('tail', V); fx.add({ x: V.x + Math.random() * 0.4 - 0.2, y: V.y + 0.2, z: V.z, color: '#a8f0f8', s0: 0.22, s1: 0, life: 0.16, add: true, cell: STAR }); }
      if (u.stun > 0 && Math.random() < dt * 14) fx.add({ x: a.x + Math.cos(t * 9) * 0.4, y: 1.7, z: a.z + Math.sin(t * 9) * 0.4, color: '#ffe066', s0: 0.24, s1: 0, life: 0.35, add: true, cell: STAR });
      if (u.brawler === 'fitil' && Math.random() < dt * 9) { a.c.anchor('tail', V); fx.add({ x: V.x + 0.15, y: V.y + 0.3, z: V.z, vy: 1, color: '#ffb52e', s0: 0.13, s1: 0, life: 0.35, add: true }); }
      if (u.brawler === 'bolt' && Math.random() < dt * (2 + sp * 2)) { a.c.anchor('tail', V); fx.add({ x: V.x, y: V.y + 0.25, z: V.z, vy: 1.1, color: '#fff6ea', a: 0.6, cell: PUFF, s0: 0.13, s1: 0.45, life: 0.7 }); }
      if (u.smoke > 0 && u.team === me.team && Math.random() < dt * 12) fx.add({ x: a.x, y: 0.3, z: a.z, color: '#6a5a78', a: 0.5, cell: PUFF, s0: 0.3, s1: 0.7, life: 0.5 });
      if (u.gold >= 5 && Math.random() < dt * u.gold) fx.add({ x: a.x + Math.random() - 0.5, y: 0.4 + Math.random(), z: a.z + Math.random() * 0.6 - 0.3, vy: 0.6, color: '#ffe066', s0: 0.2, s1: 0, life: 0.5, add: true, cell: STAR });
      const target = u.hp; a.hpShown += (target - a.hpShown) * Math.min(1, dt * 9);
    }
    this.shots(ahead, dt);
    this.items(dt);
    this.arena.update(dt, me.x, me.z, me.alive && me.bush, w.train.running ? w.train.x + 13 * ahead : -99);
    if (w.train.running && w.train.x < MAP_W + 14) for (let i = 0; i < 2; i++) if (Math.random() < dt * 40) { fx.add({ x: w.train.x - 1.2, y: 3.1, z: MAP_H / 2, vx: 5, vy: 2, drag: 2, color: i ? '#f5ece4' : '#b8a8a0', a: 0.75, cell: PUFF, s0: 0.5, s1: 1.7, life: 1.1, spin: 1 }); fx.dust(w.train.x - Math.random() * 10, MAP_H / 2 + (i ? 0.9 : -0.9), 2.4); fx.shake = Math.max(fx.shake, 0.22); }
    if (w.mode === 'gold' && !w.cfg.training && Math.random() < dt * 5) fx.add({ x: w.mine.x + Math.random() - 0.5, y: 0.2, z: w.mine.z + Math.random() - 0.5, vy: 0.9, color: '#ffd23c', s0: 0.17, s1: 0, life: 0.9, add: true });
    fx.update(dt);
    this.aim(aim);
    this.moveCamera(dt);
    this.r.render(this.scene, this.camera);
    this.overlay(dt);
  }

  private shots(ahead: number, dt: number) {
    const w = this.world, team = this.myTeam, by: Record<string, Shot[]> = { gear: [], coin: [], card: [], lasso: [], eagle: [], note: [] }, m = new THREE.Matrix4(), q = new THREE.Quaternion(), c = new THREE.Color();
    let n = 0;
    for (const s of w.shots) {
      const x = s.x + s.dx * s.speed * ahead, z = s.z + s.dz * s.speed * ahead, ours = s.team === team;
      if (by[s.kind]) by[s.kind].push(s);
      const [W, L] = s.kind === 'bullet' ? [0.3, 1.1] : s.kind === 'pellet' ? [0.3, 0.7] : s.kind === 'rifle' ? [0.36, 2.6] : s.kind === 'turret' ? [0.22, 0.7] : s.kind === 'eagle' || s.kind === 'lasso' || s.kind === 'note' ? [0, 0] : s.kind === 'zap' ? [0.34, 1.7] : [0.42, 0.9];
      if (!W || n >= 400) continue;
      m.compose(V.set(x, 0.62, z), q.setFromAxisAngle(V2.set(0, 1, 0), Math.atan2(s.dx, s.dz)), new THREE.Vector3(W, 1, Math.min(L, s.range - s.left + 0.2)));
      this.streaks.setMatrixAt(n, m); this.streaks.setColorAt(n++, c.set(s.kind === 'zap' && ours ? '#7fe4ee' : ours ? (s.owner === this.me ? '#f7c65a' : '#74b8e6') : '#e8604e'));
    }
    this.streaks.count = n; this.streaks.instanceMatrix.needsUpdate = true; if (this.streaks.instanceColor) this.streaks.instanceColor.needsUpdate = true;
    const ours2 = (s: Shot) => s.team === team;
    const at = (o: THREE.Object3D, s: Shot, y = 0.62) => o.position.set(s.x + s.dx * s.speed * ahead, y, s.z + s.dz * s.speed * ahead);
    this.sync('gear', by.gear, (o, s) => { at(o, s); o.rotation.y += dt * 20; if (Math.random() < dt * 30) this.fx.add({ x: s.x, y: 0.6, z: s.z, color: '#ffd98a', s0: 0.2, s1: 0, life: 0.25, add: true }); });
    this.sync('coin', by.coin, (o, s) => { at(o, s); o.rotation.y = Math.atan2(s.dx, s.dz) + Math.PI / 2; o.rotation.z -= dt * 16; });
    this.sync('note', by.note, (o, s) => { at(o, s, 0.8 + Math.sin(this.t * 9 + s.id) * 0.1); o.rotation.set(-0.5, 0, Math.sin(this.t * 11 + s.id) * 0.35); o.scale.setScalar(Math.max(0.7, s.r * 2.1)); if (Math.random() < dt * 24) this.fx.add({ x: s.x, y: 0.7, z: s.z, color: ours2(s) ? '#cdb0f4' : '#f0a090', s0: 0.5, s1: 0.1, life: 0.35, add: true }); });
    this.sync('card', by.card, (o, s) => { at(o, s); o.rotation.y += dt * 24; });
    this.sync('lasso', by.lasso, (o, s) => { at(o, s, 0.8); o.rotation.y += dt * 10; });
    this.sync('eagle', by.eagle, (o, s) => { at(o, s, 1.1); o.rotation.y = Math.atan2(s.dx, s.dz); const f = Math.sin(this.t * 16) * 0.55; for (const ch of o.children) if (ch.name === 'w1') ch.rotation.z = f; else if (ch.name === 'w-1') ch.rotation.z = -f; for (let i = 0; i < 2; i++) this.fx.add({ x: s.x + Math.random() * 1.6 - 0.8, y: 0.8, z: s.z + Math.random() * 1.6 - 0.8, color: i ? '#b98aff' : '#efe0ff', s0: 0.4, s1: 0, life: 0.45, add: true, cell: i ? GLOW : STAR }); });
    this.rope = this.rope.filter((r) => (r.t -= dt) > 0 && w.unit(r.to)!.alive);
    const ends: { id: number; a: Unit; x: number; z: number }[] = by.lasso.map((s) => ({ id: s.id, a: w.unit(s.owner)!, x: s.x - s.dx * 0.3, z: s.z - s.dz * 0.3 }));
    for (const r of this.rope) { const b = w.unit(r.to)!; ends.push({ id: -r.to, a: w.unit(r.from)!, x: b.x, z: b.z }); }
    this.sync('rope', ends, (o, e) => { o.position.set(e.a.x, 0.85, e.a.z); V.set(e.x, 0.8, e.z); o.lookAt(V); o.scale.set(1, 1, Math.max(0.01, o.position.distanceTo(V))); });
  }

  /** Crooked ribbons of light, redrawn a few times while they last. */
  private lightning(dt: number) {
    for (const z of this.world.zones) if (z.kind === 'storm' && Math.random() < dt * 5) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * z.radius; this.arcs.push({ id: --this.arcId, x: z.x, y: 3.2, z: z.z - 0.6, tx: z.x + Math.cos(a) * r, ty: 0.05, tz: z.z + Math.sin(a) * r, t: 0.16, life: 0.16, w: 0.3, s: Math.random() * 99 }); }
    this.arcs = this.arcs.filter((a) => (a.t -= dt) > 0);
    this.sync('arc', this.arcs, (o, a) => {
      const m = o as THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>, p = m.geometry.getAttribute('position') as THREE.BufferAttribute, n = p.count / 2, dx = a.tx - a.x, dy = a.ty - a.y, dz = a.tz - a.z, L = Math.hypot(dx, dy, dz) || 1, seed = a.s + Math.floor((a.life - a.t) * 24) * 7.3;
      // The ribbon always lies across the line of sight.
      V.set(dx, dy, dz).normalize(); V2.copy(this.camera.position).sub(new THREE.Vector3((a.x + a.tx) / 2, (a.y + a.ty) / 2, (a.z + a.tz) / 2)).normalize().cross(V).normalize();
      for (let i = 0; i < n; i++) { const k = i / (n - 1), j = Math.sin(k * Math.PI) * Math.min(0.55, L * 0.12) * Math.sin(seed * (i + 1) * 12.9898) * 1.2, w = a.w * (0.35 + 0.65 * (1 - k)) * 0.5; for (const s of [0, 1]) { const q = j + (s ? w : -w) * (a.t / a.life); p.setXYZ(i + s * n, a.x + dx * k + V2.x * q, a.y + dy * k + V2.y * q, a.z + dz * k + V2.z * q); } }
      p.needsUpdate = true; m.frustumCulled = false; m.material.opacity = Math.min(1, (a.t / a.life) * 1.6);
    });
  }

  private items(dt: number) {
    this.lightning(dt);
    const w = this.world, fx = this.fx, t = this.t;
    const kindOf: Record<LobKind, string> = { dynamite: 'dynamite', keg: 'keg', bottle: 'flask', elixir: 'elixir', storm: 'bolt' };
    for (const k of ['dynamite', 'keg', 'bottle', 'elixir'] as LobKind[]) this.sync(kindOf[k], w.lobs.filter((l) => l.kind === k), (o, l) => {
      const q = l.t / l.time, d = Math.hypot(l.x - l.sx, l.z - l.sz);
      o.position.set(l.sx + (l.x - l.sx) * q, 1 * (1 - q) + 4 * q * (1 - q) * (1 + d * 0.28) + 0.15, l.sz + (l.z - l.sz) * q); o.rotation.x += dt * 9; o.rotation.z += dt * 5;
      if (Math.random() < dt * 60) fx.add({ x: o.position.x, y: o.position.y, z: o.position.z, color: k === 'bottle' ? '#ff9acb' : k === 'elixir' ? '#8dffa0' : '#ffb52e', s0: 0.22, s1: 0, life: 0.3, add: true });
    });
    this.sync('mark', w.lobs, (o, l) => {
      o.position.set(l.x, 0.045, l.z); const good = l.team === this.myTeam, c = good ? (l.owner === this.me ? '#ffffff' : '#7cc8ff') : '#ff3b2a';
      const [a, b] = o.children as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>[]; a.material.color.set(c); b.material.color.set(c); a.scale.setScalar(l.radius); b.scale.setScalar(Math.max(0.01, l.radius * (l.t / l.time)));
    });
    for (const z of w.zones) if (z.kind === 'storm' && Math.random() < dt * 16) { const a = Math.random() * 6.283, r = Math.random() * z.radius * 0.8; fx.add({ x: z.x + Math.cos(a) * r, y: 3.1 + Math.random() * 0.4, z: z.z - 0.6 + Math.sin(a) * r * 0.6, vx: Math.random() - 0.5, color: Math.random() < 0.5 ? '#5f688c' : '#8a94b8', a: 0.42, cell: PUFF, s0: 1.1, s1: 1.9, life: 0.9, spin: 0.5 }); }
    for (const l of w.lobs) if (l.kind === 'storm' && Math.random() < dt * 40) fx.add({ x: l.sx + (l.x - l.sx) * (l.t / l.time), y: 1.4 + (l.t / l.time) * 1.6, z: l.sz + (l.z - l.sz) * (l.t / l.time), color: '#8a94b8', a: 0.7, cell: PUFF, s0: 0.5, s1: 1.1, life: 0.5 });
    this.sync('zone', w.zones, (o, z) => { const born = this.zoneT.get(z.id) ?? t; this.zoneT.set(z.id, born); o.position.set(z.x, 0.04, z.z); o.scale.setScalar(z.radius * Math.min(1, (t - born) * 6 + 0.2)); const u = ((o as THREE.Mesh).material as THREE.ShaderMaterial).uniforms; u.t.value = t; u.c.value.set(z.team !== this.myTeam ? '#e08070' : z.kind === 'encore' ? '#b08ae0' : z.kind === 'storm' ? '#7cc8e4' : '#78d490'); if (Math.random() < dt * 14) { const a = Math.random() * 6.3, r = Math.sqrt(Math.random()) * z.radius; fx.add({ x: z.x + Math.cos(a) * r, y: 0.1, z: z.z + Math.sin(a) * r, vy: 1.4, color: z.team !== this.myTeam ? '#f0b0a0' : z.kind === 'encore' ? '#d8c0f8' : z.kind === 'storm' ? '#c0ecf8' : '#b8f0c4', s0: 0.2, s1: 0.05, life: 0.8, add: true }); } });
    this.sync('nugget', w.nuggets, (o, n) => { const q = Math.min(1, n.t / 0.55); o.position.set(n.fx + (n.x - n.fx) * q, 0.12 + Math.sin(q * Math.PI) * 1.5 + (q >= 1 ? Math.sin(t * 3 + n.id) * 0.06 : 0), n.fz + (n.z - n.fz) * q); o.rotation.y = t * 1.6 + n.id; o.scale.setScalar(1.15); if (Math.random() < dt * 2.5) fx.add({ x: n.x + Math.random() * 0.4 - 0.2, y: 0.5, z: n.z, color: '#fff2a0', s0: 0.3, s1: 0, life: 0.35, add: true, cell: STAR }); });
    for (const s of [0, 1]) this.sync('safe' + s, w.turrets.filter((t) => t.safe && t.team === s), (o, u) => { o.position.set(u.x, 0, u.z); o.rotation.y = u.face; const hurt = u.hp / u.maxHp; if (hurt < 0.5 && Math.random() < dt * 6) fx.add({ x: u.x + Math.random() - 0.5, y: 1.8, z: u.z, vy: 1.3, color: hurt < 0.25 ? '#4a3a44' : '#d8c8c0', a: 0.7, cell: PUFF, s0: 0.3, s1: 0.9, life: 0.9 }); });
    this.sync('turret', w.turrets.filter((t) => !t.safe), (o, u) => { o.position.set(u.x, 0, u.z); let d = u.face - o.rotation.y; d = Math.atan2(Math.sin(d), Math.cos(d)); o.rotation.y += d * Math.min(1, dt * 12); if (Math.random() < dt * 3) fx.add({ x: u.x, y: 1, z: u.z, vy: 1, color: '#ffffff', a: 0.6, cell: PUFF, s0: 0.12, s1: 0.4, life: 0.6 }); });
  }

  private aim(h: AimHint | null) {
    const A = this.aimMesh, u = this.hero; A.line.visible = A.fan.visible = A.disc.visible = false;
    if (!h || !u.alive || this.world.over) return;
    const def = BRAWLERS[u.brawler], a = h.super ? def.super : def.attack, d = Math.hypot(h.x, h.z) || 1, dx = h.x / d, dz = h.z / d, yaw = Math.atan2(dx, dz), act = this.actors.get(u.id)!;
    const ready = h.super ? u.charge >= 1 : u.ammo >= 1;
    for (const m of Object.values(A)) { const mt = m.material as THREE.MeshBasicMaterial; mt.color.set(h.super ? '#ffd84a' : '#ffffff'); mt.opacity = ready ? 0.34 : 0.13; m.position.x = act.x; m.position.z = act.z; m.rotation.y = yaw; m.scale.setScalar(1); }
    if (a.kind === 'spread' || a.kind === 'cards' || a.kind === 'slide') {
      const key = a.kind + a.range; if (A.fan.name !== key) { A.fan.name = key; const p = [0, 0, 0], ix: number[] = []; for (let i = 0; i <= 24; i++) { const o = (i / 24 - 0.5) * (a.arc + 0.08); p.push(Math.sin(o) * a.range, 0, Math.cos(o) * a.range); if (i) ix.push(0, i, i + 1); } A.fan.geometry.dispose(); A.fan.geometry = new THREE.BufferGeometry(); A.fan.geometry.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); A.fan.geometry.setIndex(ix); }
      A.fan.visible = true;
    } else if (a.kind === 'lob' || a.kind === 'keg' || a.kind === 'elixir' || a.kind === 'turret' || a.kind === 'leap' || a.kind === 'storm') {
      const max = a.kind === 'turret' ? a.place : a.range, r = Math.min(max, Math.max(1, d)); A.disc.visible = true; A.disc.scale.setScalar(a.kind === 'turret' ? 0.55 : a.radius); A.disc.position.x += dx * r; A.disc.position.z += dz * r;
    } else if (a.kind === 'smoke' || a.kind === 'fortress' || a.kind === 'quake' || a.kind === 'encore') { A.disc.visible = true; A.disc.scale.setScalar(a.kind === 'quake' ? a.range : a.kind === 'fortress' ? 1.1 : a.radius); }
    else {
      let len = a.range; const wide = a.kind === 'eagle' ? a.r * 2 : a.kind === 'charge' || a.kind === 'roll' ? 1.1 : a.kind === 'wave' ? 0.95 : a.kind === 'lasso' ? 0.65 : a.kind === 'burst' ? 0.5 : 0.42;
      if (a.kind !== 'eagle' && a.kind !== 'charge' && a.kind !== 'roll') for (let s = 0.3; s < a.range; s += 0.15) if (blocksShot(this.world.tile(u.x + dx * s, u.z + dz * s))) { len = s; break; }
      A.line.visible = true; A.line.scale.set(wide, 1, len);
    }
  }

  private moveCamera(dt: number) {
    const u = this.hero, a = this.actors.get(this.me)!, half = Math.tan((this.camera.fov * Math.PI) / 360), hw = this.dist * half * this.camera.aspect;
    let d = this.dist, tilt = 1.0;
    // Always on the hero, leaning a little towards where they are heading.
    let tx = a.x + u.vx * 0.3, tz = a.z - 0.5 + u.vz * 0.26;
    if (this.outro) { this.outro = Math.min(1, this.outro + dt * 0.9); const k = this.outro * this.outro * (3 - 2 * this.outro); d += (6.8 - d) * k; tilt += (0.42 - tilt) * k; tx = a.x; tz = a.z; }
    else {
      // Near an edge it stops only once a strip of the world outside is in view.
      const mx = Math.max(0, MAP_W / 2 + 5 - hw); if (hw < MAP_W / 2) tx = Math.max(MAP_W / 2 - mx, Math.min(MAP_W / 2 + mx, tx));
      tz = Math.max(3.4, Math.min(MAP_H - 3, tz));
      if (!u.alive) { tx = this.look.x; tz = this.look.z; }
    }
    const k = 1 - Math.exp(-(this.outro ? 5 : 7) * dt); this.look.x += (tx - this.look.x) * k; this.look.z += (tz - this.look.z) * k;
    const s = this.fx.shake * this.fx.shake * 0.35, y = this.outro ? 0.9 * this.outro : 0;
    this.camera.position.set(this.look.x + (Math.random() - 0.5) * s, y + Math.sin(tilt) * d + (Math.random() - 0.5) * s, this.look.z + Math.cos(tilt) * d + (Math.random() - 0.5) * s);
    this.camera.lookAt(this.look.x, y, this.look.z);
    const L = this.arena.sun, dir = this.arena.mood.dir, sx = Math.round(this.look.x * 2) / 2, sz = Math.round(this.look.z * 2) / 2;
    L.position.set(sx + dir[0] * 2, dir[1] * 2, sz + dir[2] * 2); L.target.position.set(sx, 0, sz);
  }

  // ---------------------------------------------------------------- overlay

  private project(x: number, y: number, z: number) { V.set(x, y, z).project(this.camera); return [(V.x * 0.5 + 0.5) * screen.w, (0.5 - V.y * 0.5) * screen.h] as const; }

  private overlay(dt: number) {
    const c = this.over, k = c.canvas.width / screen.w, w = this.world, me = this.hero;
    c.setTransform(k, 0, 0, k, 0, 0); c.clearRect(0, 0, screen.w, screen.h);
    if (this.outro > 0.05) return;
    const unit = screen.h / (2 * this.dist * Math.tan((this.camera.fov * Math.PI) / 360)), W = Math.max(40, Math.min(104, unit * 1.25)), H = Math.max(6, W * 0.135);
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
    const text = (s: string, x: number, y: number, size: number, fill: string, stroke = 'rgba(46,34,32,.9)') => { c.font = `800 ${size}px "Rubik", sans-serif`; c.lineWidth = size * 0.26; c.strokeStyle = stroke; c.strokeText(s, x, y); c.fillStyle = fill; c.fillText(s, x, y); };
    const bar = (x: number, y: number, ww: number, h: number, f: number, col: string, lag = f) => {
      c.fillStyle = 'rgba(46,34,32,.88)'; c.beginPath(); c.roundRect(x - ww / 2 - 2, y - 2, ww + 4, h + 4, h * 0.5); c.fill();
      c.save(); c.beginPath(); c.roundRect(x - ww / 2, y, ww, h, h * 0.4); c.clip();
      c.fillStyle = '#fff1c9'; c.fillRect(x - ww / 2, y, ww * lag, h); c.fillStyle = col; c.fillRect(x - ww / 2, y, ww * f, h); c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x - ww / 2, y, ww * f, h * 0.4); c.restore();
    };
    for (const u of w.units.slice().sort((a, b) => a.z - b.z)) {
      const a = this.actors.get(u.id)!; if (!a.c.root.visible || a.seen < 0.25) continue;
      const [x, y0] = this.project(a.x, (u.brawler === 'fitil' || u.brawler === 'doc' ? 2.15 : 2.0) + (u.leap ? Math.sin((u.leap.t / u.leap.time) * Math.PI) * 1.9 : 0), a.z), col = u.id === this.me ? TEAM_COLORS.me : u.team === me.team ? TEAM_COLORS.ally : TEAM_COLORS.foe;
      c.globalAlpha = Math.min(1, a.seen + 0.25);
      const y = y0 - H * 2 - (u.id === this.me ? H : 0);
      bar(x, y, W, H, u.hp / u.maxHp, col, a.hpShown / u.maxHp);
      text(String(u.hp), x, y + H * 0.55, H * 1.15, '#fff');
      if (u.id !== this.me) text(u.name, x, y - H * 0.9, H * 1.15, u.team === me.team ? '#e2eef4' : '#f6ddd4');
      if (u.id === this.me) for (let i = 0; i < AMMO; i++) { const s = (W - 6) / 3, f = Math.max(0, Math.min(1, u.ammo - i)); bar(x - W / 2 + s / 2 + i * (s + 3), y + H + 4, s, H * 0.5, f, f >= 1 ? '#eeb25c' : '#a08468'); }
      const held = u.gold; if (held > 0) { const gy = y - H * (u.id === this.me ? 1.5 : 2.6); c.fillStyle = 'rgba(46,34,32,.8)'; c.beginPath(); c.roundRect(x - H * 1.5, gy - H * 0.85, H * 3, H * 1.7, H * 0.85); c.fill(); this.gold(c, x - H * 0.6, gy, H * 0.6); text(String(held), x + H * 0.55, gy + 1, H * 1.25, '#ffe066'); }
      c.globalAlpha = 1;
    }
    for (const t of w.turrets) { const [x, y] = this.project(t.x, t.safe ? 2.5 : 1.25, t.z); bar(x, y, W * (t.safe ? 1.5 : 0.6), H * (t.safe ? 1.25 : 0.6), Math.max(0, t.hp / t.maxHp), t.team === me.team ? TEAM_COLORS.ally : TEAM_COLORS.foe); }
    for (const f of this.floats) { f.t += dt; const e = Math.min(1, f.t / 0.7), [x, y] = this.project(f.x + f.dx, f.y + 0.9 * e, f.z), pop = f.t < 0.1 ? 0.6 + f.t * 6 : 1.2 - Math.min(0.2, (f.t - 0.1) * 2); c.globalAlpha = Math.min(1, (0.85 - f.t) * 4); if (f.t < 0.85) text(f.text, x, y - H * 3, Math.max(11, unit * 0.32) * f.size * pop, f.color); c.globalAlpha = 1; }
    for (let i = this.floats.length - 1; i >= 0; i--) if (this.floats[i].t > 0.85) this.floats.splice(i, 1);
  }
  private gold(c: CanvasRenderingContext2D, x: number, y: number, r: number) { c.fillStyle = '#efc15e'; c.beginPath(); for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283 + 0.3, q = r * (i % 2 ? 0.86 : 1.08); c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q * 0.85); } c.fill(); c.fillStyle = '#fff2a0'; c.beginPath(); c.arc(x - r * 0.3, y - r * 0.28, r * 0.26, 0, 7); c.fill(); }

  dispose() {
    this.arena.dispose(); this.scene.environment?.dispose();
    for (const a of this.actors.values()) a.c.dispose();
  }
}
