import type { BrawlerId } from '../sim/brawlers.ts';
import { dillo, hvat, iskra, tonk } from './newcomers.ts';
import { dress } from './outfits.ts';
import { Sculpt, around, box, cap, cone, cyl, ell, half, hex, lathe, noise, ring, sphere, tube, type RGB, type Shape, type Skin, type V3 } from './sdf.ts';

/** Bone order is the skinning index order. Everyone faces +Z; their right hand is at -X. */
export const BONES = ['hips', 'chest', 'head', 'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR', 'coat', 'tail', 'weapon'];
export const PARENT: Record<string, string | null> = {
  hips: null, chest: 'hips', head: 'chest', armL: 'chest', foreL: 'armL', handL: 'foreL', armR: 'chest', foreR: 'armR', handR: 'foreR',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', thighR: 'hips', shinR: 'thighR', footR: 'shinR', coat: 'hips', tail: 'head', weapon: 'chest',
};

export interface Joints { hips: V3; chest: V3; head: V3; arm: V3; fore: V3; hand: V3; thigh: V3; shin: V3; foot: V3; coat: V3; tail: V3; weapon: V3 }
export interface Hold {
  /** Rest place of the weapon, relative to the body at bind height. */
  pos: V3; yaw: number; pitch: number;
  /** Grips in weapon space; without `left` that arm swings freely. */
  right: V3; left?: V3;
  /** Muzzle in weapon space. */
  muzzle: V3; throws: boolean;
}
export interface Rig { joints: Joints; hold: Hold; scale: number; stride: number; sway: number }
export interface Model extends Rig { sculpt: Sculpt }

export const HUMAN: Joints = {
  hips: [0, 0.56, 0], chest: [0, 0.68, 0], head: [0, 1.08, 0], arm: [0.25, 1.0, 0], fore: [0.42, 0.8, -0.02], hand: [0.55, 0.62, 0.05],
  thigh: [0.12, 0.55, 0], shin: [0.135, 0.32, 0.015], foot: [0.14, 0.1, -0.01], coat: [0, 0.6, -0.1], tail: [0, 1.2, -0.25], weapon: [0, 1, 1.5],
};
export const mix = (c: RGB, h: string | RGB, t: number) => { const b = typeof h === 'string' ? hex(h) : h; t = Math.min(1, Math.max(0, t)); for (let i = 0; i < 3; i++) c[i] += (b[i] - c[i]) * t; };
export const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
export const both = (f: (s: 1 | -1, k: 'L' | 'R') => void) => { f(1, 'L'); f(-1, 'R'); };
export const m = (v: V3, s: number): V3 => [v[0] * s, v[1], v[2]];
export const dir = (a: V3, b: V3): V3 => { const l = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; };
export const bend = (a: string, b: string, p: V3, d: V3, w = 0.07): Skin => ({ bone: a, to: b, at: p, dir: d, w });

/** Cloth: darker hem, a little weave so big areas are not flat. */
export const cloth = (dark: string, y0: number, y1: number, weave = 0.05) => (x: number, y: number, z: number, c: RGB) => {
  mix(c, dark, (1 - step(y0, y1, y)) * 0.75);
  const n = 1 + weave * noise(x * 26, y * 26, z * 26); c[0] *= n; c[1] *= n; c[2] *= n;
};
export const leather = (x: number, y: number, z: number, c: RGB) => { const n = 1 + 0.1 * noise(x * 18, y * 18, z * 18); c[0] *= n; c[1] *= n; c[2] *= n; };
export const dusty = (x: number, y: number, z: number, c: RGB) => { leather(x, y, z, c); mix(c, '#d9a066', (1 - step(0, 0.14, y)) * 0.55); };

// ---------------------------------------------------------------- shared anatomy

export function arms(s: Sculpt, j: Joints, o: { sleeve: string; dark: string; r: number; cuff?: string; glove: string; bare?: string; hand?: number; metal?: boolean }) {
  both((k, L) => {
    const a = m(j.arm, k), e = m(j.fore, k), h = m(j.hand, k), d = dir(a, h), d2 = dir(e, h), r = o.r;
    const skin = bend('arm' + L, 'fore' + L, e, d);
    const wrist: V3 = [h[0] - d2[0] * 0.05, h[1] - d2[1] * 0.05, h[2] - d2[2] * 0.05];
    if (o.bare) {
      s.add(skin, o.bare, cap(a, e, r * 0.95, r * 0.8).or(cap(e, wrist, r * 0.8, r * 0.62), 0.04), { rough: 0.65 });
      s.add(skin, o.sleeve, cap(a, [a[0] + (e[0] - a[0]) * 0.75, a[1] + (e[1] - a[1]) * 0.75, a[2] + (e[2] - a[2]) * 0.75], r * 1.18, r * 1.12), { paint: cloth(o.dark, e[1], a[1]) });
    } else s.add(skin, o.sleeve, cap(a, e, r * 1.12, r).or(cap(e, wrist, r, r * 0.9), 0.05).bump(0.007, (x, y, z) => noise(x * 11, y * 16, z * 11)), { paint: cloth(o.dark, h[1], a[1]), metal: o.metal ? 0.8 : 0, rough: o.metal ? 0.35 : 0.8 });
    if (o.cuff) { const c: V3 = [wrist[0] - d2[0] * 0.035, wrist[1] - d2[1] * 0.035, wrist[2] - d2[2] * 0.035]; s.add('fore' + L, o.cuff, cap(c, wrist, r * 1.12, r * 1.2), { rough: 0.7 }); }
    hand(s, 'hand' + L, h, k, o.glove, o.hand ?? 1);
  });
}
/** A chunky cartoon fist, thumb forward. */
export function hand(s: Sculpt, bone: string, h: V3, k: number, color: string, q: number) {
  let g: Shape = ell(0.068, 0.075, 0.062);
  for (let i = 0; i < 4; i++) { const z = 0.045 - i * 0.031; g = g.or(tube([[0.035, -0.03, z], [0.03, -0.088, z], [-0.028, -0.082, z]], 0.024, 0.021, 0.012), 0.016); }
  g = g.or(tube([[-0.01, 0.0, 0.055], [-0.035, -0.045, 0.07], [-0.045, -0.078, 0.05]], 0.026, 0.022), 0.02);
  if (k < 0) { const d = g.d; g = new (g.constructor as typeof Shape)((x, y, z) => d(-x, y, z), [-g.hi[0], g.lo[1], g.lo[2]], [-g.lo[0], g.hi[1], g.hi[2]]); }
  s.add(bone, color, g.scale(q).at(h[0], h[1], h[2]), { rough: 0.7, paint: leather });
}
export function legs(s: Sculpt, j: Joints, o: { pants: string; dark: string; r: number; boot: string; sole: string; size?: number; spur?: boolean; stripe?: string }) {
  both((k, L) => {
    const a = m(j.thigh, k), e = m(j.shin, k), f = m(j.foot, k), r = o.r, q = o.size ?? 1;
    const st = o.stripe;
    s.add(bend('thigh' + L, 'shin' + L, e, [0, -1, 0], 0.06), o.pants, cap(a, e, r * 1.15, r * 0.95).or(cap(e, [f[0], f[1] + 0.06, f[2]], r * 0.95, r * 0.85), 0.04).bump(0.006, (x, y, z) => noise(x * 9, y * 18, z * 9)), {
      paint: (x, y, z, c) => { cloth(o.dark, f[1], a[1])(x, y, z, c); if (st && (x - a[0]) * k > r * 0.72) mix(c, st, 0.9); },
    });
    const boot = cone(0.074, 0.098, 0.085, 0.02).at(0, 0.1, -0.01).or(cap([0, 0.0, 0], [0, -0.018, 0.13], 0.072, 0.066), 0.05).and(half(0, -1, 0, 0.078), 0.02);
    s.add('foot' + L, o.boot, boot.scale(q).at(f[0], f[1], f[2]), { paint: dusty, rough: 0.55 });
    s.add('foot' + L, o.sole, cap([0, 0, -0.045], [0, 0, 0.135], 0.076, 0.07).and(box(0.2, 0.017, 0.3).at(0, 0, 0), 0.01).or(box(0.05, 0.022, 0.036, 0.008).at(0, -0.012, -0.055)).scale(q).at(f[0], f[1] - 0.078 * q, f[2]), { paint: dusty });
    if (o.spur) s.add('foot' + L, '#e8b64a', around(7, (t) => cap([0, 0, 0], [0, Math.cos(t) * 0.034, Math.sin(t) * 0.034], 0.007, 0.003)).or(cap([0, 0, 0], [0, 0.005, 0.05], 0.009)).at(f[0], f[1] - 0.01, f[2] - 0.12), { metal: 0.9, rough: 0.3 });
  });
}
interface Eye { iris: string; lid: string; r?: number; lidY?: number; tilt?: number; look?: [number, number]; white?: string; bone?: string; yaw?: number; lower?: boolean }
export function eyes(s: Sculpt, x: number, y: number, z: number, o: Eye) {
  const r = o.r ?? 0.075, b = o.bone ?? 'head', [lx, ly] = o.look ?? [0, 0];
  both((k) => {
    const put = (h: Shape) => h.rot(0, k * (o.yaw ?? 0.22), 0).at(x * k, y, z);
    const ball = ell(r, r * 1.15, r * 0.62), zc = (rad: number, dx = 0, dy = 0) => cyl(rad, 0.5).rot(Math.PI / 2).at(-k * r * 0.12 + lx * r + dx, ly * r + dy, 0.5);
    s.add(b, o.white ?? '#fffaf0', put(ball), { rough: 0.25 });
    s.add(b, o.iris, put(ball.grow(0.0035).and(zc(r * 0.6))), { rough: 0.2, paint: (_x, yy, _z, c) => mix(c, '#ffffff', (1 - step(y - r * 0.5, y + r * 0.1, yy)) * 0.35) });
    s.add(b, '#17101a', put(ball.grow(0.006).and(zc(r * 0.36))), { rough: 0.1 });
    s.add(b, '#ffffff', put(sphere(r * 0.17).at(-k * r * 0.12 + r * 0.24 + lx * r, r * 0.32 + ly * r, r * 0.6)), { glow: 0.6 });
    s.add(b, o.lid, put(ball.grow(0.013).and(half(k * (o.tilt ?? 0) , -1, 0, -r * (o.lidY ?? 0.45)), 0.006)), { rough: 0.7 });
    if (o.lower) s.add(b, o.lid, put(ball.grow(0.011).and(half(0, 1, 0, -r * 0.72), 0.006)), { rough: 0.7 });
  });
}
export function brows(s: Sculpt, x: number, y: number, z: number, color: string, len: number, tilt: number, r: number, bone = 'head') {
  both((k) => s.add(bone, color, tube([[(x - len) * k, y - tilt, z + 0.012], [x * k, y + 0.012, z + 0.008], [(x + len) * k, y + tilt * 0.4, z - 0.04]], r, r * 0.55)));
}
interface Hat { brim: number; brimZ?: number; curl: number; droop?: number; r1: number; r2: number; h: number; color: string; dark: string; band: string; pinch?: boolean; tilt?: [number, number]; at: V3; flat?: boolean; bone?: string }
export function hat(s: Sculpt, o: Hat) {
  const b = o.bone ?? 'head', [tx, tz] = o.tilt ?? [0, 0], put = (h: Shape) => h.rot(tx, 0, tz).at(...o.at), bz = (o.brimZ ?? o.brim) / o.brim;
  const felt = { rough: 0.85, paint: (x: number, y: number, z: number, c: RGB) => { cloth(o.dark, o.at[1] - 0.05, o.at[1] + o.h * 0.6, 0.06)(x, y, z, c); } };
  const disc = ell(o.brim, 0.03, o.brim * bz).or(ring(o.brim * 0.955, 0.017).and(sphere(5)));
  s.add(b, o.color, put((bz === 1 ? disc : ell(o.brim, 0.032, o.brim * bz)).curl(o.curl, -(o.droop ?? 0.12))), { ...felt, cell: 0.024 });
  let crown = cone(o.r1, o.r2, o.h / 2, o.flat ? 0.02 : 0.06).at(0, o.h / 2 - 0.02, 0);
  if (o.pinch) crown = crown.cut(cap([0, o.h + 0.05, -o.r2], [0, o.h + 0.03, o.r2 * 1.3], 0.065), 0.09)
    .cut(sphere(0.09).at(o.r1 * 0.95, o.h * 0.86, o.r1 * 0.75), 0.09).cut(sphere(0.09).at(-o.r1 * 0.95, o.h * 0.86, o.r1 * 0.75), 0.09);
  s.add(b, o.color, put(crown), felt);
  const by = 0.05, br = o.r1 + ((o.r2 - o.r1) * by) / o.h + 0.012;
  s.add(b, o.band, put(cyl(br, 0.034, 0.012).at(0, by, 0)), { rough: 0.6 });
}
export const star = (r: number, t: number) => {
  let g: Shape = cyl(r * 0.42, t);
  for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; g = g.or(cone(r * 0.36, 0.004, r * 0.36, 0.003).at(0, r * 0.64, 0).rot(-Math.PI / 2, 0, 0).at(0, 0, 0).rot(0, a, 0).and(box(1, t, 1, 0.002))); }
  return g.or(around(5, (a) => sphere(t * 1.7).at(Math.sin(a) * -r * 0.98, 0, -Math.cos(a) * r * 0.98)));
};
export const wood = (dark: string, f = 14) => (x: number, y: number, z: number, c: RGB) => mix(c, dark, 0.5 + 0.5 * Math.sin((x + y) * f * 6 + 3 * noise(x * 8, y * 8, z * 3)));

// ---------------------------------------------------------------- Marta, the sheriff

function marta(): Model {
  const s = new Sculpt(), j = HUMAN, SK = '#f2b48c', HAIR = '#8a3b1c';
  legs(s, j, { pants: '#3a4a7c', dark: '#26305a', r: 0.1, boot: '#8b4a24', sole: '#3d2116', spur: true });
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0]), '#fff3dc', ell(0.19, 0.24, 0.145).at(0, 0.88, 0).or(ell(0.175, 0.12, 0.14).at(0, 0.6, 0), 0.1), { paint: cloth('#d9b89a', 0.6, 0.9) });
  // Vest: the torso shell, open at the front.
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0]), '#2f7fc4', ell(0.215, 0.25, 0.17).at(0, 0.87, 0).or(ell(0.19, 0.12, 0.155).at(0, 0.66, 0), 0.08)
    .cut(cone(0.05, 0.15, 0.3).at(0, 0.98, 0.2), 0.02).cut(half(0, 1, 0, 0.62), 0.02).cut(box(0.012, 0.4, 0.2).at(0, 0.7, 0.2)), { paint: cloth('#1d4f8c', 0.6, 0.95) });
  for (const y of [0.68, 0.76]) s.add('chest', '#f5c451', sphere(0.018).at(0.035, y, 0.165), { metal: 0.9, rough: 0.25 });
  s.add('chest', '#ffd35c', star(0.072, 0.012).rot(Math.PI / 2, 0.42, 0).at(0.115, 0.93, 0.165), { metal: 0.85, rough: 0.25 });
  // Belt, holster, coiled lasso.
  s.add('hips', '#6b3416', cyl(0.192, 0.034, 0.012).at(0, 0.585, 0).and(ell(0.198, 1, 0.165)), { paint: leather, rough: 0.5 });
  s.add('hips', '#ffd35c', box(0.046, 0.038, 0.014, 0.01).cut(box(0.024, 0.017, 0.1)).at(0, 0.585, 0.163), { metal: 0.9, rough: 0.25 });
  s.add('hips', '#7a3d1b', cone(0.032, 0.056, 0.095, 0.02).at(-0.2, 0.5, 0.02), { paint: leather, rough: 0.5 });
  for (let i = 0; i < 3; i++) s.add('coat', '#e2b872', ring(0.085 - i * 0.006, 0.014).rot(0, 0, 1.35 + i * 0.12).at(0.215 + i * 0.014, 0.5, -0.02), { paint: (x, y, z, c) => mix(c, '#a87a3c', 0.5 + 0.5 * Math.sin((Math.atan2(z + 0.02, y - 0.5) * 26) + x * 40)) });
  arms(s, j, { sleeve: '#fff3dc', dark: '#d9b89a', r: 0.066, cuff: '#2f7fc4', glove: '#a65a2a' });
  // Neckerchief.
  s.add('chest', '#e23b3b', ring(0.105, 0.05).rot(0.15, 0, 0).at(0, 1.075, 0.01).or(cone(0.012, 0.1, 0.08, 0.012).and(box(0.2, 0.2, 0.035)).rot(-0.35, 0, 0).at(0, 1.0, 0.15), 0.05).bump(0.008, (x, y, z) => noise(x * 20, y * 20, z * 20)), { paint: (x, y, z, c) => { if (Math.hypot(((x * 22) % 1 + 1) % 1 - 0.5, ((y * 22) % 1 + 1) % 1 - 0.5) < 0.2 && z > 0) mix(c, '#ffffff', 0.9); } });
  // Head.
  s.add('head', SK, ell(0.25, 0.255, 0.235).at(0, 1.36, 0.02).or(ell(0.15, 0.1, 0.13).at(0, 1.185, 0.08), 0.12).or(sphere(0.035).at(0, 1.3, 0.265), 0.045).or(sphere(0.05).at(0.255, 1.33, 0.0), 0.02).or(sphere(0.05).at(-0.255, 1.33, 0.0), 0.02)
    .or(cap([0, 1.05, 0], [0, 1.15, 0], 0.085), 0.05), { rough: 0.6, paint: (x, y, z, c) => {
    for (const k of [1, -1]) mix(c, '#ec7c63', (1 - step(0.02, 0.085, Math.hypot(x - 0.15 * k, y - 1.27, (z - 0.2) * 0.6))) * 0.65);
    for (const [fx, fy] of [[0.12, 1.295], [0.15, 1.275], [0.175, 1.3], [0.045, 1.305]]) for (const k of [1, -1]) if (z > 0.1 && Math.hypot(x - fx * k, y - fy) < 0.0075) mix(c, '#b5613a', 0.8);
  }, fine: 1.4 });
  eyes(s, 0.095, 1.375, 0.205, { iris: '#2f9e6b', lid: '#dd9a72', r: 0.066, lidY: 0.52, tilt: 0.18 });
  both((k) => s.add('head', '#3a1c14', tube([[0.04 * k, 1.425, 0.262], [0.1 * k, 1.447, 0.255], [0.165 * k, 1.42, 0.215], [0.19 * k, 1.435, 0.195]], 0.007, 0.01)));
  brows(s, 0.1, 1.475, 0.235, HAIR, 0.055, 0.012, 0.016);
  s.add('head', '#a8382f', tube([[-0.055, 1.212, 0.236], [-0.01, 1.198, 0.243], [0.045, 1.208, 0.238], [0.08, 1.235, 0.222]], 0.012, 0.008));
  // Hair: cap, fringe and a long braid.
  s.add('head', HAIR, ell(0.275, 0.265, 0.26).at(0, 1.4, -0.03).cut(ell(0.225, 0.3, 0.3).at(0, 1.28, 0.2), 0.04).cut(half(0, 1, 0, 1.17), 0.03)
    .or(tube([[0.03, 1.55, 0.2], [0.13, 1.51, 0.215], [0.225, 1.41, 0.15], [0.245, 1.27, 0.09]], 0.05, 0.02, 0.04), 0.03).or(tube([[0.0, 1.55, 0.2], [-0.13, 1.52, 0.2], [-0.23, 1.4, 0.14], [-0.25, 1.24, 0.07]], 0.05, 0.018, 0.04), 0.03)
    .bump(0.009, (x, y, z) => Math.sin(Math.atan2(x, z) * 34 + y * 6)), { rough: 0.5, paint: (x, y, z, c) => mix(c, '#d9713a', 0.3 + 0.35 * noise(x * 9, y * 3, z * 9)) });
  let braid: Shape = sphere(0.07).at(0, 1.2, -0.25);
  for (let i = 1; i < 8; i++) braid = braid.or(ell(0.062 - i * 0.0035, 0.046, 0.05 - i * 0.002).rot(0, 0, i % 2 ? 0.5 : -0.5).at(i % 2 ? 0.018 : -0.018, 1.2 - i * 0.062, -0.27 - i * 0.004), 0.012);
  s.add('tail', HAIR, braid.bump(0.004, (x, y, z) => Math.sin((x + y) * 160)), { rough: 0.5, paint: (x, y, z, c) => mix(c, '#d9713a', 0.35 + 0.4 * noise(x * 30, y * 30, z * 30)) });
  s.add('tail', '#e23b3b', ring(0.03, 0.016).at(0, 0.76, -0.298).or(cone(0.045, 0.014, 0.035).at(0, 0.715, -0.3)));
  hat(s, { brim: 0.47, brimZ: 0.42, curl: 0.62, r1: 0.245, r2: 0.2, h: 0.3, color: '#f7e3bd', dark: '#c99a63', band: '#7a3d1b', pinch: true, tilt: [-0.13, 0.06], at: [0, 1.56, 0.0] });
  s.add('head', '#ffd35c', star(0.05, 0.01).rot(Math.PI / 2 - 0.2, 0, 0.06).at(-0.015, 1.65, 0.248), { metal: 0.85, rough: 0.25 });
  revolver(s, j.weapon);
  return { sculpt: s, joints: j, scale: 0.88, stride: 1, sway: 1, hold: { pos: [-0.27, 0.95, 0.44], yaw: 0, pitch: 0, right: [0, -0.02, 0], muzzle: [0, 0.075, 0.46], throws: false } };
}
function revolver(s: Sculpt, w: V3) {
  const a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o), steel = { metal: 0.85, rough: 0.3 };
  a('#8d4a22', cap([0, 0.015, -0.01], [0, -0.1, -0.055], 0.034, 0.042).and(box(0.03, 0.3, 0.3, 0.02), 0.01), { rough: 0.4, paint: wood('#5d2c12') });
  a('#aeb9c9', box(0.032, 0.05, 0.1, 0.02).at(0, 0.055, 0.045).or(cap([0, 0.09, -0.05], [0, 0.13, -0.085], 0.014), 0.01), steel);
  a('#c4cedb', cyl(0.057, 0.055, 0.012).cut(around(6, (t) => cap([Math.cos(t) * 0.058, -1, Math.sin(t) * 0.058], [Math.cos(t) * 0.058, 1, Math.sin(t) * 0.058], 0.014))).rot(Math.PI / 2).at(0, 0.062, 0.06), steel);
  a('#aeb9c9', cyl(0.028, 0.165, 0.006).cut(cyl(0.015, 0.2)).rot(Math.PI / 2).at(0, 0.082, 0.295).or(box(0.012, 0.018, 0.15, 0.006).at(0, 0.045, 0.27), 0.01).or(box(0.006, 0.02, 0.014, 0.003).at(0, 0.115, 0.44)), steel);
  a('#e8b64a', cyl(0.033, 0.014, 0.005).rot(Math.PI / 2).at(0, 0.082, 0.445).or(ring(0.034, 0.008).rot(0, 0, Math.PI / 2).at(0, -0.005, 0.045)), { metal: 0.9, rough: 0.25 });
}

// ---------------------------------------------------------------- Tuz, the card sharp

function tuz(): Model {
  const s = new Sculpt(), j: Joints = { ...HUMAN, arm: [0.24, 1.02, 0], tail: [0, 1.12, -0.18] }, SK = '#d99a6c', COAT = '#33263f';
  legs(s, j, { pants: '#4a4458', dark: '#2b2735', r: 0.092, boot: '#2a1c22', sole: '#120c10', stripe: '#b03060' });
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0]), '#c2355f', ell(0.18, 0.25, 0.14).at(0, 0.88, 0.01).or(ell(0.165, 0.12, 0.135).at(0, 0.62, 0), 0.1), { rough: 0.5, paint: (x, y, z, c) => { cloth('#7c1c3c', 0.6, 0.95)(x, y, z, c); if (Math.abs(((x * 9 + y * 9) % 1 + 1) % 1 - 0.5) + Math.abs(((x * 9 - y * 9) % 1 + 1) % 1 - 0.5) < 0.2) mix(c, '#ffcf66', 0.7); } });
  for (const y of [0.7, 0.78, 0.86]) s.add('chest', '#ffd35c', sphere(0.015).at(0, y, 0.155), { metal: 0.9, rough: 0.25 });
  // Long coat: open shell plus swinging tails.
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0]), COAT, ell(0.22, 0.27, 0.175).at(0, 0.89, -0.005).or(ell(0.195, 0.14, 0.17).at(0, 0.64, -0.005), 0.08).cut(cone(0.07, 0.14, 0.32).at(0, 0.82, 0.19), 0.02), { paint: cloth('#1c1426', 0.5, 1) });
  both((k) => s.add('coat', COAT, cone(0.2, 0.12, 0.2, 0.02).and(box(0.13, 0.3, 0.035, 0.03).at(0.1 * k, 0, -0.13), 0.02).rot(0.12, 0, 0).at(0.0, 0.42, -0.02).bump(0.01, (x, y, z) => Math.sin(x * 40)), { paint: (x, y, z, c) => { cloth('#1c1426', 0.25, 0.6)(x, y, z, c); if (y < 0.265) mix(c, '#c2355f', 1); } }));
  both((k) => s.add('chest', '#c2355f', box(0.045, 0.13, 0.014, 0.012).rot(-0.12, k * 0.45, k * 0.28).at(0.105 * k, 0.95, 0.148), { rough: 0.5 }));
  arms(s, j, { sleeve: COAT, dark: '#1c1426', r: 0.068, cuff: '#c2355f', glove: '#f3ead8' });
  s.add('head', SK, ell(0.235, 0.255, 0.225).at(0, 1.36, 0.01).or(ell(0.13, 0.11, 0.12).at(0, 1.18, 0.07), 0.12).or(sphere(0.034).at(0, 1.32, 0.245), 0.05).or(sphere(0.048).at(0.24, 1.34, -0.01), 0.02).or(sphere(0.048).at(-0.24, 1.34, -0.01), 0.02).or(cap([0, 1.05, 0], [0, 1.15, 0], 0.08), 0.05), { rough: 0.6 });
  // Bandit's mask.
  s.add('head', '#e0445f', ell(0.255, 0.27, 0.25).at(0, 1.35, 0.01).or(ell(0.15, 0.13, 0.145).at(0, 1.17, 0.075), 0.12).or(sphere(0.04).at(0, 1.3, 0.255), 0.06).and(half(0, 1, 0, 1.315), 0.015).or(cone(0.004, 0.15, 0.1, 0.01).and(box(0.3, 0.3, 0.07)).rot(-0.25, 0, 0).at(0, 1.03, 0.15), 0.06).bump(0.008, (x, y, z) => noise(x * 14, y * 14, z * 14)), {
    paint: (x, y, z, c) => { cloth('#94203c', 0.95, 1.25)(x, y, z, c); const u = Math.atan2(x, z) * 5.5, v = y * 13; const a = ((u % 1) + 1) % 1 - 0.5, b = ((v % 1) + 1) % 1 - 0.5; if (Math.hypot(a, b) < 0.17) mix(c, '#fff0e0', 0.95); if (y > 1.292 && y < 1.303) mix(c, '#fff0e0', 0.9); }, fine: 1.3 });
  s.add('tail', '#e0445f', sphere(0.045).at(0, 1.2, -0.26).or(tube([[0, 1.2, -0.27], [0.06, 1.12, -0.31], [0.1, 1.0, -0.32]], 0.03, 0.038), 0.02).or(tube([[0, 1.2, -0.27], [-0.05, 1.1, -0.32], [-0.07, 0.96, -0.34]], 0.03, 0.036), 0.02));
  eyes(s, 0.09, 1.385, 0.19, { iris: '#c98a1c', lid: '#b9784e', r: 0.06, lidY: 0.22, tilt: 0.4, lower: true });
  brows(s, 0.095, 1.455, 0.222, '#2a1a1c', 0.055, 0.03, 0.017);
  s.add('head', '#2a1a1c', ell(0.258, 0.25, 0.25).at(0, 1.4, -0.04).cut(ell(0.215, 0.3, 0.28).at(0, 1.28, 0.2), 0.03).cut(half(0, 1, 0, 1.18), 0.02).bump(0.01, (x, y, z) => Math.sin(Math.atan2(x, z) * 26 + y * 14)), { rough: 0.4 });
  hat(s, { brim: 0.43, curl: 0.18, droop: -0.05, r1: 0.238, r2: 0.215, h: 0.2, color: '#2d2236', dark: '#17101f', band: '#c2355f', flat: true, tilt: [-0.1, -0.14], at: [0, 1.555, 0] });
  s.add('head', '#fffaf0', box(0.042, 0.062, 0.006, 0.004).rot(-0.12, 0.55, -0.3).at(0.135, 1.68, 0.205), { rough: 0.4, paint: (x, y, z, c) => { if (Math.abs(x - 0.135) * 1.2 + Math.abs(y - 1.68) < 0.024) mix(c, '#d42a44', 1); } });
  cards(s, j.weapon);
  return { sculpt: s, joints: j, scale: 0.88, stride: 1.1, sway: 1, hold: { pos: [-0.36, 0.86, 0.34], yaw: 0, pitch: 0, right: [0, 0, 0], muzzle: [0, 0.05, 0.1], throws: true } };
}
function cards(s: Sculpt, w: V3) {
  for (let i = 0; i < 5; i++) {
    const a = (i - 2) * 0.3;
    s.add('weapon', '#fffaf0', box(0.056, 0.082, 0.0065, 0.004).at(0, 0.11, 0).rot(0, 0, -a).at(w[0], w[1] - 0.01, w[2] + 0.05 + i * 0.012), {
      rough: 0.35, paint: (x, y, z, c) => {
        const px = x - w[0], py = y - w[1] + 0.01, u = px * Math.cos(a) - py * Math.sin(a), v = px * Math.sin(a) + py * Math.cos(a) - 0.11;
        if (z < w[2] + 0.05 + i * 0.012) { mix(c, '#c2355f', 1); if ((Math.floor(u * 60) + Math.floor(v * 60)) & 1) mix(c, '#7c1c3c', 0.8); if (Math.abs(u) > 0.046 || Math.abs(v) > 0.072) mix(c, '#fffaf0', 1); }
        else if (Math.abs(u) * 1.25 + Math.abs(v) < 0.034) mix(c, i % 2 ? '#d42a44' : '#1b1722', 1);
        else if (Math.hypot(Math.abs(u) - 0.038, Math.abs(v) - 0.062) < 0.011) mix(c, i % 2 ? '#d42a44' : '#1b1722', 1);
      },
    });
  }
}

// ---------------------------------------------------------------- Barney, the bison

function barney(): Model {
  const s = new Sculpt(), FUR = '#7a4524', DK = '#4a2714';
  const j: Joints = { hips: [0, 0.56, 0], chest: [0, 0.7, 0], head: [0, 1.12, 0.14], arm: [0.39, 1.04, 0.02], fore: [0.58, 0.8, -0.02], hand: [0.69, 0.58, 0.08], thigh: [0.17, 0.52, 0], shin: [0.185, 0.3, 0.02], foot: [0.19, 0.1, -0.02], coat: [0, 0.6, -0.2], tail: [0, 0.62, -0.28], weapon: [0, 1, 1.7] };
  const fur = (x: number, y: number, z: number, c: RGB) => { mix(c, '#b4703a', 0.35 + 0.5 * noise(x * 14, y * 7, z * 14)); mix(c, DK, (1 - step(0.5, 1.0, y)) * 0.4); };
  const shag = (f: number) => (x: number, y: number, z: number) => noise(x * f, y * f * 0.55, z * f) * 0.7 + noise(x * f * 2.3, y * f, z * f * 2.3) * 0.5;
  both((k, L) => {
    const a = m(j.thigh, k), e = m(j.shin, k), f = m(j.foot, k);
    s.add(bend('thigh' + L, 'shin' + L, e, [0, -1, 0]), '#5a5f74', cap(a, e, 0.165, 0.13).or(cap(e, [f[0], 0.17, f[2]], 0.13, 0.11), 0.05).bump(0.008, (x, y, z) => noise(x * 9, y * 16, z * 9)), { paint: cloth('#363a4c', 0.12, 0.5) });
    s.add('foot' + L, FUR, ell(0.115, 0.075, 0.12).at(f[0], 0.15, f[2] + 0.02).bump(0.02, shag(16)), { paint: fur });
    s.add('foot' + L, '#2e2320', cone(0.118, 0.092, 0.06, 0.02).cut(box(0.014, 0.2, 0.12).at(0, 0, 0.12), 0.02).at(f[0], 0.06, f[2] + 0.04), { rough: 0.35, paint: dusty });
  });
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0], 0.1), '#f0dfc2', ell(0.33, 0.3, 0.29).at(0, 0.78, 0.03).or(ell(0.35, 0.24, 0.27).at(0, 0.96, 0.0), 0.12), { paint: (x, y, z, c) => { cloth('#b98f6a', 0.5, 0.95)(x, y, z, c); if (Math.sin(y * 78) > 0.35) mix(c, '#c0392b', 0.85); } });
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0], 0.1), '#a3271f', ell(0.36, 0.31, 0.315).at(0, 0.8, 0.02).or(ell(0.39, 0.25, 0.3).at(0, 0.97, -0.02), 0.12).cut(cone(0.1, 0.2, 0.4).at(0, 0.88, 0.36), 0.03).cut(half(0, 1, 0, 0.55), 0.02), { paint: cloth('#5f120f', 0.55, 1.05) });
  // The hump: a cape of shaggy fur over the shoulders.
  s.add('chest', FUR, ell(0.4, 0.23, 0.3).at(0, 1.13, -0.1).or(sphere(0.24).at(0, 1.27, -0.12), 0.15).or(ring(0.26, 0.1).at(0, 1.08, 0.06), 0.08).bump(0.045, shag(10)), { paint: fur, fine: 1.2 });
  s.add('hips', '#3c2415', cyl(0.335, 0.045, 0.015).at(0, 0.575, 0.02).and(ell(0.345, 1, 0.31).at(0, 0.5, 0.02)), { paint: leather, rough: 0.5 });
  s.add('hips', '#ffd35c', box(0.07, 0.055, 0.02, 0.014).cut(box(0.035, 0.024, 0.1)).at(0, 0.575, 0.325), { metal: 0.9, rough: 0.25 });
  // Bandolier with shells.
  const bx = (t: number): V3 => { const a = -1.05 + t * 2.1; return [Math.sin(a) * 0.36, 0.98 - t * 0.36, 0.04 + Math.cos(a) * 0.31]; };
  s.add('chest', '#4b2a16', tube(Array.from({ length: 9 }, (_, i) => bx(i / 8)), 0.036, 0.036), { paint: leather, rough: 0.5 });
  for (let i = 1; i < 10; i++) { const p = bx(i / 10); s.add('chest', '#d8432f', cyl(0.02, 0.045, 0.006).at(p[0], p[1] + 0.005, p[2] + 0.032), { rough: 0.4, paint: (_x, y, _z, c) => { if (y < p[1] - 0.015) mix(c, '#ffd35c', 1); } }); }
  arms(s, j, { sleeve: '#f0dfc2', dark: '#c49c78', r: 0.118, bare: FUR, glove: '#3a2a24', hand: 1.55 });
  // Head: broad skull, long muzzle, beard.
  s.add('head', FUR, ell(0.235, 0.24, 0.23).at(0, 1.33, 0.2).or(ell(0.165, 0.13, 0.15).at(0, 1.2, 0.35), 0.1).bump(0.014, shag(15)), { paint: fur });
  s.add('head', '#c98d62', ell(0.15, 0.105, 0.1).at(0, 1.175, 0.44).cut(sphere(0.026).at(0.06, 1.205, 0.535), 0.02).cut(sphere(0.026).at(-0.06, 1.205, 0.535), 0.02), { rough: 0.45, paint: (x, y, z, c) => { mix(c, '#8f5535', step(1.2, 1.26, y)); if (Math.hypot(Math.abs(x) - 0.06, y - 1.205) < 0.024) mix(c, '#3a1c14', 1); } });
  s.add('head', '#5a2a1c', tube([[-0.09, 1.125, 0.505], [0, 1.115, 0.532], [0.09, 1.135, 0.505]], 0.008));
  s.add('head', '#ffd35c', ring(0.048, 0.013).rot(Math.PI / 2 - 0.15).at(0, 1.145, 0.548), { metal: 0.95, rough: 0.2 });
  s.add('head', DK, ell(0.13, 0.19, 0.11).at(0, 1.03, 0.36).bump(0.04, shag(13)), { paint: (x, y, z, c) => mix(c, '#7a4524', 0.4 + 0.5 * noise(x * 18, y * 6, z * 18)) });
  s.add('head', DK, ell(0.2, 0.12, 0.17).at(0, 1.51, 0.2).bump(0.035, shag(13)), { paint: (x, y, z, c) => mix(c, '#7a4524', 0.4 + 0.5 * noise(x * 18, y * 6, z * 18)) });
  both((k) => {
    s.add('head', '#efe2c4', tube([[0.19 * k, 1.46, 0.17], [0.34 * k, 1.47, 0.16], [0.42 * k, 1.57, 0.17], [0.41 * k, 1.7, 0.19]], 0.068, 0.014, 0.04), { rough: 0.35, paint: (x, y, z, c) => { mix(c, '#6d5138', (1 - step(0.2, 0.32, Math.abs(x))) * 0.8); mix(c, '#4a3526', step(1.62, 1.7, y)); } });
    s.add('head', FUR, ell(0.1, 0.045, 0.04).rot(0, 0, -0.35 * k).at(0.3 * k, 1.35, 0.13), { paint: fur });
  });
  eyes(s, 0.105, 1.365, 0.385, { iris: '#d4552a', lid: '#5c3018', r: 0.055, lidY: 0.12, tilt: 0.5, yaw: 0.35 });
  brows(s, 0.105, 1.43, 0.42, DK, 0.065, 0.04, 0.03);
  hat(s, { brim: 0.215, curl: 1.1, droop: 0.2, r1: 0.15, r2: 0.11, h: 0.17, color: '#4a4350', dark: '#2a2530', band: '#c0392b', tilt: [-0.1, 0.16], at: [0.02, 1.6, 0.18] });
  s.add('tail', FUR, tube([[0, 0.62, -0.28], [0, 0.5, -0.4], [0, 0.36, -0.42]], 0.03, 0.02).or(ell(0.05, 0.08, 0.05).at(0, 0.3, -0.42), 0.03).bump(0.01, shag(20)), { paint: fur });
  shotgun(s, j.weapon);
  return { sculpt: s, joints: j, scale: 0.92, stride: 0.85, sway: 0.7, hold: { pos: [-0.2, 0.9, 0.46], yaw: 0.06, pitch: 0, right: [0, -0.02, -0.02], left: [0, 0.02, 0.36], muzzle: [0, 0.08, 0.66], throws: false } };
}
function shotgun(s: Sculpt, w: V3) {
  const a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o);
  a('#8a4a26', tube([[0, 0.05, 0.05], [0, 0.02, -0.06], [0, -0.06, -0.3]], 0.045, 0.075).and(box(0.042, 0.5, 0.6, 0.03), 0.02), { rough: 0.4, paint: wood('#552a12') });
  a('#8a4a26', cap([0, 0.035, 0.2], [0, 0.035, 0.46], 0.048), { rough: 0.4, paint: wood('#552a12') });
  a('#77808f', box(0.052, 0.062, 0.095, 0.02).at(0, 0.055, 0.09), { metal: 0.85, rough: 0.3 });
  for (const k of [1, -1]) a('#5d6675', cyl(0.043, 0.27, 0.006).cut(cyl(0.028, 0.4)).rot(Math.PI / 2).at(0.043 * k, 0.09, 0.41), { metal: 0.85, rough: 0.3 });
  for (const z of [0.3, 0.64]) a('#e8b64a', box(0.094, 0.05, 0.016, 0.04).at(0, 0.09, z), { metal: 0.9, rough: 0.25 });
}

// ---------------------------------------------------------------- Fitil, the walking bomb

function fitil(): Model {
  const s = new Sculpt(), IRON = '#3d4050';
  const j: Joints = { hips: [0, 0.4, 0], chest: [0, 0.45, 0], head: [0, 0.8, 0], arm: [0.44, 0.84, 0.05], fore: [0.6, 0.68, 0.03], hand: [0.68, 0.5, 0.12], thigh: [0.17, 0.34, 0], shin: [0.18, 0.22, 0.015], foot: [0.19, 0.1, 0], coat: [0, 0.4, -0.3], tail: [0, 1.36, 0], weapon: [0, 1, 1.7] };
  legs(s, j, { pants: '#a8552a', dark: '#6d3014', r: 0.085, boot: '#7b4a2a', sole: '#33201a', size: 1.2 });
  s.add('chest', IRON, sphere(0.485).at(0, 0.82, 0).bump(0.005, (x, y, z) => noise(x * 14, y * 14, z * 14)), {
    metal: 0.55, rough: 0.38, fine: 1, paint: (x, y, z, c) => { mix(c, '#5c6078', step(0.9, 1.25, y) * 0.6); mix(c, '#c97a3a', step(0.45, 0.8, noise(x * 6 + 3, y * 6, z * 6)) * 0.5); mix(c, '#d9a066', (1 - step(0.34, 0.6, y)) * 0.4); } });
  // Weld seam, rivets and the "reject" stamp.
  s.add('chest', '#2b2d3a', ring(0.486, 0.013).rot(0, 0, Math.PI / 2).at(0, 0.82, 0).and(half(0, 0, 1, 0.1)), { metal: 0.6, rough: 0.4 });
  s.add('chest', '#c9803a', cyl(0.17, 0.05, 0.015).at(0, 1.3, 0).or(ring(0.17, 0.022).at(0, 1.345, 0)), { metal: 0.85, rough: 0.3 });
  s.add('chest', '#e8a552', around(8, (a) => sphere(0.018).at(Math.cos(a) * 0.172, 1.297, Math.sin(a) * 0.172)), { metal: 0.9, rough: 0.25 });
  // Fuse with a live ember.
  s.add('tail', '#e6cf9f', tube([[0, 1.33, 0], [0.01, 1.47, 0], [0.06, 1.56, -0.02], [0.15, 1.58, -0.03], [0.21, 1.65, -0.02]], 0.034, 0.028), { paint: (x, y, z, c) => { mix(c, '#94713f', 0.5 + 0.5 * Math.sin((x * 1.5 + y) * 170)); mix(c, '#2a1a14', step(0.16, 0.2, x)); } });
  s.add('tail', '#ff8a1e', sphere(0.042).at(0.22, 1.665, -0.02).bump(0.014, (x, y, z) => noise(x * 40, y * 40, z * 40)), { glow: 1 });
  s.add('tail', '#ffe58a', around(6, (a, i) => cone(0.016, 0.002, 0.045, 0.002).at(0, 0.07, 0).rot(i % 2 ? 0.7 : 1.1, a, 0)).at(0.22, 1.665, -0.02), { glow: 1 });
  // Suspenders.
  both((k) => {
    s.add('chest', '#d8432f', sphere(0.502).at(0, 0.82, 0).and(box(0.035, 1, 0.6, 0.004).rot(0, 0, k * 0.3).at(0.36 * k, 0.75, 0)).and(half(0, 1, 0, 0.86)), { paint: cloth('#8f1f17', 0.4, 0.9) });
    s.add('chest', '#ffd35c', cyl(0.032, 0.012, 0.005).rot(Math.PI / 2 - 0.62, 0, 0).at(0.29 * k, 0.56, 0.31), { metal: 0.9, rough: 0.25 });
  });
  s.add('chest', '#a8552a', sphere(0.502).at(0, 0.82, 0).and(half(0, 1, 0, 0.53), 0.01), { paint: cloth('#6d3014', 0.3, 0.55) });
  // Face: brass spectacles, enormous moustache.
  eyes(s, 0.145, 0.98, 0.4, { iris: '#3a7bd0', lid: '#2f3140', r: 0.105, lidY: 0.5, tilt: -0.15, bone: 'chest', yaw: 0.3 });
  both((k) => s.add('chest', '#ffd35c', ring(0.125, 0.014).rot(Math.PI / 2, 0, 0).rot(0, 0.3 * k, 0).at(0.15 * k, 0.975, 0.455), { metal: 0.95, rough: 0.2 }));
  s.add('chest', '#ffd35c', tube([[-0.035, 0.99, 0.5], [0, 1.005, 0.51], [0.035, 0.99, 0.5]], 0.012), { metal: 0.95, rough: 0.2 });
  const hair = (x: number, y: number, z: number, c: RGB) => mix(c, '#b9ab9c', 0.4 + 0.5 * Math.sin(x * 60 + y * 90 + 4 * noise(x * 9, y * 9, z * 9)));
  s.add('chest', '#e98f6a', ell(0.075, 0.062, 0.07).at(0, 0.9, 0.51), { rough: 0.5, paint: (_x, y, _z, c) => mix(c, '#d4593f', 1 - step(0.86, 0.93, y)) });
  both((k) => {
    s.add('chest', '#fbf5ea', tube([[0.02 * k, 0.835, 0.5], [0.14 * k, 0.8, 0.5], [0.27 * k, 0.76, 0.43], [0.37 * k, 0.83, 0.36], [0.375 * k, 0.9, 0.35]], 0.085, 0.022, 0.05).bump(0.007, (x, y, z) => Math.sin(y * 130 + x * 60 * k + 2 * noise(x * 9, y * 9, z * 9))), { paint: hair });
    s.add('chest', '#fbf5ea', tube([[0.06 * k, 1.115, 0.42], [0.16 * k, 1.165, 0.4], [0.28 * k, 1.12, 0.33]], 0.042, 0.024).bump(0.007, (x, y, z) => Math.sin(y * 130 - x * 50 * k + 2 * noise(x * 9, y * 9, z * 9))), { paint: hair });
  });
  arms(s, j, { sleeve: '#c9a06a', dark: '#8a6236', r: 0.075, cuff: '#8a3b1c', glove: '#e0a24a', hand: 1.35 });
  dynamite(s, j.weapon);
  return { sculpt: s, joints: j, scale: 0.9, stride: 0.75, sway: 1.5, hold: { pos: [-0.56, 0.86, 0.3], yaw: 0, pitch: 0, right: [0, 0, 0], muzzle: [0, 0.2, 0], throws: true } };
}
export function dynamite(s: Sculpt, w: V3, bone = 'weapon') {
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.5, p: V3 = [w[0] + Math.cos(a) * 0.045, w[1], w[2] + Math.sin(a) * 0.045];
    s.add(bone, '#e0382c', cyl(0.043, 0.155, 0.012).at(...p), { rough: 0.55, paint: (_x, y, _z, c) => { if (Math.abs(y - w[1]) > 0.135) mix(c, '#f5d9a8', 1); } });
  }
  s.add(bone, '#3a2a24', cyl(0.098, 0.018, 0.006).at(w[0], w[1] + 0.07, w[2]).or(cyl(0.098, 0.018, 0.006).at(w[0], w[1] - 0.075, w[2])));
  s.add(bone, '#e6cf9f', tube([[w[0], w[1] + 0.15, w[2]], [w[0] + 0.02, w[1] + 0.21, w[2]], [w[0] + 0.07, w[1] + 0.24, w[2]]], 0.013));
  s.add(bone, '#ffb52e', sphere(0.027).at(w[0] + 0.08, w[1] + 0.25, w[2]), { glow: 1 });
}

// ---------------------------------------------------------------- Harry, the bank safe

function harry(): Model {
  const s = new Sculpt(), PAINT = '#2f8a86', TRIM = '#f0b94a', gold = { metal: 0.9, rough: 0.28 };
  const j: Joints = { hips: [0, 0.42, 0], chest: [0, 0.46, 0], head: [0, 1.3, 0], arm: [0.5, 1.0, 0], fore: [0.65, 0.8, -0.01], hand: [0.72, 0.58, 0.1], thigh: [0.2, 0.36, 0], shin: [0.21, 0.23, 0.01], foot: [0.22, 0.1, 0], coat: [0, 0.4, -0.3], tail: [0, 1.4, -0.2], weapon: [0, 1, 1.7] };
  both((k, L) => {
    const a = m(j.thigh, k), e = m(j.shin, k), f = m(j.foot, k);
    s.add(bend('thigh' + L, 'shin' + L, e, [0, -1, 0]), '#5a6474', cap(a, e, 0.1).or(cap(e, f, 0.095), 0.02).bump(0.012, (_x, y) => Math.sin(y * 170)), { metal: 0.6, rough: 0.45 });
    // Lion-paw feet, as on every proper safe.
    let paw: Shape = ell(0.13, 0.085, 0.14).at(0, 0, 0.03);
    for (const t of [-1, 0, 1]) paw = paw.or(ell(0.05, 0.05, 0.07).at(t * 0.075, -0.025, 0.14 - Math.abs(t) * 0.02), 0.02);
    s.add('foot' + L, TRIM, paw.and(half(0, -1, 0, 0.075), 0.01).at(f[0], 0.08, f[2]), gold);
  });
  const enamel = (x: number, y: number, z: number, c: RGB) => { mix(c, '#54b5a8', step(0.9, 1.3, y) * 0.5); mix(c, '#1d5a5e', (1 - step(0.4, 0.75, y)) * 0.6); mix(c, '#8a9aa0', step(0.55, 0.75, noise(x * 9, y * 9, z * 9 + 5)) * 0.6); };
  s.add('chest', PAINT, box(0.45, 0.48, 0.34, 0.07).at(0, 0.88, 0), { metal: 0.25, rough: 0.4, paint: enamel, fine: 0.8 });
  for (const y of [0.45, 1.31]) s.add('chest', TRIM, box(0.468, 0.036, 0.358, 0.03).at(0, y, 0), gold);
  both((k) => { for (const z of [0.31, -0.31]) s.add('chest', TRIM, box(0.036, 0.44, 0.036, 0.018).at(0.425 * k, 0.88, z), gold); });
  // Door.
  s.add('chest', '#37a099', box(0.355, 0.385, 0.035, 0.03).at(0, 0.88, 0.352), { metal: 0.3, rough: 0.35, paint: enamel });
  s.add('chest', TRIM, box(0.372, 0.402, 0.02, 0.02).cut(box(0.34, 0.37, 0.2, 0.03)).at(0, 0.88, 0.366), gold);
  for (const y of [0.66, 1.1]) s.add('chest', '#aab4c0', cyl(0.036, 0.065, 0.012).at(0.375, y, 0.375), { metal: 0.85, rough: 0.3 });
  let riv: Shape | null = null;
  for (let i = 0; i < 5; i++) for (const k of [1, -1]) { const b = sphere(0.017).at(k * 0.31, 0.56 + i * 0.16, 0.386); riv = riv ? riv.or(b) : b; }
  s.add('chest', '#ffe08a', riv!, gold);
  // The combination dial is his nose, the handle is his moustache.
  s.add('chest', '#dfe6ee', cyl(0.098, 0.03, 0.01).rot(Math.PI / 2).at(0, 0.89, 0.405), { metal: 0.8, rough: 0.3, paint: (x, y, _z, c) => { const r = Math.hypot(x, y - 0.89), a = Math.atan2(y - 0.89, x); if (r > 0.066 && Math.abs(Math.sin(a * 12)) < 0.3) mix(c, '#22252e', 1); } });
  s.add('chest', TRIM, cyl(0.052, 0.045, 0.014).cut(around(10, (a) => cap([Math.cos(a) * 0.055, -1, Math.sin(a) * 0.055], [Math.cos(a) * 0.055, 1, Math.sin(a) * 0.055], 0.008))).rot(Math.PI / 2).at(0, 0.89, 0.43), gold);
  both((k) => s.add('chest', TRIM, tube([[0.03 * k, 0.755, 0.41], [0.13 * k, 0.745, 0.425], [0.22 * k, 0.775, 0.41], [0.25 * k, 0.82, 0.4]], 0.036, 0.016), gold));
  s.add('chest', '#1a2a30', box(0.12, 0.03, 0.02, 0.018).at(0, 0.655, 0.378), { rough: 0.4 });
  s.add('chest', '#fff6e2', box(0.1, 0.013, 0.012, 0.005).at(0, 0.668, 0.392), { rough: 0.3, paint: (x, _y, _z, c) => { if (Math.abs(((x * 25) % 1 + 1) % 1 - 0.5) > 0.42) mix(c, '#a89c86', 1); } });
  eyes(s, 0.155, 1.075, 0.368, { iris: '#8a5a2a', lid: '#2b7c78', r: 0.088, lidY: 0.32, tilt: -0.28, bone: 'chest', yaw: 0.02 });
  both((k) => s.add('chest', '#aab4c0', box(0.092, 0.021, 0.026, 0.012).rot(0, 0, -k * 0.2).at(0.155 * k, 1.2, 0.395), { metal: 0.85, rough: 0.3 }));
  s.add('chest', '#aab4c0', around(5, (a) => cap([0, 0, 0], [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0], 0.014).or(sphere(0.026).at(Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0))).or(sphere(0.04)).at(0, 0.88, -0.38), { metal: 0.85, rough: 0.3 });
  // Teller's visor and garters.
  s.add('head', '#24513a', cyl(0.27, 0.045, 0.012).at(0, 1.4, 0).cut(cyl(0.245, 0.2).at(0, 1.4, 0)), { paint: leather });
  s.add('head', '#54c47a', ell(0.33, 0.02, 0.34).at(0, 0, 0.16).cut(cyl(0.25, 0.3)).and(half(0, 0, -1, -0.02)).curl(-0.55).rot(0.12, 0, 0).at(0, 1.44, 0.03), { rough: 0.12, cell: 0.016 });
  s.add('head', '#e8dcc4', tube([[-0.06, 1.35, 0.05], [-0.08, 1.45, 0.02], [0.0, 1.52, 0.0]], 0.03, 0.01).or(tube([[0.05, 1.35, 0], [0.1, 1.46, -0.02], [0.18, 1.5, 0]], 0.028, 0.009)).or(tube([[0, 1.35, -0.08], [-0.02, 1.46, -0.12], [-0.1, 1.5, -0.14]], 0.028, 0.009)));
  arms(s, j, { sleeve: '#f3ead8', dark: '#c4b494', r: 0.092, cuff: '#24513a', glove: '#aab4c0', hand: 1.6 });
  both((k, L) => s.add('arm' + L, '#c0392b', cap([0.565 * k, 0.913, -0.005], [0.59 * k, 0.88, -0.006], 0.108)));
  // Money bag.
  const w = j.weapon;
  s.add('weapon', '#d9b678', ell(0.155, 0.15, 0.145).at(0, -0.17, 0).or(cone(0.055, 0.095, 0.05, 0.02).at(0, 0.03, 0), 0.06).bump(0.012, (x, y, z) => noise(x * 12, y * 12, z * 12)).at(...w), { paint: (x, y, z, c) => { leather(x, y, z, c); mix(c, '#9a7440', 1 - step(-0.3, -0.05, y - w[1])); const px = x - w[0], py = y - w[1] + 0.17; if (z > w[2]) { const S = Math.abs(Math.hypot(px, Math.abs(py) - 0.032) - 0.036) < 0.011 && !(px * Math.sign(py) > 0.012 && Math.abs(py) < 0.05 && Math.abs(py) > 0.0); if (S || (Math.abs(px) < 0.008 && Math.abs(py) < 0.088)) mix(c, '#3d6b35', 1); } }, fine: 1.3 });
  s.add('weapon', '#8a3b1c', ring(0.062, 0.017).at(w[0], w[1] - 0.02, w[2]));
  s.add('weapon', '#ffd35c', cyl(0.045, 0.009, 0.004).rot(0.5, 0, 0.3).at(w[0] + 0.02, w[1] + 0.075, w[2]).or(cyl(0.045, 0.009, 0.004).rot(-0.7, 0, 0.6).at(w[0] - 0.03, w[1] + 0.08, w[2] + 0.01)), gold);
  return { sculpt: s, joints: j, scale: 0.92, stride: 0.7, sway: 1.1, hold: { pos: [-0.58, 0.8, 0.36], yaw: 0, pitch: 0, right: [0, 0, 0], muzzle: [0, -0.1, 0.15], throws: true } };
}

// ---------------------------------------------------------------- Doc, the bottle

function doc(): Model {
  const s = new Sculpt(), GLASS = '#22a566';
  const j: Joints = { hips: [0, 0.42, 0], chest: [0, 0.48, 0], head: [0, 1.2, 0], arm: [0.29, 0.92, 0.03], fore: [0.46, 0.78, 0.0], hand: [0.57, 0.6, 0.09], thigh: [0.12, 0.42, 0], shin: [0.13, 0.26, 0.015], foot: [0.14, 0.1, 0], coat: [0, 0.5, -0.2], tail: [0, 1.35, 0], weapon: [0, 1, 1.6] };
  legs(s, j, { pants: '#4b4358', dark: '#2d2838', r: 0.055, boot: '#6b3f63', sole: '#241c22', size: 0.95, stripe: '#8b8398' });
  // Bottle: liquid shows through as a brighter band below the fill line.
  const prof = [0.25, 0.3, 0.31, 0.315, 0.315, 0.31, 0.285, 0.2, 0.125, 0.112, 0.112];
  s.add('chest', GLASS, lathe(prof, 0.94).grow(0.012).at(0, 0.39, 0), { rough: 0.08, metal: 0.05, fine: 1.1, paint: (x, y, z, c) => {
    const wave = 1.0 + 0.012 * Math.sin(x * 16) + 0.01 * Math.sin(z * 19);
    if (y < wave) { mix(c, '#5fe07a', 0.55 + 0.3 * step(0.5, 1, y)); mix(c, '#0f7a55', (1 - step(0.4, 0.7, y)) * 0.6); mix(c, '#d8ffc4', step(wave - 0.07, wave - 0.01, y) * 0.6); }
    else mix(c, '#146b48', 0.45);
    for (const [bx, by, br] of [[0.21, 0.55, 0.02], [0.26, 0.8, 0.013], [-0.24, 0.62, 0.016], [-0.27, 0.86, 0.022], [0.23, 0.92, 0.01]]) if (Math.hypot(x - bx, y - by) < br) mix(c, '#eaffdc', 0.8);
    if (x < -0.1 && z > 0.0 && Math.abs(Math.atan2(-x, z) - 1.15) < 0.07 && y > 0.46 && y < 1.08) mix(c, '#ffffff', 0.65);
  } });
  s.add('chest', GLASS, ring(0.122, 0.026).at(0, 1.3, 0), { rough: 0.08, paint: (_x, _y, _z, c) => mix(c, '#7df08a', 0.4) });
  // Paper label with the promise printed on it.
  s.add('chest', '#fbecc8', cyl(0.336, 0.2, 0.004).at(0, 0.71, 0).and(half(0, 0, -1, -0.02)), { rough: 0.85, fine: 1.4, paint: (x, y, z, c) => {
    const n = noise(x * 13, y * 13, z * 13); mix(c, '#d9b070', 0.25 + 0.3 * n);
    const v = y - 0.71, a = Math.atan2(x, z) * 0.336;
    if (Math.abs(Math.abs(v) - 0.178) < 0.007 || (Math.abs(Math.abs(a) - 0.4) < 0.007 && Math.abs(v) < 0.18)) mix(c, '#8a3b1c', 1);
    if (v < -0.1 && v > -0.155) { const u = Math.abs(a); if (u < 0.2 && (Math.floor(a * 60) & 1) && Math.abs(v + 0.128) < 0.022) mix(c, '#8a3b1c', 0.8); }
    for (const k of [1, -1]) if (Math.max(Math.abs(a - 0.28 * k), Math.abs(v + 0.128)) < 0.034 && Math.min(Math.abs(a - 0.28 * k), Math.abs(v + 0.128)) < 0.011) mix(c, '#d42a2a', 1);
  } });
  eyes(s, 0.1, 0.81, 0.315, { iris: '#7a4bc0', lid: '#e6cf9a', r: 0.072, lidY: 0.42, tilt: -0.22, bone: 'chest', yaw: 0.3 });
  brows(s, 0.105, 0.925, 0.325, '#4b3422', 0.05, -0.012, 0.015, 'chest');
  s.add('chest', '#ffd35c', ring(0.09, 0.011).rot(Math.PI / 2).rot(0, -0.3, 0).at(-0.105, 0.81, 0.355), { metal: 0.95, rough: 0.2 });
  s.add('chest', '#ffd35c', tube([[-0.19, 0.8, 0.31], [-0.24, 0.68, 0.27], [-0.21, 0.56, 0.29]], 0.006), { metal: 0.95, rough: 0.2 });
  both((k) => s.add('chest', '#4b3422', tube([[0.012 * k, 0.7, 0.35], [0.07 * k, 0.69, 0.35], [0.13 * k, 0.715, 0.325], [0.15 * k, 0.76, 0.31], [0.125 * k, 0.775, 0.32]], 0.024, 0.008)));
  s.add('chest', '#a8382f', ell(0.03, 0.014, 0.012).at(0, 0.662, 0.338));
  // Bow tie at the neck.
  both((k) => s.add('chest', '#c2355f', cone(0.075, 0.022, 0.06, 0.012).and(box(0.2, 0.2, 0.032, 0.02), 0.01).rot(0, 0, k * Math.PI / 2).at(0.075 * k, 1.1, 0.19), { paint: (x, y, _z, c) => { if (Math.hypot(((x * 26) % 1 + 1) % 1 - 0.5, ((y * 26) % 1 + 1) % 1 - 0.5) < 0.2) mix(c, '#ffe08a', 0.9); } }));
  s.add('chest', '#8f1f45', sphere(0.032).at(0, 1.1, 0.195));
  // Cork and stovepipe hat.
  s.add('head', '#c98f55', cone(0.098, 0.12, 0.05, 0.012).at(0, 1.36, 0), { paint: (x, y, z, c) => { if (noise(x * 50, y * 50, z * 50) > 0.35) mix(c, '#7a4b22', 0.7); } });
  hat(s, { brim: 0.29, curl: 0.35, droop: 0.05, r1: 0.182, r2: 0.205, h: 0.36, color: '#39304a', dark: '#1f1a2c', band: '#27a06a', flat: true, tilt: [-0.08, -0.12], at: [0, 1.42, 0] });
  s.add('head', '#fbecc8', box(0.036, 0.05, 0.006, 0.003).rot(0.05, 0.3, 0.2).at(0.06, 1.53, 0.2), { paint: (x, y, _z, c) => { if (Math.min(Math.abs(x - 0.06), Math.abs(y - 1.53)) < 0.008 && Math.hypot(x - 0.06, y - 1.53) < 0.026) mix(c, '#d42a2a', 1); } });
  arms(s, j, { sleeve: '#4b4358', dark: '#2d2838', r: 0.048, cuff: '#fffaf0', glove: '#fffaf0', hand: 1.15 });
  flask(s, j.weapon);
  return { sculpt: s, joints: j, scale: 0.9, stride: 0.95, sway: 1.4, hold: { pos: [-0.44, 0.84, 0.32], yaw: 0, pitch: 0, right: [0, 0, 0], muzzle: [0, 0.1, 0], throws: true } };
}
export function flask(s: Sculpt, w: V3, bone = 'weapon', color = '#ff5fa2') {
  s.add(bone, color, sphere(0.092).at(0, -0.02, 0).or(cyl(0.033, 0.08, 0.01).at(0, 0.09, 0), 0.04).at(...w), { rough: 0.08, paint: (x, y, _z, c) => { if (y > w[1] + 0.02) mix(c, '#ffe3f0', 0.55); if (x < w[0] - 0.045 && y > w[1] - 0.03 && y < w[1] + 0.03) mix(c, '#ffffff', 0.7); }, glow: 0.12 });
  s.add(bone, '#c98f55', cone(0.026, 0.034, 0.03, 0.008).at(w[0], w[1] + 0.18, w[2]));
}

// ---------------------------------------------------------------- Sova, the owl

function sova(): Model {
  const s = new Sculpt(), F = '#a87b52', PALE = '#f4e2c2';
  const j: Joints = { hips: [0, 0.4, 0], chest: [0, 0.52, 0], head: [0, 1.02, 0], arm: [0.27, 0.92, 0], fore: [0.42, 0.74, -0.02], hand: [0.52, 0.58, 0.06], thigh: [0.12, 0.36, 0], shin: [0.125, 0.22, 0.01], foot: [0.13, 0.08, 0], coat: [0, 0.45, -0.2], tail: [0, 1.5, -0.1], weapon: [0, 1, 1.8] };
  const scallop = (dark: string, f = 11) => (x: number, y: number, z: number, c: RGB) => {
    const v = y * f, r = Math.floor(v), u = (Math.atan2(x, z) * f) / 2.6 + (r & 1) * 0.5, a = ((u % 1) + 1) % 1 - 0.5, b = v - r;
    if (Math.abs(Math.hypot(a, b * 0.8) - 0.5) < 0.12) mix(c, dark, 0.75);
  };
  both((k, L) => {
    const a = m(j.thigh, k), f = m(j.foot, k);
    s.add(bend('thigh' + L, 'shin' + L, m(j.shin, k), [0, -1, 0], 0.05), PALE, cap(a, [f[0], 0.17, f[2]], 0.115, 0.065).bump(0.014, (x, y, z) => noise(x * 20, y * 12, z * 20)), { paint: scallop('#c49a68', 16) });
    let t: Shape = cap([0, 0.1, 0], [0, 0.0, 0], 0.036);
    for (const q of [-0.5, 0, 0.5]) t = t.or(tube([[0, -0.01, 0.01], [Math.sin(q) * 0.09, -0.022, Math.cos(q) * 0.1], [Math.sin(q) * 0.13, -0.045, Math.cos(q) * 0.14]], 0.036, 0.024), 0.015);
    s.add('foot' + L, '#f0a53a', t.or(cap([0, -0.02, 0], [0, -0.04, -0.09], 0.03, 0.02), 0.015).at(f[0], f[1], f[2]), { rough: 0.5, paint: dusty });
    for (const q of [-0.5, 0, 0.5]) s.add('foot' + L, '#33262a', cap([Math.sin(q) * 0.135, -0.045, Math.cos(q) * 0.145], [Math.sin(q) * 0.16, -0.062, Math.cos(q) * 0.18], 0.017, 0.004).at(f[0], f[1], f[2]), { rough: 0.3 });
  });
  s.add(bend('hips', 'chest', [0, 0.52, 0], [0, 1, 0]), F, ell(0.29, 0.35, 0.265).at(0, 0.72, 0).bump(0.008, (x, y, z) => noise(x * 22, y * 14, z * 22)), { paint: (x, y, z, c) => { if (z > 0.05 && Math.abs(x) < 0.2) mix(c, PALE, 0.9); scallop('#7a5230')(x, y, z, c); } });
  for (const q of [-1, 0, 1]) s.add('coat', '#8a6040', ell(0.065, 0.17, 0.025).rot(0.6, 0, q * 0.3).at(q * 0.08, 0.42, -0.31), { paint: (_x, y, _z, c) => { if (Math.sin(y * 80) > 0.4) mix(c, PALE, 0.8); } });
  // Poncho: a cone with a woven border.
  s.add(bend('hips', 'chest', [0, 0.5, 0], [0, 1, 0], 0.15), '#7d4fc4', cone(0.43, 0.2, 0.2, 0.02).at(0, 0.865, 0).cut(cone(0.39, 0.12, 0.2, 0.02).at(0, 0.82, 0)).bump(0.011, (x, _y, z) => Math.sin(Math.atan2(x, z) * 11)), {
    fine: 1.3, paint: (x, y, z, c) => {
      cloth('#4a2a86', 0.62, 0.95)(x, y, z, c); const a = Math.atan2(x, z);
      if (y > 0.7 && y < 0.8) { const t = Math.abs(((a * 3.8) % 1 + 1) % 1 - 0.5) * 2; if (Math.abs(y - 0.72 - t * 0.055) < 0.014) mix(c, '#ffd35c', 1); }
      if (Math.abs(y - 0.835) < 0.011 || Math.abs(y - 0.685) < 0.008) mix(c, '#ff8a5c', 1);
      if (y < 0.672 && Math.sin(a * 70) > 0) mix(c, '#ffd35c', 0.9);
    } });
  both((k, L) => {
    const a = m(j.arm, k), e = m(j.fore, k), h = m(j.hand, k);
    let g: Shape = cap(a, e, 0.075, 0.062).or(cap(e, h, 0.062, 0.05), 0.04);
    for (let i = 0; i < 4; i++) { const t = i / 4, p: V3 = [a[0] + (h[0] - a[0]) * (0.3 + t * 0.6), a[1] + (h[1] - a[1]) * (0.3 + t * 0.6), a[2] - 0.02]; g = g.or(ell(0.045, 0.1 - t * 0.02, 0.03).rot(0.55, 0, k * 0.3).at(p[0], p[1] - 0.05, p[2] - 0.06), 0.03); }
    s.add(bend('arm' + L, 'fore' + L, e, dir(a, h)), F, g, { paint: (x, y, z, c) => { if (Math.sin(y * 60) > 0.55) mix(c, '#7a5230', 0.7); } });
    hand(s, 'hand' + L, h, k, '#8a5c38', 0.95);
  });
  // Head: heart-shaped face, enormous eyes.
  s.add('head', F, ell(0.32, 0.265, 0.285).at(0, 1.24, 0.0).bump(0.008, (x, y, z) => noise(x * 22, y * 16, z * 22)), { paint: scallop('#7a5230', 13) });
  both((k) => {
    s.add('head', PALE, ell(0.165, 0.175, 0.07).rot(0, k * 0.35, 0).at(0.125 * k, 1.235, 0.235).bump(0.006, (x, y) => Math.sin(Math.atan2(x - 0.125 * k, y - 1.235) * 28)), { paint: (x, y, _z, c) => { const r = Math.hypot(x - 0.125 * k, y - 1.235); mix(c, '#c98f5a', step(0.09, 0.05, r) * 0 + (1 - step(0.075, 0.12, r)) * 0.8); if (r > 0.15) mix(c, '#7a5230', 0.7); } });
    s.add('head', '#8a6040', cone(0.075, 0.006, 0.12, 0.006).rot(-0.3, 0, -k * 0.55).at(0.255 * k, 1.47, 0.03), { paint: (_x, y, _z, c) => mix(c, '#4a2f1c', step(1.45, 1.57, y)) });
  });
  eyes(s, 0.118, 1.245, 0.29, { iris: '#ffb31a', white: '#ffd84a', lid: '#8a6040', r: 0.094, lidY: 0.42, tilt: 0.3, yaw: 0.28 });
  s.add('head', '#e8922a', cone(0.055, 0.008, 0.075, 0.006).rot(Math.PI - 0.5, 0, 0).at(0, 1.165, 0.335).bump(0.002, () => 0), { rough: 0.35, paint: (_x, y, _z, c) => mix(c, '#8f4a12', 1 - step(1.09, 1.16, y)) });
  hat(s, { brim: 0.45, curl: 0.05, droop: 0.02, r1: 0.225, r2: 0.2, h: 0.18, color: '#5c3d2a', dark: '#38231a', band: '#ffd35c', flat: true, tilt: [-0.06, 0.05], at: [0, 1.425, -0.01] });
  s.add('tail', '#ffffff', ell(0.034, 0.17, 0.012).rot(0.35, 0, -0.35).at(-0.2, 1.62, -0.1).bump(0.003, (x, y) => Math.sin((y + Math.abs(x)) * 150)), { paint: (_x, y, _z, c) => { mix(c, '#7d4fc4', step(1.62, 1.72, y)); } });
  s.add('tail', '#ff8a5c', ell(0.028, 0.13, 0.011).rot(0.5, 0, -0.75).at(-0.26, 1.56, -0.12), { paint: (_x, y, _z, c) => mix(c, '#8f2a45', step(1.56, 1.66, y)) });
  rifle(s, j.weapon);
  return { sculpt: s, joints: j, scale: 0.94, stride: 0.8, sway: 1.2, hold: { pos: [-0.17, 0.92, 0.36], yaw: 0.05, pitch: 0, right: [0, -0.03, -0.02], left: [0, 0.01, 0.36], muzzle: [0, 0.07, 0.95], throws: false } };
}
function rifle(s: Sculpt, w: V3) {
  const a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o), brass = { metal: 0.9, rough: 0.25 }, steel = { metal: 0.85, rough: 0.3 };
  a('#9a5528', tube([[0, 0.05, 0.05], [0, 0.015, -0.08], [0, -0.03, -0.3]], 0.036, 0.062).and(box(0.03, 0.5, 0.6, 0.02), 0.015), { rough: 0.4, paint: (x: number, y: number, z: number, c: RGB) => { wood('#5d2f14')(x, y, z, c); if (z - w[2] < -0.12 && z - w[2] > -0.3 && Math.abs((((z - w[2]) * 45) % 1 + 1) % 1 - 0.5) < 0.14 && y - w[1] > -0.02) mix(c, '#f4e2c2', 0.9); } });
  a('#e8b64a', box(0.032, 0.05, 0.085, 0.015).at(0, 0.05, 0.08), brass);
  a('#9a5528', cap([0, 0.035, 0.17], [0, 0.04, 0.52], 0.035, 0.028), { rough: 0.4, paint: wood('#5d2f14') });
  a('#5d6675', cone(0.026, 0.02, 0.4, 0.004).cut(cyl(0.011, 0.6)).rot(Math.PI / 2).at(0, 0.072, 0.54), steel);
  a('#e8b64a', cyl(0.03, 0.018, 0.006).rot(Math.PI / 2).at(0, 0.072, 0.93).or(cyl(0.037, 0.012, 0.004).rot(Math.PI / 2).at(0, 0.06, 0.36)), brass);
  a('#e8b64a', cyl(0.024, 0.16, 0.006).rot(Math.PI / 2).at(0, 0.15, 0.12).or(cyl(0.034, 0.025, 0.008).rot(Math.PI / 2).at(0, 0.15, 0.27)).or(cyl(0.031, 0.02, 0.008).rot(Math.PI / 2).at(0, 0.15, -0.035)), brass);
  a('#8fe0ff', cyl(0.026, 0.006, 0.003).rot(Math.PI / 2).at(0, 0.15, 0.297), { rough: 0.05, glow: 0.35 });
  for (const z of [0.05, 0.19]) a('#5d6675', box(0.012, 0.025, 0.012, 0.004).at(0, 0.115, z), steel);
}

// ---------------------------------------------------------------- Bolt, the steam robot

function bolt(): Model {
  const s = new Sculpt(), COP = '#d9772b', IRON = '#525a6b', BR = '#f0b94a';
  const cu = { metal: 0.75, rough: 0.32 }, fe = { metal: 0.7, rough: 0.42 }, br = { metal: 0.9, rough: 0.25 };
  const j: Joints = { hips: [0, 0.44, 0], chest: [0, 0.52, 0], head: [0, 1.06, 0.02], arm: [0.38, 0.92, 0], fore: [0.54, 0.75, 0], hand: [0.63, 0.56, 0.1], thigh: [0.16, 0.42, 0], shin: [0.17, 0.26, 0.01], foot: [0.18, 0.1, 0], coat: [0, 0.5, -0.3], tail: [0, 1.5, 0], weapon: [0, 1, 1.7] };
  const patina = (x: number, y: number, z: number, c: RGB) => { mix(c, '#4fae96', step(0.35, 0.7, noise(x * 7 + 9, y * 7, z * 7)) * 0.6); mix(c, '#7a3a14', (1 - step(0.45, 0.75, y)) * 0.4); };
  both((k, L) => {
    const a = m(j.thigh, k), e = m(j.shin, k), f = m(j.foot, k);
    s.add('thigh' + L, IRON, cap(a, e, 0.055), fe);
    s.add('shin' + L, BR, cyl(0.075, 0.05, 0.015).rot(0, 0, Math.PI / 2).at(...e), br);
    s.add('shin' + L, IRON, cone(0.075, 0.055, 0.07, 0.01).at(e[0], 0.18, e[2]).bump(0.008, (_x, y) => Math.sin(y * 200)), fe);
    s.add('foot' + L, COP, ell(0.125, 0.1, 0.165).at(0, 0, 0.04).and(half(0, -1, 0, 0.045), 0.02).at(f[0], 0.07, f[2]), { ...cu, paint: patina });
    s.add('foot' + L, IRON, box(0.115, 0.022, 0.16, 0.02).at(f[0], 0.025, f[2] + 0.04), fe);
    s.add('foot' + L, BR, around(4, (t) => sphere(0.014).at(Math.cos(t + 0.8) * 0.09, 0, Math.sin(t + 0.8) * 0.12)).at(f[0], 0.1, f[2] + 0.04), br);
  });
  // Boiler.
  s.add('chest', COP, cyl(0.31, 0.27, 0.07).at(0, 0.78, 0), { ...cu, paint: patina });
  for (const y of [0.57, 0.78, 0.99]) s.add('chest', y === 0.78 ? BR : IRON, cyl(0.322, 0.026, 0.008).at(0, y, 0), y === 0.78 ? br : fe);
  for (const y of [0.57, 0.99]) s.add('chest', BR, around(16, (a) => sphere(0.015).at(Math.cos(a) * 0.324, y, Math.sin(a) * 0.324)), br);
  // Furnace door: his heart is literally on fire.
  s.add('chest', IRON, cyl(0.15, 0.03, 0.012).rot(Math.PI / 2).at(0, 0.76, 0.32), fe);
  s.add('chest', '#ff7a1a', cyl(0.118, 0.02, 0.005).rot(Math.PI / 2).at(0, 0.76, 0.337), { glow: 1, paint: (_x, y, _z, c) => mix(c, '#ffe066', 1 - step(0.66, 0.8, y)) });
  let bars: Shape = box(0.012, 0.115, 0.012, 0.006).at(0, 0.76, 0.362);
  for (const x of [-0.07, 0.07]) bars = bars.or(box(0.012, 0.095, 0.012, 0.006).at(x, 0.76, 0.362));
  s.add('chest', '#2f3440', bars.or(ring(0.128, 0.02).rot(Math.PI / 2).at(0, 0.76, 0.35)), fe);
  s.add('chest', '#fffaf0', cyl(0.05, 0.014, 0.004).rot(Math.PI / 2 - 0.1, 0.55, 0).at(0.19, 0.93, 0.27), { rough: 0.3, paint: (x, y, _z, c) => { if (Math.abs(x - 0.19 - (y - 0.93)) < 0.007 && y > 0.925) mix(c, '#d42a2a', 1); } });
  s.add('chest', BR, ring(0.05, 0.011).rot(Math.PI / 2 - 0.1, 0.55, 0).at(0.192, 0.93, 0.275), br);
  s.add('chest', BR, tube([[-0.2, 1.0, 0.2], [-0.28, 0.95, 0.22], [-0.29, 0.7, 0.21], [-0.24, 0.6, 0.24]], 0.018), br);
  s.add('coat', IRON, cyl(0.09, 0.2, 0.03).at(0.1, 0.8, -0.36).or(cyl(0.09, 0.2, 0.03).at(-0.1, 0.8, -0.36)), { ...fe, paint: (_x, y, _z, c) => { if (Math.abs(y - 0.8) < 0.05) mix(c, '#c0392b', 0.9); } });
  // Drive wheels for shoulders.
  both((k, L) => {
    const a = m(j.arm, k), e = m(j.fore, k), h = m(j.hand, k);
    s.add('arm' + L, '#b8302a', cyl(0.125, 0.032, 0.012).cut(around(5, (t) => cyl(0.03, 0.1).at(Math.cos(t) * 0.066, 0, Math.sin(t) * 0.066)), 0.008).rot(0, 0, Math.PI / 2).at(a[0] + 0.01 * k, a[1], a[2]), { rough: 0.45, metal: 0.3 });
    s.add('arm' + L, IRON, ring(0.125, 0.017).rot(0, 0, Math.PI / 2).at(a[0] + 0.01 * k, a[1], a[2]), fe);
    s.add('arm' + L, BR, cyl(0.036, 0.055, 0.012).rot(0, 0, Math.PI / 2).at(a[0] + 0.02 * k, a[1], a[2]), br);
    s.add('arm' + L, IRON, cap(a, e, 0.045), fe);
    s.add('fore' + L, BR, sphere(0.066).at(...e), br);
    s.add('fore' + L, COP, cap([e[0] + (h[0] - e[0]) * 0.35, e[1] + (h[1] - e[1]) * 0.35, e[2] + (h[2] - e[2]) * 0.35], [e[0] + (h[0] - e[0]) * 0.8, e[1] + (h[1] - e[1]) * 0.8, e[2] + (h[2] - e[2]) * 0.8], 0.062, 0.078), { ...cu, paint: patina });
    hand(s, 'hand' + L, h, k, '#7b8598', 1.3);
  });
  // Head: headlamp eye, cow-catcher jaw.
  s.add('chest', IRON, cyl(0.12, 0.05, 0.01).at(0, 1.075, 0.02).bump(0.01, (_x, y) => Math.sin(y * 180)), fe);
  s.add('head', COP, cyl(0.235, 0.16, 0.08).at(0, 1.27, 0.02), { ...cu, paint: patina });
  s.add('head', BR, cyl(0.244, 0.016, 0.006).at(0, 1.4, 0.02).or(cyl(0.244, 0.016, 0.006).at(0, 1.145, 0.02)), br);
  s.add('head', IRON, cyl(0.112, 0.07, 0.012).rot(Math.PI / 2).at(-0.085, 1.3, 0.235), fe);
  s.add('head', BR, ring(0.106, 0.018).rot(Math.PI / 2).at(-0.085, 1.3, 0.305), br);
  s.add('head', '#fff3b0', ell(0.095, 0.095, 0.03).at(-0.085, 1.3, 0.297), { glow: 0.85, rough: 0.1, paint: (x, y, _z, c) => mix(c, '#ffb52e', step(0.045, 0.095, Math.hypot(x + 0.085, y - 1.3))) });
  s.add('head', '#2a1a14', ell(0.04, 0.046, 0.02).at(-0.075, 1.3, 0.316), { rough: 0.1 });
  s.add('head', '#ffffff', sphere(0.013).at(-0.06, 1.32, 0.333), { glow: 1 });
  s.add('head', BR, ring(0.062, 0.014).rot(Math.PI / 2).rot(0, 0.35, 0).at(0.125, 1.295, 0.225), br);
  s.add('head', '#fff3b0', ell(0.055, 0.055, 0.03).rot(0, 0.35, 0).at(0.125, 1.295, 0.218), { glow: 0.85, rough: 0.1 });
  s.add('head', '#2a1a14', ell(0.026, 0.03, 0.02).rot(0, 0.35, 0).at(0.13, 1.295, 0.236), { rough: 0.1 });
  s.add('head', IRON, box(0.075, 0.018, 0.022, 0.01).rot(0, 0.35, 0.22).at(0.13, 1.385, 0.235), fe);
  s.add('head', IRON, box(0.115, 0.02, 0.05, 0.012).rot(0, 0, 0.14).at(-0.085, 1.425, 0.27), fe);
  let cow: Shape = box(0.2, 0.018, 0.03, 0.01).at(0, 1.185, 0.235).or(box(0.12, 0.016, 0.03, 0.01).at(0, 1.06, 0.325));
  for (let i = -3; i <= 3; i++) cow = cow.or(cap([i * 0.056, 1.185, 0.245 - Math.abs(i) * 0.006], [i * 0.034, 1.06, 0.34 - Math.abs(i) * 0.014], 0.015));
  s.add('head', '#c0392b', cow, { metal: 0.35, rough: 0.4 });
  both((k) => s.add('head', BR, cyl(0.055, 0.03, 0.01).rot(0, 0, Math.PI / 2).at(0.245 * k, 1.28, 0.02).or(sphere(0.026).at(0.285 * k, 1.28, 0.02)), br));
  // Smokestack.
  s.add('tail', IRON, cone(0.075, 0.07, 0.1, 0.01).at(0.02, 1.5, 0).or(cone(0.075, 0.165, 0.075, 0.015).at(0.02, 1.645, 0), 0.02).cut(cyl(0.11, 0.05).at(0.02, 1.74, 0), 0.02), fe);
  s.add('tail', BR, ring(0.158, 0.02).at(0.02, 1.71, 0).or(ring(0.082, 0.016).at(0.02, 1.43, 0)), br);
  s.add('head', BR, cyl(0.022, 0.05, 0.008).at(-0.15, 1.47, 0).or(sphere(0.034).at(-0.15, 1.53, 0), 0.01), br);
  // Gear thrower.
  const w = j.weapon, a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o);
  a('#8a4a26', cap([0, 0.0, -0.02], [0, -0.1, -0.06], 0.034, 0.04), { rough: 0.4, paint: wood('#552a12') });
  a(IRON, box(0.06, 0.05, 0.2, 0.025).at(0, 0.055, 0.1), fe);
  a(COP, cyl(0.075, 0.11, 0.02).rot(Math.PI / 2).at(0, 0.06, 0.05), cu);
  a('#c0392b', box(0.03, 0.02, 0.16, 0.01).at(0.085, 0.07, 0.34).or(box(0.03, 0.02, 0.16, 0.01).at(-0.085, 0.07, 0.34)).or(box(0.1, 0.025, 0.03, 0.01).at(0, 0.07, 0.2)), { metal: 0.3, rough: 0.4 });
  a(BR, gear(0.125, 0.024, 10).at(0, 0.09, 0.36), br);
  return { sculpt: s, joints: j, scale: 0.92, stride: 0.75, sway: 0.5, hold: { pos: [-0.24, 0.78, 0.42], yaw: 0, pitch: 0, right: [0, -0.04, -0.03], left: [0.08, 0.03, 0.2], muzzle: [0, 0.09, 0.45], throws: false } };
}
export const gear = (r: number, t: number, n: number) => cyl(r * 0.8, t, 0.006).or(around(n, (a) => box(r * 0.13, t, r * 0.16, 0.006).at(0, 0, r * 0.86).rot(0, a, 0)), 0.008).cut(cyl(r * 0.24, 1)).cut(around(5, (a) => cyl(r * 0.14, 1).at(Math.cos(a) * r * 0.5, 0, Math.sin(a) * r * 0.5)), 0.004);

const MAKE: Record<BrawlerId, () => Model> = { marta, barney, fitil, harry, doc, tuz, sova, bolt, hvat, dillo, tonk, iskra };
/** `look` 3 and 4 are full costumes with their own shapes; the others only change colours in the shader. */
export const buildBrawler = (id: BrawlerId, look = 0): Model => { const b = MAKE[id](); if (look > 2) dress(b, id, look); return b; };
