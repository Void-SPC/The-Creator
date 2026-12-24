import type { Part, RGB, Shape } from './sdf.ts';

export interface MeshData {
  position: Float32Array; normal: Int16Array; color: Uint16Array; mat: Uint8Array;
  skinIndex: Uint8Array; skinWeight: Uint8Array; index: Uint32Array;
  tris: number;
}

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/**
 * Surface nets: one vertex per cell the surface passes through, then slid onto the
 * true surface along the gradient. Normals and occlusion come straight from the
 * distance field, so they stay smooth at any density.
 */
export function mesh(parts: Part[], cell: number, bones: string[], ao = true, thin = 2.4): MeshData {
  const P: number[] = [], N: number[] = [], C: number[] = [], M: number[] = [], SI: number[] = [], SW: number[] = [], I: number[] = [];
  const n3: RGB = [0, 0, 0], col: RGB = [0, 0, 0];
  for (const part of parts) {
    const s = part.shape, size = s.hi.map((v, i) => v - s.lo[i]);
    const small = Math.min(...size), big = Math.max(...size);
    const h = Math.min(cell, small / thin, big / (thin * 3.75), part.cell * part.fine) / part.fine;
    const base = P.length / 3;
    nets(s, h, P, I);
    const e = Math.min(h * 0.4, 0.004);
    for (let v = base; v < P.length / 3; v++) {
      let x = P[v * 3], y = P[v * 3 + 1], z = P[v * 3 + 2];
      for (let k = 0; k < 2; k++) {
        const d = grad(s, x, y, z, e, n3);
        const m = Math.max(-h * 0.7, Math.min(h * 0.7, d));
        x -= n3[0] * m; y -= n3[1] * m; z -= n3[2] * m;
      }
      grad(s, x, y, z, e, n3);
      P[v * 3] = x; P[v * 3 + 1] = y; P[v * 3 + 2] = z;
      N.push(n3[0] * 32767, n3[1] * 32767, n3[2] * 32767);
      col[0] = part.color[0]; col[1] = part.color[1]; col[2] = part.color[2];
      part.paint?.(x, y, z, col);
      const o = ao && !part.glow ? occlusion(parts, x, y, z, n3) : 1;
      // Shade toward a warm plum instead of black: keeps the cartoon palette alive.
      C.push(lin(col[0]) * (0.34 + 0.66 * o) * 65535, lin(col[1]) * (0.24 + 0.76 * o) * 65535, lin(col[2]) * (0.3 + 0.7 * o) * 65535);
      M.push(part.rough * 255, part.metal * 255, part.glow * 255, o * 255);
      const k = part.skin, a = bones.indexOf(k.bone), b = k.to ? bones.indexOf(k.to) : a;
      let w = 0;
      if (k.to && k.at && k.dir) {
        const t = ((x - k.at[0]) * k.dir[0] + (y - k.at[1]) * k.dir[1] + (z - k.at[2]) * k.dir[2]) / (k.w ?? 0.08) / 2 + 0.5;
        const c = Math.min(1, Math.max(0, t)); w = c * c * (3 - 2 * c);
      }
      const wb = Math.round(w * 255);
      SI.push(Math.max(0, a), Math.max(0, b), 0, 0); SW.push(255 - wb, wb, 0, 0);
    }
  }
  const clamp16 = Uint16Array.from(C, (v) => Math.min(65535, Math.max(0, v)));
  return {
    position: new Float32Array(P), normal: new Int16Array(N), color: clamp16, mat: Uint8Array.from(M, (v) => Math.min(255, Math.max(0, v))),
    skinIndex: new Uint8Array(SI), skinWeight: new Uint8Array(SW), index: new Uint32Array(I), tris: I.length / 3,
  };
}

function grad(s: Shape, x: number, y: number, z: number, e: number, out: RGB): number {
  const d = s.d, a = d(x + e, y - e, z - e), b = d(x - e, y - e, z + e), c = d(x - e, y + e, z - e), f = d(x + e, y + e, z + e);
  const gx = a - b - c + f, gy = -a - b + c + f, gz = -a + b - c + f, l = Math.hypot(gx, gy, gz) || 1;
  out[0] = gx / l; out[1] = gy / l; out[2] = gz / l;
  return (a + b + c + f) / 4;
}

function occlusion(parts: Part[], x: number, y: number, z: number, n: RGB): number {
  let sum = 0;
  for (const [t, w] of [[0.035, 1], [0.09, 0.9], [0.2, 0.55]]) {
    const px = x + n[0] * t, py = y + n[1] * t, pz = z + n[2] * t;
    let d = t;
    for (const p of parts) {
      const { lo, hi } = p.shape;
      if (px < lo[0] - d || py < lo[1] - d || pz < lo[2] - d || px > hi[0] + d || py > hi[1] + d || pz > hi[2] + d) continue;
      const v = p.shape.d(px, py, pz);
      if (v < d) d = v;
    }
    sum += (w * (t - Math.max(d, 0))) / t;
  }
  return Math.max(0, 1 - sum * 0.42);
}

function nets(s: Shape, h: number, P: number[], I: number[]) {
  const B = 4, pad = h * 1.6, o = s.lo.map((v) => v - pad);
  const n = s.hi.map((v, i) => Math.ceil((v + pad - o[i]) / h / B) * B + B);
  const [nx, ny, nz] = n, sx = nx + 1, sxy = sx * (ny + 1);
  const g = new Float32Array(sxy * (nz + 1)).fill(NaN), id = new Int32Array(sxy * (nz + 1)).fill(-1);
  const at = (i: number, j: number, k: number) => {
    const q = i + j * sx + k * sxy, v = g[q];
    return v === v ? v : (g[q] = s.d(o[0] + i * h, o[1] + j * h, o[2] + k * h));
  };
  const reach = B * h * 0.87 * 1.35 + h;
  const cells: number[] = [];
  for (let bk = 0; bk < nz; bk += B) for (let bj = 0; bj < ny; bj += B) for (let bi = 0; bi < nx; bi += B) {
    if (Math.abs(at(bi + 2, bj + 2, bk + 2)) > reach) continue;
    for (let k = bk; k < bk + B; k++) for (let j = bj; j < bj + B; j++) for (let i = bi; i < bi + B; i++) {
      let mask = 0;
      for (let c = 0; c < 8; c++) if (at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)) < 0) mask |= 1 << c;
      if (mask === 0 || mask === 255) continue;
      let x = 0, y = 0, z = 0, m = 0;
      for (let c = 0; c < 8; c++) for (let ax = 1; ax <= 4; ax <<= 1) {
        if (c & ax) continue;
        const e = c | ax;
        if (((mask >> c) & 1) === ((mask >> e) & 1)) continue;
        const va = at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2)), vb = at(i + (e & 1), j + ((e >> 1) & 1), k + (e >> 2)), t = va / (va - vb);
        x += (c & 1) + (ax === 1 ? t : 0); y += ((c >> 1) & 1) + (ax === 2 ? t : 0); z += (c >> 2) + (ax === 4 ? t : 0); m++;
      }
      id[i + j * sx + k * sxy] = P.length / 3;
      P.push(o[0] + (i + x / m) * h, o[1] + (j + y / m) * h, o[2] + (k + z / m) * h);
      cells.push(i, j, k);
    }
  }
  for (let c = 0; c < cells.length; c += 3) {
    const i = cells[c], j = cells[c + 1], k = cells[c + 2], q = i + j * sx + k * sxy, v0 = at(i, j, k) < 0;
    for (let ax = 0; ax < 3; ax++) {
      const v1 = at(i + (ax === 0 ? 1 : 0), j + (ax === 1 ? 1 : 0), k + (ax === 2 ? 1 : 0)) < 0;
      if (v0 === v1) continue;
      const u = ax === 0 ? sx : ax === 1 ? sxy : 1, w = ax === 0 ? sxy : ax === 1 ? 1 : sx;
      const a = id[q], b = id[q - u], d = id[q - u - w], e = id[q - w];
      if (a < 0 || b < 0 || d < 0 || e < 0) continue;
      if (v0) I.push(a, b, d, a, d, e); else I.push(a, d, b, a, e, d);
    }
  }
}
