import * as THREE from 'three';
import type { BrawlerId } from '../sim/brawlers.ts';
import type { MeshData } from './mesher.ts';
import type { Job } from './worker.ts';
import { PROP_CELL, type PropId } from './props.ts';
import SculptWorker from './worker.ts?worker&inline';

/** Meshes are sculpted in workers on first use and cached for the session. */
let pool: Worker[] = [];
let seq = 0, turn = 0;
const waiting = new Map<number, (m: MeshData) => void>();
function run(job: Omit<Job, 'key'>): Promise<MeshData> {
  if (!pool.length) {
    const n = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
    pool = Array.from({ length: n }, () => { const w = new SculptWorker(); w.onmessage = (e) => { waiting.get(e.data.key)?.(e.data.m); waiting.delete(e.data.key); }; return w; });
  }
  const key = ++seq;
  return new Promise((ok) => { waiting.set(key, ok); pool[turn++ % pool.length].postMessage({ key, ...job }); });
}
function toGeometry(m: MeshData, skinned: boolean) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(m.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(m.normal, 3, true));
  g.setAttribute('color', new THREE.BufferAttribute(m.color, 3, true));
  g.setAttribute('mat', new THREE.BufferAttribute(m.mat, 4, true));
  if (skinned) {
    g.setAttribute('skinIndex', new THREE.BufferAttribute(m.skinIndex, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(m.skinWeight, 4, true));
  }
  g.setIndex(new THREE.BufferAttribute(m.index, 1));
  g.computeBoundingSphere();
  return g;
}

const cache = new Map<string, Promise<THREE.BufferGeometry>>();
export const CELL = { battle: 0.034, battleMid: 0.044, battleLite: 0.055, hero: 0.0125, heroLite: 0.02 };
/** Colour-only skins share one mesh; costumes are sculpted separately. */
export function brawlerGeometry(id: BrawlerId, cell: number, skin = 0) {
  const look = skin > 2 ? skin : 0, k = `${id}${look}:${cell}`;
  let p = cache.get(k);
  if (!p) cache.set(k, (p = run({ brawler: id, look, cell }).then((m) => toGeometry(m, true))));
  return p;
}
export function propGeometry(id: PropId) {
  let p = cache.get(id);
  if (!p) cache.set(id, (p = run({ prop: id, cell: PROP_CELL[id] ?? 0.04 }).then((m) => toGeometry(m, false))));
  return p;
}
