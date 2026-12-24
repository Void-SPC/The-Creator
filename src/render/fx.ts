import * as THREE from 'three';

const MAX = 900;
export const GLOW = 0, PUFF = 1, RING = 2, STAR = 3;
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; t: number; s0: number; s1: number; r: number; g: number; b: number; a: number; cell: number; rot: number; spin: number; grav: number; drag: number; flat: boolean; add: boolean }
export type Spawn = Partial<Omit<P, 'r' | 'g' | 'b' | 't'>> & { color: string };

function atlas() {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d')!;
  const rad = (cx: number, stops: [number, string][], r = 62) => { const g = x.createRadialGradient(cx, 64, 0, cx, 64, r); stops.forEach(([o, s]) => g.addColorStop(o, s)); x.fillStyle = g; x.fillRect(cx - 64, 0, 128, 128); };
  rad(64, [[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,.75)'], [0.6, 'rgba(255,255,255,.18)'], [1, 'rgba(255,255,255,0)']]);
  // Cartoon cloud: overlapping lobes, lit from the top left.
  for (const [px, py, r] of [[192, 68, 40], [168, 72, 27], [216, 74, 28], [178, 48, 25], [206, 46, 26], [192, 88, 26]]) { const g = x.createRadialGradient(px - r * 0.3, py - r * 0.4, r * 0.1, px, py, r); g.addColorStop(0, '#fff'); g.addColorStop(0.65, '#f2f2f2'); g.addColorStop(0.93, '#d2d2d2'); g.addColorStop(1, 'rgba(205,205,205,0)'); x.fillStyle = g; x.beginPath(); x.arc(px, py, r, 0, 7); x.fill(); }
  rad(320, [[0, 'rgba(255,255,255,0)'], [0.68, 'rgba(255,255,255,0)'], [0.86, 'rgba(255,255,255,1)'], [0.93, 'rgba(255,255,255,.9)'], [1, 'rgba(255,255,255,0)']]);
  x.fillStyle = '#fff'; x.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2, r = i & 1 ? 14 : 60; x.lineTo(448 + Math.cos(a) * r, 64 + Math.sin(a) * r); } x.fill();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

class Batch {
  readonly mesh: THREE.InstancedMesh;
  readonly a: Float32Array; readonly b: Float32Array; readonly c: Float32Array;
  private readonly at: THREE.InstancedBufferAttribute[];
  constructor(tex: THREE.Texture, add: boolean) {
    const g = new THREE.PlaneGeometry(1, 1);
    this.a = new Float32Array(MAX * 4); this.b = new Float32Array(MAX * 4); this.c = new Float32Array(MAX * 4);
    this.at = [this.a, this.b, this.c].map((v) => new THREE.InstancedBufferAttribute(v, 4).setUsage(THREE.DynamicDrawUsage));
    this.at.forEach((v, i) => g.setAttribute('i' + 'ABC'[i], v));
    const m = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, uniforms: { map: { value: tex } },
      vertexShader: `attribute vec4 iA, iB, iC; varying vec2 vUv; varying vec4 vC;
        void main(){ vC = iB; vUv = vec2((uv.x + iC.x) / 4.0, uv.y); float s = sin(iC.y), c = cos(iC.y); vec2 q = mat2(c, s, -s, c) * position.xy * iA.w;
          if (iC.z > 0.5) gl_Position = projectionMatrix * viewMatrix * vec4(iA.xyz + vec3(q.x, 0.0, -q.y), 1.0);
          else { vec4 v = viewMatrix * vec4(iA.xyz, 1.0); v.xy += q; v.z += 0.25; gl_Position = projectionMatrix * v; } }`,
      fragmentShader: 'uniform sampler2D map; varying vec2 vUv; varying vec4 vC; void main(){ vec4 t = texture2D(map, vUv); gl_FragColor = vec4(t.rgb * vC.rgb, t.a * vC.a); if (gl_FragColor.a < 0.01) discard;\n#include <colorspace_fragment>\n}',
    });
    this.mesh = new THREE.InstancedMesh(g, m, MAX); this.mesh.frustumCulled = false; this.mesh.renderOrder = add ? 6 : 5; this.mesh.count = 0;
  }
  flush(n: number) { this.mesh.count = n; this.at.forEach((v) => { v.clearUpdateRanges(); v.addUpdateRange(0, n * 4); v.needsUpdate = true; }); }
}

const col = new THREE.Color();
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export class Fx {
  readonly group = new THREE.Group();
  private ps: P[] = [];
  private readonly soft: Batch; private readonly hot: Batch;
  private readonly chunks: THREE.InstancedMesh;
  private cs: { x: number; y: number; z: number; vx: number; vy: number; vz: number; r: number; s: number; t: number; i: number }[] = [];
  private ci = 0;
  shake = 0;
  constructor() {
    const t = atlas(); this.soft = new Batch(t, false); this.hot = new Batch(t, true);
    this.chunks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.45, 0.6), new THREE.MeshStandardMaterial({ roughness: 0.9 }), 120);
    for (let i = 0; i < 120; i++) { this.chunks.setMatrixAt(i, new THREE.Matrix4().makeScale(0, 0, 0)); this.chunks.setColorAt(i, col.set('#fff')); }
    this.chunks.castShadow = true; this.chunks.frustumCulled = false;
    this.group.add(this.soft.mesh, this.hot.mesh, this.chunks);
  }
  add(o: Spawn) {
    if (this.ps.length >= MAX) this.ps.shift();
    col.set(o.color);
    this.ps.push({ x: 0, y: 0.5, z: 0, vx: 0, vy: 0, vz: 0, life: 0.5, s0: 0.3, s1: 0, a: 1, cell: GLOW, rot: rnd(0, 6), spin: 0, grav: 0, drag: 0, flat: false, add: false, ...o, r: col.r, g: col.g, b: col.b, t: 0 });
  }
  burst(n: number, x: number, y: number, z: number, speed: number, f: (i: number) => Spawn) {
    for (let i = 0; i < n; i++) { const a = rnd(0, 6.28), s = rnd(0.35, 1) * speed; this.add({ x, y, z, vx: Math.cos(a) * s, vz: Math.sin(a) * s, vy: rnd(0.2, 1) * speed * 0.7, ...f(i) }); }
  }
  debris(n: number, x: number, z: number, colors: string[], size = 0.2, power = 4) {
    for (let k = 0; k < n; k++) {
      const i = this.ci++ % 120; this.cs = this.cs.filter((c) => c.i !== i);
      const a = rnd(0, 6.28), s = rnd(0.3, 1) * power;
      this.cs.push({ x, y: rnd(0.3, 0.9), z, vx: Math.cos(a) * s, vy: rnd(3, 6.5), vz: Math.sin(a) * s, r: rnd(0, 6), s: size * rnd(0.6, 1.3), t: 0, i });
      this.chunks.setColorAt(i, col.set(colors[k % colors.length]));
    }
    if (this.chunks.instanceColor) this.chunks.instanceColor.needsUpdate = true;
  }

  // Recipes ----------------------------------------------------------
  flash(x: number, y: number, z: number, dx: number, dz: number, size = 1, color = '#ffc24a') {
    this.add({ x, y, z, color, s0: 0.9 * size, s1: 0.2, life: 0.08, add: true }); this.add({ x: x + dx * 0.1, y, z: z + dz * 0.1, color: '#fff6d0', s0: 0.75 * size, s1: 0.3, life: 0.07, add: true, cell: STAR });
    for (let i = 0; i < 3; i++) this.add({ x, y, z, vx: dx * rnd(1, 3) + rnd(-0.4, 0.4), vz: dz * rnd(1, 3) + rnd(-0.4, 0.4), vy: rnd(0.2, 0.9), drag: 5, color: '#efe4d6', a: 0.7, cell: PUFF, s0: 0.14 * size, s1: 0.42 * size, life: rnd(0.25, 0.5), spin: rnd(-2, 2) });
  }
  spark(x: number, z: number, color = '#ffd98a', n = 5) { this.burst(n, x, 0.6, z, 4, () => ({ color, s0: 0.2, s1: 0, life: rnd(0.12, 0.28), add: true, cell: STAR, grav: 8 })); this.add({ x, y: 0.6, z, color: '#e8c9a0', a: 0.7, cell: PUFF, s0: 0.15, s1: 0.45, life: 0.3 }); }
  dust(x: number, z: number, s = 1) { this.add({ x: x + rnd(-0.1, 0.1), y: 0.12, z: z + rnd(-0.1, 0.1), vy: 0.5, color: '#efc894', a: 0.6, cell: PUFF, s0: 0.12 * s, s1: 0.4 * s, life: rnd(0.3, 0.5), spin: rnd(-2, 2) }); }
  explosion(x: number, z: number, r: number, hue: 'fire' | 'magic' | 'pink' = 'fire') {
    const [a, b, c, smoke] = hue === 'fire' ? ['#fff2b0', '#ff9a2e', '#ff5a1e', '#5a4640'] : hue === 'magic' ? ['#e6ffd0', '#5fe08a', '#2fae6a', '#9fe8b8'] : ['#fff0fa', '#ff7ab8', '#d04a9a', '#f5b8d8'];
    this.add({ x, y: 0.5, z, color: a, s0: r * 2.6, s1: r * 1.2, life: 0.12, add: true });
    this.add({ x, y: 0.05, z, color: b, s0: r * 0.6, s1: r * 2.25, life: 0.32, flat: true, cell: RING, add: true });
    this.burst(Math.round(9 * r), x, 0.45, z, r * 2.7, (i) => ({ color: i & 1 ? b : c, cell: PUFF, s0: 0.5 * r, s1: 0.1, life: rnd(0.22, 0.42), drag: 4, spin: rnd(-3, 3) }));
    this.burst(Math.round(6 * r), x, 0.4, z, r * 1.8, () => ({ color: smoke, a: 0.75, cell: PUFF, s0: 0.35 * r, s1: 0.85 * r, life: rnd(0.5, 1), drag: 3, grav: -1, spin: rnd(-1, 1) }));
    this.burst(Math.round(8 * r), x, 0.5, z, r * 4.5, () => ({ color: a, s0: 0.2, s1: 0, life: rnd(0.25, 0.55), grav: 12, add: true, cell: STAR }));
    if (hue === 'fire') this.add({ x, y: 0.022, z, color: '#2a1712', a: 0.45, s0: r * 2, s1: r * 2, life: 5, flat: true });
  }

  update(dt: number) {
    let ns = 0, nh = 0, w = 0;
    for (const p of this.ps) {
      p.t += dt; if (p.t >= p.life) continue;
      this.ps[w++] = p;
      const d = Math.exp(-p.drag * dt); p.vx *= d; p.vz *= d; p.vy = p.vy * d - p.grav * dt;
      p.x += p.vx * dt; p.y = Math.max(0.02, p.y + p.vy * dt); p.z += p.vz * dt; p.rot += p.spin * dt;
      const k = p.t / p.life, e = 1 - (1 - k) * (1 - k), b = p.add ? this.hot : this.soft, i = (p.add ? nh++ : ns++) * 4;
      b.a[i] = p.x; b.a[i + 1] = p.y; b.a[i + 2] = p.z; b.a[i + 3] = p.s0 + (p.s1 - p.s0) * e;
      b.b[i] = p.r; b.b[i + 1] = p.g; b.b[i + 2] = p.b; b.b[i + 3] = p.a * Math.min(1, (1 - k) * 2.2);
      b.c[i] = p.cell; b.c[i + 1] = p.rot; b.c[i + 2] = p.flat ? 1 : 0;
    }
    this.ps.length = w; this.soft.flush(ns); this.hot.flush(nh);
    if (this.cs.length) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      this.cs = this.cs.filter((c) => {
        c.t += dt; c.vy -= 16 * dt; c.x += c.vx * dt; c.z += c.vz * dt; c.y += c.vy * dt; c.r += dt * 9;
        if (c.y < 0.06) { c.y = 0.06; c.vy *= -0.35; c.vx *= 0.6; c.vz *= 0.6; }
        const s = c.t > 0.9 ? Math.max(0, 1 - (c.t - 0.9) * 3) * c.s : c.s;
        this.chunks.setMatrixAt(c.i, m.compose(new THREE.Vector3(c.x, c.y, c.z), q.setFromEuler(e.set(c.r, c.r * 0.7, 0)), new THREE.Vector3(s, s, s)));
        return s > 0;
      });
      this.chunks.instanceMatrix.needsUpdate = true;
    }
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
}
