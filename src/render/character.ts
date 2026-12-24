import * as THREE from 'three';
import { BRAWLERS, type BrawlerId } from '../sim/brawlers.ts';
import { BONES, PARENT, buildBrawler, type Rig } from '../models/brawlers.ts';
import type { V3 } from '../models/sdf.ts';
import { toonMaterial } from './material.ts';

export type Mood = 'fight' | 'idle' | 'win' | 'lose';
export interface Pose { vx: number; vz: number; face: number; mood: Mood; stun?: boolean; dash?: boolean; closed?: boolean }

const rigs = new Map<BrawlerId, Rig>();
const rigOf = (id: BrawlerId): Rig => { let r = rigs.get(id); if (!r) { const { joints, hold, scale, stride, sway } = buildBrawler(id); rigs.set(id, (r = { joints, hold, scale, stride, sway })); } return r; };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const vec = (v: V3, side = 1) => new THREE.Vector3(v[0] * side, v[1], v[2]);
const ease = (t: number) => t * t * (3 - 2 * t);

/** A skinned brawler animated from code: walk cycle, recoil, throws and hands glued to the gun by IK. */
export class Character {
  readonly root = new THREE.Group();
  readonly mat = toonMaterial();
  readonly rig: Rig;
  readonly id: BrawlerId;
  private bones: Record<string, THREE.Bone> = {};
  private bind: Record<string, THREE.Vector3> = {};
  readonly mesh: THREE.SkinnedMesh;
  private phase = Math.random() * 6;
  private t = Math.random() * 10;
  private run = 0;
  private lean = 0; private leanSide = 0;
  private yaw = 0;
  private fireT = 9; private superT = 9; private jumpT = 9;
  private swing = { x: 0, z: 0, vx: 0, vz: 0 };
  private last = new THREE.Vector2();
  private readonly tmp = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
  private readonly q = [0, 1, 2].map(() => new THREE.Quaternion());

  constructor(id: BrawlerId, geo: THREE.BufferGeometry) {
    this.id = id;
    this.rig = rigOf(id);
    const j = this.rig.joints;
    const place: Record<string, THREE.Vector3> = { hips: vec(j.hips), chest: vec(j.chest), head: vec(j.head), coat: vec(j.coat), tail: vec(j.tail), weapon: vec(j.weapon) };
    for (const [L, s] of [['L', 1], ['R', -1]] as const) {
      place['arm' + L] = vec(j.arm, s); place['fore' + L] = vec(j.fore, s); place['hand' + L] = vec(j.hand, s);
      place['thigh' + L] = vec(j.thigh, s); place['shin' + L] = vec(j.shin, s); place['foot' + L] = vec(j.foot, s);
    }
    this.bind = place;
    const list = BONES.map((n) => { const b = new THREE.Bone(); b.name = n; this.bones[n] = b; return b; });
    for (const n of BONES) {
      const p = PARENT[n];
      if (p) { this.bones[p].add(this.bones[n]); this.bones[n].position.copy(place[n]).sub(place[p]); } else this.bones[n].position.copy(place[n]);
    }
    this.mesh = new THREE.SkinnedMesh(geo, this.mat);
    this.mesh.add(this.bones.hips);
    this.mesh.updateMatrixWorld(true);
    this.mesh.bind(new THREE.Skeleton(list));
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.root.add(this.mesh);
    this.root.scale.setScalar(this.rig.scale);
  }
  swap(geo: THREE.BufferGeometry) { this.mesh.geometry = geo; }
  fire() { this.fireT = 0; }
  special() { this.superT = 0; }
  jump() { this.jumpT = 0; }
  snap(yaw: number) { this.yaw = yaw; this.root.rotation.y = yaw; }
  muzzle(out: THREE.Vector3) { const m = this.rig.hold.muzzle; return this.bones.weapon.localToWorld(out.set(m[0], m[1], m[2])); }
  anchor(bone: string, out: THREE.Vector3) { return this.bones[bone].getWorldPosition(out); }

  update(dt: number, p: Pose) {
    const { rig, bones: b } = this, { hold } = rig;
    this.t += dt; this.fireT += dt; this.superT += dt; this.jumpT += dt;
    const speed = Math.hypot(p.vx, p.vz);
    this.run = damp(this.run, Math.min(1, speed / 2.6), 12, dt);
    let d = p.face - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    this.yaw += d * (1 - Math.exp(-18 * dt));
    this.root.rotation.y = this.yaw;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), n = speed || 1;
    // Movement in body space: legs follow the road, the chest follows the gun.
    const lx = (p.vx * c - p.vz * s) / n, lz = (p.vx * s + p.vz * c) / n;
    this.phase += dt * (speed * 3.7 / rig.stride);
    const r = this.run, ph = this.phase, t = this.t;
    this.lean = damp(this.lean, lz * r * 0.2 + (p.dash ? 0.65 : 0), 10, dt);
    this.leanSide = damp(this.leanSide, -lx * r * 0.16, 10, dt);

    // Legs.
    const A = 0.95 * rig.stride * r + (rig.stride < 0.8 ? 0.25 * r : 0);
    for (const [L, o] of [['L', 0], ['R', Math.PI]] as const) {
      const w = Math.sin(ph + o), knee = Math.max(0, Math.cos(ph + o)) * 1.25 * r;
      const th = b['thigh' + L];
      th.quaternion.setFromAxisAngle(this.tmp[0].set(-lz, 0, lx).normalize(), speed > 0.05 || r > 0.02 ? w * A : 0);
      if (!speed && r < 0.02) th.quaternion.identity();
      b['shin' + L].rotation.x = knee + 0.03;
      b['foot' + L].rotation.x = -w * A * 0.35 * lz + Math.max(0, -w) * 0.3 * r - knee * 0.3;
    }
    const bob = Math.abs(Math.cos(ph)) * 0.07 * r, breath = Math.sin(t * 2.1) * (1 - r);
    const jump = this.jumpT < 0.7 ? Math.sin((this.jumpT / 0.7) * Math.PI) : 0;
    const cheer = p.mood === 'win' ? Math.abs(Math.sin(t * 5)) : 0;
    b.hips.position.y = this.bind.hips.y + bob + breath * 0.006 - (p.closed ? 0.12 : 0);
    b.hips.rotation.set(this.lean * 0.6, Math.sin(ph) * 0.12 * r, this.leanSide * 0.6 + Math.sin(ph) * 0.035 * r * rig.sway);
    this.mesh.position.y = jump * 0.45 + cheer * 0.22;
    const sad = p.mood === 'lose' ? 1 : 0;
    b.chest.rotation.set(this.lean * 0.4 + breath * 0.02 + sad * 0.3, -Math.sin(ph) * 0.16 * r + (hold.left ? -0.12 : 0), this.leanSide * 0.4 + Math.sin(ph) * 0.03 * r * rig.sway);
    b.head.rotation.set(-this.lean * 0.7 + breath * 0.025 + sad * 0.35, Math.sin(t * 0.7) * 0.12 * (1 - r) + (hold.left ? 0.12 : 0), -this.leanSide * 0.6 + Math.sin(t * 0.9) * 0.03);
    if (p.stun) { b.head.rotation.z += Math.sin(t * 13) * 0.25; b.chest.rotation.x += 0.25; }
    const pop = 1 + Math.max(0, 0.22 - this.superT) * 0.9;
    b.chest.scale.setScalar(pop);

    // Weapon.
    const ft = this.fireT, W = this.tmp[1].set(hold.pos[0], hold.pos[1], hold.pos[2]);
    let pitch = hold.pitch, yaw = hold.yaw, show = 1;
    if (p.mood === 'win') { W.set(hold.left ? 0 : hold.pos[0], this.bind.armL.y + 0.5, 0.15); pitch = -1.2; }
    else if (hold.throws) {
      if (ft < 0.5) {
        const k = ease(Math.min(1, ft / 0.13)), back = ease(Math.max(0, (ft - 0.18) / 0.32));
        W.x += (0.12 * k) * (1 - back); W.y += (0.45 * (1 - k) + 0.1 * k) * (1 - back); W.z += (-0.45 * (1 - k) + 0.32 * k) * (1 - back);
        b.chest.rotation.y += (-0.5 * (1 - k) + 0.45 * k) * (1 - back);
        show = this.id === 'tuz' ? 1 : ft < 0.3 ? 0.001 : (ft - 0.3) / 0.2;
      }
      W.y += Math.sin(t * 2.1) * 0.01 + Math.sin(ph * 2) * 0.02 * r; W.z += Math.sin(ph) * 0.07 * r;
    } else {
      const kick = Math.exp(-ft * 13) * (this.id === 'barney' ? 1.7 : this.id === 'sova' ? 1.6 : 1);
      W.z -= kick * 0.13; W.y += kick * 0.035; pitch -= kick * 0.28; b.chest.rotation.x -= kick * 0.1;
      if (p.mood === 'idle') { pitch += 0.3; yaw += 0.5; W.y -= 0.09; }
      else if (ft > 1.2) { const e = Math.min(1, (ft - 1.2) * 4); pitch += 0.22 * e; yaw += 0.35 * e; W.y -= 0.05 * e; }
      W.y += Math.sin(ph * 2) * 0.015 * r;
    }
    if (sad) W.y -= 0.12;
    const wq = this.q[0].setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    b.weapon.position.copy(W).sub(this.bind.chest);
    b.weapon.quaternion.copy(wq);
    b.weapon.scale.setScalar(show * (this.id === 'marta' ? 1.3 : 1.1));
    const gs = this.id === 'marta' ? 1.3 : 1.1;

    // Hands follow the grips.
    this.reach('R', this.tmp[2].set(...hold.right).multiplyScalar(gs).applyQuaternion(wq).add(b.weapon.position));
    if (hold.left && p.mood !== 'win') this.reach('L', this.tmp[2].set(...hold.left).multiplyScalar(gs).applyQuaternion(wq).add(b.weapon.position));
    else {
      const h = this.bind.handL, c0 = this.bind.chest;
      if (p.mood === 'win') this.tmp[2].set(h.x * 0.8, this.bind.armL.y + 0.42 + cheer * 0.06, 0.1).sub(c0);
      else this.tmp[2].set(h.x * 0.92, h.y + 0.03 + Math.abs(Math.sin(ph)) * 0.06 * r + breath * 0.008, h.z + 0.05 - Math.sin(ph) * 0.24 * r).sub(c0);
      this.reach('L', this.tmp[2]);
    }

    // Loose things (braid, coat tails, fuse) trail behind on a spring.
    const w2 = this.swing, ax = (p.vx - this.last.x), az = (p.vz - this.last.y);
    this.last.set(p.vx, p.vz);
    w2.vx += (-w2.x * 90 - w2.vx * 9) * dt + (ax * s + az * c) * 0.9; w2.vz += (-w2.z * 90 - w2.vz * 9) * dt + (ax * c - az * s) * 0.9;
    w2.vx = Math.max(-14, Math.min(14, w2.vx)); w2.vz = Math.max(-14, Math.min(14, w2.vz));
    w2.x += w2.vx * dt; w2.z += w2.vz * dt;
    const flap = lz * r * 0.45 + Math.sin(ph * 2) * 0.08 * r + Math.sin(t * 1.7) * 0.03, up = this.id === 'fitil' || this.id === 'bolt' || this.id === 'sova' ? -0.35 : 1;
    b.tail.rotation.set(Math.max(-0.25, w2.x * 0.3 + flap) * up, 0, w2.z * 0.35 + Math.sin(ph) * 0.12 * r);
    b.coat.rotation.set(Math.max(-0.12, w2.x * 0.3 + flap * 0.9), 0, w2.z * 0.2);
    this.mat.u.uFlash.value = Math.max(0, this.mat.u.uFlash.value - dt * 7);
  }

  /** Two-bone IK in chest space. */
  private reach(L: 'L' | 'R', target: THREE.Vector3) {
    const B = this.bind, arm = this.bones['arm' + L], fore = this.bones['fore' + L];
    const S = this.tmp[3].copy(arm.position), side = L === 'L' ? 1 : -1;
    const up = B['arm' + L], el = B['fore' + L], ha = B['hand' + L];
    const l1 = up.distanceTo(el), l2 = el.distanceTo(ha);
    const v = this.tmp[4].copy(target).sub(S);
    const len = Math.min(v.length(), (l1 + l2) * 0.995);
    v.normalize();
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + len * len - l2 * l2) / (2 * l1 * len))));
    const pole = this.tmp[5].set(side * 0.85, -0.7, -0.25);
    pole.addScaledVector(v, -pole.dot(v)).normalize();
    const d1 = this.tmp[0].copy(v).multiplyScalar(Math.cos(a)).addScaledVector(pole, Math.sin(a));
    const elbow = pole.copy(S).addScaledVector(d1, l1);
    const d2 = v.multiplyScalar(len).add(S).sub(elbow).normalize();
    const b1 = el.clone().sub(up).normalize(), b2 = ha.clone().sub(el).normalize();
    arm.quaternion.copy(this.q[1].setFromUnitVectors(b1, d1));
    fore.quaternion.copy(this.q[1]).invert().multiply(this.q[2].setFromUnitVectors(b2, d2));
  }
  dispose() { this.mat.dispose(); this.mesh.skeleton.dispose(); }
}
export const brawlerColor = (id: BrawlerId) => BRAWLERS[id].color;
