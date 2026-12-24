import * as THREE from 'three';
import type { SafeKind } from '../meta.ts';
import { BoxKit } from './kit.ts';

/** Three safes to win and open: a tin strongbox, a bank safe and the vault of the railway company. */
export interface Vault { root: THREE.Group; door: THREE.Group; wheel: THREE.Group; glow: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> }
const LOOK: Record<SafeKind, { w: number; h: number; d: number; side: string; lid: string; trim: string; trimLid: string; door: string }> = {
  small: { w: 1.25, h: 1.05, d: 1.0, side: '#7f9a8a', lid: '#a8c0ae', trim: '#8a6a4c', trimLid: '#b8946c', door: '#94ab9a' },
  big: { w: 1.55, h: 1.6, d: 1.25, side: '#56788f', lid: '#86a6ba', trim: '#d8a24a', trimLid: '#f2d08a', door: '#6b8ca3' },
  ultra: { w: 1.95, h: 1.95, d: 1.4, side: '#7a5a8c', lid: '#a88aba', trim: '#e6b04e', trimLid: '#fbe0a0', door: '#8c6a9e' },
};
export function vault(kind: SafeKind, mat: THREE.Material): Vault {
  const L = LOOK[kind], { w, h, d } = L, H = Math.PI / 2, gold = kind === 'small' ? { metal: 0.3, rough: 0.5, top: L.trimLid } : { metal: 0.65, rough: 0.32, top: L.trimLid }, root = new THREE.Group(), door = new THREE.Group(), wheel = new THREE.Group();
  const mesh = (k: BoxKit) => { const m = new THREE.Mesh(k.build(), mat); m.castShadow = m.receiveShadow = true; return m; };
  const y = h / 2 + 0.16, z = d / 2, b = new BoxKit();
  // Shell: back, walls, floor and roof, so there is a real inside to look into.
  b.block(0, y, -z + 0.08, w, h, 0.16, L.side, L.lid, 0.06); for (const s of [-1, 1]) { b.block((s * (w - 0.18)) / 2, y, 0, 0.18, h, d, L.side, L.lid, 0.07); b.block(0, y + (s * (h - 0.18)) / 2, 0, w, 0.18, d, L.side, L.lid, 0.07); }
  for (const sx of [-1, 1]) { for (const sy of [-1, 1]) for (const sz of [-1, 1]) b.block((sx * (w - 0.1)) / 2, y + (sy * (h - 0.1)) / 2, (sz * (d - 0.1)) / 2, 0.22, 0.22, 0.22, L.trim, L.trimLid, 0.06, gold); for (const sz of [-1, 1]) b.tube((sx * (w - 0.34)) / 2, 0.08, (sz * (d - 0.34)) / 2, 0.1, 0.18, L.trim, { ...gold, r2: 0.13 }); }
  for (let i = 0; i < 2; i++) b.block(-w / 2 + 0.02, y + (i ? 1 : -1) * h * 0.27, z + 0.02, 0.12, 0.26, 0.14, L.trim, L.trimLid, 0.04, gold);
  // Inside: bars and coins catch the light when the door swings away.
  for (let i = 0; i < (kind === 'small' ? 5 : 9); i++) b.block(((i % 3) - 1) * w * 0.22 + (i > 5 ? 0.05 : 0), 0.32 + Math.floor(i / 3) * 0.15, -0.05 + (i % 2) * 0.1, 0.27, 0.13, 0.42, '#e8b04a', '#fbe08c', 0.04, { metal: 0.6, rough: 0.3 });
  if (kind === 'ultra') { b.block(0, y + h / 2 + 0.05, 0, w * 0.55, 0.14, d * 0.6, L.trim, L.trimLid, 0.05, gold); for (const s of [-1, 0, 1]) b.geo(new THREE.OctahedronGeometry(0.13 + (s ? 0 : 0.06)), s * 0.32, y + h / 2 + 0.24 + (s ? 0 : 0.05), 0, '#a87ad0', { top: '#dcc0f2', rough: 0.15, glow: 0.2 }); }
  root.add(mesh(b));
  const dw = w - 0.34, dh = h - 0.34, k = new BoxKit(); k.block(dw / 2, 0, 0, dw, dh, 0.16, L.door, L.lid, 0.06); k.block(dw / 2, 0, 0.06, dw * 0.82, dh * 0.82, 0.12, L.side, L.lid, 0.05); k.block(dw / 2, 0, -0.1, dw * 0.8, dh * 0.8, 0.1, L.trim, L.trimLid, 0.04, gold);
  for (const sx of [0.06, 0.94]) for (const sy of [-1, 0, 1]) k.geo(new THREE.SphereGeometry(0.035, 10, 8), dw * sx, sy * dh * 0.42, 0.085, L.trimLid, gold);
  if (kind !== 'small') k.block(dw * 0.5, dh * 0.36, 0.13, dw * 0.42, 0.1, 0.04, L.trim, L.trimLid, 0.02, gold);
  door.add(mesh(k)); door.position.set(-dw / 2, y, z - 0.04);
  const wk = new BoxKit(), r = kind === 'small' ? 0.15 : kind === 'big' ? 0.24 : 0.32; wk.geo(new THREE.TorusGeometry(r, 0.035, 12, 36), 0, 0, 0.08, L.trim, gold); wk.tube(0, 0, 0.05, r * 0.36, 0.14, L.trim, { rx: H, ...gold }); for (let i = 0; i < (kind === 'ultra' ? 6 : 4); i++) { const a = (i / (kind === 'ultra' ? 6 : 4)) * Math.PI * 2; wk.box(Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62, 0.08, r * 0.95, 0.045, 0.045, L.trimLid, { rz: a, vary: 0, ...{ metal: 0.5, rough: 0.35 } }); wk.geo(new THREE.SphereGeometry(0.045, 10, 8), Math.cos(a) * r * 1.12, Math.sin(a) * r * 1.12, 0.08, L.trimLid, gold); }
  wheel.add(mesh(wk)); wheel.position.set(dw / 2, -0.02, 0.12); door.add(wheel);
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(dw, dh), new THREE.MeshBasicMaterial({ color: kind === 'ultra' ? '#f6d8ff' : '#ffeebc', transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending })); glow.position.set(0, y, z - 0.12); root.add(door, glow);
  return { root, door, wheel, glow };
}
