/**
 * Tiny signed-distance sculpting kit. A shape knows its distance function and a
 * bounding box; the mesher turns it into triangles at whatever density is asked for.
 */
export type V3 = [number, number, number];
type Dist = (x: number, y: number, z: number) => number;
const { min, max, abs, sqrt, hypot, sin, cos } = Math;

export class Shape {
  readonly d: Dist; readonly lo: V3; readonly hi: V3;
  constructor(d: Dist, lo: V3, hi: V3) { this.d = d; this.lo = lo; this.hi = hi; }

  at(ax: number, ay: number, az: number): Shape {
    const d = this.d;
    return new Shape((x, y, z) => d(x - ax, y - ay, z - az), [this.lo[0] + ax, this.lo[1] + ay, this.lo[2] + az], [this.hi[0] + ax, this.hi[1] + ay, this.hi[2] + az]);
  }
  /** Rotate by Euler angles, X first, then Y, then Z. */
  rot(rx: number, ry = 0, rz = 0): Shape {
    const a = cos(rx), b = sin(rx), c = cos(ry), e = sin(ry), f = cos(rz), g = sin(rz);
    // R = Rz * Ry * Rx
    const m = [f * c, f * e * b - g * a, f * e * a + g * b, g * c, g * e * b + f * a, g * e * a - f * b, -e, c * b, c * a];
    const d = this.d, lo: V3 = [1e9, 1e9, 1e9], hi: V3 = [-1e9, -1e9, -1e9];
    for (let i = 0; i < 8; i++) {
      const p = [i & 1 ? this.hi[0] : this.lo[0], i & 2 ? this.hi[1] : this.lo[1], i & 4 ? this.hi[2] : this.lo[2]];
      for (let k = 0; k < 3; k++) { const v = m[k * 3] * p[0] + m[k * 3 + 1] * p[1] + m[k * 3 + 2] * p[2]; lo[k] = min(lo[k], v); hi[k] = max(hi[k], v); }
    }
    return new Shape((x, y, z) => d(m[0] * x + m[3] * y + m[6] * z, m[1] * x + m[4] * y + m[7] * z, m[2] * x + m[5] * y + m[8] * z), lo, hi);
  }
  scale(s: number): Shape {
    const d = this.d;
    return new Shape((x, y, z) => d(x / s, y / s, z / s) * s, this.lo.map((v) => v * s) as V3, this.hi.map((v) => v * s) as V3);
  }
  /** Union; `k` is the blend radius. */
  or(o: Shape, k = 0): Shape {
    const a = this.d, b = o.d;
    const lo = this.lo.map((v, i) => min(v, o.lo[i])) as V3, hi = this.hi.map((v, i) => max(v, o.hi[i])) as V3;
    if (!k) return new Shape((x, y, z) => min(a(x, y, z), b(x, y, z)), lo, hi);
    return new Shape((x, y, z) => { const p = a(x, y, z), q = b(x, y, z), h = max(k - abs(p - q), 0) / k; return min(p, q) - h * h * k * 0.25; }, lo, hi);
  }
  cut(o: Shape, k = 0): Shape {
    const a = this.d, b = o.d;
    if (!k) return new Shape((x, y, z) => max(a(x, y, z), -b(x, y, z)), this.lo, this.hi);
    return new Shape((x, y, z) => { const p = a(x, y, z), q = -b(x, y, z), h = max(k - abs(p - q), 0) / k; return max(p, q) + h * h * k * 0.25; }, this.lo, this.hi);
  }
  and(o: Shape, k = 0): Shape {
    const a = this.d, b = o.d;
    const lo = this.lo.map((v, i) => max(v, o.lo[i])) as V3, hi = this.hi.map((v, i) => min(v, o.hi[i])) as V3;
    if (!k) return new Shape((x, y, z) => max(a(x, y, z), b(x, y, z)), lo, hi);
    return new Shape((x, y, z) => { const p = a(x, y, z), q = b(x, y, z), h = max(k - abs(p - q), 0) / k; return max(p, q) + h * h * k * 0.25; }, lo, hi);
  }
  grow(r: number): Shape {
    const d = this.d;
    return new Shape((x, y, z) => d(x, y, z) - r, this.lo.map((v) => v - r) as V3, this.hi.map((v) => v + r) as V3);
  }
  /** Curl a flat thing: raise it by kx·x² + kz·z². */
  curl(kx: number, kz = 0): Shape {
    const d = this.d, ex = kx * max(this.lo[0] ** 2, this.hi[0] ** 2), ez = kz * max(this.lo[2] ** 2, this.hi[2] ** 2);
    return new Shape((x, y, z) => d(x, y - kx * x * x - kz * z * z, z) * 0.8,
      [this.lo[0], this.lo[1] + min(0, ex) + min(0, ez), this.lo[2]], [this.hi[0], this.hi[1] + max(0, ex) + max(0, ez), this.hi[2]]);
  }
  /** Roughen the surface: fur, rock, cloth. */
  bump(amp: number, f: Dist): Shape {
    const d = this.d;
    return new Shape((x, y, z) => { const v = d(x, y, z); return v > amp * 4 ? v - amp : (v + amp * f(x, y, z)) * 0.8; }, this.lo.map((v) => v - amp) as V3, this.hi.map((v) => v + amp) as V3);
  }
}

export const sphere = (r: number) => new Shape((x, y, z) => sqrt(x * x + y * y + z * z) - r, [-r, -r, -r], [r, r, r]);
export const ell = (a: number, b: number, c: number) => new Shape((x, y, z) => {
  const k0 = hypot(x / a, y / b, z / c), k1 = hypot(x / (a * a), y / (b * b), z / (c * c));
  return k1 < 1e-6 ? -min(a, b, c) : (k0 * (k0 - 1)) / k1;
}, [-a, -b, -c], [a, b, c]);
/** Capsule from a to b whose radius goes from r1 to r2. */
export const cap = (a: V3, b: V3, r1: number, r2 = r1) => {
  const [ax, ay, az] = a, bx = b[0] - ax, by = b[1] - ay, bz = b[2] - az, l = bx * bx + by * by + bz * bz || 1e-9;
  const m = max(r1, r2);
  return new Shape((x, y, z) => {
    const px = x - ax, py = y - ay, pz = z - az, h = min(1, max(0, (px * bx + py * by + pz * bz) / l));
    const qx = px - bx * h, qy = py - by * h, qz = pz - bz * h;
    return sqrt(qx * qx + qy * qy + qz * qz) - (r1 + (r2 - r1) * h);
  }, a.map((v, i) => min(v, b[i]) - m) as V3, a.map((v, i) => max(v, b[i]) + m) as V3);
};
/** Smooth tube through points. */
export const tube = (pts: V3[], r1: number, r2 = r1, k = 0.02) => {
  const n = pts.length - 1; let s = cap(pts[0], pts[1], r1, r1 + (r2 - r1) / n);
  for (let i = 1; i < n; i++) s = s.or(cap(pts[i], pts[i + 1], r1 + ((r2 - r1) * i) / n, r1 + ((r2 - r1) * (i + 1)) / n), k);
  return s;
};
export const box = (a: number, b: number, c: number, r = 0.01) => new Shape((x, y, z) => {
  const px = abs(x) - a + r, py = abs(y) - b + r, pz = abs(z) - c + r;
  return hypot(max(px, 0), max(py, 0), max(pz, 0)) + min(max(px, py, pz), 0) - r;
}, [-a, -b, -c], [a, b, c]);
/** Upright cone section: radius r1 at the bottom, r2 at the top, half-height h. */
export const cone = (r1: number, r2: number, h: number, r = 0.01) => {
  const m = max(r1, r2), s = sqrt(1 + ((r2 - r1) / (2 * h)) ** 2);
  return new Shape((x, y, z) => {
    const px = (sqrt(x * x + z * z) - (r1 + ((r2 - r1) * (y + h)) / (2 * h))) / s + r, py = abs(y) - h + r;
    return min(max(px, py), 0) + hypot(max(px, 0), max(py, 0)) - r;
  }, [-m, -h, -m], [m, h, m]);
};
export const cyl = (rad: number, h: number, r = 0.01) => cone(rad, rad, h, r);
/** Ring lying flat around Y. */
export const ring = (R: number, r: number) => new Shape((x, y, z) => hypot(sqrt(x * x + z * z) - R, y) - r, [-R - r, -r, -R - r], [R + r, r, R + r]);
/** Everything on the -n side of a plane; only useful inside and()/cut(). */
export const half = (nx: number, ny: number, nz: number, o: number) => { const l = hypot(nx, ny, nz); return new Shape((x, y, z) => (x * nx + y * ny + z * nz) / l - o, [-9, -9, -9], [9, 9, 9]); };
/** Surface of revolution from a radius profile sampled at even heights. */
export const lathe = (prof: number[], h: number) => {
  const m = max(...prof), n = prof.length - 1;
  return new Shape((x, y, z) => {
    const t = min(1, max(0, y / h)) * n, i = min(n - 1, t | 0), f = t - i, u = f * f * (3 - 2 * f);
    const px = (sqrt(x * x + z * z) - (prof[i] + (prof[i + 1] - prof[i]) * u)) * 0.75, py = max(-y, y - h);
    return min(max(px, py), 0) + hypot(max(px, 0), max(py, 0));
  }, [-m, 0, -m], [m, h, m]);
};
/** n copies around Y. */
export const around = (n: number, f: (a: number, i: number) => Shape) => { let s = f(0, 0); for (let i = 1; i < n; i++) s = s.or(f((i / n) * Math.PI * 2, i)); return s; };

const hash = (x: number, y: number, z: number) => { let h = (x * 374761393 + y * 668265263 + z * 1274126177) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
export const noise: Dist = (x, y, z) => {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), f = x - i, g = y - j, h = z - k;
  const u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h), L = (a: number, b: number, t: number) => a + (b - a) * t;
  return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
};

// ---------------------------------------------------------------- parts

export type RGB = [number, number, number];
export interface Skin { bone: string; /** Second bone past the joint at `at`, heading `dir`. */ to?: string; at?: V3; dir?: V3; w?: number }
export interface Part {
  shape: Shape; color: RGB; skin: Skin; rough: number; metal: number; glow: number;
  paint?: (x: number, y: number, z: number, c: RGB) => void;
  /** Multiplies triangle density; below 1 for big plain surfaces. */
  fine: number;
  /** Largest cell allowed; set it to about two thirds of the thickness of thin curved sheets. */
  cell: number;
}
export interface PartOpts { rough?: number; metal?: number; glow?: number; paint?: Part['paint']; fine?: number; cell?: number }

export const hex = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };

export class Sculpt {
  parts: Part[] = [];
  add(skin: string | Skin, color: string, shape: Shape, o: PartOpts = {}) {
    this.parts.push({ shape, color: hex(color), skin: typeof skin === 'string' ? { bone: skin } : skin, rough: o.rough ?? 0.75, metal: o.metal ?? 0, glow: o.glow ?? 0, paint: o.paint, fine: o.fine ?? 1, cell: o.cell ?? 9 });
    return this;
  }
}
