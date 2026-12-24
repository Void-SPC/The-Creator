import * as THREE from 'three';
import { BoxKit } from './kit.ts';

export type BlockId = 'rock' | 'rim' | 'crate' | 'loot' | 'cactus' | 'barrel' | 'fence';
type Look = 'noon' | 'sunset' | 'dusk' | 'snow';

/**
 * Walls are plain chunky cubes, one per tile, with a bright lid and dark sides:
 * from the battle camera you read at once where you can and cannot go.
 */
export function block(id: BlockId, look: Look): THREE.BufferGeometry {
  const k = new BoxKit(), snow = look === 'snow';
  const cap = (y: number, w = 0.94) => { if (snow) k.block(0, y, 0, w, 0.13, w, '#cfe2f2', '#ffffff', 0.06); };
  if (id === 'rock' || id === 'rim') {
    const [side, lid, groove] = id === 'rim' ? (snow ? ['#66809f', '#8ba6c2', '#526a88'] : ['#8a4a38', '#b56a4a', '#6d3a30']) : snow ? ['#7d9cbd', '#a9c4dc', '#6482a5'] : ['#c4643c', '#f0a060', '#9a4a32'];
    const h = id === 'rim' ? 1.25 : 0.98;
    k.block(0, h * 0.29, 0, 0.99, h * 0.58, 0.99, side, side, 0.08); k.block(0, h * 0.6, 0, 0.9, 0.12, 0.9, groove, groove, 0.03);
    k.block(0, h * 0.82, 0, 0.99, h * 0.36, 0.99, side, lid, 0.1); cap(h + 0.01);
  } else if (id === 'crate' || id === 'loot') {
    const hot = id === 'loot', dark = hot ? '#7a2a2a' : '#8a5426', lid = hot ? '#ff9a4a' : '#e8b265', side = hot ? '#c8402e' : '#c98a42';
    k.block(0, 0.45, 0, 0.86, 0.86, 0.86, side, lid, 0.04);
    for (const a of [-1, 1]) for (const b of [-1, 1]) { k.block(a * 0.41, 0.46, b * 0.41, 0.16, 0.92, 0.16, dark, dark, 0.03); k.block(0, 0.46 + b * 0.39, a * 0.41, 0.9, 0.14, 0.16, dark, dark, 0.03); k.block(a * 0.41, 0.46 + b * 0.39, 0, 0.16, 0.14, 0.9, dark, dark, 0.03); }
    k.block(0, 0.9, 0, 0.12, 0.05, 1.06, dark, dark, 0.02, { ry: Math.PI / 4 });
    if (hot) k.tube(0, 0.95, 0, 0.2, 0.06, '#ffd84a', { glow: 0.5 });
    cap(0.96, 0.9);
  } else if (id === 'cactus') {
    k.block(0, 0.09, 0, 0.98, 0.18, 0.98, snow ? '#7d9cbd' : '#b06a40', snow ? '#e8f4ff' : '#dfa066', 0.07);
    const g = '#2f9a56', lt = '#7fd05c', pill = (x: number, y: number, z: number, r: number, h: number, rz = 0) => k.geo(new THREE.CapsuleGeometry(r, h, 5, 14), x, y, z, g, { top: lt, rz });
    pill(0, 0.72, 0, 0.27, 0.62); pill(0.36, 0.72, 0, 0.12, 0.26); pill(-0.36, 0.86, 0, 0.12, 0.26); pill(0.25, 0.58, 0, 0.1, 0.16, Math.PI / 2); pill(-0.25, 0.72, 0, 0.1, 0.16, Math.PI / 2);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * 6.283; k.box(Math.sin(a) * 0.268, 0.72, Math.cos(a) * 0.268, 0.025, 0.66, 0.025, '#1f7a48', { ry: a, vary: 0 }); }
    if (snow) k.geo(new THREE.SphereGeometry(0.24, 14, 8), 0, 1.18, 0, '#ffffff'); else { for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283; k.geo(new THREE.SphereGeometry(0.075, 8, 6), Math.sin(a) * 0.08, 1.31, Math.cos(a) * 0.08, '#ff5a8a', { top: '#ffa0bd' }); } k.geo(new THREE.SphereGeometry(0.05, 8, 6), 0, 1.36, 0, '#ffe066'); }
  } else if (id === 'barrel') {
    k.tube(0, 0.48, 0, 0.4, 0.92, '#d83a2a', { top: '#ff7a5a', seg: 22 });
    for (const y of [0.14, 0.82]) k.tube(0, y, 0, 0.43, 0.1, '#4a4458', { top: '#7a7488', seg: 22, metal: 0.4, rough: 0.5 });
    k.tube(0, 0.48, 0, 0.415, 0.26, '#ffd23c', { seg: 22 }); k.tube(0, 0.95, 0, 0.3, 0.04, '#a82a22', { top: '#c8402e' }); k.tube(0.0, 1.03, 0, 0.04, 0.18, '#f5e0b0', { rz: 0.4 }); k.geo(new THREE.SphereGeometry(0.06, 8, 6), -0.05, 1.13, 0, '#ffe066', { glow: 1.2 });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283; k.box(Math.sin(a) * 0.42, 0.48, Math.cos(a) * 0.42, 0.13, 0.13, 0.02, '#2a1a24', { ry: a, rz: 0.78, vary: 0 }); }
  } else {
    for (const x of [-0.42, 0.42]) k.block(x, 0.32, 0, 0.16, 0.66, 0.16, '#8a5426', '#c98a42', 0.04);
    for (const y of [0.24, 0.48]) k.block(0, y, 0, 1.02, 0.13, 0.1, '#c98a42', '#f0c078', 0.03);
  }
  return k.build();
}

/** The bank safe both gangs fight over in Safe Heist. */
export function safe(ours: boolean): THREE.BufferGeometry {
  const k = new BoxKit(), c = ours ? '#2f7fd0' : '#d0402e', lt = ours ? '#7ac0ff' : '#ff8a70', gold = { metal: 0.7, rough: 0.35, top: '#ffe58a' };
  k.block(0, 0.12, 0, 1.9, 0.24, 1.9, '#5a4a58', '#8a7888', 0.08); k.block(0, 0.98, 0, 1.55, 1.55, 1.5, c, lt, 0.14);
  for (const x of [-0.72, 0.72]) for (const z of [-0.69, 0.69]) k.block(x, 0.98, z, 0.2, 1.62, 0.2, '#e8a82a', '#ffe58a', 0.05, gold);
  for (const s of [1, -1]) { k.block(0, 0.95, s * 0.76, 1.05, 1.1, 0.1, '#3a4458', '#5a6880', 0.05, { metal: 0.4, rough: 0.5 }); k.tube(0.0, 0.95, s * 0.84, 0.27, 0.1, '#e8a82a', { rx: Math.PI / 2, ...gold }); for (let i = 0; i < 3; i++) k.box(0, 0.95, s * 0.9, 0.62, 0.07, 0.05, '#ffd84a', { rz: (i / 3) * Math.PI, metal: 0.6, rough: 0.35 }); }
  k.tube(0, 1.8, 0, 0.42, 0.1, '#e8a82a', gold); k.block(0, 1.86, 0, 0.5, 0.06, 0.14, '#7a4a12', '#7a4a12', 0.02);
  return k.build();
}

export function powder(): THREE.BufferGeometry {
  const k = new BoxKit(); k.tube(0, 0.24, 0, 0.19, 0.4, '#c8402e', { top: '#ff9a4a' }); for (const y of [0.1, 0.38]) k.tube(0, y, 0, 0.205, 0.06, '#ffd23c'); k.geo(new THREE.SphereGeometry(0.08, 10, 8), 0, 0.5, 0, '#ffe066', { glow: 1.4 }); return k.build();
}

/** A proper train: an engine and two tall boxcars. The nose is at x = 0 and the rest trails behind. */
export function train(): THREE.BufferGeometry {
  const k = new BoxKit(), gold = { metal: 0.6, rough: 0.35, top: '#ffe58a' }, H = Math.PI / 2;
  const wheels = (x0: number, x1: number, n: number, r: number) => { for (let i = 0; i < n; i++) for (const z of [-0.72, 0.72]) { const x = x0 + ((x1 - x0) * i) / (n - 1); k.tube(x, r + 0.06, z, r, 0.14, '#3a3040', { rx: H, top: '#5a5064', seg: 20 }); k.tube(x, r + 0.06, z * 1.12, r * 0.45, 0.06, '#e8a82a', { rx: H, ...gold }); } };
  // Engine.
  k.block(-2.2, 0.55, 0, 4.2, 0.34, 1.4, '#7a2a2a', '#a83a34', 0.08); wheels(-3.7, -0.9, 4, 0.36);
  k.tube(-1.55, 1.25, 0, 0.66, 2.6, '#2f6a78', { rz: H, top: '#5ab0b8', seg: 26 }); k.tube(-0.2, 1.25, 0, 0.7, 0.16, '#e8a82a', { rz: H, ...gold, seg: 26 }); k.tube(-0.1, 1.25, 0, 0.46, 0.14, '#2a2434', { rz: H, seg: 24 });
  for (const x of [-1.0, -2.0]) k.tube(x, 1.25, 0, 0.69, 0.1, '#e8a82a', { rz: H, ...gold, seg: 26 });
  k.tube(-0.65, 2.1, 0, 0.18, 0.6, '#3a3040', { r2: 0.24 }); k.tube(-0.65, 2.48, 0, 0.24, 0.26, '#3a3040', { r2: 0.42, top: '#1a1420' }); k.geo(new THREE.SphereGeometry(0.28, 16, 10), -1.55, 1.98, 0, '#e8a82a', gold); k.tube(0.02, 1.88, 0, 0.19, 0.2, '#ffe9a0', { rz: H, glow: 1.4 });
  k.block(-3.5, 1.55, 0, 1.5, 1.7, 1.55, '#b8402e', '#d8604a', 0.08); k.block(-3.5, 2.48, 0, 1.85, 0.18, 1.85, '#5a2030', '#8a3a48', 0.07); for (const z of [-0.79, 0.79]) k.block(-3.5, 1.85, z, 0.8, 0.6, 0.05, '#ffd27a', '#ffd27a', 0.02, { glow: 0.5 });
  for (let i = 0; i < 5; i++) k.box(0.18, 0.32, -0.56 + i * 0.28, 0.5, 0.1, 0.08, '#e8a82a', { rz: -0.6, metal: 0.5, rough: 0.4 }); k.block(0.02, 0.5, 0, 0.16, 0.24, 1.5, '#e8a82a', '#ffe58a', 0.05, gold);
  // Boxcars.
  for (const [cx, side, lid] of [[-6.4, '#c98a42', '#7a4a78'], [-10.25, '#4f8a6a', '#8a4a34']] as const) {
    k.block(cx, 0.5, 0, 3.6, 0.24, 1.45, '#4a3a48', '#6a5a68', 0.06); wheels(cx - 1.25, cx + 1.25, 4, 0.3); k.block(cx + 1.95, 0.5, 0, 0.5, 0.12, 0.16, '#3a3040', '#3a3040', 0.03);
    k.block(cx, 1.42, 0, 3.5, 1.65, 1.6, side, side, 0.07); k.block(cx, 2.32, 0, 3.75, 0.2, 1.85, lid, lid, 0.09); k.block(cx, 2.46, 0, 3.3, 0.14, 0.7, '#f0d8a8', '#fff0cc', 0.05);
    for (const z of [-0.82, 0.82]) { k.block(cx, 1.38, z, 1.15, 1.45, 0.06, '#5a3426', '#5a3426', 0.02); k.box(cx, 1.38, z * 1.03, 1.25, 0.1, 0.06, '#e8c078', { rz: 0.9 }); k.box(cx, 1.38, z * 1.03, 1.25, 0.1, 0.06, '#e8c078', { rz: -0.9 }); for (const x of [-1.3, -0.85, 0.85, 1.3]) k.box(cx + x, 1.42, z, 0.07, 1.6, 0.05, '#3a2430', { vary: 0 }); }
  }
  return k.build();
}
