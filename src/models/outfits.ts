import type { BrawlerId } from '../sim/brawlers.ts';
import { both, brows, cloth, hat, leather, mix, star, step, wood, type Model } from './brawlers.ts';
import { around, box, cap, cone, cyl, ell, half, hex, noise, ring, sphere, tube, type Part, type RGB, type Sculpt, type Shape, type V3 } from './sdf.ts';

/**
 * Full costumes: they take parts of a fighter away, dye the cloth that stays and put new
 * shapes on. Everything is measured in the fighter's own bind pose.
 */
type P = (x: number, y: number, z: number, c: RGB) => void;
const brass = { metal: 0.9, rough: 0.27 }, steel = { metal: 0.85, rough: 0.32 }, soft = { rough: 0.9 };
const same = (a: RGB, h: string) => { const b = hex(h); return Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 0.01; };
const lum = (c: RGB) => c[0] * 0.3 + c[1] * 0.55 + c[2] * 0.15 + 0.02;

class Tailor {
  readonly s: Sculpt; readonly w: V3;
  constructor(b: Model) { this.s = b.sculpt; this.w = b.joints.weapon; }
  /** Remove parts by bone and colour; `y` keeps the cut to a band of heights. */
  off(bone: string, colors: string[] | null, y0 = -9, y1 = 9) { this.s.parts = this.s.parts.filter((p) => !(p.skin.bone === bone && (!colors || colors.some((c) => same(p.color, c))) && p.shape.lo[1] >= y0 && p.shape.hi[1] <= y1)); return this; }
  /** Dye cloth: folds and prints keep their light and shade, the colour changes. */
  dye(map: Record<string, string>, bones?: string[]) {
    for (const p of this.s.parts) for (const [from, to] of Object.entries(map)) if (same(p.color, from) && (!bones || bones.includes(p.skin.bone))) {
      const old: RGB = [...p.color], now = hex(to), f = p.paint, base = lum(old); p.color = now;
      if (f) p.paint = (x, y, z, c) => { const k: RGB = [...old]; f(x, y, z, k); const q = Math.min(1.7, lum(k) / base); c[0] = Math.min(1, now[0] * q); c[1] = Math.min(1, now[1] * q); c[2] = Math.min(1, now[2] * q); };
      break;
    }
    return this;
  }
  add(bone: string, color: string, shape: Shape, o: Partial<Omit<Part, 'shape' | 'color' | 'skin'>> = {}) { this.s.add(bone, color, shape, o); return this; }
  pair(f: (k: 1 | -1, L: 'L' | 'R') => void) { both(f); return this; }
  /** A cape on the back, open in front. */
  cape(color: string, dark: string, r0: number, r1: number, y0: number, y1: number, z = 0, lining?: string) {
    const h = (y1 - y0) / 2, y = (y1 + y0) / 2;
    return this.add('coat', color, cone(r0, r1, h, 0.02).cut(cone(r0 - 0.055, r1 - 0.055, h + 0.02, 0.01)).and(half(0, 0, 1, -0.04)).bump(0.012, (x, _y, q) => Math.sin(Math.atan2(x, q) * 13)).at(0, y, z), { cell: 0.03, ...soft, paint: (x, yy, q, c) => { cloth(dark, y0, y1)(x, yy, q, c); if (lining && Math.hypot(x, q - z) < r1 + ((r0 - r1) * (y1 - yy)) / (y1 - y0) - 0.035) mix(c, lining, 1); } });
  }
  fur(bone: string, color: string, light: string, R: number, r: number, at: V3, tilt = 0) { return this.add(bone, color, ring(R, r).rot(tilt).at(...at).bump(r * 0.28, (x, y, z) => noise(x * 22, y * 22, z * 22)), { ...soft, paint: (x, y, z, c) => mix(c, light, 0.35 + 0.5 * noise(x * 16, y * 16, z * 16)) }); }
  /** A lens strap goggle pair on the head. */
  goggles(y: number, z: number, x: number, r: number, frame: string, glass: string, bone = 'head', tilt = 0) {
    return this.pair((k) => { this.add(bone, frame, cyl(r, 0.032, 0.01).cut(cyl(r * 0.76, 0.1)).rot(Math.PI / 2 + tilt).at(x * k, y, z), { metal: 0.8, rough: 0.3 }); this.add(bone, glass, cyl(r * 0.8, 0.016, 0.005).rot(Math.PI / 2 + tilt).at(x * k, y, z + 0.006), { rough: 0.06, glow: 0.15 }); });
  }
}
const stripes = (dark: string, f: number, k = 0): P => (_x, y, z, c) => { if (Math.sin(y * f + z * k) > 0) mix(c, dark, 1); };
const stars = (col: string, f: number, r = 0.16): P => (x, y, z, c) => { const u = ((x * f + 50.3) % 1) - 0.5, v = ((y * f + z * f * 0.5 + 50) % 1) - 0.5, a = Math.atan2(u, v), q = Math.hypot(u, v); if (q < r * (0.7 + 0.45 * Math.cos(a * 5))) mix(c, col, 1); };
/** Zigzag crown made of `n` teeth. */
const crown = (r: number, h: number, n: number) => cyl(r, h, 0.012).cut(cyl(r - 0.035, h + 0.1)).or(around(n, (a) => cone(0.05, 0.004, h * 0.9, 0.004).at(Math.sin(a) * (r - 0.02), h * 1.4, Math.cos(a) * (r - 0.02)).or(sphere(0.024).at(Math.sin(a) * (r - 0.02), h * 2.3, Math.cos(a) * (r - 0.02)))));
const bolt = (h: number, t: number) => tube([[0.12 * h, h * 0.5, 0], [-0.14 * h, 0, 0], [0.1 * h, 0.02 * h, 0], [-0.12 * h, -h * 0.5, 0]], t, t * 0.4, 0.005);

type Look = (t: Tailor, b: Model) => void;
export const LOOKS: Record<BrawlerId, [Look, Look]> = {
  // ------------------------------------------------ Marta: trapper of the north / queen of the outlaws
  marta: [
    (t) => {
      t.off('head', ['#f7e3bd', '#7a3d1b', '#ffd35c'], 1.4).dye({ '#2f7fc4': '#b85a3c', '#3a4a7c': '#6a5a48', '#e23b3b': '#3f8f8a', '#fff3dc': '#e8d3ad' });
      t.add('head', '#8a5a3a', ell(0.31, 0.24, 0.3).at(0, 1.56, -0.03).cut(half(0, 1, 0, 1.475), 0.02), { ...soft, paint: leather });
      t.add('head', '#f6ead6', ell(0.3, 0.09, 0.14).at(0, 1.56, 0.19).or(ring(0.27, 0.075).at(0, 1.52, -0.03), 0.05).bump(0.022, (x, y, z) => noise(x * 20, y * 20, z * 20)), { ...soft, paint: (x, y, z, c) => mix(c, '#c9b294', 0.25 + 0.4 * noise(x * 14, y * 14, z * 14)) });
      t.pair((k) => t.add('head', '#8a5a3a', ell(0.05, 0.17, 0.1).at(0.29 * k, 1.36, -0.02), { ...soft, paint: leather }).add('head', '#f6ead6', ell(0.035, 0.15, 0.085).at(0.262 * k, 1.35, 0.0).bump(0.014, (x, y, z) => noise(x * 24, y * 24, z * 24)), soft));
      t.fur('chest', '#f6ead6', '#c9b294', 0.17, 0.075, [0, 1.06, 0.01], 0.15).fur('hips', '#f6ead6', '#c9b294', 0.18, 0.05, [0, 0.56, 0]);
      t.pair((k, L) => t.add('fore' + L, '#f6ead6', sphere(0.088).at(0.5 * k, 0.69, 0.03).bump(0.018, (x, y, z) => noise(x * 24, y * 24, z * 24)), soft));
      t.add('head', '#ffd35c', star(0.05, 0.012).rot(Math.PI / 2).at(0, 1.57, 0.325), brass);
    },
    (t) => {
      t.off('head', ['#f7e3bd', '#7a3d1b', '#ffd35c'], 1.4).off('coat', ['#e2b872']).dye({ '#2f7fc4': '#2e2a3a', '#3a4a7c': '#8a2f4a', '#fff3dc': '#f3dfe0', '#8a3b1c': '#e8dcc8', '#7a3d1b': '#2e2a3a' });
      hat(t.s, { brim: 0.5, brimZ: 0.36, curl: 0.95, droop: -0.35, r1: 0.25, r2: 0.2, h: 0.22, color: '#2e2a3a', dark: '#1c1826', band: '#c23b5a', tilt: [-0.1, 0], at: [0, 1.57, 0] });
      t.add('head', '#fff6e6', sphere(0.062).at(0, 1.71, 0.24).or(box(0.036, 0.03, 0.03, 0.012).at(0, 1.655, 0.25), 0.02), { rough: 0.5, paint: (x, y, z, c) => { if (z > 0.27 && Math.hypot(Math.abs(x) - 0.026, y - 1.705) < 0.017) mix(c, '#1c1826', 1); if (y < 1.665 && Math.abs(((x * 60) % 1 + 1) % 1 - 0.5) > 0.36) mix(c, '#1c1826', 0.9); } });
      t.add('head', '#ff7a8a', ell(0.04, 0.22, 0.03).rot(0.4, 0, -0.9).at(-0.33, 1.78, -0.12).bump(0.012, (x, y) => Math.sin((y + Math.abs(x)) * 90)), { paint: (_x, y, _z, c) => mix(c, '#ffd0c8', step(1.75, 1.95, y)) });
      t.cape('#8a2f4a', '#4e1830', 0.4, 0.2, 0.22, 1.06, -0.03, '#e0a84a');
      t.add('chest', '#e8b64a', ring(0.17, 0.02).rot(0.2).at(0, 1.04, 0.01), brass).pair((k) => t.add('chest', '#e8b64a', ell(0.1, 0.045, 0.1).at(0.25 * k, 1.04, 0), brass));
      t.add('hips', '#e8b64a', star(0.07, 0.014).rot(Math.PI / 2).at(0, 0.59, 0.175), brass);
    },
  ],
  // ------------------------------------------------ Barney: saloon cook / viking
  barney: [
    (t) => {
      t.off('head', ['#4a4350', '#c0392b'], 1.45).off('chest', ['#d8432f', '#4b2a16']).dye({ '#a3271f': '#fbf3e4', '#5a5f74': '#4f6a86' });
      t.add('head', '#fffaf0', cyl(0.17, 0.08, 0.02).at(0, 1.66, 0.18).or(around(6, (a) => sphere(0.115).at(Math.sin(a) * 0.12, 1.83, 0.18 + Math.cos(a) * 0.12)), 0.05).or(sphere(0.15).at(0, 1.87, 0.18), 0.05), { ...soft, paint: (_x, y, _z, c) => { mix(c, '#d8c4b0', (1 - step(1.58, 1.85, y)) * 0.35); } });
      t.add('hips', '#f2e6d0', ell(0.372, 0.36, 0.34).at(0, 0.74, 0.03).and(box(0.23, 0.33, 0.5, 0.04).at(0, 0.72, 0.4)).and(half(0, 0, -1, -0.12)), { ...soft, paint: (x, y, z, c) => { cloth('#c8ae88', 0.4, 0.8)(x, y, z, c); if (y < 0.7 && y > 0.56 && Math.abs(Math.abs(x) - 0.14) < 0.007) mix(c, '#9a7a58', 0.8); if (Math.hypot((x - 0.05) * 1.4, y - 0.86) < 0.045) mix(c, '#c23b2a', 0.8); } });
      t.add('chest', '#d9694a', ring(0.2, 0.05).rot(0.4).at(0, 1.03, 0.2).or(cone(0.012, 0.1, 0.08, 0.01).and(box(0.2, 0.2, 0.04)).rot(-0.4).at(0, 0.92, 0.42), 0.04), { ...soft, paint: cloth('#9c3f2a', 0.85, 1.05) });
      // A skillet hangs where the shells were.
      t.add('hips', '#4a4a56', cyl(0.13, 0.02, 0.012).cut(cyl(0.11, 0.02).at(0, 0.014, 0)).rot(0, 0, Math.PI / 2 - 0.2).at(-0.4, 0.5, 0.05).or(cap([-0.4, 0.6, 0.05], [-0.36, 0.78, 0.05], 0.02), 0.02), { metal: 0.6, rough: 0.45 });
      t.pair((k, L) => t.add('fore' + L, '#fffaf0', cap([0.6 * k, 0.76, -0.01], [0.63 * k, 0.7, 0.01], 0.125), soft));
    },
    (t) => {
      t.off('head', ['#4a4350', '#c0392b'], 1.45).off('chest', ['#d8432f', '#4b2a16']).dye({ '#a3271f': '#4f7a86', '#5a5f74': '#6a4a34', '#f0dfc2': '#c9a878' });
      t.add('head', '#a9b2c0', ell(0.225, 0.2, 0.225).at(0, 1.56, 0.17).cut(half(0, 1, 0, 1.52)), { ...steel, paint: (x, _y, _z, c) => { if (Math.abs(x) < 0.03) mix(c, '#e8b64a', 1); } });
      t.add('head', '#e8b64a', ring(0.222, 0.026).at(0, 1.53, 0.17).or(box(0.024, 0.09, 0.014, 0.01).rot(-0.15).at(0, 1.45, 0.41)).or(sphere(0.045).at(0, 1.77, 0.17)), brass);
      t.fur('chest', '#8a8494', '#e4dfe6', 0.36, 0.13, [0, 1.12, -0.04]);
      t.cape('#4f5f7a', '#2c3850', 0.46, 0.34, 0.2, 1.1, -0.08);
      t.pair((k) => { t.add('chest', '#a9b2c0', ell(0.15, 0.09, 0.15).at(0.38 * k, 1.13, 0.02), steel); t.add('head', '#e8b64a', ring(0.06, 0.018).rot(0, 0, 0.3 * k).at(0.3 * k, 1.465, 0.16), brass); t.add('head', '#6b3c20', tube([[0.08 * k, 1.0, 0.44], [0.1 * k, 0.86, 0.45], [0.09 * k, 0.74, 0.42]], 0.045, 0.025).bump(0.01, (_x, y) => Math.sin(y * 90))); t.add('head', '#e8b64a', cyl(0.036, 0.018, 0.006).at(0.092 * k, 0.79, 0.435), brass); });
      t.add('hips', '#a9b2c0', cyl(0.1, 0.02, 0.01).rot(Math.PI / 2).at(0, 0.6, 0.35), steel);
    },
  ],
  // ------------------------------------------------ Fitil: harvest pumpkin / winter bauble
  fitil: [
    (t) => {
      t.off('chest', ['#3d4050', '#2b2d3a', '#c9803a', '#e8a552', '#d8432f', '#a8552a']).off('chest', ['#ffd35c'], 0.5, 0.62).dye({ '#a8552a': '#5a7a4a', '#c9a06a': '#6a8a4a', '#2f3140': '#c9642a', '#fbf5ea': '#7aa05a', '#e98f6a': '#f0a050' });
      t.add('chest', '#e8823a', ell(0.51, 0.46, 0.5).at(0, 0.81, 0).bump(0.03, (x, _y, z) => Math.abs(Math.cos(Math.atan2(x, z) * 5)) - 0.5), { rough: 0.5, paint: (x, y, z, c) => { const r = Math.abs(Math.cos(Math.atan2(x, z) * 5)); mix(c, '#b8501c', (1 - step(0.05, 0.35, r)) * 0.7); mix(c, '#f5ae5a', step(0.95, 1.2, y) * 0.5); } });
      t.add('chest', '#5a7a3a', cone(0.15, 0.07, 0.07, 0.03).at(0, 1.29, 0).bump(0.014, (x, _y, z) => Math.sin(Math.atan2(x, z) * 7)), { paint: wood('#3f5a28') });
      for (const [a, l] of [[0.6, 0.3], [2.4, 0.26], [4.3, 0.3]]) t.add('chest', '#6f9a4a', ell(0.13, 0.018, l * 0.6).rot(-0.35).at(0, 1.24, l * 0.75).rot(0, a, 0).bump(0.006, (x, _y, z) => Math.sin(x * 60) * Math.cos(z * 40)), { cell: 0.016, ...soft });
      t.add('chest', '#6f9a4a', tube([[-0.1, 1.27, 0.12], [-0.26, 1.2, 0.26], [-0.33, 1.3, 0.3], [-0.42, 1.22, 0.24]], 0.016, 0.008));
      hat(t.s, { bone: 'tail', brim: 0.26, curl: 0.4, droop: 0.4, r1: 0.14, r2: 0.03, h: 0.34, color: '#4a3a5a', dark: '#2c2238', band: '#e8b64a', tilt: [-0.1, 0.25], at: [-0.22, 1.27, -0.12] });
    },
    (t) => {
      t.off('chest', ['#2b2d3a', '#d8432f', '#e8a552']).off('chest', ['#ffd35c'], 0.5, 0.62).dye({ '#a8552a': '#3f6f5a', '#c9a06a': '#b8474a', '#e0a24a': '#fbf3e6', '#2f3140': '#8f2f3a' });
      for (const p of t.s.parts) if (same(p.color, '#3d4050')) { p.color = hex('#c24a4e'); p.metal = 0.45; p.rough = 0.16; p.paint = (x, y, z, c) => { const a = Math.atan2(x, z); if (Math.abs(y - 0.62 - 0.03 * Math.sin(a * 10)) < 0.014 || Math.abs(y - 0.5) < 0.014) mix(c, '#ffe6a8', 1); const u = ((a * 10) / 6.283 + 50) % 1, q = Math.hypot((u - 0.5) * 0.5, y - 0.56); if (q < 0.03) mix(c, '#fffaf0', 1); mix(c, '#8f2f3a', (1 - step(0.35, 0.6, y)) * 0.4); }; }
      t.add('chest', '#b83a40', cone(0.29, 0.1, 0.17, 0.04).at(0, 1.43, 0).or(tube([[0, 1.55, 0], [-0.1, 1.7, -0.02], [-0.25, 1.68, -0.02], [-0.33, 1.56, 0]], 0.11, 0.05, 0.06), 0.06), { ...soft, paint: cloth('#7a2028', 1.3, 1.65) });
      t.add('chest', '#fffaf0', sphere(0.075).at(-0.345, 1.5, 0).bump(0.014, (x, y, z) => noise(x * 26, y * 26, z * 26)), soft).fur('chest', '#fffaf0', '#dcd4d0', 0.285, 0.062, [0, 1.27, 0]);
      t.add('chest', '#fffaf0', ell(0.3, 0.2, 0.12).at(0, 0.63, 0.42).bump(0.028, (x, y, z) => noise(x * 13, y * 13, z * 13)), { ...soft, paint: (x, y, z, c) => mix(c, '#d4ccd0', 0.25 + 0.4 * noise(x * 12, y * 8, z * 12)) });
      t.pair((k, L) => t.add('fore' + L, '#fffaf0', sphere(0.105).at(0.635 * k, 0.6, 0.075).bump(0.018, (x, y, z) => noise(x * 24, y * 24, z * 24)), soft));
    },
  ],
  // ------------------------------------------------ Harry: deep-sea diver / king of the vault
  harry: [
    (t) => {
      t.off('head', null).off('chest', ['#dfe6ee']).dye({ '#2f8a86': '#c98a4a', '#37a099': '#d99a58', '#f3ead8': '#c9b48c', '#24513a': '#7a4a2a', '#c0392b': '#7a4a2a', '#f0b94a': '#e8c074', '#2b7c78': '#a86a34' });
      t.add('chest', '#d99a58', ell(0.33, 0.3, 0.31).at(0, 1.47, -0.02).cut(half(0, 1, 0, 1.3)), { metal: 0.75, rough: 0.28, paint: (x, y, _z, c) => { mix(c, '#7fb8a0', step(0.45, 0.8, noise(x * 8, y * 8, 3)) * 0.4); } }).add('chest', '#e8c074', ring(0.33, 0.035).at(0, 1.35, -0.02).or(around(10, (a) => sphere(0.026).at(Math.sin(a) * 0.35, 1.37, Math.cos(a) * 0.35 - 0.02))), brass);
      t.add('chest', '#e8c074', ring(0.12, 0.026).rot(Math.PI / 2 - 0.35).at(0, 1.53, 0.24), brass).add('chest', '#9adfe8', ell(0.115, 0.115, 0.03).rot(-0.35).at(0, 1.525, 0.235), { rough: 0.05, glow: 0.15 }).add('chest', '#e8c074', cyl(0.05, 0.05, 0.015).at(0, 1.79, -0.02).or(ring(0.06, 0.014).rot(Math.PI / 2).at(0, 1.87, -0.02)), brass);
      t.pair((k) => { t.add('chest', '#e8c074', ring(0.125, 0.024).rot(Math.PI / 2).at(0.155 * k, 1.075, 0.41), brass); t.add('chest', '#6a5a52', tube([[0.3 * k, 1.42, -0.1], [0.5 * k, 1.36, -0.24], [0.42 * k, 1.05, -0.42], [0.2 * k, 0.95, -0.42]], 0.036).bump(0.008, (x, y) => Math.sin((y + x) * 110)), { rough: 0.6 }); t.add('chest', '#7fb0c0', cap([0.17 * k, 0.66, -0.45], [0.17 * k, 1.08, -0.45], 0.12), { metal: 0.6, rough: 0.3 }); });
      t.add('chest', '#e8c074', cyl(0.095, 0.03, 0.01).rot(Math.PI / 2).at(0, 0.89, 0.405), brass);
    },
    (t) => {
      t.off('head', null).dye({ '#2f8a86': '#6a4a8f', '#37a099': '#7a5aa8', '#f3ead8': '#f7ead2', '#24513a': '#5a3a7a', '#c0392b': '#e8b64a', '#2b7c78': '#5a3f86', '#aab4c0': '#f0d9a0' });
      t.add('chest', '#e8b64a', crown(0.3, 0.075, 8).at(0, 1.42, 0), brass).add('chest', '#a83a5a', ell(0.25, 0.16, 0.25).at(0, 1.46, 0), { ...soft, paint: cloth('#6a2038', 1.4, 1.6) });
      for (let i = 0; i < 4; i++) t.add('chest', ['#5ad0c0', '#e0566a'][i % 2], sphere(0.032).at(Math.sin(i * 0.785 - 0.4) * 0.302, 1.42, Math.cos(i * 0.785 - 0.4) * 0.302), { rough: 0.08, glow: 0.2 });
      t.cape('#a83a5a', '#6a2038', 0.6, 0.47, 0.16, 1.24, -0.12, '#f7ead2');
      t.add('chest', '#fffaf0', tube([[-0.5, 1.2, 0.1], [-0.42, 1.3, -0.33], [0, 1.32, -0.42], [0.42, 1.3, -0.33], [0.5, 1.2, 0.1]], 0.085).bump(0.012, (x, y, z) => noise(x * 22, y * 22, z * 22)), { ...soft, paint: (x, y, z, c) => { if (Math.sin(x * 26 + 1) * Math.sin(z * 24 + y * 20) > 0.72) mix(c, '#2a2028', 1); } });
      t.pair((k) => t.add('chest', '#e8b64a', cyl(0.06, 0.02, 0.008).rot(Math.PI / 2).at(0.44 * k, 1.16, 0.2), brass));
    },
  ],
  // ------------------------------------------------ Doc: hot sauce / wizard
  doc: [
    (t) => {
      t.off('head', ['#39304a', '#27a06a', '#fbecc8'], 1.3).dye({ '#22a566': '#d2452e', '#4b4358': '#4f7a4a', '#6b3f63': '#e8a03a', '#c2355f': '#5a9a4a', '#8f1f45': '#3f7a34', '#c98f55': '#7aa84a' });
      for (const p of t.s.parts) if (same(p.color, '#d2452e')) p.paint = (x, y, z, c) => { mix(c, '#f08a3a', step(0.6, 1.05, y) * 0.55); mix(c, '#8f2418', (1 - step(0.4, 0.62, y)) * 0.6); if (x < -0.1 && z > 0 && Math.abs(Math.atan2(-x, z) - 1.15) < 0.07 && y > 0.46 && y < 1.08) mix(c, '#ffffff', 0.65); };
      // A chilli for a hat, sombrero brim under it.
      t.add('head', '#e8b85a', ell(0.4, 0.028, 0.4).or(ring(0.38, 0.03)).curl(0.5, 0.35).at(0, 1.37, 0), { ...soft, cell: 0.022, paint: (x, _y, z, c) => { const r = Math.hypot(x, z); if (Math.abs(r - 0.32) < 0.016 || Math.abs(r - 0.26) < 0.01) mix(c, '#c2452e', 1); if (Math.sin(r * 160) > 0.5) mix(c, '#b8843a', 0.35); } });
      t.add('head', '#d2352a', tube([[0, 1.38, 0], [0.02, 1.56, 0], [0.08, 1.74, -0.02], [0.2, 1.86, -0.04], [0.33, 1.88, -0.05]], 0.16, 0.02, 0.05), { rough: 0.18, paint: (_x, y, _z, c) => mix(c, '#8f1f18', (1 - step(1.4, 1.6, y)) * 0.4) }).add('head', '#5a9a4a', ring(0.155, 0.032).at(0, 1.42, 0).bump(0.012, (x, _y, z) => Math.sin(Math.atan2(x, z) * 8)));
      t.pair((k, L) => t.add('hand' + L, '#ffb347', cone(0.05, 0.005, 0.07, 0.006).at(0.57 * k, 0.5, 0.09).rot(0, 0, 0), { glow: 0.8 }));
    },
    (t) => {
      t.off('head', ['#39304a', '#27a06a', '#fbecc8'], 1.3).dye({ '#22a566': '#3f7ac0', '#4b4358': '#4a3f86', '#6b3f63': '#8a5a3a', '#c2355f': '#e8b64a', '#8f1f45': '#b8862a', '#4b3422': '#e8e4ee' });
      for (const p of t.s.parts) if (same(p.color, '#3f7ac0')) p.paint = (x, y, z, c) => { mix(c, '#8ad0f0', step(0.6, 1.05, y) * 0.5); mix(c, '#2a3f86', (1 - step(0.4, 0.62, y)) * 0.6); stars('#ffe9a8', 7, 0.12)(x, y, z, c); };
      hat(t.s, { brim: 0.4, curl: 0.15, droop: 0.12, r1: 0.2, r2: 0.06, h: 0.46, color: '#4a3f86', dark: '#2c2560', band: '#e8b64a', tilt: [-0.12, 0.08], at: [0, 1.36, 0] });
      t.add('head', '#4a3f86', tube([[-0.03, 1.78, -0.05], [-0.12, 1.88, -0.08], [-0.25, 1.85, -0.09]], 0.065, 0.012, 0.03), { ...soft, paint: cloth('#2c2560', 1.7, 1.9) }).add('head', '#ffe08a', star(0.06, 0.014).rot(Math.PI / 2 - 0.2).at(0, 1.55, 0.18), { glow: 0.35, ...brass });
      t.add('chest', '#f3eef6', ell(0.17, 0.24, 0.1).at(0, 0.5, 0.31).or(cone(0.03, 0.1, 0.1, 0.02).at(0, 0.3, 0.32), 0.08).bump(0.018, (x, y, z) => noise(x * 14, y * 5, z * 14)), { ...soft, paint: (x, y, z, c) => mix(c, '#b8b0c8', 0.3 + 0.4 * noise(x * 20, y * 4, z * 20)) });
      t.cape('#4a3f86', '#2c2560', 0.4, 0.2, 0.14, 1.14, -0.03, '#e8b64a');
    },
  ],
  // ------------------------------------------------ Tuz: stage magician / jester
  tuz: [
    (t) => {
      t.off('head', ['#2d2236', '#c2355f', '#fffaf0'], 1.41).off('head', ['#e0445f']).off('tail', null).dye({ '#33263f': '#26324a', '#c2355f': '#f3ead8', '#4a4458': '#26324a', '#b03060': '#c8a24a' });
      hat(t.s, { brim: 0.34, curl: 0.4, droop: -0.1, r1: 0.215, r2: 0.25, h: 0.4, color: '#26324a', dark: '#162034', band: '#c23b4a', flat: true, tilt: [-0.08, -0.12], at: [0, 1.56, 0] });
      // Porcelain half-mask, goatee, waxed tips.
      t.add('head', '#fffaf4', ell(0.247, 0.267, 0.238).at(0, 1.36, 0.01).and(half(-1, 0, 0, 0.0)).and(half(0, -1, 0, -1.3)).and(half(0, 0, -1, -0.06)).cut(ell(0.066, 0.05, 0.3).at(0.09, 1.385, 0.2), 0.012), { rough: 0.18 });
      t.add('head', '#2a1a1c', cone(0.004, 0.045, 0.05, 0.004).at(0, 1.07, 0.18)).pair((k) => t.add('head', '#2a1a1c', tube([[0.015 * k, 1.255, 0.245], [0.08 * k, 1.25, 0.235], [0.14 * k, 1.29, 0.2]], 0.018, 0.005))).add('head', '#8a3a30', tube([[-0.05, 1.205, 0.215], [0, 1.198, 0.222], [0.06, 1.222, 0.21]], 0.009));
      t.cape('#26324a', '#141d30', 0.46, 0.2, 0.16, 1.1, -0.03, '#c23b4a').add('chest', '#c23b4a', cone(0.24, 0.17, 0.09, 0.02).cut(cone(0.2, 0.13, 0.1, 0.01)).and(half(0, 0, 1, 0.06)).at(0, 1.14, 0), { cell: 0.022, ...soft });
      t.add('chest', '#fffaf0', cone(0.05, 0.02, 0.05, 0.01).rot(0, 0, Math.PI / 2).and(box(1, 1, 0.03)).at(0.055, 1.05, 0.15).or(cone(0.05, 0.02, 0.05, 0.01).rot(0, 0, -Math.PI / 2).and(box(1, 1, 0.03)).at(-0.055, 1.05, 0.15)).or(sphere(0.026).at(0, 1.05, 0.16), 0.01));
      t.add('head', '#fffaf0', ell(0.034, 0.12, 0.022).at(0.06, 1.98, 0).or(ell(0.034, 0.12, 0.022).rot(0, 0, 0.3).at(-0.03, 1.98, 0)).or(sphere(0.085).at(0.02, 1.87, 0.02), 0.03), { ...soft, paint: (x, y, z, c) => { if (y > 1.92 && z > 0.008) mix(c, '#f0a8b0', 0.8); if (z > 0.06 && Math.hypot(Math.abs(x - 0.02) - 0.03, y - 1.89) < 0.013) mix(c, '#2a1a1c', 1); } });
    },
    (t) => {
      t.off('head', ['#2d2236', '#c2355f', '#fffaf0'], 1.41).off('head', ['#e0445f', '#2a1a1c'], 0, 1.7).off('tail', null).off('coat', null).dye({ '#33263f': '#7a4a9a', '#c2355f': '#e8b64a', '#4a4458': '#3f8f8a', '#b03060': '#e8b64a', '#2a1c22': '#7a4a9a', '#d99a6c': '#f7e6dc' });
      const half2: P = (x, _y, _z, c) => { if (x > 0) mix(c, '#3f8f8a', 1); };
      t.add('head', '#7a4a9a', ell(0.275, 0.28, 0.265).at(0, 1.4, -0.025).cut(ell(0.2, 0.24, 0.3).at(0, 1.32, 0.2), 0.03), { ...soft, paint: half2 });
      for (const [k, c1] of [[1, '#3f8f8a'], [-1, '#7a4a9a']] as const) t.add('head', c1, tube([[0.1 * k, 1.58, 0], [0.26 * k, 1.8, -0.02], [0.44 * k, 1.78, 0], [0.5 * k, 1.6, 0.02]], 0.14, 0.035, 0.06), { ...soft, paint: stripes(k > 0 ? '#5fb0a8' : '#9a6aba', 34, 0) }).add('head', '#ffd35c', sphere(0.055).at(0.51 * k, 1.53, 0.02).cut(box(0.06, 0.007, 0.06).at(0.51 * k, 1.515, 0.02)), brass);
      t.add('head', '#e8b64a', tube([[0, 1.6, -0.05], [0, 1.82, -0.2], [0, 1.72, -0.4]], 0.13, 0.03, 0.05), { ...soft, paint: stripes('#f5d080', 30) }).add('head', '#ffd35c', sphere(0.05).at(0, 1.67, -0.43), brass);
      t.add('chest', '#fbf3e6', cone(0.27, 0.12, 0.05, 0.015).cut(cone(0.22, 0.06, 0.05).at(0, -0.02, 0)).bump(0.022, (x, _y, z) => Math.sin(Math.atan2(x, z) * 12)).at(0, 1.06, 0), { cell: 0.02, ...soft, paint: (x, y, z, c) => { if (Math.hypot(x, z) > 0.245) mix(c, '#e8b64a', 1); void y; } });
      t.pair((k) => t.add('head', k > 0 ? '#d9566a' : '#3f8f8a', cone(0.034, 0.002, 0.05, 0.003).and(box(1, 1, 0.03)).at(0.092 * k, 1.27, 0.222).or(cone(0.002, 0.034, 0.03, 0.003).and(box(1, 1, 0.03)).at(0.092 * k, 1.19, 0.2))));
      t.add('head', '#c23b4a', tube([[-0.1, 1.24, 0.2], [-0.05, 1.2, 0.226], [0.04, 1.2, 0.226], [0.11, 1.255, 0.196]], 0.012, 0.009)).add('head', '#e06a7a', sphere(0.042).at(0, 1.31, 0.255), { rough: 0.2 }); brows(t.s, 0.095, 1.47, 0.205, '#4a2a5a', 0.05, -0.02, 0.013);
      t.pair((k, L) => t.add('foot' + L, '#e8b64a', tube([[0.14 * k, 0.07, 0.1], [0.14 * k, 0.1, 0.24], [0.14 * k, 0.2, 0.26]], 0.05, 0.015)).add('foot' + L, '#ffd35c', sphere(0.032).at(0.14 * k, 0.225, 0.24), brass));
    },
  ],
  // ------------------------------------------------ Sova: stargazer / snow shaman
  sova: [
    (t) => {
      t.off('head', ['#5c3d2a', '#ffd35c'], 1.3).off('tail', null).dye({ '#7d4fc4': '#2f4a78', '#a87b52': '#8a7a9a', '#8a6040': '#5a4a72' });
      for (const p of t.s.parts) if (same(p.color, '#2f4a78')) { const f = p.paint!; p.paint = (x, y, z, c) => { f(x, y, z, c); mix(c, '#2f4a78', 0.75); stars('#ffe9a8', 6.5, 0.13)(x, y, z, c); if (y < 0.69) mix(c, '#e8b64a', 1); }; }
      hat(t.s, { brim: 0.36, curl: 0.1, droop: 0.1, r1: 0.23, r2: 0.05, h: 0.52, color: '#2f4a78', dark: '#1c2c50', band: '#e8b64a', tilt: [-0.14, 0.06], at: [0, 1.42, -0.01] });
      t.add('head', '#ffe08a', ring(0.075, 0.022).cut(sphere(0.07).at(0.05, 0, 0)).rot(Math.PI / 2 - 0.2).at(0, 1.62, 0.17), { glow: 0.5 }).add('head', '#ffe08a', star(0.055, 0.012).rot(Math.PI / 2).at(-0.04, 1.96, -0.07), { glow: 0.5 });
      t.goggles(1.245, 0.345, 0.12, 0.115, '#e8b64a', '#cfe8ff').off('head', ['#cfe8ff']);
      t.add('chest', '#e8b64a', cap([0.1, 0.62, -0.33], [-0.2, 1.12, -0.3], 0.07, 0.05).or(cyl(0.085, 0.025, 0.01).rot(0, 0, 0.55).at(0.09, 0.64, -0.33)), brass).add('chest', '#6a4a34', cap([0.04, 0.72, -0.325], [-0.12, 0.99, -0.31], 0.078, 0.068), { paint: leather });
    },
    (t) => {
      t.off('head', ['#5c3d2a', '#ffd35c'], 1.3).off('tail', null).dye({ '#7d4fc4': '#5fa0b0', '#a87b52': '#eef0f2', '#8a6040': '#b8c4d0', '#f4e2c2': '#ffffff', '#ffb31a': '#4ab0d8', '#ffd84a': '#d8f4ff' });
      for (const p of t.s.parts) if (same(p.color, '#eef0f2')) p.paint = (x, y, z, c) => { if (noise(x * 24, y * 15, z * 24) > 0.42) mix(c, '#8a98a8', 0.8); };
      // Antlers, bone beads, fur mantle.
      t.pair((k) => t.add('head', '#d8b88a', tube([[0.13 * k, 1.44, -0.02], [0.24 * k, 1.62, -0.04], [0.38 * k, 1.74, -0.02], [0.4 * k, 1.92, 0.02]], 0.04, 0.012, 0.02).or(tube([[0.27 * k, 1.65, -0.04], [0.22 * k, 1.8, 0.02]], 0.026, 0.01, 0.02), 0.02).or(tube([[0.38 * k, 1.74, -0.02], [0.52 * k, 1.8, 0.0]], 0.024, 0.01, 0.02), 0.02), { rough: 0.5, paint: (_x, y, _z, c) => mix(c, '#fff3dc', step(1.7, 1.9, y)) }).add('head', '#d9694a', ell(0.025, 0.13, 0.014).rot(0.1, 0, 0.12 * k).at(0.33 * k, 1.2, 0.06).bump(0.003, (_x, y) => Math.sin(y * 140))));
      t.add('head', '#d9694a', ring(0.285, 0.03).rot(-0.1).at(0, 1.43, 0), { paint: (x, _y, z, c) => { if (Math.sin(Math.atan2(x, z) * 16) > 0) mix(c, '#fff3dc', 1); } }).add('head', '#5ad0e0', cone(0.004, 0.045, 0.06, 0.004).at(0, 1.42, 0.31), { glow: 0.35, rough: 0.1 });
      t.fur('chest', '#e4e8ee', '#a8b4c4', 0.26, 0.11, [0, 1.02, -0.01]);
      t.add('chest', '#fff3dc', around(9, (a) => cone(0.004, 0.022, 0.05, 0.004).at(Math.sin(a) * 0.29, 0.93, Math.cos(a) * 0.29)));
    },
  ],
  // ------------------------------------------------ Bolt: locomotive / knight
  bolt: [
    (t) => {
      t.off('tail', null).dye({ '#d9772b': '#3f6a58', '#c0392b': '#e8c074' });
      t.add('tail', '#3a3f4c', cyl(0.1, 0.14, 0.02).at(0, 1.55, 0).or(cone(0.1, 0.2, 0.08, 0.02).at(0, 1.74, 0)).or(cyl(0.2, 0.03, 0.012).at(0, 1.83, 0)), { metal: 0.6, rough: 0.4, paint: (_x, y, _z, c) => { if (Math.abs(y - 1.46) < 0.02 || y > 1.805) mix(c, '#d9694a', 1); } }).add('tail', '#2a2024', cyl(0.16, 0.012, 0.004).at(0, 1.862, 0));
      // Boiler front with a lamp, cowcatcher skirt.
      t.add('chest', '#3a3f4c', cyl(0.24, 0.05, 0.02).rot(Math.PI / 2).at(0, 0.79, 0.32).or(around(8, (a) => sphere(0.02).at(Math.sin(a) * 0.2, 0.79 + Math.cos(a) * 0.2, 0.37))), { metal: 0.7, rough: 0.4 }).add('chest', '#e8b64a', cyl(0.105, 0.05, 0.015).rot(Math.PI / 2).at(0, 0.79, 0.4), brass).add('chest', '#fff0b0', ell(0.085, 0.085, 0.035).at(0, 0.79, 0.45), { glow: 0.9 });
      let grill: Shape = box(0.34, 0.022, 0.03, 0.01).at(0, 0.5, 0.33); for (let i = -3; i <= 3; i++) grill = grill.or(cap([i * 0.1, 0.5, 0.33], [i * 0.062, 0.33, 0.52 - Math.abs(i) * 0.05], 0.02)); t.add('chest', '#d9694a', grill.or(cap([-0.19, 0.33, 0.4], [0, 0.33, 0.52], 0.02)).or(cap([0.19, 0.33, 0.4], [0, 0.33, 0.52], 0.02)), { metal: 0.3, rough: 0.4 });
      t.add('head', '#e8b64a', cone(0.07, 0.05, 0.05, 0.02).at(0.13, 1.47, -0.08).or(sphere(0.03).at(0.13, 1.54, -0.08)), brass).pair((k) => t.add('chest', '#e8b64a', cap([0.33 * k, 0.72, 0.22], [0.33 * k, 0.72, -0.24], 0.018), brass).add('chest', '#d9694a', cyl(0.13, 0.03, 0.01).cut(cyl(0.095, 0.1)).rot(0, 0, Math.PI / 2).at(0.35 * k, 0.72, -0.12).or(around(6, (a) => cap([0, 0, 0], [0, Math.cos(a) * 0.11, Math.sin(a) * 0.11], 0.014)).at(0.35 * k, 0.72, -0.12)), { metal: 0.3, rough: 0.4 }));
    },
    (t) => {
      t.off('tail', null).off('head', ['#c0392b']).dye({ '#d9772b': '#b8c0cc', '#525a6b': '#6f7a8f' });
      t.add('head', '#c4ccd8', ell(0.29, 0.29, 0.29).at(0, 1.33, 0.02).cut(half(0, 1, 0, 1.24)).cut(box(0.26, 0.085, 0.3, 0.02).at(0, 1.31, 0.3)), { ...steel, paint: (x, _y, _z, c) => { if (Math.abs(x) < 0.022) mix(c, '#e8b64a', 1); } });
      t.add('head', '#e8b64a', box(0.21, 0.018, 0.02, 0.008).at(0, 1.41, 0.27), brass).add('head', '#c4ccd8', ell(0.27, 0.12, 0.2).at(0, 1.13, 0.12).cut(half(0, -1, 0, -1.17)).cut(ell(0.2, 0.2, 0.16).at(0, 1.2, 0.02)), { ...steel, paint: (x, y, z, c) => { if (z > 0.2 && Math.abs(((x * 16) % 1 + 1) % 1 - 0.5) < 0.16 && y < 1.15) mix(c, '#2a2f3a', 0.9); } });
      t.add('tail', '#c23b4a', tube([[0, 1.6, 0.02], [0, 1.8, -0.02], [0, 1.88, -0.18], [0, 1.74, -0.36], [0, 1.52, -0.42]], 0.06, 0.1, 0.06).bump(0.024, (x, y, z) => Math.sin((y + z) * 60) * 0.6 + noise(x * 20, y * 20, z * 20) * 0.5), { ...soft, paint: (_x, y, z, c) => mix(c, '#e88a7a', 0.3 + 0.3 * Math.sin((y + z) * 60)) });
      t.pair((k) => t.add('chest', '#c4ccd8', ell(0.17, 0.12, 0.17).at(0.36 * k, 1.0, 0).cut(half(0, 1, 0, 0.93)), { ...steel, paint: (_x, y, _z, c) => { if (y < 0.955) mix(c, '#e8b64a', 1); } }).add('chest', '#e8b64a', cone(0.04, 0.004, 0.07, 0.004).at(0.38 * k, 1.15, 0), brass));
      t.cape('#c23b4a', '#7a2030', 0.42, 0.28, 0.22, 1.04, -0.16);
      t.add('chest', '#e8b64a', star(0.12, 0.014).rot(Math.PI / 2).at(0, 0.8, 0.375), brass);
    },
  ],
  // ------------------------------------------------ Hvat: desert nomad / river pirate
  hvat: [
    (t) => {
      t.off('head', ['#2f2a38']).dye({ '#4f8a86': '#d9b27a', '#6a5a4a': '#8a4a3a', '#8a4a2a': '#5a7a9a' });
      t.add('head', '#f3e2c0', ell(0.25, 0.19, 0.25).at(0, 1.5, -0.01).cut(half(0, 1, 0, 1.41), 0.02).or(tube([[-0.22, 1.45, 0.08], [0, 1.47, 0.24], [0.22, 1.45, 0.08], [0.2, 1.45, -0.14], [0, 1.45, -0.24], [-0.2, 1.45, -0.14], [-0.22, 1.45, 0.08]], 0.055), 0.03).bump(0.014, (x, y, z) => Math.sin(y * 60 + Math.atan2(x, z) * 2)), { ...soft, paint: cloth('#b8925a', 1.38, 1.6) });
      t.add('chest', '#c2553e', ring(0.17, 0.085).rot(0.15).at(0, 1.07, 0.03).bump(0.012, (x, y, z) => Math.sin(y * 50 + Math.atan2(x, z) * 3)).or(tube([[0.1, 1.05, -0.14], [0.2, 0.9, -0.36], [0.24, 0.66, -0.46]], 0.07, 0.05), 0.04), { ...soft, paint: cloth('#8a3424', 0.7, 1.1) });
      t.goggles(1.52, 0.235, 0.075, 0.066, '#c98a3a', '#7fd8c8', 'head', -0.25);
      t.add('head', '#5ad0c0', sphere(0.034).at(0, 1.62, 0.17), { rough: 0.08, glow: 0.3 }).add('hips', '#5a7a9a', cyl(0.195, 0.06, 0.02).at(0, 0.62, 0).and(ell(0.21, 1, 0.175)), { ...soft, paint: cloth('#34506c', 0.55, 0.7) });
      t.add('hips', '#e8b64a', tube([[0.2, 0.66, 0.1], [0.27, 0.5, 0.12], [0.24, 0.34, 0.2]], 0.028, 0.012), brass);
    },
    (t) => {
      t.off('chest', ['#b98a52', '#ffd35c', '#5c3622']).off('hips', ['#4f8a86']).dye({ '#2f2a38': '#2f2a38', '#6a5a4a': '#c9b48c', '#8a4a2a': '#8a2f3a', '#5c3622': '#2e2430' });
      t.off('head', ['#2f2a38']);
      // Bicorne between the ears, patch, striped shirt, long coat, parrot.
      t.add('head', '#2f3a5a', ell(0.36, 0.17, 0.11).at(0, 1.56, 0.12).cut(half(0, 1, 0, 1.46), 0.02).or(ell(0.33, 0.15, 0.1).at(0, 1.55, -0.12).cut(half(0, 1, 0, 1.46), 0.02), 0.04), { ...soft, paint: (x, y, z, c) => { cloth('#1c2440', 1.45, 1.7)(x, y, z, c); if (y > 1.72 - x * x * 1.9) mix(c, '#e8b64a', 1); } }).add('head', '#fffaf0', sphere(0.045).at(0, 1.6, 0.235).or(box(0.028, 0.022, 0.02, 0.01).at(0, 1.56, 0.235)), { paint: (x, y, z, c) => { if (z > 0.25 && Math.hypot(Math.abs(x) - 0.019, y - 1.6) < 0.012) mix(c, '#1c2440', 1); } });
      t.add('head', '#241c28', ell(0.075, 0.07, 0.03).rot(0, -0.3, 0).at(-0.1, 1.365, 0.235).or(tube([[-0.16, 1.4, 0.18], [-0.23, 1.44, 0.02], [-0.1, 1.46, -0.19]], 0.012)).or(tube([[-0.05, 1.4, 0.245], [0.1, 1.45, 0.215], [0.22, 1.47, 0.05]], 0.012)), { rough: 0.5 });
      t.add('chest', '#8a2f3a', ell(0.215, 0.26, 0.175).at(0, 0.88, 0).cut(cone(0.08, 0.13, 0.32).at(0, 0.82, 0.19), 0.02), { ...soft, paint: cloth('#561a24', 0.6, 1.05) }).pair((k) => t.add('coat', '#8a2f3a', box(0.1, 0.24, 0.035, 0.03).rot(0.15, 0, 0.1 * k).at(0.13 * k, 0.42, -0.12), { ...soft, paint: (x, y, z, c) => { cloth('#561a24', 0.2, 0.6)(x, y, z, c); if (y < 0.23) mix(c, '#e8b64a', 1); } }).add('chest', '#e8b64a', box(0.09, 0.02, 0.07, 0.015).at(0.24 * k, 1.05, 0), brass));
      t.add('chest', '#4f9a6a', ell(0.06, 0.1, 0.07).rot(0.3).at(0.27, 1.17, -0.02).or(sphere(0.055).at(0.27, 1.29, 0.01), 0.03).or(cap([0.27, 1.1, -0.06], [0.28, 0.93, -0.12], 0.025, 0.012), 0.02), { paint: (x, y, z, c) => { if (y > 1.24 && z > 0.03) mix(c, '#fff3dc', 0.8); if (y < 1.05) mix(c, '#d9694a', 1); if (Math.abs(x - 0.32) < 0.015) mix(c, '#e8b64a', 0.8); } }).add('chest', '#e8b64a', cone(0.024, 0.004, 0.035, 0.003).rot(2).at(0.27, 1.28, 0.075)).pair((k) => t.add('chest', '#17101a', sphere(0.011).at(0.27 + 0.03 * k, 1.31, 0.052)));
    },
  ],
  // ------------------------------------------------ Dillo: miner / little dragon
  dillo: [
    (t) => {
      t.off('chest', ['#d9694a']).dye({ '#4f6a86': '#a8763a', '#7a4a2a': '#4a4a56' });
      t.add('head', '#e8b64a', ell(0.23, 0.17, 0.24).at(0, 1.27, 0.14).cut(half(0, 1, 0, 1.25), 0.01).or(ell(0.27, 0.022, 0.29).at(0, 1.26, 0.15), 0.02), { metal: 0.35, rough: 0.35, paint: (x, _y, _z, c) => { if (Math.abs(x) < 0.03) mix(c, '#c98a2a', 0.7); } });
      t.add('head', '#5a5a66', cyl(0.065, 0.045, 0.015).rot(Math.PI / 2 - 0.15).at(0, 1.345, 0.36), steel).add('head', '#fff3b8', ell(0.05, 0.05, 0.022).at(0, 1.35, 0.402), { glow: 1 });
      t.add('chest', '#5a7a9a', ring(0.16, 0.05).rot(0.35).at(0, 1.0, 0.13).bump(0.01, (x, y, z) => noise(x * 20, y * 20, z * 20)), { ...soft, paint: cloth('#34506c', 0.9, 1.05) });
      // Basket of crystals strapped to the shell.
      t.add('chest', '#8a5a34', cone(0.17, 0.22, 0.15, 0.02).cut(cone(0.14, 0.19, 0.15).at(0, 0.05, 0)).at(0, 1.22, -0.36).bump(0.01, (x, y, z) => Math.sin(y * 70) * Math.sin(Math.atan2(x, z + 0.36) * 14)), { cell: 0.02, paint: wood('#5a3420') });
      for (const [x, z, h, a, c] of [[0.0, -0.36, 0.17, 0.05, '#a87ae0'], [0.09, -0.32, 0.12, -0.35, '#6ac8d8'], [-0.09, -0.33, 0.13, 0.4, '#e08ab8'], [0.03, -0.46, 0.13, -0.1, '#6ac8d8']] as const) t.add('chest', c, cone(0.055, 0.045, h, 0.006).or(cone(0.045, 0.004, 0.045, 0.004).at(0, h + 0.04, 0)).rot(0, 0, a).at(x, 1.36, z), { rough: 0.08, glow: 0.22 });
    },
    (t) => {
      t.off('chest', ['#d9694a']).off('head', ['#9c7452']).dye({ '#9c7452': '#4f9a7a', '#e0ae86': '#a8d08a', '#4f6a86': '#c2553e', '#5c4030': '#3a5a48', '#8a5a34': '#4f9a7a' });
      for (const p of t.s.parts) if (same(p.color, '#4f9a7a') && ['hips', 'coat'].includes(p.skin.bone)) { const f = p.paint!; p.paint = (x, y, z, c) => { f(x, y, z, c); const g = lum(c) * 1.5; c[0] = 0.3 * g + 0.06; c[1] = 0.72 * g + 0.1; c[2] = 0.55 * g + 0.08; }; }
      for (let i = 0; i < 6; i++) { const a = -0.55 + i * 0.42, y = 0.8 + Math.cos(a) * 0.44, z = -0.1 - Math.sin(a) * 0.42; t.add('chest', '#e8b64a', cone(0.075, 0.004, 0.1 - Math.abs(i - 2) * 0.012, 0.005).and(box(0.03, 1, 1)).rot(-a).at(0, y + Math.cos(a) * 0.05, z - Math.sin(a) * 0.05), { rough: 0.4 }); }
      t.pair((k) => { t.add('head', '#f3e2c0', tube([[0.1 * k, 1.28, 0.1], [0.17 * k, 1.42, 0.0], [0.15 * k, 1.56, -0.12]], 0.045, 0.01, 0.03), { rough: 0.35, paint: (_x, y, _z, c) => mix(c, '#a8763a', (1 - step(1.28, 1.4, y)) * 0.8) });
        t.add('chest', '#e07a4a', tube([[0.2 * k, 1.0, -0.38], [0.42 * k, 1.28, -0.5], [0.72 * k, 1.2, -0.5]], 0.03, 0.012).or(cap([0.42 * k, 1.28, -0.5], [0.5 * k, 0.92, -0.48], 0.02, 0.008)), { rough: 0.5 }).add('chest', '#f0a86a', ell(0.24, 0.17, 0.02).rot(0, 0, -0.35 * k).at(0.45 * k, 1.1, -0.48).cut(sphere(0.09).at(0.6 * k, 0.93, -0.48)).cut(sphere(0.08).at(0.36 * k, 0.9, -0.48)), { cell: 0.018, ...soft }); });
      t.add('coat', '#e8b64a', cone(0.07, 0.004, 0.08, 0.005).and(box(1, 1, 0.03)).rot(1.9).at(0, 0.25, -0.68)).add('head', '#e07a4a', ell(0.03, 0.03, 0.02).at(0.04, 1.13, 0.56).or(ell(0.03, 0.03, 0.02).at(-0.04, 1.13, 0.56)), { glow: 0.3 });
    },
  ],
  // ------------------------------------------------ Tonk: disco box / ghost organ
  tonk: [
    (t) => {
      t.off('head', null).off('chest', ['#fff8ea', '#d9694a'], 1.0).off('chest', ['#fff3dc', '#ffb347']).dye({ '#8a5238': '#4a3f7a', '#d9694a': '#c2508a', '#fbf0dc': '#f7f0fa', '#6a4a9a': '#e8b64a', '#3a2420': '#2a2040', '#5a3022': '#2a2048' });
      for (const p of t.s.parts) if (same(p.color, '#4a3f7a')) { p.rough = 0.2; p.metal = 0.3; p.paint = (x, y, z, c) => { const g = 0.5 + 0.5 * Math.sin(y * 5 + x * 3); mix(c, '#7a5ac0', g * 0.6); if (noise(x * 60, y * 60, z * 60) > 0.55) mix(c, '#f0e0ff', 0.8); }; }
      t.add('chest', '#2a2048', box(0.36, 0.15, 0.018, 0.03).at(0, 1.09, 0.182), { rough: 0.2 });
      t.add('head', '#dfe6f2', sphere(0.2).at(0, 1.66, -0.03), { metal: 0.95, rough: 0.12, paint: (x, y, z, c) => { const a = Math.floor(Math.atan2(x, z + 0.03) * 5), b = Math.floor((y - 1.66) * 26), h = ((a * 73 + b * 151) % 7 + 7) % 7; mix(c, ['#8ad8f0', '#f0a8d8', '#fff0b0', '#dfe6f2', '#b8a0f0', '#ffffff', '#a8f0d0'][h], 0.75); if (Math.abs((((y - 1.66) * 26) % 1 + 1) % 1 - 0.5) > 0.43 || Math.abs(((Math.atan2(x, z + 0.03) * 5) % 1 + 1) % 1 - 0.5) > 0.44) mix(c, '#5a5a7a', 0.7); } }).add('head', '#e8b64a', cyl(0.04, 0.05, 0.01).at(0, 1.44, -0.03), brass);
      // Star shades.
      t.pair((k) => t.add('chest', k > 0 ? '#ff8ac0' : '#7ae0e8', star(0.155, 0.018).rot(Math.PI / 2).at(0.15 * k, 1.1, 0.315), { rough: 0.15, metal: 0.2 }).add('chest', '#2a2040', star(0.115, 0.014).rot(Math.PI / 2).at(0.15 * k, 1.1, 0.33), { rough: 0.05 })).add('chest', '#ff8ac0', cap([-0.05, 1.13, 0.315], [0.05, 1.13, 0.315], 0.014));
      t.pair((k) => { t.add('chest', '#2a2048', cyl(0.13, 0.05, 0.02).rot(0, 0, Math.PI / 2).at(0.5 * k, 1.13, -0.1), { rough: 0.4 }); t.add('chest', '#ff8ac0', ring(0.1, 0.018).rot(0, 0, Math.PI / 2).at(0.55 * k, 1.13, -0.1), { glow: 0.4 }); t.add('chest', '#7ae0e8', ell(0.02, 0.05, 0.05).at(0.555 * k, 1.13, -0.1), { glow: 0.4 }); });
    },
    (t) => {
      t.off('head', null).dye({ '#8a5238': '#4a5f6e', '#d9694a': '#7a3f5a', '#e8b64a': '#b8a878', '#5a3022': '#2a3844', '#fbf0dc': '#dfeae8', '#6a4a9a': '#7a3f5a', '#a8553a': '#4a6a78', '#ffb347': '#7af0d8', '#7a5ac0': '#58d8c0' });
      // Organ pipes rising out of the lid, a cobwebbed top hat, spectral mist.
      for (let i = -4; i <= 4; i++) { const h = 0.34 - Math.abs(i) * 0.05 + (i & 1) * 0.02; t.add('head', '#b8a878', cyl(0.042, h, 0.01).at(i * 0.095, 1.38 + h, -0.15).cut(box(0.024, 0.02, 0.05).at(i * 0.095, 1.5, -0.11)), { metal: 0.85, rough: 0.3, paint: (x, y, _z, c) => { mix(c, '#5f7a78', step(0.2, 0.6, noise(x * 14, y * 9, i)) * 0.6); if (y > 1.38 + h * 2 - 0.03) mix(c, '#e8dcae', 0.8); } }); }
      hat(t.s, { brim: 0.2, curl: 0.5, droop: -0.1, r1: 0.12, r2: 0.135, h: 0.24, color: '#33404e', dark: '#1e2833', band: '#7a3f5a', flat: true, tilt: [0.05, 0.25], at: [-0.27, 1.4, 0.08] });
      t.add('chest', '#7af0d8', around(9, (a, i) => cone(0.004, 0.075, 0.08 + (i % 3) * 0.02, 0.006).at(Math.sin(a) * 0.33, 0.39 - (i % 2) * 0.03, Math.cos(a) * 0.17 - 0.06)).or(ell(0.42, 0.05, 0.22).at(0, 0.45, -0.06), 0.06), { glow: 0.45, rough: 0.5 });
      t.cape('#7a3f5a', '#451f34', 0.62, 0.5, 0.2, 1.24, -0.06);
    },
  ],
  // ------------------------------------------------ Iskra: aviator / thunder herself
  iskra: [
    (t) => {
      t.off('head', ['#3f8fa8', '#ffd35c', '#2b2333', '#c98a3a', '#8ff0e0'], 1.5).off('tail', null).off('chest', ['#7a4a30', '#8ff0e0']).dye({ '#3f8fa8': '#8a5a3a', '#4a4468': '#c9b48c', '#ffd35c': '#e8d6b0', '#d9694a': '#5a3826' });
      t.add('head', '#7a4a2e', ell(0.288, 0.285, 0.28).at(0, 1.42, -0.02).cut(ell(0.21, 0.27, 0.3).at(0, 1.29, 0.2), 0.03).or(ell(0.06, 0.1, 0.075).at(0.255, 1.3, 0.0), 0.03).or(ell(0.06, 0.1, 0.075).at(-0.255, 1.3, 0.0), 0.03), { rough: 0.45, paint: (x, y, z, c) => { leather(x, y, z, c); if (Math.abs(Math.abs(x) - 0.05) < 0.006 && y > 1.5) mix(c, '#e8d6b0', 0.8); } });
      t.goggles(1.57, 0.215, 0.092, 0.08, '#e8b64a', '#8fd8e0', 'head', -0.4);
      t.fur('chest', '#f6ead6', '#c9a878', 0.17, 0.07, [0, 1.05, 0.0], 0.15).add('chest', '#d9694a', ring(0.115, 0.045).rot(0.1).at(0, 1.1, 0.02).or(tube([[0.08, 1.08, -0.1], [0.2, 1.06, -0.32], [0.26, 1.1, -0.58]], 0.055, 0.075), 0.04).bump(0.01, (x, y, z) => Math.sin((x + z) * 40 + y * 20)), { ...soft, paint: cloth('#9c3f2a', 0.98, 1.16) });
      // Canvas wings folded on the back, a little propeller.
      t.pair((k) => t.add('chest', '#f3e2c0', box(0.34, 0.1, 0.02, 0.018).at(0.42 * k, 0.98, -0.26).rot(0, 0, 0), { cell: 0.018, ...soft, paint: (x, y, z, c) => { if (Math.abs(((x * 11) % 1 + 1) % 1 - 0.5) > 0.44) mix(c, '#8a5a3a', 0.8); if (Math.abs(Math.abs(x) - 0.58) < 0.045) mix(c, '#d9694a', 1); void y; void z; } }).add('chest', '#8a5a3a', cap([0.1 * k, 0.88, -0.25], [0.7 * k, 0.9, -0.25], 0.014)));
      t.add('chest', '#e8b64a', sphere(0.045).at(0, 0.92, -0.42), brass).add('chest', '#a8673a', ell(0.035, 0.2, 0.014).rot(0, 0.4, 0.5).at(0, 0.92, -0.42), { cell: 0.012, paint: wood('#6b3a1c') });
    },
    (t) => {
      t.off('head', ['#3f8fa8', '#ffd35c', '#2b2333', '#c98a3a', '#8ff0e0'], 1.5).off('tail', null).off('chest', ['#7a4a30', '#8ff0e0', '#5c3622', '#d9803a', '#5a4a52']).dye({ '#3f8fa8': '#5a4a9a', '#4a4468': '#2f2a5a', '#7a4630': '#e8c86a', '#d9694a': '#f3ead8', '#2b2f55': '#dfe8ff' });
      for (const p of t.s.parts) if (same(p.color, '#dfe8ff')) p.paint = (x, y, z, c) => mix(c, '#8a9af0', 0.3 + 0.4 * noise(x * 9, y * 4, z * 9));
      // Storm-cloud mantle, lightning crown.
      let cloud: Shape = sphere(0.13).at(0, 1.06, -0.2); for (const [x, y, z, r] of [[0.2, 1.05, -0.12, 0.13], [-0.2, 1.05, -0.12, 0.13], [0.3, 1.02, 0.02, 0.11], [-0.3, 1.02, 0.02, 0.11], [0.12, 1.12, -0.22, 0.11], [-0.12, 1.12, -0.22, 0.11]]) cloud = cloud.or(sphere(r).at(x, y, z), 0.05);
      t.add('chest', '#8a94b8', cloud.bump(0.008, (x, y, z) => noise(x * 12, y * 12, z * 12)), { ...soft, paint: (_x, y, _z, c) => { mix(c, '#4a5080', (1 - step(0.94, 1.08, y)) * 0.8); mix(c, '#e4eaff', step(1.08, 1.2, y) * 0.8); } });
      t.add('head', '#ffe08a', ring(0.268, 0.02).rot(-0.12).at(0, 1.56, 0), brass); for (const [a, h] of [[0, 0.34], [0.6, 0.24], [-0.6, 0.24], [1.15, 0.17], [-1.15, 0.17]]) t.add('head', '#ffe98a', bolt(h, 0.028).at(0, 1.6 + h * 0.5, 0.265).rot(0, a, 0), { glow: 0.7 });
      t.pair((k) => t.add('chest', '#ffe98a', bolt(0.5, 0.045).rot(0, 0, -0.75 * k).at(0.36 * k, 1.28, -0.26), { glow: 0.7 }));
      t.cape('#5a4a9a', '#2f2a5a', 0.44, 0.2, 0.16, 1.0, -0.03, '#8ad8f0').add('hips', '#ffe98a', bolt(0.16, 0.022).at(0, 0.67, 0.19), { glow: 0.5 });
    },
  ],
};
export function dress(b: Model, id: BrawlerId, look: number) { LOOKS[id][look - 3]?.(new Tailor(b), b); }
