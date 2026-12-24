import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

interface Look { ry?: number; rx?: number; rz?: number; glow?: number; rough?: number; metal?: number; top?: string }

/** Builds one mesh out of many coloured boxes, in the vertex format toonMaterial() expects. */
export class BoxKit {
  readonly p: number[] = []; private n: number[] = []; private c: number[] = []; private m: number[] = []; private i: number[] = [];
  private readonly mtx = new THREE.Matrix4(); private readonly v = new THREE.Vector3(); private readonly col = new THREE.Color();
  base = new THREE.Matrix4();
  box(x: number, y: number, z: number, w: number, h: number, d: number, color: string, o: { ry?: number; rx?: number; rz?: number; glow?: number; rough?: number; metal?: number; vary?: number } = {}) {
    this.mtx.makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)).setPosition(x, y, z).premultiply(this.base);
    const nm = new THREE.Matrix3().getNormalMatrix(this.mtx), vary = 1 + (Math.random() - 0.5) * (o.vary ?? 0.14);
    this.col.set(color).multiplyScalar(vary);
    for (const [ax, s] of [[0, 1], [0, -1], [1, 1], [1, -1], [2, 1], [2, -1]]) {
      const b = this.p.length / 3, u = (ax + 1) % 3, w2 = (ax + 2) % 3, half = [w / 2, h / 2, d / 2];
      const nn = this.v.set(ax === 0 ? s : 0, ax === 1 ? s : 0, ax === 2 ? s : 0).applyMatrix3(nm).normalize().toArray();
      for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        const q = [0, 0, 0]; q[ax] = s * half[ax]; q[u] = a * s * half[u]; q[w2] = e * half[w2];
        this.v.set(q[0], q[1], q[2]).applyMatrix4(this.mtx);
        this.p.push(this.v.x, this.v.y, this.v.z); this.n.push(nn[0], nn[1], nn[2]);
        const shade = q[1] < 0 ? 0.78 : 1;
        this.c.push(this.col.r * shade, this.col.g * shade * (q[1] < 0 ? 0.96 : 1), this.col.b * shade); this.m.push(o.rough ?? 0.9, o.metal ?? 0, o.glow ?? 0, 1);
      }
      this.i.push(b, b + 1, b + 2, b, b + 2, b + 3);
    }
  }
  /** Any three.js shape in one colour, optionally with a lighter `top` on faces that look up. */
  geo(g: THREE.BufferGeometry, x: number, y: number, z: number, color: string, o: Look = {}) {
    this.mtx.makeRotationFromEuler(new THREE.Euler(o.rx ?? 0, o.ry ?? 0, o.rz ?? 0)).setPosition(x, y, z).premultiply(this.base);
    const nm = new THREE.Matrix3().getNormalMatrix(this.mtx), b = this.p.length / 3, P = g.attributes.position, N = g.attributes.normal, top = new THREE.Color(o.top ?? color); this.col.set(color);
    g.computeBoundingBox(); const lo = g.boundingBox!.min.y, hi = g.boundingBox!.max.y;
    for (let i = 0; i < P.count; i++) {
      const h = (P.getY(i) - lo) / (hi - lo || 1);
      this.v.fromBufferAttribute(P, i).applyMatrix4(this.mtx); this.p.push(this.v.x, this.v.y, this.v.z);
      this.v.fromBufferAttribute(N, i).applyMatrix3(nm).normalize(); this.n.push(this.v.x, this.v.y, this.v.z);
      const up = Math.max(0, Math.min(1, (this.v.y - 0.35) * 2.2)), s = (0.74 + 0.26 * h) * (1 - up) + up;
      this.c.push((this.col.r + (top.r - this.col.r) * up) * s, (this.col.g + (top.g - this.col.g) * up) * s, (this.col.b + (top.b - this.col.b) * up) * s); this.m.push(o.rough ?? 0.85, o.metal ?? 0, o.glow ?? 0, 1);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) this.i.push(b + g.index.getX(i)); else for (let i = 0; i < P.count; i++) this.i.push(b + i);
    return this;
  }
  /** A chunky bevelled block: the building brick of every wall. */
  block(x: number, y: number, z: number, w: number, h: number, d: number, color: string, top = color, r = 0.09, o: Look = {}) { return this.geo(new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2.01, h / 2.01, d / 2.01)), x, y, z, color, { ...o, top }); }
  tube(x: number, y: number, z: number, r: number, h: number, color: string, o: Look & { r2?: number; seg?: number } = {}) { return this.geo(new THREE.CylinderGeometry(o.r2 ?? r, r, h, o.seg ?? 18), x, y, z, color, o); }
  /** Everything built from boxes is a little chalky, so fighters stay the brightest things on screen. */
  private chalk() { for (let i = 0, k = 0; i < this.c.length; i += 3, k += 4) { if (this.m[k + 2] > 0.3) continue; const r = this.c[i], g = this.c[i + 1], b = this.c[i + 2], l = r * 0.3 + g * 0.55 + b * 0.15, q = 0.3; this.c[i] = (r + (l * 1.04 - r) * q) * 0.9 + 0.02; this.c[i + 1] = (g + (l - g) * q) * 0.9 + 0.018; this.c[i + 2] = (b + (l * 0.92 - b) * q) * 0.9 + 0.016; } }
  build() {
    this.chalk();
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.n, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.c, 3)); g.setAttribute('mat', new THREE.Float32BufferAttribute(this.m, 4));
    g.setIndex(this.i); return g;
  }
}

/** A painted wooden sign. */
export function signTexture(text: string, bg = '#6b3a1c', fg = '#ffe2a8') {
  const c = document.createElement('canvas'); c.width = 512; c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = bg; x.fillRect(0, 0, 512, 128);
  x.globalAlpha = 0.18; x.fillStyle = '#000';
  for (let i = 0; i < 40; i++) x.fillRect(Math.random() * 512, Math.random() * 128, 60 + Math.random() * 180, 1.5);
  x.globalAlpha = 1; x.strokeStyle = fg; x.lineWidth = 5; x.strokeRect(10, 10, 492, 108);
  x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle';
  let size = 74; do { x.font = `800 ${size}px "Rubik", serif`; size -= 4; } while (x.measureText(text).width > 450);
  x.fillText(text, 256, 68);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export function townhouse(k: BoxKit, w: number, h: number, wall: string, trim: string, lit: number) {
  // Faces +Z; false front, porch, door and windows.
  const boards = Math.round(h / 0.24);
  for (let i = 0; i < boards; i++) k.box(0, 0.12 + i * 0.24, -0.06, w, 0.225, 0.14, wall);
  k.box(0, h / 2, -1.6, w - 0.1, h - 0.4, 3, wall);
  k.box(0, h - 0.4, -1.7, w + 0.2, 0.12, 3.3, '#5a3a2a');
  for (const s of [-1, 1]) k.box((s * w) / 2, h / 2, 0.02, 0.16, h, 0.2, trim);
  k.box(0, h + 0.05, 0.02, w + 0.3, 0.16, 0.34, trim); k.box(0, h + 0.2, 0, w * 0.5, 0.18, 0.24, trim);
  k.box(0, 0.1, 0.7, w, 0.16, 1.4, '#8a5a34');
  for (let i = 0; i < Math.round(w / 0.3); i++) k.box(-w / 2 + 0.15 + i * 0.3, 0.19, 0.7, 0.27, 0.05, 1.45, '#a8703c');
  k.box(0, 1.72, 0.72, w + 0.2, 0.09, 1.6, '#6d4128', { rx: 0.12 });
  const posts = Math.max(2, Math.round(w / 1.5));
  for (let i = 0; i <= posts; i++) { const x = -w / 2 + 0.1 + (i * (w - 0.2)) / posts; k.box(x, 0.95, 1.36, 0.11, 1.55, 0.11, trim); k.box(x, 1.6, 1.36, 0.34, 0.08, 0.08, trim); }
  for (const s of [-1, 1]) k.box(s * 0.2, 0.7, 0.05, 0.37, 0.75, 0.08, '#8f3a24', { ry: s * 0.3 });
  k.box(0, 0.85, 0.0, 0.84, 1.35, 0.05, '#2a1a18');
  const win = (x: number, y: number) => { k.box(x, y, 0.03, 0.62, 0.78, 0.06, trim); k.box(x, y, 0.06, 0.48, 0.64, 0.04, lit ? '#ffcf70' : '#4a6478', { glow: lit, rough: 0.2, vary: 0.3 }); k.box(x, y, 0.085, 0.04, 0.64, 0.02, trim); k.box(x, y, 0.085, 0.48, 0.04, 0.02, trim); };
  for (const s of [-1, 1]) if (w > 3) win(s * w * 0.32, 0.95);
  if (h > 3.2) for (let x = -w * 0.32; x <= w * 0.33; x += w * 0.32) win(x, 2.35);
}
export function waterTower(k: BoxKit) {
  for (const x of [-0.8, 0.8]) for (const z of [-0.8, 0.8]) k.box(x * 0.9, 1.6, z * 0.9, 0.16, 3.3, 0.16, '#7a4a28', { rz: x * 0.06, rx: -z * 0.06 });
  for (const s of [-1, 1]) { k.box(0, 1.2, s * 0.76, 2.1, 0.1, 0.08, '#8a5a34', { rz: 0.7 }); k.box(s * 0.76, 1.2, 0, 0.08, 0.1, 2.1, '#8a5a34', { rx: 0.7 }); }
  k.box(0, 3.25, 0, 2.3, 0.14, 2.3, '#8a5a34');
  for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; k.box(Math.sin(a) * 0.98, 4.2, Math.cos(a) * 0.98, 0.35, 1.8, 0.1, '#a8683a', { ry: a, vary: 0.3 }); }
  for (const y of [3.6, 4.2, 4.8]) for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; k.box(Math.sin(a) * 1.04, y, Math.cos(a) * 1.04, 0.38, 0.08, 0.04, '#4b5262', { ry: a, metal: 0.6, rough: 0.5 }); }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; k.box(Math.sin(a) * 0.56, 5.42, Math.cos(a) * 0.56, 0.62, 0.07, 1.35, '#8f3a24', { ry: a, rx: 0.62 }); }
}
