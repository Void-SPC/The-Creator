import { Sculpt, around, box, cap, cone, cyl, ell, half, noise, ring, sphere, tube, type RGB, type V3 } from './sdf.ts';
import { dynamite, flask, gear } from './brawlers.ts';

/** Scenery and items. One tile is one unit; everything stands on y = 0. */
export type PropId = 'rock0' | 'rock1' | 'rock2' | 'cactus0' | 'cactus1' | 'crate' | 'barrel' | 'fence' | 'mine' | 'nugget' | 'dynamite' | 'keg' | 'flask' | 'elixir' | 'gear' | 'coin' | 'card' | 'turret' | 'skull' | 'mesa' | 'tumbleweed' | 'lantern' | 'loco' | 'wagon';
export const PROP_IDS: PropId[] = ['rock0', 'rock1', 'rock2', 'cactus0', 'cactus1', 'crate', 'barrel', 'fence', 'mine', 'nugget', 'dynamite', 'keg', 'flask', 'elixir', 'gear', 'coin', 'card', 'turret', 'skull', 'mesa', 'tumbleweed', 'lantern', 'loco', 'wagon'];
/** Instanced by the hundred, so scenery is far coarser than fighters; smooth normals hide it. */
export const PROP_THIN = 1.35;
export const PROP_CELL: Partial<Record<PropId, number>> = { rock0: 0.1, rock1: 0.1, rock2: 0.1, cactus0: 0.062, cactus1: 0.066, crate: 0.1, barrel: 0.075, keg: 0.06, mine: 0.09, nugget: 0.045, loco: 0.1, wagon: 0.11, mesa: 0.55, fence: 0.07, lantern: 0.07 };

const hx = (h: string): RGB => { const n = parseInt(h.slice(1), 16); return [(n >> 16) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255]; };
const mix = (c: RGB, h: string, t: number) => { const b = hx(h); t = Math.min(1, Math.max(0, t)); for (let i = 0; i < 3; i++) c[i] += (b[i] - c[i]) * t; };
const plank = (dark: string, ax: 0 | 1 | 2 = 1) => (x: number, y: number, z: number, c: RGB) => {
  const p = [x, y, z], a = p[(ax + 1) % 3], b = p[(ax + 2) % 3];
  mix(c, dark, 0.35 + 0.4 * Math.sin((a + b) * 70 + 5 * noise(x * 5, y * 5, z * 5)) * noise(x * 9, y * 9, z * 9 + 2) + 0.2 * noise(x * 3, y * 3, z * 3));
};
const strata = (x: number, y: number, z: number, c: RGB) => {
  const w = y * 7 + 1.4 * noise(x * 1.6, y * 1.6, z * 1.6);
  mix(c, '#f0a868', 0.5 + 0.5 * Math.sin(w * 2.1)); mix(c, '#8f4530', (0.5 + 0.5 * Math.sin(w * 3.7 + 1)) * 0.4);
  mix(c, '#7a3d2c', (0.35 - y) * 0.9); mix(c, '#ffd39a', Math.max(0, y - 0.85) * 1.2);
};

function rock(seed: number): Sculpt {
  const s = new Sculpt(), o = seed * 17.3;
  const n = (x: number, y: number, z: number) => noise(x * 2.6 + o, y * 2.6, z * 2.6) * 0.8 + noise(x * 6 + o, y * 8, z * 6) * 0.35;
  const h = [0.62, 0.52, 0.7][seed];
  let g = box(0.46, h * 0.86, 0.46, 0.2).at(0, h * 0.7, 0).or(ell(0.42, h, 0.4).at([0.06, -0.08, 0][seed], h * 0.95, [-0.04, 0.05, -0.08][seed]), 0.12);
  if (seed === 1) g = g.or(box(0.24, 0.24, 0.26, 0.1).rot(0.2, 0.5, 0.15).at(0.16, 0.95, -0.08), 0.08);
  g = g.cut(box(0.4, 0.3, 0.5, 0.05).rot(0.1, 0.5 + seed, 0.7).at(-0.62, h * 1.95, 0.1), 0.08).cut(box(0.3, 0.5, 0.6, 0.02).rot(0, 0.4 + seed * 1.1, -0.35).at(0.78, h * 1.5, 0.1), 0.08).cut(half(-0.15 + seed * 0.12, -1, 0.12 * (1 - seed), -h * 1.62), 0.06);
  s.add('root', '#d17a4c', g.bump(0.07, n), { paint: strata, rough: 0.95 });
  for (const [x, z, r] of [[0.42, 0.4, 0.13], [-0.44, 0.34, 0.1], [0.3, 0.52, 0.07]]) s.add('root', '#d99060', ell(r, r * 0.75, r).at(x, r * 0.4, z).bump(0.03, n), { paint: (x2, y, z2, c) => strata(x2, y + 0.4, z2, c), rough: 0.95 });
  return s;
}

function cactus(kind: number): Sculpt {
  const s = new Sculpt(), rib = (x: number, _y: number, z: number, cx: number, cz: number) => Math.cos(Math.atan2(x - cx, z - cz) * 9);
  const green = (x: number, y: number, z: number, c: RGB) => { mix(c, '#8fd06a', 0.25 + (y - 0.5) * 0.35); mix(c, '#1f6b4a', (0.4 - y) * 0.8); if (noise(x * 34, y * 34, z * 34) > 0.62) mix(c, '#fff2c4', 0.9); };
  if (kind === 0) {
    s.add('root', '#4aa35c', cap([0, 0.1, 0], [0, 1.45, 0], 0.27, 0.23).bump(0.028, (x, y, z) => rib(x, y, z, 0, 0)), { paint: green, rough: 0.6, fine: 1.2 });
    s.add('root', '#4aa35c', tube([[0.2, 0.62, 0], [0.42, 0.64, 0.02], [0.46, 0.76, 0.02], [0.46, 1.08, 0.02]], 0.12, 0.11, 0.06), { paint: green, rough: 0.6 });
    s.add('root', '#4aa35c', tube([[-0.2, 0.82, 0], [-0.38, 0.84, 0.02], [-0.42, 0.95, 0.02], [-0.42, 1.3, 0.02]], 0.105, 0.095, 0.06), { paint: green, rough: 0.6 });
  } else {
    s.add('root', '#4aa35c', ell(0.42, 0.46, 0.4).at(0, 0.42, 0).bump(0.04, (x, y, z) => rib(x, y, z, 0, 0)), { paint: green, rough: 0.6 });
    s.add('root', '#4aa35c', ell(0.24, 0.27, 0.22).at(0.2, 0.92, 0.05).bump(0.024, (x, y, z) => rib(x, y, z, 0.2, 0.05)), { paint: green, rough: 0.6 });
  }
  const tops: V3[] = kind === 0 ? [[0, 1.68, 0], [0.46, 1.19, 0.02]] : [[0.2, 1.19, 0.05], [-0.14, 0.88, 0.05]];
  tops.forEach((p, i) => {
    s.add('root', i ? '#ffb347' : '#ff5f8a', around(6, (a) => ell(0.05, 0.022, 0.085).at(0, 0, 0.07).rot(-0.5, 0, 0).rot(0, a, 0)).at(...p), { rough: 0.5 });
    s.add('root', '#ffe066', sphere(0.035).at(p[0], p[1] + 0.02, p[2]), { rough: 0.5 });
  });
  return s;
}

function crate(): Sculpt {
  const s = new Sculpt(), P = '#c98a4b', E = '#9a5f2c';
  for (let i = 0; i < 4; i++) {
    const t = -0.32 + i * 0.213;
    s.add('root', P, box(0.41, 0.099, 0.41, 0.015).at(0, 0.5 + t, 0), { paint: (x, y, z, c) => { const n = noise(i * 7.7, 3, 1) * 0.25; mix(c, n > 0 ? '#e0a868' : '#a66c36', Math.abs(n) * 2); plank('#8a5428', 1)(x, y, z, c); }, rough: 0.85 });
  }
  for (const a of [-1, 1]) for (const b of [-1, 1]) s.add('root', E, box(0.055, 0.46, 0.055, 0.015).at(a * 0.405, 0.47, b * 0.405), { paint: plank('#6d3f1c', 1), rough: 0.85 });
  for (const y of [0.06, 0.89]) for (const k of [-1, 1]) {
    s.add('root', E, box(0.36, 0.055, 0.03, 0.012).at(0, y, k * 0.43), { paint: plank('#6d3f1c', 0), rough: 0.85 });
    s.add('root', E, box(0.03, 0.055, 0.36, 0.012).at(k * 0.43, y, 0), { paint: plank('#6d3f1c', 2), rough: 0.85 });
  }
  for (const k of [-1, 1]) {
    s.add('root', E, box(0.052, 0.5, 0.022, 0.012).rot(0, 0, 0.74).at(0, 0.475, k * 0.425), { paint: plank('#6d3f1c', 1), rough: 0.85 });
    s.add('root', E, box(0.022, 0.5, 0.052, 0.012).rot(0.74, 0, 0).at(k * 0.425, 0.475, 0), { paint: plank('#6d3f1c', 1), rough: 0.85 });
  }
  for (let i = -1; i <= 1; i++) s.add('root', P, box(0.13, 0.022, 0.42, 0.012).at(i * 0.275, 0.925, 0), { paint: plank('#8a5428', 2), rough: 0.85 });
  for (const k of [-1, 1]) s.add('root', E, box(0.41, 0.022, 0.05, 0.012).at(0, 0.955, k * 0.3), { paint: plank('#6d3f1c', 0), rough: 0.85 });
  return s;
}

function barrel(red: boolean, q = 1): Sculpt {
  const s = new Sculpt(), bulge = (y: number) => 0.3 + 0.075 * (1 - ((y - 0.5) / 0.48) ** 2);
  s.add('root', red ? '#d8432f' : '#a8652f', cyl(0.375, 0.47, 0.03).at(0, 0.5, 0).bump(0.001, () => 0).and(ell(0.4, 1.0, 0.4).at(0, 0.5, 0), 0.02), {
    rough: 0.6, paint: (x, y, z, c) => { const a = Math.atan2(x, z) * 16 / 6.283, f = ((a % 1) + 1) % 1; plank(red ? '#8f1f17' : '#6d3a17', 1)(x, y, z, c); if (f < 0.06 || f > 0.94) mix(c, '#3a120c', 0.7);
      if (red && Math.abs(y - 0.5) < 0.17) { mix(c, '#fbecc8', 0.95); const b = Math.atan2(x, z), u = (((b / 6.283) * 3 + 0.5) % 1 + 1) % 1 - 0.5, w = u * 2.1 * 0.375, v = y - 0.5, r = Math.hypot(w, v - 0.025);
        if (r < 0.085 || (Math.abs(w) < 0.045 && v < -0.03 && v > -0.1)) mix(c, '#2a1a1c', 1);
        if (Math.hypot(Math.abs(w) - 0.034, v - 0.025) < 0.021 || (Math.abs(Math.abs(w) - 0.012) < 0.005 && v < -0.06 && v > -0.1)) mix(c, '#fbecc8', 1); } } });
  for (const y of [0.12, 0.27, 0.73, 0.88]) s.add('root', '#5a6070', cyl(bulge(y) + 0.028, 0.032, 0.01).at(0, y, 0), { metal: 0.75, rough: 0.4 });
  s.add('root', '#8a5428', cyl(0.3, 0.015, 0.006).at(0, 0.965, 0), { paint: plank('#5d3413', 2) });
  if (red) {
    s.add('root', '#e6cf9f', tube([[0.05, 0.96, 0], [0.06, 1.08, 0], [0.13, 1.13, 0.03], [0.17, 1.2, 0.03]], 0.024), {});
    s.add('root', '#ffb52e', sphere(0.034).at(0.175, 1.215, 0.03), { glow: 1 });
  }
  if (q !== 1) for (const p of s.parts) { const f = p.paint; p.shape = p.shape.at(0, -0.5, 0).scale(q); if (f) p.paint = (x, y, z, c) => f(x / q, y / q + 0.5, z / q, c); }
  return s;
}

function mine(): Sculpt {
  const s = new Sculpt();
  // Low collar so the train can roll over it, glowing pit inside.
  s.add('root', '#2a1512', cyl(0.72, 0.02, 0.01).at(0, 0.015, 0), { paint: (x, _y, z, c) => { const r = Math.hypot(x, z); mix(c, '#ffb52e', (1 - r / 0.62) * 0.9 + 0.2 * noise(x * 8, 1, z * 8)); }, glow: 0.8 });
  s.add('root', '#b56a42', ring(0.78, 0.13).at(0, 0.02, 0).bump(0.05, (x, y, z) => noise(x * 5, y * 5, z * 5)), { paint: (x, y, z, c) => { strata(x, y + 0.5, z, c); if (noise(x * 14, y * 14, z * 14) > 0.45) mix(c, '#ffd23c', 1); } });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    s.add('root', '#a8652f', box(0.33, 0.05, 0.075, 0.02).at(0, 0.09, 0.76).rot(0, a, 0), { paint: plank('#6d3a17', 0) });
    s.add('root', '#5a6070', cyl(0.045, 0.03, 0.012).at(Math.sin(a + 0.39) * 0.82, 0.14, Math.cos(a + 0.39) * 0.82), { metal: 0.8, rough: 0.35 });
  }
  return s;
}

function loco(): Sculpt {
  const s = new Sculpt(), IR = '#3b4152', RED = '#c0392b', BR = '#f0b94a', br = { metal: 0.9, rough: 0.25 }, fe = { metal: 0.55, rough: 0.42 };
  // Heads toward +X; 5.2 long.
  s.add('root', IR, cyl(0.62, 1.5, 0.06).rot(0, 0, Math.PI / 2).at(0.75, 1.35, 0), { ...fe, fine: 0.7 });
  for (const x of [-0.5, 0.3, 1.1, 1.9]) s.add('root', BR, cyl(0.64, 0.045, 0.01).rot(0, 0, Math.PI / 2).at(x, 1.35, 0), br);
  s.add('root', '#2b303e', cyl(0.56, 0.05, 0.03).rot(0, 0, Math.PI / 2).at(2.28, 1.35, 0), fe);
  s.add('root', BR, ring(0.58, 0.04).rot(0, 0, Math.PI / 2).at(2.28, 1.35, 0).or(cyl(0.1, 0.05).rot(0, 0, Math.PI / 2).at(2.34, 1.35, 0)), br);
  s.add('root', RED, cone(0.16, 0.14, 0.3).at(1.75, 2.15, 0).or(cone(0.15, 0.38, 0.22).at(1.75, 2.62, 0), 0.03), { rough: 0.4 });
  s.add('root', BR, ring(0.37, 0.045).at(1.75, 2.82, 0), br);
  s.add('root', '#1a1c24', cyl(0.33, 0.03).at(1.75, 2.83, 0));
  s.add('root', BR, cyl(0.2, 0.18, 0.1).at(0.9, 2.05, 0).or(sphere(0.18).at(0.9, 2.22, 0), 0.05).or(cyl(0.15, 0.13, 0.06).at(0.1, 2.02, 0)), br);
  s.add('root', BR, cyl(0.22, 0.14, 0.03).rot(0, 0, Math.PI / 2).at(2.2, 2.12, 0), br);
  s.add('root', '#fff3b0', ell(0.05, 0.18, 0.18).at(2.35, 2.12, 0), { glow: 1 });
  // Cab.
  s.add('root', RED, box(0.62, 0.75, 0.72, 0.05).cut(box(0.3, 0.28, 2, 0.06).at(0, 0.18, 0)).cut(box(0.52, 0.66, 0.62)).at(-1.35, 1.72, 0), { rough: 0.5, paint: (x, y, _z, c) => { mix(c, '#8f1f17', (1.6 - y) * 0.6); if (Math.abs(y - 1.42) < 0.02 && Math.abs(x + 1.35) < 0.5) mix(c, BR, 1); } });
  s.add('root', '#2b303e', box(0.78, 0.05, 0.86, 0.04).at(-1.35, 2.52, 0).curl(0, -0.12), fe);
  s.add('root', '#2b303e', box(2.2, 0.09, 0.62, 0.03).at(0.1, 0.68, 0), fe);
  for (const k of [-1, 1]) {
    s.add('root', RED, box(2.0, 0.035, 0.12, 0.02).at(0.15, 0.93, 0.68 * k), { rough: 0.4 });
    for (const x of [-1.3, -0.35, 0.6]) {
      s.add('root', RED, ring(0.4, 0.05).rot(Math.PI / 2).at(x, 0.45, 0.62 * k).or(around(8, (a) => cap([0, 0, 0], [Math.cos(a) * 0.38, Math.sin(a) * 0.38, 0], 0.03)).at(x, 0.45, 0.62 * k)), { rough: 0.4 });
      s.add('root', '#aab4c0', ring(0.44, 0.03).rot(Math.PI / 2).at(x, 0.45, 0.66 * k).or(cyl(0.1, 0.06).rot(Math.PI / 2).at(x, 0.45, 0.68 * k)), { metal: 0.85, rough: 0.3 });
    }
    for (const x of [1.45, 2.05]) s.add('root', '#aab4c0', cyl(0.26, 0.05, 0.02).rot(Math.PI / 2).at(x, 0.27, 0.6 * k), { metal: 0.7, rough: 0.4 });
    s.add('root', BR, box(1.15, 0.045, 0.03, 0.02).at(-0.35, 0.32, 0.75 * k).or(cyl(0.17, 0.26, 0.03).rot(0, 0, Math.PI / 2).at(1.55, 0.62, 0.66 * k)), br);
  }
  let cow = box(0.05, 0.05, 0.75).at(2.3, 0.62, 0);
  for (let i = -4; i <= 4; i++) cow = cow.or(cap([2.32, 0.6, i * 0.17], [2.95 - Math.abs(i) * 0.1, 0.12, i * 0.11], 0.04));
  s.add('root', RED, cow, { rough: 0.4 });
  return s;
}
function wagon(): Sculpt {
  const s = new Sculpt();
  s.add('root', '#a8652f', box(1.45, 0.42, 0.72, 0.03).cut(box(1.35, 0.5, 0.62).at(0, 0.2, 0)).at(0, 1.05, 0), { rough: 0.85, paint: (x, y, z, c) => { plank('#6d3a17', 0)(x, y, z, c); if (Math.abs(((y * 5) % 1) - 0.5) > 0.45) mix(c, '#3a1c0c', 0.8); } });
  s.add('root', '#ffcb3d', ell(1.3, 0.42, 0.6).at(0, 1.4, 0).bump(0.13, (x, y, z) => noise(x * 5, y * 5, z * 5)), { metal: 0.85, rough: 0.3, paint: (x, y, z, c) => mix(c, '#b8741a', 0.4 - 0.6 * noise(x * 7, y * 7, z * 7)) });
  for (const x of [-1.2, 0, 1.2]) for (const k of [-1, 1]) s.add('root', '#4b5262', box(0.05, 0.46, 0.03, 0.012).at(x, 1.05, 0.75 * k), { metal: 0.7, rough: 0.4 });
  s.add('root', '#2b303e', box(1.6, 0.08, 0.5, 0.02).at(0, 0.55, 0).or(box(0.3, 0.06, 0.08).at(1.8, 0.55, 0)), { metal: 0.5, rough: 0.5 });
  for (const x of [-0.95, 0.95]) for (const k of [-1, 1]) s.add('root', '#8a93a3', cyl(0.3, 0.05, 0.02).rot(Math.PI / 2).at(x, 0.3, 0.6 * k), { metal: 0.7, rough: 0.4 });
  return s;
}

export function buildProp(id: PropId): Sculpt {
  const s = new Sculpt(), gold = { metal: 0.9, rough: 0.28 };
  switch (id) {
    case 'rock0': return rock(0);
    case 'rock1': return rock(1);
    case 'rock2': return rock(2);
    case 'cactus0': return cactus(0);
    case 'cactus1': return cactus(1);
    case 'crate': return crate();
    case 'barrel': return barrel(true);
    case 'keg': return barrel(true, 0.75);
    case 'mine': return mine();
    case 'loco': return loco();
    case 'wagon': return wagon();
    case 'dynamite': dynamite(s, [0, 0, 0], 'root'); for (const p of s.parts) { const f = p.paint; p.shape = p.shape.scale(1.5); if (f) p.paint = (x, y, z, c) => f(x / 1.5, y / 1.5, z / 1.5, c); } return s;
    case 'flask': flask(s, [0, 0, 0], 'root'); for (const p of s.parts) { const f = p.paint; p.shape = p.shape.scale(1.7); if (f) p.paint = (x, y, z, c) => f(x / 1.7, y / 1.7, z / 1.7, c); } return s;
    case 'elixir': flask(s, [0, 0, 0], 'root', '#5fe08a'); for (const p of s.parts) { const f = p.paint; p.shape = p.shape.scale(3); if (f) p.paint = (x, y, z, c) => f(x / 3, y / 3, z / 3, c); } return s;
    case 'gear': return s.add('root', '#f0b94a', gear(0.3, 0.05, 10), gold);
    case 'coin': return s.add('root', '#ffcf4a', cyl(0.17, 0.028, 0.012).or(cyl(0.12, 0.034, 0.006)).rot(Math.PI / 2), gold);
    case 'card': return s.add('root', '#fffaf0', box(0.15, 0.014, 0.21, 0.006), { rough: 0.4, paint: (x, y, z, c) => { if (Math.abs(x) * 1.3 + Math.abs(z) < 0.1) mix(c, '#d42a44', 1); if (Math.abs(x) > 0.128 || Math.abs(z) > 0.188) mix(c, '#d42a44', 0.9); void y; } });
    case 'nugget': return s.add('root', '#ffcb2e', ell(0.24, 0.19, 0.2).at(0, 0.2, 0).or(sphere(0.13).at(0.11, 0.29, 0.03), 0.05).or(sphere(0.12).at(-0.13, 0.17, 0.08), 0.05).bump(0.04, (x, y, z) => noise(x * 9, y * 9, z * 9)), { metal: 0.75, rough: 0.25, glow: 0.12, paint: (x, y, z, c) => mix(c, '#ff9a1e', 0.35 - 0.5 * noise(x * 12, y * 12, z * 12)) });
    case 'fence':
      for (const x of [-0.36, 0.36]) s.add('root', '#a8703c', box(0.055, 0.34, 0.055, 0.02).at(x, 0.32, 0), { paint: plank('#6d3f1c', 1) });
      for (const y of [0.25, 0.5]) s.add('root', '#c98a4b', box(0.5, 0.055, 0.03, 0.015).rot(0, 0, y === 0.5 ? 0.03 : -0.025).at(0, y, 0.05), { paint: plank('#8a5428', 0) });
      return s;
    case 'turret': {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283 + 0.5; s.add('root', '#525a6b', tube([[0, 0.38, 0], [Math.cos(a) * 0.28, 0.2, Math.sin(a) * 0.28], [Math.cos(a) * 0.36, 0.03, Math.sin(a) * 0.36]], 0.05), { metal: 0.7, rough: 0.4 }); }
      s.add('root', '#d9772b', cyl(0.24, 0.16, 0.07).at(0, 0.6, -0.04), { metal: 0.75, rough: 0.32 });
      s.add('root', '#f0b94a', cyl(0.25, 0.025, 0.01).at(0, 0.6, -0.04).or(cyl(0.05, 0.08, 0.02).at(-0.1, 0.82, -0.08)), gold);
      s.add('root', '#aab4c0', around(6, (a) => cyl(0.032, 0.24, 0.006).rot(Math.PI / 2).at(Math.cos(a) * 0.075, 0.6 + Math.sin(a) * 0.075, 0.4)).or(cyl(0.115, 0.025, 0.008).rot(Math.PI / 2).at(0, 0.6, 0.56)).or(cyl(0.115, 0.04, 0.008).rot(Math.PI / 2).at(0, 0.6, 0.22)), { metal: 0.85, rough: 0.3 });
      s.add('root', '#fff3b0', ell(0.06, 0.06, 0.04).at(0.12, 0.76, 0.14), { glow: 1 });
      return s;
    }
    case 'skull':
      s.add('root', '#f3e6cc', ell(0.13, 0.12, 0.15).at(0, 0.14, 0).or(ell(0.08, 0.07, 0.16).at(0, 0.09, 0.18), 0.08).cut(sphere(0.045).at(0.075, 0.16, 0.12), 0.02).cut(sphere(0.045).at(-0.075, 0.16, 0.12), 0.02), { rough: 0.8 });
      for (const k of [-1, 1]) s.add('root', '#e6d3ae', tube([[0.1 * k, 0.2, -0.02], [0.3 * k, 0.2, -0.04], [0.4 * k, 0.32, 0.0]], 0.045, 0.012, 0.03), { rough: 0.6 });
      return s;
    case 'mesa': return s.add('root', '#cf6f45', cone(4.6, 3.4, 3.4, 0.6).at(0, 3.2, 0).or(cone(6.4, 4.2, 1.2, 0.5).at(0, 0.8, 0), 0.8).bump(0.55, (x, y, z) => noise(x * 0.55, y * 0.18, z * 0.55) + 0.4 * noise(x * 1.4, y * 0.6, z * 1.4)), { rough: 1, paint: (x, y, z, c) => { const w = y * 1.1 + 0.5 * noise(x * 0.3, y * 0.3, z * 0.3); mix(c, '#f2b070', 0.5 + 0.5 * Math.sin(w * 3.3)); mix(c, '#9a4a38', (0.5 + 0.5 * Math.sin(w * 5.1 + 2)) * 0.5); } });
    case 'tumbleweed': { let g = ring(0.3, 0.026); for (let i = 1; i < 9; i++) g = g.or(ring(0.22 + (i % 4) * 0.035, 0.024).rot(i * 1.3, i * 0.7, i * 2.1)); return s.add('root', '#b98a4e', g, { rough: 1, cell: 0.03, paint: (x, y, z, c) => mix(c, '#7a5528', 0.5 + noise(x * 9, y * 9, z * 9)) }); }
    case 'lantern':
      s.add('root', '#7a4a26', box(0.05, 0.85, 0.05, 0.02).at(0, 0.85, 0).or(box(0.24, 0.035, 0.035, 0.015).at(0.2, 1.6, 0)), { paint: plank('#4b2a13', 1) });
      s.add('root', '#4b5262', cone(0.1, 0.03, 0.04, 0.01).at(0.38, 1.5, 0).or(cyl(0.085, 0.02, 0.008).at(0.38, 1.24, 0)), { metal: 0.7, rough: 0.4 });
      return s.add('root', '#ffd980', ell(0.07, 0.115, 0.07).at(0.38, 1.36, 0), { glow: 1 });
  }
  return s;
}
