import * as THREE from 'three';
import { BRAWLERS, type BrawlerId } from '../sim/brawlers.ts';
import { BONES, PARENT, buildBrawler, type Rig } from '../models/brawlers.ts';
import type { V3 } from '../models/sdf.ts';
import { applySkin } from './skins.ts';
import { toonMaterial } from './material.ts';
import { GAIT, LOSE, WIN } from './moves.ts';

export type Mood = 'fight' | 'idle' | 'win' | 'lose';
export interface Pose { vx: number; vz: number; face: number; mood: Mood; stun?: boolean; dash?: boolean; closed?: boolean; /** Rolled into a ball. */ ball?: boolean; /** 0 to 1 through a leap. */ air?: number }

const rigs = new Map<BrawlerId, Rig>();
const rigOf = (id: BrawlerId): Rig => { let r = rigs.get(id); if (!r) { const { joints, hold, scale, stride, sway } = buildBrawler(id); rigs.set(id, (r = { joints, hold, scale, stride, sway })); } return r; };
const damp = (a: number, b: number, k: number, dt: number) => a + (b - a) * (1 - Math.exp(-k * dt));
const vec = (v: V3, side = 1) => new THREE.Vector3(v[0] * side, v[1], v[2]);
const ease = (t: number) => t * t * (3 - 2 * t);

const GUN: Record<BrawlerId, number> = { marta: 1.55, barney: 1.25, fitil: 1.2, harry: 1.15, doc: 1.25, tuz: 1.3, sova: 1.12, bolt: 1.2, hvat: 1.4, dillo: 1.15, tonk: 1.25, iskra: 1.45 };

/** A skinned brawler animated from code: walk cycle, recoil, throws and hands glued to the gun by IK. */
export class Character {
  readonly root = new THREE.Group();
  readonly mat = toonMaterial();
  readonly rig: Rig;
  readonly id: BrawlerId;
  private bones: Record<string, THREE.Bone> = {};
  private bind: Record<string, THREE.Vector3> = {};
  readonly mesh: THREE.SkinnedMesh;
  /** Writes only depth, so a see-through fighter does not show its own insides. */
  private readonly veil: THREE.SkinnedMesh;
  private cel = 9; private moodT = 0; private moodWas: Mood = 'idle';
  private phase = Math.random() * 6;
  private t = Math.random() * 10;
  private run = 0; private wasRun = false;
  private lean = 0; private leanSide = 0; private tumble = 0; private balled = 0; private wasAir = 0;
  /** Vertical spring: starts, stops, steps and landings all squash the body a little. */
  private bob = 0; private bobV = 0; private pushX = 0; private pushZ = 0; private foot = 0;
  /** Called on every footfall. */
  onStep?: (side: number, hard: number) => void;
  private yaw = 0;
  private fireT = 9; private superT = 9; private jumpT = 9;
  private swing = { x: 0, z: 0, vx: 0, vz: 0 };
  private last = new THREE.Vector2();
  private readonly tmp = [0, 1, 2, 3, 4, 5].map(() => new THREE.Vector3());
  private readonly q = [0, 1, 2].map(() => new THREE.Quaternion());

  constructor(id: BrawlerId, geo: THREE.BufferGeometry, skin = 0) {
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
    this.veil = new THREE.SkinnedMesh(geo, new THREE.MeshBasicMaterial({ colorWrite: false, transparent: true })); this.veil.bind(this.mesh.skeleton, this.mesh.bindMatrix); this.veil.frustumCulled = false; this.veil.visible = false;
    this.mesh.add(this.veil); this.wear(skin);
    this.root.add(this.mesh);
    this.root.scale.setScalar(this.rig.scale);
  }
  swap(geo: THREE.BufferGeometry) { this.mesh.geometry = this.veil.geometry = geo; }
  wear(skin: number) { applySkin(this.mat.u, this.id, skin); }
  /** Battle fighters can turn see-through; `a` is their opacity. */
  fade(a: number) { this.mat.transparent = true; this.mesh.renderOrder = 1; this.veil.renderOrder = 0; this.mat.u.uFade.value = a; this.veil.visible = a < 0.99; }
  /** Plays the victory dance once, then returns to standing. */
  celebrate() { this.cel = 0; }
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
    this.cel += dt; if (p.mood !== this.moodWas) { this.moodWas = p.mood; this.moodT = 0; } this.moodT += dt;
    const won = p.mood === 'win' ? 1 : this.cel < 2.8 ? ease(Math.min(1, (2.8 - this.cel) * 3)) : 0, wt = p.mood === 'win' ? this.moodT : this.cel, lost = p.mood === 'lose' ? ease(Math.min(1, this.moodT * 2.2)) : 0;
    this.run = damp(this.run, Math.min(1, speed / 2.6), 12, dt);
    const g = GAIT[this.id];
    let d = p.face - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d));
    const turn = d * (1 - Math.exp(-15 * dt)); this.yaw += turn;
    this.root.rotation.y = this.yaw;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw), n = speed || 1;
    // Movement in body space: legs follow the road, the chest follows the gun.
    const lx = (p.vx * c - p.vz * s) / n, lz = (p.vx * s + p.vz * c) / n;
    this.phase += dt * speed * 3.7 * g.step * (p.dash ? 1.5 : 1);
    const r = this.run, t = this.t; let ph = this.phase;
    // Clockwork legs hurry between poses and wait in them.
    if (g.ticks) { const q = ph / (Math.PI / 2), f = q - Math.floor(q); ph = (Math.floor(q) + ease(Math.min(1, f * 1.7))) * (Math.PI / 2); }
    // Weight: push off, brake, bank into turns.
    const acx = (p.vx - this.last.x) / Math.max(dt, 0.004), acz = (p.vz - this.last.y) / Math.max(dt, 0.004), ax0 = Math.max(-1, Math.min(1, (acx * c - acz * s) * 0.035)), az0 = Math.max(-1, Math.min(1, (acx * s + acz * c) * 0.035));
    this.pushX = damp(this.pushX, ax0, 9, dt); this.pushZ = damp(this.pushZ, az0, 9, dt);
    const swift = Math.min(1.25, speed / 3), still = this.wasRun && speed < 0.4, go = !this.wasRun && speed > 1; if (still || go) { this.bobV -= still ? 2.2 : 1.4; this.wasRun = go; }
    this.lean = damp(this.lean, lz * r * g.lean * swift + (p.dash ? 0.55 : 0) + this.pushZ * 0.3, 10, dt);
    this.leanSide = damp(this.leanSide, -lx * r * (0.1 + g.lean * 0.4) - this.pushX * 0.25 + (dt > 0 ? Math.max(-0.22, Math.min(0.22, (turn / dt) * 0.03)) * r : 0), 10, dt);
    this.balled = damp(this.balled, p.ball ? 1 : 0, 16, dt); this.tumble = p.ball ? this.tumble + dt * speed * 1.9 : this.balled < 0.02 ? 0 : this.tumble;

    // Legs.
    const skipT = Math.abs(Math.cos(ph * 0.5)), rise = Math.abs(Math.cos(ph)) * (1 - g.skip) + skipT * g.skip, A = g.amp * r * Math.min(1, 0.45 + swift * 0.55), sway = Math.sin(t * g.tempo * 1.6) * (1 - r);
    const half = Math.floor(ph / Math.PI); if (half !== this.foot) { this.foot = half; if (r > 0.6 && !p.ball && !g.hover) { this.bobV -= g.bounce * 5; this.onStep?.(half & 1 ? -1 : 1, g.bounce); } }
    for (const [L, o, k] of [['L', 0, 1], ['R', Math.PI, -1]] as const) {
      const w = Math.sin(ph + o), knee = Math.max(0, Math.cos(ph + o)) * g.knee * r + (g.hover ? 0.55 * r : 0);
      const th = b['thigh' + L];
      if (speed > 0.05 || r > 0.02) th.quaternion.setFromAxisAngle(this.tmp[0].set(-lz, 0, lx).normalize(), w * A - (g.crouch ? 0.35 * r : 0) - (g.hover ? 0.4 * r : 0)); else th.quaternion.identity();
      if (g.wide) th.rotateZ(k * g.wide);
      const bent = Math.max(0, sway * k) * g.idle * 5;
      if (bent) th.rotateX(-bent * 0.5);
      b['shin' + L].rotation.x = knee + 0.03 + g.crouch * 6 * r + bent;
      b['foot' + L].rotation.x = -w * A * 0.35 * lz + Math.max(0, -w) * 0.3 * r - knee * 0.3 + (g.hover ? 0.6 * r : 0) - bent * 0.5;
    }
    this.bobV += (-this.bob * 320 - this.bobV * 17) * dt; this.bob = Math.max(-0.2, Math.min(0.16, this.bob + this.bobV * dt));
    const bob = rise * g.bounce * r - g.crouch * r, breath = Math.sin(t * 2.1) * (1 - r);
    const jump = this.jumpT < 0.7 ? Math.sin((this.jumpT / 0.7) * Math.PI) : 0, air = p.air ?? 0;
    if (this.wasAir > 0.5 && !air) this.bobV -= 5; this.wasAir = air;
    const D = won ? WIN[this.id].pose(wt) : lost ? LOSE[this.id].pose(this.moodT) : null, on = won || lost;
    const hov = g.hover ? (0.05 + g.hover * r + Math.sin(t * 2.3) * 0.025) * (1 - lost) : 0, sideways = Math.sin(ph) * g.shift * r + sway * g.idle;
    b.hips.position.set(this.bind.hips.x + sideways, this.bind.hips.y + bob + breath * 0.006 - (p.closed ? 0.12 : 0) + this.bob * 0.35, this.bind.hips.z);
    b.hips.rotation.set(this.lean * 0.6, Math.sin(ph) * g.twist * 0.6 * r * lz, this.leanSide * 0.6 + Math.sin(ph) * g.roll * 0.6 * r - sway * g.idle * 0.9);
    const ball = this.balled, spinX = (D ? D.flip * on : 0) + (air ? -Math.PI * 2 * ease(air) : 0) + this.tumble * ball, mid = 0.68, my = jump * 0.45 + hov + (D ? D.y * on : 0) + Math.sin(air * Math.PI) * 1.7 - 0.1 * ball;
    this.mesh.rotation.set(spinX, D ? D.spin * on : 0, D ? D.tip * on : 0, 'YXZ');
    this.mesh.position.set(D ? D.x * on : 0, my + mid * (1 - Math.cos(spinX)), -mid * Math.sin(spinX));
    const sq = 1 + (D ? D.squash * on : 0) + this.bob * 0.75; this.mesh.scale.set(1 / Math.sqrt(sq), sq, 1 / Math.sqrt(sq));
    const nod = Math.abs(Math.sin(ph)) * g.nod * r;
    b.chest.rotation.set(this.lean * 0.4 + breath * 0.02 + nod * 0.5, -Math.sin(ph) * g.twist * r + (hold.left ? -0.12 : 0), this.leanSide * 0.4 + Math.sin(ph) * g.roll * 0.4 * r + sway * g.idle * 0.7);
    b.head.rotation.set(-this.lean * 0.75 + breath * 0.025 - nod, Math.sin(ph) * g.twist * 0.5 * r + Math.sin(t * 0.7) * 0.14 * (1 - r) + (hold.left ? 0.12 : 0), -this.leanSide * 0.6 - Math.sin(ph) * g.roll * 0.7 * r + Math.sin(t * 0.9) * 0.03 + sway * g.idle * 0.5);
    if (D) {
      b.hips.rotation.x += D.hip[0] * on; b.hips.rotation.y += D.hip[1] * on; b.hips.rotation.z += D.hip[2] * on;
      b.chest.rotation.x += D.chest[0] * on; b.chest.rotation.y += D.chest[1] * on; b.chest.rotation.z += D.chest[2] * on; b.head.rotation.x += D.head[0] * on; b.head.rotation.y += D.head[1] * on; b.head.rotation.z += D.head[2] * on;
      const [a1, k1, a2, k2, w0] = D.legs; for (const [L, a, k, sd] of [['L', a1, k1, 1], ['R', a2, k2, -1]] as const) { b['thigh' + L].rotation.set(a * on, 0, w0 * sd * on); b['shin' + L].rotation.x = k * on; b['foot' + L].rotation.x = -(a + k) * 0.8 * on * (Math.abs(a) > 1.2 && k < 0.5 ? 0.2 : 1); }
    }
    if (ball > 0.02 || air) { const k = Math.max(ball, Math.sin(air * Math.PI)); b.chest.rotation.x += 0.75 * k; b.head.rotation.x += 0.7 * k; for (const L of ['L', 'R']) { b['thigh' + L].rotation.set(-1.7 * k, 0, 0); b['shin' + L].rotation.x = 2.1 * k; } }
    if (p.stun) { b.head.rotation.z += Math.sin(t * 13) * 0.25; b.chest.rotation.x += 0.25; }
    const pop = 1 + Math.max(0, 0.22 - this.superT) * 0.9;
    b.chest.scale.setScalar(pop);

    // Weapon.
    const ft = this.fireT, W = this.tmp[1].set(hold.pos[0], hold.pos[1], hold.pos[2]);
    let pitch = hold.pitch, yaw = hold.yaw, show = 1;
    if (hold.throws) {
      if (ft < 0.5) {
        const k = ease(Math.min(1, ft / 0.13)), back = ease(Math.max(0, (ft - 0.18) / 0.32));
        W.x += (0.12 * k) * (1 - back); W.y += (0.45 * (1 - k) + 0.1 * k) * (1 - back); W.z += (-0.45 * (1 - k) + 0.32 * k) * (1 - back);
        b.chest.rotation.y += (-0.5 * (1 - k) + 0.45 * k) * (1 - back);
        show = this.id === 'tuz' ? 1 : ft < 0.3 ? 0.001 : (ft - 0.3) / 0.2;
      }
      W.y += Math.sin(t * 2.1) * 0.01 + Math.sin(ph * 2) * 0.02 * r; W.z += Math.sin(ph) * 0.07 * r;
    } else {
      const kick = Math.exp(-ft * 13) * (this.id === 'barney' || this.id === 'hvat' ? 1.7 : this.id === 'sova' ? 1.6 : 1);
      W.z -= kick * 0.13; W.y += kick * 0.035; pitch -= kick * 0.28; b.chest.rotation.x -= kick * 0.1;
      if (p.mood === 'idle') { pitch += 0.06; yaw += hold.left ? 0.22 : 0.1; W.y += breath * 0.01; }
      else if (ft > 1.2) { const e = Math.min(1, (ft - 1.2) * 4); pitch += 0.05 * e; yaw += 0.12 * e; W.y -= 0.03 * e; }
      W.y += Math.sin(ph * 2) * 0.015 * r;
    }
    const reachR = this.bind.armR.distanceTo(this.bind.foreR) + this.bind.foreR.distanceTo(this.bind.handR);
    if (D) { const a = this.bind.armR; W.lerp(this.tmp[2].set(a.x - D.right[0] * reachR, a.y + D.right[1] * reachR, a.z + D.right[2] * reachR), on); pitch += (D.gun - pitch) * on; yaw *= 1 - on; }
    const wq = this.q[0].setFromEuler(new THREE.Euler(pitch, yaw, 0, 'YXZ'));
    b.weapon.position.copy(W).sub(this.bind.chest);
    b.weapon.quaternion.copy(wq);
    b.weapon.scale.setScalar(show * GUN[this.id]);
    const gs = GUN[this.id];

    // Hands follow the grips.
    this.reach('R', this.tmp[2].set(...hold.right).multiplyScalar(gs).applyQuaternion(wq).add(b.weapon.position));
    if (hold.left && !D) this.reach('L', this.tmp[2].set(...hold.left).multiplyScalar(gs).applyQuaternion(wq).add(b.weapon.position));
    else {
      const h = this.bind.handL, c0 = this.bind.chest;
      this.tmp[2].set(h.x * 0.92 + g.armOut * (0.35 + r * 0.65), h.y + 0.03 + Math.abs(Math.sin(ph)) * 0.06 * r + breath * 0.008 + g.armBack * 0.55 * r, h.z + 0.05 - Math.sin(ph) * g.arm * r - g.armBack * 1.6 * r).sub(c0);
      if (D) { const a = this.bind.armL; this.tmp[2].lerp(this.tmp[0].set(a.x + D.left[0] * reachR, a.y + D.left[1] * reachR, a.z + D.left[2] * reachR).sub(c0), on); }
      this.reach('L', this.tmp[2]);
    }

    // Loose things (braid, coat tails, fuse) trail behind on a spring.
    const w2 = this.swing, ax = (p.vx - this.last.x), az = (p.vz - this.last.y);
    this.last.set(p.vx, p.vz);
    w2.vx += (-w2.x * 90 - w2.vx * 9) * dt + (ax * s + az * c) * 0.9; w2.vz += (-w2.z * 90 - w2.vz * 9) * dt + (ax * c - az * s) * 0.9;
    w2.vx = Math.max(-14, Math.min(14, w2.vx)); w2.vz = Math.max(-14, Math.min(14, w2.vz));
    w2.x += w2.vx * dt; w2.z += w2.vz * dt;
    const flap = lz * r * 0.45 + Math.sin(ph * 2) * 0.08 * r + Math.sin(t * 1.7) * 0.03, up = ['fitil', 'bolt', 'sova', 'iskra', 'hvat', 'dillo', 'tonk'].includes(this.id) ? -0.35 : 1;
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
  dispose() { this.mat.dispose(); (this.veil.material as THREE.Material).dispose(); this.mesh.skeleton.dispose(); }
}
export const brawlerColor = (id: BrawlerId) => BRAWLERS[id].color;
