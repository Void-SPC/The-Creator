import { HUMAN, arms, bend, both, brows, cloth, dir, dusty, eyes, hat, leather, legs, m, mix, step, wood, type Joints, type Model } from './brawlers.ts';
import { Sculpt, around, box, cap, cone, cyl, ell, half, noise, ring, sphere, tube, type RGB, type Shape, type V3 } from './sdf.ts';

const shag = (f: number) => (x: number, y: number, z: number) => noise(x * f, y * f * 0.55, z * f) * 0.7 + noise(x * f * 2.3, y * f, z * f * 2.3) * 0.5;
const brass = { metal: 0.9, rough: 0.27 }, steel = { metal: 0.85, rough: 0.32 };

// ---------------------------------------------------------------- Hvat, the coyote thief

export function hvat(): Model {
  const s = new Sculpt(), FUR = '#c9874c', DK = '#7d4a28', PALE = '#f3dcb8', CAPE = '#4f8a86';
  const j: Joints = { ...HUMAN, head: [0, 1.06, 0.02], coat: [0, 0.6, -0.14], tail: [0, 1.52, 0] };
  const fur = (x: number, y: number, z: number, c: RGB) => { mix(c, '#e8b07a', 0.25 + 0.5 * noise(x * 15, y * 9, z * 15)); };
  legs(s, j, { pants: '#6a5a4a', dark: '#40342c', r: 0.088, boot: '#5c3622', sole: '#2a1a14' });
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0]), PALE, ell(0.17, 0.25, 0.14).at(0, 0.88, 0.01).or(ell(0.16, 0.12, 0.13).at(0, 0.61, 0), 0.1).bump(0.008, shag(20)), { paint: fur });
  s.add('hips', '#4b2a16', cyl(0.185, 0.03, 0.012).at(0, 0.59, 0).and(ell(0.19, 1, 0.16)), { paint: leather, rough: 0.5 });
  s.add('hips', '#ffd35c', cyl(0.036, 0.012, 0.006).rot(Math.PI / 2).at(0, 0.59, 0.158), brass);
  // Poncho with a woven hem, thrown over one shoulder.
  s.add(bend('hips', 'chest', [0, 0.66, 0], [0, 1, 0], 0.1), CAPE, cone(0.36, 0.13, 0.19, 0.02).at(0, 0.9, 0).cut(cone(0.33, 0.07, 0.19, 0.02).at(0, 0.86, 0)).bump(0.012, (x, _y, z) => Math.sin(Math.atan2(x, z) * 9)), {
    fine: 1.3, paint: (x, y, z, c) => {
      cloth('#2f5c5e', 0.7, 1.02)(x, y, z, c); const a = Math.atan2(x, z) * 4.2, tt = Math.abs(((a % 1) + 1) % 1 - 0.5) * 2;
      if (Math.abs(y - 0.77 - tt * 0.05) < 0.013) mix(c, '#f5d9a0', 1); if (Math.abs(y - 0.86) < 0.009 || y < 0.725) mix(c, '#e07a4a', 1);
    } });
  arms(s, j, { sleeve: FUR, dark: DK, r: 0.062, cuff: '#8a4a2a', glove: DK, hand: 1.05 });
  // Loot bag on the back, coins spilling out.
  s.add('chest', '#b98a52', ell(0.19, 0.2, 0.15).at(0.03, 0.86, -0.27).or(cone(0.06, 0.1, 0.05, 0.02).at(0.05, 1.08, -0.25), 0.06).bump(0.012, (x, y, z) => noise(x * 12, y * 12, z * 12)), { paint: (x, y, z, c) => { leather(x, y, z, c); if (y < 0.76 && x > 0.06) mix(c, '#7f5a30', 0.7); } });
  s.add('chest', '#5c3622', ring(0.065, 0.018).at(0.045, 1.03, -0.25).or(tube([[0.17, 1.05, -0.08], [0.1, 0.9, 0.2], [-0.12, 0.72, 0.19], [-0.24, 0.7, 0.0]], 0.018)), { paint: leather });
  for (const [x, y, z, a] of [[0.0, 1.12, -0.24, 0.4], [0.09, 1.13, -0.27, -0.6], [0.05, 1.15, -0.21, 1.2]]) s.add('chest', '#ffd35c', cyl(0.045, 0.01, 0.004).rot(a, 0, a * 0.7).at(x, y, z), brass);
  // Head: narrow skull, long grin, big restless ears.
  s.add('head', FUR, ell(0.225, 0.215, 0.215).at(0, 1.33, 0.02).or(cap([0, 1.265, 0.16], [0, 1.225, 0.38], 0.105, 0.052), 0.1).bump(0.008, shag(18)), { fine: 1.3, paint: (x, y, z, c) => {
    fur(x, y, z, c); mix(c, PALE, step(1.27, 1.21, y) * 0.95); if (z > 0.12 && y < 1.245) mix(c, PALE, 0.9); mix(c, DK, step(0.05, 0.0, Math.abs(x)) * step(1.36, 1.5, y) * 0.7);
  } });
  both((k) => {
    s.add('head', PALE, cone(0.075, 0.008, 0.075, 0.01).rot(0.2, 0, -k * 1.9).at(0.225 * k, 1.23, 0.02).bump(0.012, shag(22)), { paint: fur });
    s.add('head', FUR, cone(0.095, 0.012, 0.16, 0.012).and(box(0.2, 0.3, 0.045, 0.02).at(0, 0, 0), 0.03).rot(-0.12, k * 0.25, -k * 0.32).at(0.155 * k, 1.61, -0.02), { paint: (x, y, z, c) => { fur(x, y, z, c); mix(c, DK, step(1.62, 1.74, y)); if (z > 0.005 && Math.abs(Math.abs(x) - 0.15 - (y - 1.6) * 0.3) < 0.04) mix(c, '#f0b49a', 0.85); } });
  });
  // The thief's mask.
  s.add('head', '#2f2a38', ell(0.236, 0.226, 0.226).at(0, 1.33, 0.02).and(half(0, 1, 0, 1.415)).and(half(0, -1, 0, -1.31)).or(sphere(0.045).at(0.1, 1.38, -0.21)).or(tube([[0.1, 1.38, -0.22], [0.16, 1.28, -0.28], [0.15, 1.17, -0.3]], 0.03, 0.036)).bump(0.003, (x, y) => noise(x * 30, y * 30, 1)), { fine: 1.3, paint: cloth('#1c1824', 1.28, 1.4) });
  eyes(s, 0.09, 1.365, 0.195, { iris: '#e8b01e', lid: '#443c50', r: 0.062, lidY: 0.34, tilt: 0.32, yaw: 0.34 });
  s.add('head', '#2a1a18', ell(0.045, 0.034, 0.032).at(0, 1.258, 0.42), { rough: 0.25 });
  s.add('head', '#5a2a1c', tube([[-0.085, 1.21, 0.24], [-0.05, 1.185, 0.33], [0, 1.18, 0.395], [0.05, 1.185, 0.33], [0.1, 1.225, 0.23]], 0.008));
  s.add('head', '#fff6e0', cone(0.013, 0.003, 0.022, 0.003).rot(Math.PI).at(0.052, 1.17, 0.34)); s.add('head', '#ffd35c', cone(0.013, 0.003, 0.022, 0.003).rot(Math.PI).at(-0.052, 1.17, 0.34), brass);
  s.add('head', '#ffd35c', ring(0.028, 0.008).rot(0, 0, 1.2).at(0.225, 1.66, -0.02), brass);
  // Bushy tail.
  s.add('coat', FUR, tube([[0, 0.58, -0.14], [0.05, 0.46, -0.3], [0.1, 0.5, -0.46], [0.14, 0.66, -0.56]], 0.05, 0.1, 0.05).or(cone(0.09, 0.01, 0.1, 0.01).rot(-0.4).at(0.16, 0.79, -0.6), 0.06).bump(0.022, shag(17)), { paint: (x, y, z, c) => { fur(x, y, z, c); mix(c, PALE, step(0.68, 0.76, y)); mix(c, DK, (1 - step(0.02, 0.09, Math.abs(y - 0.62))) * 0.4); } });
  // A sawn-off with a taped grip.
  const w = j.weapon, a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o);
  a('#8d4a22', cap([0, 0.02, -0.01], [0, -0.09, -0.07], 0.035, 0.045).and(box(0.032, 0.3, 0.3, 0.02), 0.01), { rough: 0.4, paint: wood('#5d2c12') });
  a('#a0a9b8', box(0.045, 0.05, 0.075, 0.02).at(0, 0.055, 0.04), steel); for (const k of [1, -1]) a('#7f8999', cyl(0.036, 0.13, 0.005).cut(cyl(0.023, 0.3)).rot(Math.PI / 2).at(0.037 * k, 0.075, 0.22), steel);
  a('#e07a4a', box(0.08, 0.045, 0.02, 0.03).at(0, 0.075, 0.18)); a('#e8b64a', box(0.08, 0.044, 0.01, 0.03).at(0, 0.075, 0.34), brass);
  return { sculpt: s, joints: j, scale: 0.9, stride: 1.15, sway: 1.3, hold: { pos: [-0.3, 0.9, 0.42], yaw: 0, pitch: 0, right: [0, -0.02, 0], muzzle: [0, 0.075, 0.36], throws: false } };
}

// ---------------------------------------------------------------- Dillo, the armadillo track-layer

export function dillo(): Model {
  const s = new Sculpt(), SK = '#e0ae86', SHELL = '#9c7452', DK = '#5c4030';
  const j: Joints = { hips: [0, 0.48, 0], chest: [0, 0.6, 0], head: [0, 1.0, 0.2], arm: [0.34, 0.92, 0.06], fore: [0.5, 0.7, 0.04], hand: [0.6, 0.5, 0.14], thigh: [0.16, 0.44, 0], shin: [0.175, 0.27, 0.02], foot: [0.18, 0.1, 0], coat: [0, 0.42, -0.26], tail: [0, 1.32, 0.1], weapon: [0, 1, 1.8] };
  legs(s, j, { pants: '#4f6a86', dark: '#31445a', r: 0.115, boot: '#7a4a2a', sole: '#2e1d16', size: 1.25 });
  s.add(bend('hips', 'chest', [0, 0.6, 0], [0, 1, 0], 0.1), SK, ell(0.3, 0.33, 0.28).at(0, 0.76, 0.05), { rough: 0.7, paint: (x, y, z, c) => { mix(c, '#f5d6b0', step(0.1, 0.3, z) * 0.6); if (z > 0 && Math.abs((((y * 11) % 1) + 1) % 1 - 0.5) > 0.44) mix(c, '#b07c58', 0.7); void x; } });
  // Dungarees with one brace.
  s.add(bend('hips', 'chest', [0, 0.6, 0], [0, 1, 0], 0.1), '#4f6a86', ell(0.312, 0.342, 0.292).at(0, 0.76, 0.05).and(half(0, 1, 0, 0.72), 0.01).or(ell(0.316, 0.346, 0.296).at(0, 0.76, 0.05).and(box(0.15, 0.13, 0.4, 0.02).at(0, 0.78, 0.3)), 0.01), { paint: (x, y, z, c) => { cloth('#31445a', 0.45, 0.8)(x, y, z, c); if (z > 0.2 && Math.abs(Math.abs(x) - 0.135) < 0.006 && y > 0.7) mix(c, '#e8d8b0', 0.9); } });
  s.add('chest', '#4f6a86', tube([[0.12, 0.9, 0.3], [0.2, 1.03, 0.17], [0.2, 1.07, 0.02]], 0.03), { paint: cloth('#31445a', 0.8, 1) }); s.add('chest', '#ffd35c', cyl(0.03, 0.012, 0.005).rot(Math.PI / 2 - 0.4).at(0.12, 0.88, 0.325), brass);
  // Shell: overlapping bands, thickest over the shoulders.
  const plates = (x: number, y: number, z: number, c: RGB) => { const a = Math.atan2(y - 0.78, -z), b = ((a * 4.6) % 1 + 1) % 1; mix(c, '#d2a676', step(0.75, 0.3, b) * 0.5); if (b > 0.9) mix(c, DK, 0.75); const u = ((x * 13 + Math.floor(a * 4.6) * 0.5) % 1 + 1) % 1; if (Math.hypot(u - 0.5, (b - 0.45) * 0.8) < 0.2) mix(c, '#c59564', 0.6); };
  s.add(bend('hips', 'chest', [0, 0.55, 0], [0, 1, 0], 0.12), SHELL, ell(0.4, 0.43, 0.4).at(0, 0.8, -0.1).cut(ell(0.34, 0.5, 0.42).at(0, 0.72, 0.22), 0.05).cut(half(0, 0, -1, -0.12), 0.02).bump(0.016, (_x, y, z) => { const b = ((Math.atan2(y - 0.78, -z) * 4.6) % 1 + 1) % 1; return 1 - b * 1.6; }), { rough: 0.55, paint: plates, fine: 1.2 });
  arms(s, j, { sleeve: SK, dark: '#b98260', r: 0.09, cuff: '#8a5a34', glove: '#8a5a34', hand: 1.5 });
  // Head: long snout, tall ears, a small helmet of shell.
  s.add('head', SK, ell(0.19, 0.18, 0.18).at(0, 1.16, 0.2).or(cap([0, 1.12, 0.32], [0, 1.06, 0.53], 0.095, 0.055), 0.09), { rough: 0.65, paint: (x, y, z, c) => { mix(c, '#f0a088', (1 - step(0.02, 0.08, Math.hypot(Math.abs(x) - 0.13, y - 1.1, (z - 0.32) * 0.6))) * 0.6); if (z > 0.4 && Math.abs((((z * 26) % 1) + 1) % 1 - 0.5) > 0.42 && y > 1.07) mix(c, '#b98260', 0.6); } });
  s.add('head', '#7d4a3a', ell(0.05, 0.038, 0.032).at(0, 1.085, 0.575), { rough: 0.3 });
  s.add('head', '#6a3426', tube([[-0.07, 1.045, 0.42], [0, 1.0, 0.5], [0.075, 1.055, 0.41]], 0.009));
  s.add('head', SHELL, ell(0.21, 0.17, 0.21).at(0, 1.2, 0.16).and(half(0, -0.94, 0.34, -1.045)).bump(0.012, (_x, _y, z) => Math.sin(z * 60)), { paint: (x, y, z, c) => { mix(c, '#d2a676', 0.4 + 0.4 * Math.sin(z * 60)); if (Math.abs((((x * 12) % 1) + 1) % 1 - 0.5) > 0.44) mix(c, DK, 0.6); void y; } });
  both((k) => s.add('head', SK, ell(0.06, 0.15, 0.028).rot(-0.25, k * 0.5, -k * 0.4).at(0.16 * k, 1.42, 0.08), { paint: (x, y, z, c) => { if (z > 0.06 + (y - 1.42) * -0.25) mix(c, '#f0a088', 0.7); mix(c, '#b98260', step(1.48, 1.56, y) * 0.6); void x; } }));
  eyes(s, 0.095, 1.205, 0.33, { iris: '#5a8f4a', lid: '#c48c66', r: 0.06, lidY: 0.42, tilt: -0.12, yaw: 0.4 }); brows(s, 0.095, 1.29, 0.345, DK, 0.045, -0.006, 0.018);
  // Red railwayman's scarf and a lantern on the belt.
  s.add('chest', '#d9694a', ring(0.17, 0.055).rot(0.35).at(0, 1.0, 0.14).or(cone(0.012, 0.1, 0.08, 0.012).and(box(0.2, 0.2, 0.035)).rot(-0.35).at(0, 0.9, 0.33), 0.05).bump(0.008, (x, y, z) => noise(x * 20, y * 20, z * 20)), { paint: (x, y, z, c) => { cloth('#9c3f2a', 0.8, 1.05)(x, y, z, c); if (Math.hypot(((x * 18) % 1 + 1) % 1 - 0.5, ((y * 18) % 1 + 1) % 1 - 0.5) < 0.2) mix(c, '#fff0d8', 0.9); } });
  s.add('hips', '#e8b64a', cyl(0.05, 0.014, 0.005).at(0.31, 0.5, 0.1).or(cyl(0.05, 0.014, 0.005).at(0.31, 0.37, 0.1)).or(ring(0.035, 0.008).rot(Math.PI / 2).at(0.31, 0.55, 0.1)), brass); s.add('hips', '#ffd98a', cyl(0.038, 0.06, 0.01).at(0.31, 0.435, 0.1), { glow: 0.7 });
  // Short banded tail.
  s.add('coat', SHELL, tube([[0, 0.46, -0.3], [0, 0.34, -0.46], [0, 0.26, -0.62]], 0.085, 0.02).bump(0.01, (_x, y, z) => Math.sin((z - y) * 60)), { paint: (_x, y, z, c) => mix(c, '#d2a676', 0.4 + 0.4 * Math.sin((z - y) * 60)) });
  // Spike maul for sleepers and shins.
  const w = j.weapon, a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o);
  a('#a8673a', cap([0, 0, -0.32], [0, 0, 0.5], 0.03, 0.026), { rough: 0.5, paint: wood('#6b3a1c') }); a('#d9694a', cap([0, 0, -0.12], [0, 0, 0.02], 0.037), { paint: leather });
  a('#8a93a3', cyl(0.088, 0.15, 0.02).at(0, 0, 0.52).or(box(0.06, 0.07, 0.06, 0.02).at(0, 0, 0.52), 0.02), { metal: 0.8, rough: 0.35, paint: (_x: number, y: number, _z: number, c: RGB) => { if (Math.abs(Math.abs(y - w[1]) - 0.1) < 0.012) mix(c, '#e8b64a', 1); } });
  return { sculpt: s, joints: j, scale: 0.92, stride: 0.75, sway: 1.5, hold: { pos: [-0.42, 0.78, 0.3], yaw: -0.15, pitch: -0.75, right: [0, 0, -0.05], muzzle: [0, 0, 0.5], throws: true } };
}

// ---------------------------------------------------------------- Tonk, the saloon piano

export function tonk(): Model {
  const s = new Sculpt(), WOOD = '#8a5238', TRIM = '#e8b64a', DK = '#5a3022';
  const j: Joints = { hips: [0, 0.4, 0], chest: [0, 0.44, 0], head: [0, 1.3, 0], arm: [0.52, 0.98, 0.02], fore: [0.68, 0.8, 0.0], hand: [0.76, 0.58, 0.12], thigh: [0.26, 0.36, 0], shin: [0.27, 0.24, 0.01], foot: [0.28, 0.1, 0], coat: [0, 0.4, -0.25], tail: [0, 1.42, 0], weapon: [0, 1, 1.8] };
  const grain = (x: number, y: number, z: number, c: RGB) => { mix(c, DK, 0.35 + 0.35 * Math.sin(y * 34 + 4 * noise(x * 4, y * 10, z * 4))); mix(c, '#b9785a', step(0.9, 1.25, y) * 0.35); };
  // Turned legs in spats.
  both((k, L) => {
    const a = m(j.thigh, k), e = m(j.shin, k), f = m(j.foot, k);
    s.add(bend('thigh' + L, 'shin' + L, e, [0, -1, 0]), WOOD, cap(a, e, 0.075, 0.06).or(cap(e, [f[0], 0.14, f[2]], 0.06, 0.05), 0.02).bump(0.014, (_x, y) => Math.sin(y * 90)), { paint: grain, rough: 0.4 });
    s.add('foot' + L, '#fbf0dc', cone(0.095, 0.07, 0.06, 0.02).at(f[0], 0.15, f[2])); for (const q of [0.13, 0.17]) s.add('foot' + L, '#2e2320', sphere(0.012).at(f[0] + 0.085 * k, q, f[2] + 0.02));
    s.add('foot' + L, '#2e2320', cap([0, 0, 0], [0, -0.015, 0.14], 0.085, 0.075).and(half(0, -1, 0, 0.075), 0.02).at(f[0], 0.08, f[2]), { rough: 0.25, paint: dusty });
  });
  // Case: tall cabinet, sloping lid, side cheeks.
  s.add('chest', WOOD, box(0.47, 0.46, 0.24, 0.045).at(0, 0.88, -0.06), { rough: 0.35, paint: grain, fine: 0.9 });
  s.add('chest', WOOD, box(0.5, 0.045, 0.29, 0.03).at(0, 1.35, -0.05), { rough: 0.32, paint: grain }); s.add('chest', TRIM, box(0.49, 0.014, 0.28, 0.01).at(0, 1.3, -0.05), brass);
  both((k) => { s.add('chest', WOOD, box(0.045, 0.17, 0.2, 0.03).at(0.455 * k, 0.76, 0.24), { rough: 0.35, paint: grain }); s.add('chest', TRIM, ring(0.05, 0.014).rot(Math.PI / 2).at(0.455 * k, 0.79, 0.445), brass);
    // Candle brackets: they burn hotter when he plays loud.
    s.add('chest', TRIM, tube([[0.4 * k, 1.12, 0.17], [0.47 * k, 1.1, 0.27], [0.47 * k, 1.17, 0.29]], 0.016).or(cyl(0.05, 0.01, 0.005).at(0.47 * k, 1.18, 0.29)), brass); s.add('chest', '#fff3dc', cyl(0.024, 0.055, 0.008).at(0.47 * k, 1.24, 0.29)); s.add('chest', '#ffb347', cone(0.022, 0.003, 0.035, 0.004).at(0.47 * k, 1.33, 0.29), { glow: 1 }); });
  // Keyboard: a very wide grin.
  s.add('chest', DK, box(0.42, 0.115, 0.05, 0.03).at(0, 0.745, 0.2), { rough: 0.5 });
  s.add('chest', WOOD, box(0.43, 0.035, 0.12, 0.02).at(0, 0.6, 0.27), { rough: 0.35, paint: grain }); s.add('chest', WOOD, box(0.43, 0.026, 0.075, 0.018).at(0, 0.885, 0.22), { rough: 0.35, paint: grain });
  s.add('chest', '#fff8ea', box(0.4, 0.1, 0.07, 0.03).rot(-0.35).at(0, 0.745, 0.27).bump(0.001, () => 0), { rough: 0.15, fine: 1.5, paint: (x, y, z, c) => {
    const u = ((x + 0.4) / 0.8) * 13, f = ((u % 1) + 1) % 1; if (f < 0.07 || f > 0.93) mix(c, '#7a6a60', 0.9); void z;
    const k = Math.floor(u - 0.5) % 7; if (y > 0.76 && k !== 2 && k !== 6) { const q = ((u - 0.5) % 1 + 1) % 1; if (q > 0.24 && q < 0.76) mix(c, '#2a2028', 1); }
  } });
  s.add('chest', '#e07a8a', ell(0.13, 0.025, 0.03).at(0.06, 0.632, 0.35), { rough: 0.4 });
  // Eyes sit on the fretwork panel.
  s.add('chest', '#d9694a', box(0.36, 0.15, 0.02, 0.03).at(0, 1.09, 0.185), { rough: 0.7, paint: (x, y, _z, c) => { const p = Math.sin(x * 46) * Math.sin(y * 46); if (p > 0.55) mix(c, '#b34a34', 0.8); } });
  s.add('chest', TRIM, box(0.38, 0.17, 0.018, 0.03).cut(box(0.35, 0.14, 0.1, 0.03)).at(0, 1.09, 0.195), brass);
  eyes(s, 0.15, 1.09, 0.205, { iris: '#7a5ac0', lid: '#a8553a', r: 0.1, lidY: 0.36, tilt: -0.1, bone: 'chest', yaw: 0.05 }); brows(s, 0.155, 1.235, 0.235, '#3a2420', 0.085, 0.004, 0.022, 'chest');
  // Waxed moustache over the keys.
  both((k) => s.add('chest', '#3a2420', tube([[0.02 * k, 0.945, 0.3], [0.12 * k, 0.93, 0.32], [0.22 * k, 0.955, 0.29], [0.27 * k, 1.01, 0.27]], 0.034, 0.01, 0.03), { rough: 0.35 }));
  // Bow tie below, sheet music tucked in the lid.
  s.add('chest', '#6a4a9a', cone(0.05, 0.02, 0.05, 0.01).rot(0, 0, Math.PI / 2).and(box(1, 1, 0.03)).at(0.055, 0.53, 0.2).or(cone(0.05, 0.02, 0.05, 0.01).rot(0, 0, -Math.PI / 2).and(box(1, 1, 0.03)).at(-0.055, 0.53, 0.2)).or(sphere(0.028).at(0, 0.53, 0.21), 0.01));
  s.add('chest', '#fff8ea', box(0.09, 0.12, 0.012, 0.004).rot(-0.2, 0.2, 0.2).at(-0.27, 1.44, 0.06), { paint: (_x, y, _z, c) => { if (Math.abs((((y * 34) % 1) + 1) % 1 - 0.5) > 0.4) mix(c, '#5a4a48', 0.8); } });
  arms(s, j, { sleeve: '#fbf0dc', dark: '#c9b48c', r: 0.072, cuff: '#2e2320', glove: '#fffaf0', hand: 1.35 });
  both((k, L) => s.add('arm' + L, '#6a4a9a', cap([0.59 * k, 0.9, 0.01], [0.62 * k, 0.86, 0.008], 0.088)));
  hat(s, { brim: 0.24, curl: 0.9, droop: 0.15, r1: 0.165, r2: 0.13, h: 0.17, color: '#3a3040', dark: '#241c28', band: '#d9694a', tilt: [-0.05, -0.16], at: [0.14, 1.41, 0.0] });
  // A gramophone horn: he points it, the music does the rest.
  const w = j.weapon, a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o);
  a(TRIM, cone(0.03, 0.095, 0.13, 0.008).rot(Math.PI / 2).at(0, 0.03, 0.2), brass); a('#d9694a', cone(0.09, 0.19, 0.06, 0.02).cut(ell(0.15, 0.15, 0.12).at(0, 0.09, 0), 0.02).rot(Math.PI / 2).at(0, 0.03, 0.385).bump(0.005, (x, y) => Math.sin(Math.atan2(x, y - 0.03) * 10)), { rough: 0.4, paint: (x: number, y: number, z: number, c: RGB) => { const r = Math.hypot(x - w[0], y - w[1] - 0.03); if (r > 0.165 && z > w[2] + 0.4) mix(c, TRIM, 1); else if (z > w[2] + 0.33 && r < 0.14) mix(c, '#7a2f2a', 0.75); } });
  a(TRIM, tube([[0, 0.03, 0.08], [0, 0.03, -0.02], [0, -0.06, -0.06], [0, -0.1, 0.0]], 0.024, 0.03), brass); a('#8a5238', cyl(0.06, 0.05, 0.02).at(0, -0.12, 0.02), { paint: wood('#552a12') });
  return { sculpt: s, joints: j, scale: 0.92, stride: 0.65, sway: 1.8, hold: { pos: [-0.5, 0.82, 0.42], yaw: 0, pitch: 0, right: [0, -0.06, -0.02], muzzle: [0, 0.03, 0.46], throws: false } };
}

// ---------------------------------------------------------------- Iskra, the telegraph girl

export function iskra(): Model {
  const s = new Sculpt(), j: Joints = { ...HUMAN, tail: [0, 1.6, -0.1] }, SK = '#b9764e', HAIR = '#2b2f55', COAT = '#3f8fa8', CREAM = '#f7ead2';
  legs(s, j, { pants: '#4a4468', dark: '#2e2a46', r: 0.09, boot: '#7a4630', sole: '#2b1a18' });
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0]), CREAM, ell(0.18, 0.24, 0.14).at(0, 0.88, 0).or(ell(0.17, 0.12, 0.135).at(0, 0.6, 0), 0.1), { paint: cloth('#c9ac84', 0.6, 0.95) });
  // Fitted operator's coat with a flared hem and two rows of buttons.
  s.add(bend('hips', 'chest', [0, 0.7, 0], [0, 1, 0]), COAT, ell(0.21, 0.25, 0.168).at(0, 0.88, -0.004).or(cone(0.26, 0.17, 0.13, 0.02).at(0, 0.6, -0.01), 0.07).cut(cone(0.025, 0.12, 0.2).at(0, 1.02, 0.18), 0.02).cut(cone(0.21, 0.1, 0.1).at(0, 0.52, 0), 0.01).cut(box(0.01, 0.3, 0.2).at(0, 0.6, 0.2)), { paint: (x, y, z, c) => { cloth('#27627c', 0.5, 0.9)(x, y, z, c); if (y < 0.505) mix(c, '#ffd35c', 0.95); } });
  both((k) => { for (const y of [0.72, 0.8, 0.88]) s.add('chest', '#ffd35c', sphere(0.016).at(0.065 * k, y, 0.165), brass); s.add('chest', '#ffd35c', cone(0.075, 0.05, 0.016, 0.01).at(0.225 * k, 1.05, 0).bump(0.004, (x, _y, z) => Math.sin(Math.atan2(x - 0.225 * k, z) * 16)), brass); });
  s.add('hips', '#5c3622', cyl(0.215, 0.028, 0.012).at(0, 0.665, 0).and(ell(0.222, 1, 0.18)), { paint: leather, rough: 0.5 }); s.add('hips', '#ffd35c', box(0.04, 0.034, 0.014, 0.01).at(0, 0.665, 0.178), brass);
  // Pole on the back: crossbar, glass insulators, a copper coil.
  s.add('chest', '#7a4a30', cap([0, 0.72, -0.24], [0, 1.72, -0.3], 0.034), { paint: wood('#4a2a18') }); s.add('chest', '#7a4a30', box(0.36, 0.03, 0.03, 0.01).at(0, 1.52, -0.3).or(box(0.24, 0.026, 0.028, 0.01).at(0, 1.66, -0.3)), { paint: wood('#4a2a18') });
  for (const [x, y] of [[0.31, 1.52], [-0.31, 1.52], [0.2, 1.66], [-0.2, 1.66]]) { s.add('chest', '#8ff0e0', cyl(0.034, 0.03, 0.012).or(cyl(0.024, 0.055, 0.012).at(0, 0.02, 0)).at(x, y + 0.055, -0.3), { rough: 0.1, glow: 0.35 }); }
  s.add('chest', '#d9803a', cyl(0.095, 0.13, 0.02).at(0, 0.92, -0.25).bump(0.012, (_x, y) => Math.sin(y * 150)), { metal: 0.85, rough: 0.3 }); for (const y of [0.79, 1.05]) s.add('chest', '#5a4a52', cyl(0.115, 0.018, 0.008).at(0, y, -0.25), steel);
  s.add('chest', '#5c3622', tube([[0.16, 1.08, -0.1], [0.18, 1.02, 0.12], [0.15, 0.86, 0.16]], 0.02).or(tube([[-0.16, 1.08, -0.1], [-0.18, 1.02, 0.12], [-0.15, 0.86, 0.16]], 0.02)), { paint: leather });
  arms(s, j, { sleeve: COAT, dark: '#27627c', r: 0.066, cuff: '#ffd35c', glove: '#d9694a' });
  s.add('chest', '#ffd35c', ring(0.1, 0.034).rot(0.12).at(0, 1.085, 0.01).or(cone(0.05, 0.012, 0.055, 0.01).and(box(0.2, 0.2, 0.026)).at(0.03, 1.0, 0.15), 0.03), { paint: cloth('#c98a2a', 0.95, 1.1) });
  // Head.
  s.add('head', SK, ell(0.245, 0.25, 0.23).at(0, 1.36, 0.02).or(ell(0.14, 0.1, 0.125).at(0, 1.185, 0.08), 0.12).or(sphere(0.032).at(0, 1.305, 0.258), 0.045).or(cap([0, 1.05, 0], [0, 1.15, 0], 0.08), 0.05), { rough: 0.6, fine: 1.3, paint: (x, y, z, c) => { for (const k of [1, -1]) mix(c, '#d9644a', (1 - step(0.02, 0.085, Math.hypot(x - 0.15 * k, y - 1.27, (z - 0.2) * 0.6))) * 0.5); } });
  eyes(s, 0.098, 1.375, 0.2, { iris: '#38c0d8', lid: '#9a5c3a', r: 0.071, lidY: 0.62, tilt: -0.1 }); brows(s, 0.105, 1.485, 0.225, HAIR, 0.05, -0.002, 0.017);
  both((k) => s.add('head', '#2a1a20', tube([[0.04 * k, 1.432, 0.255], [0.1 * k, 1.458, 0.248], [0.17 * k, 1.432, 0.205], [0.2 * k, 1.455, 0.18]], 0.008, 0.011)));
  s.add('head', '#fff6ea', tube([[-0.05, 1.222, 0.234], [0, 1.206, 0.24], [0.06, 1.226, 0.23]], 0.017, 0.012)); s.add('head', '#a8382f', tube([[-0.066, 1.232, 0.226], [0, 1.193, 0.238], [0.078, 1.24, 0.22]], 0.009));
  // A bob that never lies flat, with a white-hot streak.
  const spark = (x: number, y: number, z: number, c: RGB) => { mix(c, '#5a68b0', 0.3 + 0.35 * noise(x * 9, y * 4, z * 9)); if (x > 0.05 && x < 0.15 && z > 0.02) mix(c, '#aef4ff', 0.9); };
  let hair: Shape = ell(0.29, 0.27, 0.275).at(0, 1.4, -0.03).cut(ell(0.225, 0.3, 0.3).at(0, 1.27, 0.2), 0.04).cut(half(0, 1, 0, 1.2), 0.03).or(tube([[0.02, 1.58, 0.17], [0.12, 1.53, 0.225], [0.21, 1.42, 0.17], [0.25, 1.28, 0.1]], 0.055, 0.02, 0.04), 0.03).or(tube([[0.02, 1.58, 0.17], [-0.12, 1.53, 0.21], [-0.23, 1.4, 0.14]], 0.05, 0.02, 0.04), 0.03);
  for (const [x, z, a] of [[0.27, 0.0, -1.9], [-0.27, 0.0, 1.9], [0.2, -0.2, -2.3], [-0.2, -0.2, 2.3], [0, -0.29, 2.9]]) hair = hair.or(cone(0.085, 0.005, 0.1, 0.006).rot(0, 0, a).at(x, 1.2, z), 0.05);
  s.add('head', HAIR, hair.bump(0.008, (x, y, z) => Math.sin(Math.atan2(x, z) * 30 + y * 8)), { rough: 0.45, paint: spark });
  // Station cap with goggles pushed up.
  s.add('head', COAT, cone(0.24, 0.27, 0.075, 0.03).at(0, 1.64, -0.02).or(ell(0.27, 0.05, 0.26).at(0, 1.71, -0.02), 0.04).rot(0, 0, 0), { paint: cloth('#27627c', 1.55, 1.75) });
  s.add('head', '#ffd35c', cyl(0.248, 0.018, 0.008).at(0, 1.585, -0.02), brass); s.add('head', '#2b2333', ell(0.2, 0.014, 0.16).at(0, 1.565, 0.16).and(half(0, 0, -1, -0.12)), { rough: 0.2, cell: 0.014 });
  both((k) => { s.add('head', '#c98a3a', cyl(0.062, 0.03, 0.01).cut(cyl(0.047, 0.1)).rot(Math.PI / 2 - 0.25).at(0.075 * k, 1.66, 0.235), { metal: 0.85, rough: 0.3 }); s.add('head', '#8ff0e0', cyl(0.048, 0.014, 0.004).rot(Math.PI / 2 - 0.25).at(0.075 * k, 1.66, 0.242), { rough: 0.08, glow: 0.25 }); });
  // Antenna on the cap.
  s.add('tail', '#c98a3a', cap([0, 1.72, -0.1], [0.02, 1.95, -0.14], 0.01), brass); s.add('tail', '#aef4ff', sphere(0.038).at(0.02, 1.97, -0.14), { glow: 1 });
  // Discharge rod: coil, two prongs, a spark that never goes out.
  const w = j.weapon, a = (c: string, h: Shape, o = {}) => s.add('weapon', c, h.at(...w), o);
  a('#5c3622', cap([0, 0.01, -0.01], [0, -0.1, -0.05], 0.034, 0.038), { paint: leather, rough: 0.5 }); a('#5a4a52', box(0.04, 0.045, 0.09, 0.02).at(0, 0.05, 0.05), steel);
  a('#d9803a', cyl(0.042, 0.09, 0.01).rot(Math.PI / 2).at(0, 0.055, 0.2).bump(0.008, (_x, _y, z) => Math.sin(z * 190)), { metal: 0.85, rough: 0.3 }); a('#8ff0e0', cyl(0.056, 0.012, 0.005).rot(Math.PI / 2).at(0, 0.055, 0.3), { rough: 0.1, glow: 0.4 });
  for (const k of [1, -1]) a('#ffd35c', tube([[0.02 * k, 0.055, 0.3], [0.075 * k, 0.055, 0.36], [0.06 * k, 0.055, 0.45]], 0.015, 0.009), brass); a('#c8fbff', sphere(0.034).at(0, 0.055, 0.43).bump(0.01, (x, y, z) => noise(x * 60, y * 60, z * 60)), { glow: 1 });
  void dir;
  return { sculpt: s, joints: j, scale: 0.88, stride: 1.05, sway: 0.8, hold: { pos: [-0.29, 0.94, 0.42], yaw: 0, pitch: 0, right: [0, -0.02, 0], muzzle: [0, 0.055, 0.46], throws: false } };
}
