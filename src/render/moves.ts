import type { BrawlerId } from '../sim/brawlers.ts';
import type { V3 } from '../models/sdf.ts';

/**
 * How every fighter carries themselves. Gaits are a handful of numbers each; victories and
 * defeats are key poses joined by one smooth curve, so nothing ever snaps.
 */
export interface Gait {
  /** Steps per metre, thigh swing, knee lift. */
  step: number; amp: number; knee: number;
  /** Rise of the body, and whether it is a skip (1) or an ordinary pair of steps (0). */
  bounce: number; skip: number;
  crouch: number; lean: number; roll: number; twist: number; shift: number;
  /** Free arm: swing, how far out and how far back it is held. */
  arm: number; armOut: number; armBack: number;
  /** Gap between the feet, height off the ground, head nod, stiffness of the clockwork. */
  wide: number; hover: number; nod: number; ticks: number;
  /** Standing: weight shift from foot to foot and its tempo. */
  idle: number; tempo: number;
}
const G = (o: Partial<Gait>): Gait => ({ step: 1, amp: 0.9, knee: 1.2, bounce: 0.07, skip: 0, crouch: 0, lean: 0.2, roll: 0.05, twist: 0.18, shift: 0, arm: 0.24, armOut: 0, armBack: 0, wide: 0, hover: 0, nod: 0, ticks: 0, idle: 0.03, tempo: 1, ...o });
export const GAIT: Record<BrawlerId, Gait> = {
  // A sheriff's stride: hips first, never in a hurry.
  marta: G({ amp: 1.0, roll: 0.1, twist: 0.26, lean: 0.17, idle: 0.055, tempo: 0.9 }),
  // Half a ton with momentum.
  barney: G({ step: 0.82, amp: 0.8, knee: 0.8, bounce: 0.12, lean: 0.36, roll: 0.15, twist: 0.12, wide: 0.1, nod: 0.12, idle: 0.03, tempo: 0.6 }),
  // Waddles like a kettle on short legs.
  fitil: G({ step: 1.45, amp: 0.62, knee: 0.6, bounce: 0.045, lean: 0.06, roll: 0.3, twist: 0.3, shift: 0.05, arm: 0.12, armOut: 0.16, idle: 0.07, tempo: 1.7 }),
  // A cupboard being walked across the room.
  harry: G({ step: 0.95, amp: 0.55, knee: 0.7, bounce: 0.09, lean: 0.05, roll: 0.24, twist: 0.42, shift: 0.09, arm: 0.12, armOut: 0.05, wide: 0.06, idle: 0.045, tempo: 0.5 }),
  // Skips so the contents stay stirred.
  doc: G({ step: 0.9, amp: 0.9, knee: 1.3, bounce: 0.2, skip: 1, lean: 0.1, roll: 0.17, twist: 0.2, arm: 0.34, armOut: 0.1, idle: 0.08, tempo: 1.3 }),
  // Low and fast, one arm trailing.
  tuz: G({ step: 0.95, amp: 1.3, knee: 1.5, bounce: 0.02, crouch: 0.09, lean: 0.5, roll: 0.03, twist: 0.1, arm: 0.04, armOut: 0.12, armBack: 0.3, idle: 0.05, tempo: 0.8 }),
  // Barely touches the ground.
  sova: G({ step: 0.6, amp: 0.18, knee: 0.3, bounce: 0.05, lean: 0.42, roll: 0.09, twist: 0.05, hover: 0.17, idle: 0.04, tempo: 0.7 }),
  // Clockwork: every step clicks into place.
  bolt: G({ step: 1.05, amp: 0.72, knee: 1.55, bounce: 0.06, lean: 0.08, roll: 0.12, twist: 0.06, ticks: 1, nod: 0.05, idle: 0.02, tempo: 1 }),
  // Long loping leaps.
  hvat: G({ step: 0.72, amp: 1.35, knee: 1.6, bounce: 0.19, skip: 0.5, lean: 0.4, crouch: 0.03, roll: 0.06, twist: 0.26, arm: 0.36, nod: 0.1, idle: 0.07, tempo: 2.1 }),
  // Quick little shuffle under a big shell.
  dillo: G({ step: 1.5, amp: 0.7, knee: 0.75, bounce: 0.035, crouch: 0.05, lean: 0.3, roll: 0.17, twist: 0.22, wide: 0.12, arm: 0.2, armOut: 0.08, idle: 0.04, tempo: 1.1 }),
  // Prances in time with himself.
  tonk: G({ step: 1.0, amp: 0.6, knee: 1.8, bounce: 0.14, lean: -0.04, roll: 0.2, twist: 0.14, shift: 0.06, arm: 0.16, armOut: 0.12, idle: 0.09, tempo: 1.9 }),
  // Springy, arms out for balance, always about to jump.
  iskra: G({ step: 0.95, amp: 1.05, knee: 1.1, bounce: 0.15, skip: 0.35, lean: 0.22, roll: 0.05, twist: 0.3, arm: 0.36, armOut: 0.2, idle: 0.06, tempo: 1.5 }),
};

/** One frame of an emotion. Hands are offsets from the shoulder in arm lengths: out, up, forward. */
export interface Emote {
  x: number; y: number; spin: number; flip: number; tip: number; squash: number; gun: number;
  hip: V3; chest: V3; head: V3; right: V3; left: V3;
  /** Thigh and knee of the left leg, of the right leg, and how far they part. */
  legs: [number, number, number, number, number];
}
type Key = [number, Partial<Emote>];
const REST: Emote = { x: 0, y: 0, spin: 0, flip: 0, tip: 0, squash: 0, gun: 0.9, hip: [0, 0, 0], chest: [0, 0, 0], head: [0, 0, 0], right: [0.25, -0.86, 0.2], left: [0.25, -0.86, 0.1], legs: [0, 0, 0, 0, 0] };
const ORDER = Object.keys(REST) as (keyof Emote)[], flat = (o: Partial<Emote>) => ORDER.flatMap((k) => o[k] ?? REST[k]) as number[];
class Act {
  private readonly at: number[]; private readonly v: number[][]; private readonly from: number;
  readonly out: Emote = structuredClone(REST);
  private readonly wiggle?: (e: Emote, t: number) => void;
  /** Plays through once, then loops from the key at time `from`. */
  constructor(keys: Key[], from = 0, wiggle?: (e: Emote, t: number) => void) { this.at = keys.map((k) => k[0]); this.v = keys.map((k) => flat(k[1])); this.from = from; this.wiggle = wiggle; }
  pose(t: number): Emote {
    const { at, v } = this, n = at.length - 1, end = at[n], t0 = t, i0 = Math.max(0, at.indexOf(this.from)), loops = t > end; if (loops) t = this.from + ((t - this.from) % Math.max(0.01, end - this.from));
    let i = 0; while (i < n - 1 && t >= at[i + 1]) i++;
    const h = at[i + 1] - at[i] || 1, u = Math.max(0, Math.min(1, (t - at[i]) / h)), u2 = u * u, u3 = u2 * u, a = v[i], b = v[i + 1];
    const seam = (k: number) => v[n][k] - v[i0][k];
    const flatOut: number[] = a.map((p1, k) => {
      const p2 = b[k];
      // Speed through a key comes from its neighbours; the ends meet across the loop.
      const p0 = i > i0 || (i > 0 && !loops) ? v[i - 1][k] : loops && n - 1 >= i0 ? v[n - 1][k] - seam(k) : p1, t1 = i > i0 || (i > 0 && !loops) ? at[i - 1] : loops ? at[i] - (end - at[n - 1]) : at[i] - h;
      const p3 = i + 2 <= n ? v[i + 2][k] : v[Math.min(n, i0 + 1)][k] + seam(k), t3 = i + 2 <= n ? at[i + 2] : end + (at[Math.min(n, i0 + 1)] - at[i0]);
      let m1 = ((p2 - p0) / (at[i + 1] - t1)) * h, m2 = ((p3 - p1) / (t3 - at[i])) * h; const d = p2 - p1;
      // No overshoot past a held pose.
      if ((p1 - p0) * d <= 0) m1 = 0; if ((p3 - p2) * d <= 0) m2 = 0;
      return (2 * u3 - 3 * u2 + 1) * p1 + (u3 - 2 * u2 + u) * m1 + (-2 * u3 + 3 * u2) * p2 + (u3 - u2) * m2;
    });
    let q = 0; const e = this.out; for (const k of ORDER) { const r = e[k]; if (typeof r === 'number') (e[k] as number) = flatOut[q++]; else for (let j = 0; j < r.length; j++) r[j] = flatOut[q++]; }
    this.wiggle?.(e, t0); return e;
  }
}
const TAU = Math.PI * 2, sin = Math.sin, up: V3 = [0.3, 0.9, 0.15], hipHand: V3 = [0.62, -0.4, 0.08];

export const WIN: Record<BrawlerId, Act> = {
  // Leaps with a full turn, lands gun high, then blows the smoke off the barrel.
  marta: new Act([
    [0, { squash: -0.12, legs: [-0.5, 0.9, -0.5, 0.9, 0.05], right: [0.4, -0.5, -0.2], left: [0.4, -0.5, -0.2] }], [0.36, { y: 0.55, spin: 3.4, right: up, left: up, gun: -1.4, legs: [-0.9, 1.3, 0.2, 0.7, 0.05] }], [0.68, { spin: TAU, squash: -0.1, right: [0.4, 0.7, 0.2], left: [0.6, 0, 0.2], gun: -1.3, legs: [-0.3, 0.6, -0.3, 0.6, 0.18] }],
    [1.0, { spin: TAU, hip: [0, 0.2, 0.06], chest: [-0.12, 0, -0.05], head: [-0.14, 0, 0.1], right: up, left: hipHand, gun: -1.45, legs: [0, 0, -0.1, 0.1, 0.16] }], [1.7, { spin: TAU, hip: [0, 0.2, 0.08], chest: [-0.1, 0, -0.06], head: [-0.16, -0.1, 0.14], right: up, left: hipHand, gun: -1.45, legs: [0, 0, -0.1, 0.1, 0.16] }],
    [2.1, { spin: TAU, chest: [0.05, 0.25, 0], head: [0.12, 0.2, -0.1], right: [-0.12, 0.42, 0.62], left: hipHand, gun: -1.25, legs: [0, 0, 0, 0, 0.14] }], [2.6, { spin: TAU, chest: [0.02, 0.25, 0], head: [-0.05, 0.2, -0.14], right: [-0.05, 0.4, 0.68], left: hipHand, gun: -1.2, legs: [0, 0, 0, 0, 0.14] }],
    [3.1, { spin: TAU, hip: [0, 0.2, 0.06], chest: [-0.12, 0, -0.05], head: [-0.14, 0, 0.1], right: up, left: hipHand, gun: -1.45, legs: [0, 0, -0.1, 0.1, 0.16] }], [3.2, { spin: TAU, hip: [0, 0.2, 0.06], chest: [-0.12, 0, -0.05], head: [-0.14, 0, 0.1], right: up, left: hipHand, gun: -1.45, legs: [0, 0, -0.1, 0.1, 0.16] }],
  ], 1.0),
  // Beats his chest, then a roar with the horns to the sky.
  barney: new Act([
    [0, { chest: [0.2, 0, 0], head: [0.2, 0, 0], squash: -0.06, legs: [-0.2, 0.4, -0.2, 0.4, 0.16] }], [0.22, { chest: [-0.05, 0.22, 0.08], right: [-0.25, 0.05, 0.42], left: [0.7, 0.35, 0.25], legs: [0, 0, -0.55, 0.9, 0.16], x: 0.05 }], [0.44, { chest: [-0.05, -0.22, -0.08], left: [-0.25, 0.05, 0.42], right: [0.7, 0.35, 0.25], legs: [-0.55, 0.9, 0, 0, 0.16], x: -0.05 }],
    [0.66, { chest: [-0.05, 0.22, 0.08], right: [-0.25, 0.05, 0.42], left: [0.7, 0.35, 0.25], legs: [0, 0, -0.55, 0.9, 0.16], x: 0.05 }], [0.88, { chest: [-0.05, -0.22, -0.08], left: [-0.25, 0.05, 0.42], right: [0.7, 0.35, 0.25], legs: [-0.55, 0.9, 0, 0, 0.16], x: -0.05 }],
    [1.15, { chest: [0.28, 0, 0], head: [0.3, 0, 0], squash: -0.09, right: [0.4, -0.7, 0.3], left: [0.4, -0.7, 0.3], legs: [-0.4, 0.8, -0.4, 0.8, 0.2] }], [1.45, { chest: [-0.34, 0, 0], head: [-0.42, 0, 0], squash: 0.06, y: 0.05, right: [0.85, 0.42, 0], left: [0.85, 0.42, 0], legs: [0, 0, 0, 0, 0.26] }], [2.15, { chest: [-0.36, 0, 0], head: [-0.46, 0, 0], squash: 0.05, right: [0.88, 0.5, 0], left: [0.88, 0.5, 0], legs: [0, 0, 0, 0, 0.26] }], [2.6, { chest: [0.2, 0, 0], head: [0.2, 0, 0], squash: -0.06, legs: [-0.2, 0.4, -0.2, 0.4, 0.16] }],
  ], 0, (e, t) => { const q = ((t % 2.6) - 1.4) / 0.8; if (q > 0 && q < 1) e.head[1] += sin(t * 34) * 0.07; }),
  // A jig: kick left, kick right, belly bouncing.
  fitil: new Act([
    [0, { squash: -0.16, right: [0.5, 0.2, 0.2], left: [0.5, 0.2, 0.2] }], [0.24, { y: 0.3, squash: 0.1, x: 0.14, tip: -0.2, right: [0.4, 0.85, 0.1], left: [0.75, 0.1, 0.1], legs: [-1.1, 0.4, 0.2, 0.6, 0.1], gun: 0 }], [0.48, { squash: -0.14, right: [0.5, 0.2, 0.2], left: [0.5, 0.2, 0.2] }], [0.72, { y: 0.3, squash: 0.1, x: -0.14, tip: 0.2, left: [0.4, 0.85, 0.1], right: [0.75, 0.1, 0.1], legs: [0.2, 0.6, -1.1, 0.4, 0.1], gun: 0 }],
    [0.96, { squash: -0.16, right: [0.5, 0.2, 0.2], left: [0.5, 0.2, 0.2] }], [1.2, { y: 0.3, squash: 0.1, x: 0.14, tip: -0.2, right: [0.4, 0.85, 0.1], left: [0.75, 0.1, 0.1], legs: [-1.1, 0.4, 0.2, 0.6, 0.1], gun: 0 }], [1.44, { squash: -0.2, right: [0.6, -0.3, -0.2], left: [0.6, -0.3, -0.2], legs: [-0.5, 1, -0.5, 1, 0.1] }], [1.85, { y: 0.62, spin: Math.PI, squash: 0.12, right: up, left: up, gun: 0, legs: [-0.7, 1.3, -0.7, 1.3, 0.15] }], [2.25, { spin: TAU, squash: -0.18, right: [0.5, 0.2, 0.2], left: [0.5, 0.2, 0.2] }], [2.5, { spin: TAU, squash: -0.16, right: [0.5, 0.2, 0.2], left: [0.5, 0.2, 0.2] }],
  ]),
  // Rocks from corner to corner, then a grand sweep of the arm.
  harry: new Act([
    [0, { right: [0.4, -0.3, 0.5], left: [0.4, -0.3, 0.5], gun: 0 }], [0.45, { tip: 0.2, x: 0.08, chest: [0, 0.24, 0], right: [0.55, 0.45, 0.4], left: [0.55, -0.5, 0.3], gun: 0, legs: [0, 0, -0.25, 0.5, 0] }], [0.9, { tip: -0.2, x: -0.08, chest: [0, -0.24, 0], right: [0.55, -0.5, 0.3], left: [0.55, 0.45, 0.4], gun: 0, legs: [-0.25, 0.5, 0, 0, 0] }], [1.35, { tip: 0.2, x: 0.08, chest: [0, 0.24, 0], right: [0.55, 0.45, 0.4], left: [0.55, -0.5, 0.3], gun: 0, legs: [0, 0, -0.25, 0.5, 0] }],
    [1.8, { squash: -0.08, chest: [0.12, 0, 0], right: [0.1, -0.2, 0.7], left: [0.1, -0.2, 0.7], gun: 0 }], [2.3, { squash: 0.05, chest: [-0.2, 0, 0], right: [0.95, 0.3, 0.15], left: [0.95, 0.3, 0.15], gun: 0, legs: [0, 0, 0, 0, 0.12] }], [2.9, { squash: 0.03, chest: [-0.18, 0, 0], right: [0.95, 0.42, 0.15], left: [0.95, 0.42, 0.15], gun: 0, legs: [0, 0, 0, 0, 0.12] }], [3.4, { right: [0.4, -0.3, 0.5], left: [0.4, -0.3, 0.5], gun: 0 }],
  ]),
  // A toast to the public, a sip of his own medicine, and what comes after.
  doc: new Act([
    [0, { right: [0.4, 0, 0.5], left: hipHand, gun: 0 }], [0.45, { chest: [-0.1, 0.2, 0], right: [0.35, 0.8, 0.4], left: hipHand, gun: 0, legs: [0, 0, 0, 0, 0.1] }], [0.95, { chest: [-0.1, 0.2, 0], right: [0.35, 0.86, 0.38], left: hipHand, gun: 0, legs: [0, 0, 0, 0, 0.1] }], [1.3, { chest: [-0.34, 0, 0], head: [-0.4, 0, 0], right: [-0.3, 0.12, 0.6], left: [0.5, -0.4, 0], gun: -1.5 }], [1.9, { chest: [-0.4, 0, 0], head: [-0.45, 0, 0], right: [-0.3, 0.16, 0.58], left: [0.5, -0.4, 0], gun: -1.8 }],
    [2.15, { squash: -0.2, chest: [0.2, 0, 0], right: [0.5, -0.3, 0.2], left: [0.5, -0.3, 0.2], gun: 0, legs: [-0.4, 0.8, -0.4, 0.8, 0.1] }], [2.5, { y: 0.55, squash: 0.16, spin: Math.PI, right: up, left: up, gun: 0, legs: [-0.5, 1.2, 0.4, 0.9, 0.2] }], [2.85, { spin: TAU, squash: -0.14, right: [0.6, 0.5, 0.1], left: [0.6, 0.5, 0.1], gun: 0 }], [3.3, { spin: TAU, right: [0.4, 0, 0.5], left: hipHand, gun: 0 }],
  ], 0, (e, t) => { const q = t % 3.3; if (q > 1.35 && q < 2.1) e.squash += sin(t * 26) * 0.02; }),
  // A performer's bow, cards fanned wide, a flourish on the way up.
  tuz: new Act([
    [0, { right: [0.2, 0.2, 0.7], left: [0.3, -0.3, 0.3], gun: 0 }], [0.5, { chest: [-0.12, 0, 0], head: [-0.1, 0, 0], right: [0.95, 0.35, 0.2], left: [0.95, 0.35, 0.2], gun: 0, legs: [0, 0, 0.12, 0.1, 0.05] }], [0.85, { chest: [-0.12, 0, 0], head: [-0.1, 0, 0], right: [0.95, 0.4, 0.2], left: [0.95, 0.4, 0.2], gun: 0, legs: [0, 0, 0.12, 0.1, 0.05] }],
    [1.35, { hip: [0.25, 0, 0], chest: [0.85, 0, 0], head: [0.2, 0, 0], right: [-0.35, -0.2, 0.55], left: [0.8, 0.35, -0.5], gun: 0, legs: [-0.35, 0.05, 0.45, 0.15, 0] }], [1.95, { hip: [0.25, 0, 0], chest: [0.9, 0, 0], head: [0.1, 0, 0], right: [-0.4, -0.2, 0.5], left: [0.8, 0.45, -0.5], gun: 0, legs: [-0.35, 0.05, 0.45, 0.15, 0] }],
    [2.4, { spin: Math.PI, y: 0.08, right: [0.7, 0.7, 0.1], left: [0.7, -0.2, 0.2], gun: 0, legs: [0, 0, -0.4, 1.1, 0] }], [2.8, { spin: TAU, chest: [0, 0.3, 0], head: [0.1, -0.2, 0.1], right: [0.35, 0.5, 0.75], left: hipHand, gun: 0, legs: [0, 0, 0, 0, 0.12] }], [3.5, { spin: TAU, chest: [0, 0.34, 0], head: [0.1, -0.24, 0.12], right: [0.35, 0.52, 0.78], left: hipHand, gun: 0, legs: [0, 0, 0, 0, 0.12] }], [3.9, { spin: TAU, right: [0.2, 0.2, 0.7], left: [0.3, -0.3, 0.3], gun: 0 }],
  ]),
  // Rises on spread wings and lets the head go all the way round.
  sova: new Act([
    [0, { squash: -0.08, right: [0.4, -0.6, 0], left: [0.4, -0.6, 0] }], [0.7, { y: 0.45, chest: [-0.14, 0, 0], right: [0.95, 0.35, -0.1], left: [0.95, 0.35, -0.1], gun: -0.9, legs: [0.3, 0.6, 0.3, 0.6, 0] }], [1.6, { y: 0.55, spin: 1.6, chest: [-0.14, 0, 0.1], head: [0, 1.6, 0], right: [0.95, 0.25, -0.1], left: [0.95, 0.4, -0.1], gun: -0.9, legs: [0.3, 0.6, 0.3, 0.6, 0] }], [2.5, { y: 0.5, spin: 4.2, chest: [-0.14, 0, -0.1], head: [0, 4.4, 0], right: [0.95, 0.4, -0.1], left: [0.95, 0.25, -0.1], gun: -0.9, legs: [0.3, 0.6, 0.3, 0.6, 0] }],
    [3.3, { y: 0.35, spin: TAU, chest: [-0.1, 0, 0], head: [0, TAU, 0.3], right: [0.9, 0.2, 0], left: [0.9, 0.2, 0], gun: -0.6, legs: [0.1, 0.3, 0.1, 0.3, 0] }], [4.0, { spin: TAU, squash: -0.08, head: [0, TAU, 0], right: [0.4, -0.6, 0], left: [0.4, -0.6, 0] }],
  ], 0, (e, t) => { const f = sin(t * 8.5) * 0.16 * Math.min(1, e.y * 3); e.right[1] += f; e.left[1] += f; e.y += f * 0.12; }),
  // Pistons, a whistle on every fourth beat, head like a turntable.
  bolt: new Act([
    [0, { right: [0.55, -0.35, 0.4], left: [0.55, 0.55, 0.4], gun: -0.2 }], [0.12, { right: [0.55, -0.35, 0.4], left: [0.55, 0.55, 0.4], gun: -0.2, chest: [0, 0.2, 0], legs: [-0.5, 0.9, 0, 0, 0] }], [0.36, { right: [0.55, 0.55, 0.4], left: [0.55, -0.35, 0.4], gun: -0.9, chest: [0, -0.2, 0], legs: [0, 0, -0.5, 0.9, 0], head: [0, 0.8, 0] }], [0.48, { right: [0.55, 0.55, 0.4], left: [0.55, -0.35, 0.4], gun: -0.9, chest: [0, -0.2, 0], legs: [0, 0, -0.5, 0.9, 0], head: [0, 0.8, 0] }],
    [0.72, { right: [0.55, -0.35, 0.4], left: [0.55, 0.55, 0.4], gun: -0.2, chest: [0, 0.2, 0], legs: [-0.5, 0.9, 0, 0, 0], head: [0, 2.4, 0] }], [0.84, { right: [0.55, -0.35, 0.4], left: [0.55, 0.55, 0.4], gun: -0.2, chest: [0, 0.2, 0], legs: [-0.5, 0.9, 0, 0, 0], head: [0, 2.4, 0] }], [1.1, { squash: -0.14, right: [0.4, -0.5, 0], left: [0.4, -0.5, 0], head: [0.2, 4, 0], legs: [-0.5, 1, -0.5, 1, 0.05] }], [1.4, { y: 0.32, squash: 0.12, right: up, left: up, gun: -1.3, head: [-0.2, TAU, 0], legs: [0, 0.3, 0, 0.3, 0.2] }], [1.7, { squash: -0.1, right: [0.55, 0.2, 0.3], left: [0.55, 0.2, 0.3], head: [0, TAU, 0], legs: [-0.3, 0.6, -0.3, 0.6, 0.05] }], [2.0, { right: [0.55, -0.35, 0.4], left: [0.55, 0.55, 0.4], gun: -0.2, head: [0, TAU, 0] }],
  ]),
  // Back flip, then a howl at the moon.
  hvat: new Act([
    [0, { squash: -0.15, chest: [0.3, 0, 0], right: [0.4, -0.5, -0.5], left: [0.4, -0.5, -0.5], legs: [-0.7, 1.3, -0.7, 1.3, 0.05] }], [0.35, { y: 0.85, flip: -Math.PI, right: [0.5, 0.2, 0.4], left: [0.5, 0.2, 0.4], legs: [-1.5, 2, -1.5, 2, 0] }], [0.7, { flip: -TAU, squash: -0.16, chest: [0.2, 0, 0], right: [0.7, 0.1, 0.2], left: [0.7, 0.1, 0.2], legs: [-0.7, 1.2, -0.7, 1.2, 0.12] }],
    [1.1, { flip: -TAU, chest: [-0.2, 0, 0], head: [-0.7, 0, 0], right: [0.4, -0.7, -0.35], left: [0.4, -0.7, -0.35], legs: [0, 0, -0.1, 0.2, 0.1] }], [2.2, { flip: -TAU, chest: [-0.26, 0, 0.05], head: [-0.8, 0.15, 0.1], right: [0.45, -0.65, -0.4], left: [0.45, -0.65, -0.4], legs: [0, 0, -0.1, 0.2, 0.1] }], [2.6, { flip: -TAU, squash: -0.15, chest: [0.3, 0, 0], right: [0.4, -0.5, -0.5], left: [0.4, -0.5, -0.5], legs: [-0.7, 1.3, -0.7, 1.3, 0.05] }],
  ], 0, (e, t) => { const q = t % 2.6; if (q > 1.2 && q < 2.2) { e.head[2] += sin(t * 22) * 0.03; e.squash += sin(t * 5) * 0.015; } }),
  // Squat dance, arms folded, boots flying.
  dillo: new Act([
    [0, { y: -0.16, right: [-0.45, -0.12, 0.6], left: [-0.45, -0.08, 0.66], legs: [-1.1, 1.7, -1.1, 1.7, 0.2], chest: [-0.05, 0, 0] }], [0.2, { y: 0.02, right: [-0.45, -0.12, 0.6], left: [-0.45, -0.08, 0.66], legs: [-1.35, 0.15, -0.6, 1.2, 0.12], chest: [-0.12, 0.12, 0.08], tip: -0.06 }], [0.4, { y: -0.16, right: [-0.45, -0.12, 0.6], left: [-0.45, -0.08, 0.66], legs: [-1.1, 1.7, -1.1, 1.7, 0.2] }], [0.6, { y: 0.02, right: [-0.45, -0.12, 0.6], left: [-0.45, -0.08, 0.66], legs: [-0.6, 1.2, -1.35, 0.15, 0.12], chest: [-0.12, -0.12, -0.08], tip: 0.06 }], [0.8, { y: -0.16, right: [-0.45, -0.12, 0.6], left: [-0.45, -0.08, 0.66], legs: [-1.1, 1.7, -1.1, 1.7, 0.2] }], [1.0, { y: 0.02, right: [-0.45, -0.12, 0.6], left: [-0.45, -0.08, 0.66], legs: [-1.35, 0.15, -0.6, 1.2, 0.12], chest: [-0.12, 0.12, 0.08], tip: -0.06 }],
    [1.25, { y: -0.18, squash: -0.05, right: [0.5, -0.3, 0], left: [0.5, -0.3, 0], legs: [-1.1, 1.7, -1.1, 1.7, 0.2] }], [1.6, { y: 0.4, right: [0.55, 0.85, 0], left: [0.55, 0.85, 0], gun: -1.1, squash: 0.08, head: [-0.2, 0, 0], legs: [0.1, 0.2, 0.1, 0.2, 0.5] }], [1.95, { y: -0.16, right: [-0.3, -0.1, 0.6], left: [-0.3, -0.1, 0.6], squash: -0.06, legs: [-1.1, 1.7, -1.1, 1.7, 0.2] }], [2.1, { y: -0.16, right: [-0.45, -0.12, 0.6], left: [-0.45, -0.08, 0.66], legs: [-1.1, 1.7, -1.1, 1.7, 0.2] }],
  ]),
  // Plays himself: left hand stride, right hand runs, a big finish.
  tonk: new Act([
    [0, { right: [-0.1, -0.5, 0.55], left: [-0.1, -0.5, 0.55] }], [1.7, { right: [-0.5, -0.45, 0.6], left: [0.1, -0.5, 0.5] }], [2.0, { squash: -0.08, right: [-0.55, -0.42, 0.6], left: [-0.55, -0.42, 0.6], chest: [0.12, 0, 0], legs: [-0.2, 0.4, -0.2, 0.4, 0] }], [2.35, { y: 0.24, squash: 0.08, right: [0.5, 0.85, 0], left: [0.5, 0.85, 0], gun: -1.2, chest: [-0.22, 0, 0], legs: [-0.1, 0.4, -1.0, 0.3, 0.1] }], [2.8, { right: [0.8, 0.5, 0.1], left: [0.8, 0.5, 0.1], gun: -0.8, chest: [-0.15, 0, 0], legs: [0, 0, 0, 0, 0.1] }], [3.2, { right: [-0.1, -0.5, 0.55], left: [-0.1, -0.5, 0.55] }],
  ], 0, (e, t) => { const q = t % 3.2, on = Math.max(0, Math.min(1, Math.min(q * 5, (1.95 - q) * 5))); e.right[1] += Math.max(0, sin(t * 17)) * 0.16 * on; e.left[1] += Math.max(0, -sin(t * 8.5)) * 0.24 * on; e.right[0] += sin(t * 4.2) * 0.3 * on; e.tip += sin(t * 8.5) * 0.09 * on; e.x += sin(t * 8.5) * 0.05 * on; e.squash += Math.abs(sin(t * 8.5)) * 0.06 * on; e.legs[2] -= Math.max(0, sin(t * 8.5)) * 0.45 * on; e.legs[3] += Math.max(0, sin(t * 8.5)) * 0.7 * on; }),
  // Charges up, throws a bolt at the sky: left, right, both.
  iskra: new Act([
    [0, { squash: -0.08, chest: [0.12, 0, 0], right: [-0.1, -0.3, 0.6], left: [-0.1, -0.3, 0.6], gun: 0, legs: [-0.25, 0.5, -0.25, 0.5, 0.1] }], [0.4, { x: 0.12, y: 0.06, hip: [0, 0, 0.1], chest: [-0.05, -0.35, -0.16], head: [-0.1, 0.2, 0.1], right: [0.6, 0.78, 0.1], left: [0.45, -0.7, -0.2], gun: -0.9, legs: [0.05, 0.1, -0.3, 0.6, 0.2] }], [0.65, { x: 0.12, hip: [0, 0, 0.1], chest: [-0.05, -0.35, -0.16], head: [-0.1, 0.2, 0.1], right: [0.6, 0.8, 0.1], left: [0.45, -0.7, -0.2], gun: -0.9, legs: [0.05, 0.1, -0.3, 0.6, 0.2] }],
    [1.05, { x: -0.12, y: 0.06, hip: [0, 0, -0.1], chest: [-0.05, 0.35, 0.16], head: [-0.1, -0.2, -0.1], left: [0.6, 0.78, 0.1], right: [0.45, -0.7, -0.2], gun: 0.6, legs: [-0.3, 0.6, 0.05, 0.1, 0.2] }], [1.3, { x: -0.12, hip: [0, 0, -0.1], chest: [-0.05, 0.35, 0.16], head: [-0.1, -0.2, -0.1], left: [0.6, 0.8, 0.1], right: [0.45, -0.7, -0.2], gun: 0.6, legs: [-0.3, 0.6, 0.05, 0.1, 0.2] }],
    [1.65, { squash: -0.14, chest: [0.25, 0, 0], right: [0.3, -0.4, 0.4], left: [0.3, -0.4, 0.4], legs: [-0.5, 1, -0.5, 1, 0.1] }], [2.0, { y: 0.6, squash: 0.1, chest: [-0.2, 0, 0], head: [-0.25, 0, 0], right: up, left: up, gun: -1.4, legs: [0.4, 1.0, -0.6, 1.1, 0.1] }], [2.4, { squash: -0.1, right: [0.6, 0.4, 0.1], left: [0.6, 0.4, 0.1], gun: -0.5, legs: [-0.35, 0.7, -0.35, 0.7, 0.12] }], [2.8, { squash: -0.08, chest: [0.12, 0, 0], right: [-0.1, -0.3, 0.6], left: [-0.1, -0.3, 0.6], gun: 0, legs: [-0.25, 0.5, -0.25, 0.5, 0.1] }],
  ], 0, (e, t) => { const q = t % 2.8; if (q < 0.25 || q > 2.5) e.chest[2] += sin(t * 60) * 0.02; }),
};

export const LOSE: Record<BrawlerId, Act> = {
  // Hand over the eyes, a kick at the dust.
  marta: new Act([
    [0, {}], [0.6, { chest: [0.24, 0, 0], head: [0.42, 0, 0], left: [-0.3, 0.45, 0.6], right: [0.15, -0.9, 0.1], gun: 1.2 }], [1.8, { chest: [0.26, 0, 0.03], head: [0.5, 0.12, 0], left: [-0.3, 0.45, 0.6], right: [0.15, -0.9, 0.1], gun: 1.2 }], [2.1, { chest: [0.2, 0, 0], head: [0.4, -0.12, 0], left: [0.3, -0.7, -0.1], right: [0.2, -0.88, 0], gun: 1.2, legs: [0, 0, 0.5, 0.9, 0] }], [2.35, { chest: [0.1, 0, 0], head: [0.42, 0, 0], left: [0.4, -0.7, 0.1], right: [0.2, -0.88, 0], gun: 1.2, legs: [0, 0, -0.75, 0.1, 0] }], [2.8, { chest: [0.26, 0, 0], head: [0.46, 0, 0], left: [0.1, -0.5, 0.4], right: [0.15, -0.9, 0.1], gun: 1.2 }], [3.4, { chest: [0.24, 0, 0], head: [0.42, 0, 0], left: [-0.3, 0.45, 0.6], right: [0.15, -0.9, 0.1], gun: 1.2 }],
  ], 0.6),
  // Tantrum first, then the shoulders go.
  barney: new Act([
    [0, {}], [0.3, { chest: [0.1, 0, 0], right: [0.4, 0.5, 0.4], left: [0.4, 0.5, 0.4], legs: [-0.6, 1, 0, 0, 0.1], head: [0, 0.3, 0] }], [0.5, { chest: [0.4, 0, 0], right: [0.35, -0.6, 0.6], left: [0.35, -0.6, 0.6], squash: -0.05, head: [0.2, -0.3, 0], legs: [0, 0, 0, 0, 0.1] }], [0.8, { chest: [0.1, 0, 0], right: [0.4, 0.5, 0.4], left: [0.4, 0.5, 0.4], legs: [0, 0, -0.6, 1, 0.1], head: [0, -0.3, 0] }], [1.0, { chest: [0.4, 0, 0], right: [0.35, -0.6, 0.6], left: [0.35, -0.6, 0.6], squash: -0.05, head: [0.2, 0.3, 0], legs: [0, 0, 0, 0, 0.1] }],
    [1.7, { chest: [0.44, 0, 0], head: [0.4, 0, 0], squash: -0.07, right: [0.3, -0.9, 0.35], left: [0.3, -0.9, 0.35], gun: 1.1, legs: [-0.2, 0.4, -0.2, 0.4, 0.1] }], [2.8, { chest: [0.4, 0, 0.04], head: [0.4, 0.14, 0], squash: -0.04, right: [0.3, -0.9, 0.35], left: [0.3, -0.9, 0.35], gun: 1.1, legs: [-0.2, 0.4, -0.2, 0.4, 0.1] }], [3.9, { chest: [0.44, 0, 0], head: [0.4, 0, 0], squash: -0.07, right: [0.3, -0.9, 0.35], left: [0.3, -0.9, 0.35], gun: 1.1, legs: [-0.2, 0.4, -0.2, 0.4, 0.1] }],
  ], 1.7),
  // Lets the pressure out and sits down.
  fitil: new Act([
    [0, {}], [0.4, { squash: 0.12, y: 0.05, right: [0.7, 0.1, 0], left: [0.7, 0.1, 0], gun: 0 }], [1.3, { y: -0.3, squash: -0.16, chest: [0.1, 0, 0.08], right: [0.45, -0.7, 0.4], left: [0.45, -0.7, 0.4], gun: 0.3, legs: [-1.45, 0.1, -1.45, 0.1, 0.25] }], [2.3, { y: -0.3, squash: -0.12, chest: [0.12, 0, -0.08], right: [0.45, -0.7, 0.4], left: [0.45, -0.7, 0.4], gun: 0.3, legs: [-1.45, 0.1, -1.35, 0.1, 0.25] }], [3.3, { y: -0.3, squash: -0.16, chest: [0.1, 0, 0.08], right: [0.45, -0.7, 0.4], left: [0.45, -0.7, 0.4], gun: 0.3, legs: [-1.45, 0.1, -1.45, 0.1, 0.25] }],
  ], 1.3),
  // Tips over on one edge, thinks better of it, tips the other way.
  harry: new Act([
    [0, {}], [0.6, { tip: 0.3, x: 0.1, right: [0.8, 0, 0.1], left: [0.8, 0.3, 0.1], gun: 0, legs: [0, 0, -0.3, 0.3, 0] }], [1.2, { tip: -0.18, x: -0.05, right: [0.6, -0.4, 0.1], left: [0.6, -0.4, 0.1], gun: 0 }], [1.7, { tip: 0.08, chest: [0.16, 0, 0], squash: -0.05, right: [0.2, -0.9, 0.2], left: [0.2, -0.9, 0.2], gun: 0 }], [2.9, { tip: -0.04, chest: [0.2, 0.05, 0], squash: -0.07, right: [0.2, -0.9, 0.2], left: [0.2, -0.9, 0.2], gun: 0 }], [4.1, { tip: 0.08, chest: [0.16, 0, 0], squash: -0.05, right: [0.2, -0.9, 0.2], left: [0.2, -0.9, 0.2], gun: 0 }],
  ], 1.7),
  // Something was wrong with that batch.
  doc: new Act([
    [0, {}], [0.7, { tip: 0.16, chest: [0.1, 0, 0.12], x: 0.1, left: [-0.3, -0.35, 0.55], right: [0.5, -0.6, 0.1], gun: 0.4, legs: [0, 0, -0.2, 0.4, 0] }], [1.6, { tip: -0.18, spin: 0.35, chest: [0.16, 0, -0.14], x: -0.1, left: [-0.3, -0.35, 0.55], right: [0.6, -0.5, 0.2], gun: 0.4, legs: [-0.2, 0.4, 0, 0, 0] }], [2.5, { tip: 0.16, spin: -0.2, chest: [0.1, 0, 0.12], x: 0.1, left: [-0.3, -0.35, 0.55], right: [0.5, -0.6, 0.1], gun: 0.4, legs: [0, 0, -0.2, 0.4, 0] }], [3.4, { tip: -0.18, spin: 0.35, chest: [0.16, 0, -0.14], x: -0.1, left: [-0.3, -0.35, 0.55], right: [0.6, -0.5, 0.2], gun: 0.4, legs: [-0.2, 0.4, 0, 0, 0] }],
  ], 1.6),
  // Flings an arm, turns his back on the lot of you, looks over the shoulder.
  tuz: new Act([
    [0, {}], [0.35, { chest: [-0.05, -0.3, 0], right: [0.6, 0.5, -0.2], gun: 0 }], [0.6, { chest: [0.2, 0.3, 0], right: [0.3, -0.4, 0.8], gun: 0.5 }], [1.4, { spin: 2.5, chest: [0.12, 0, 0], head: [0.3, 0, 0], right: [-0.4, -0.15, 0.55], left: [-0.4, -0.1, 0.6], gun: 0 }], [2.6, { spin: 2.5, chest: [0.12, 0, 0], head: [0.3, 0, 0], right: [-0.4, -0.15, 0.55], left: [-0.4, -0.1, 0.6], gun: 0 }], [2.9, { spin: 2.4, chest: [0.08, -0.3, 0], head: [0.12, -0.8, 0], right: [-0.4, -0.15, 0.55], left: [-0.4, -0.1, 0.6], gun: 0 }], [3.6, { spin: 2.4, chest: [0.08, -0.3, 0], head: [0.12, -0.8, 0], right: [-0.4, -0.15, 0.55], left: [-0.4, -0.1, 0.6], gun: 0 }], [4.1, { spin: 2.5, chest: [0.12, 0, 0], head: [0.3, 0, 0], right: [-0.4, -0.15, 0.55], left: [-0.4, -0.1, 0.6], gun: 0 }],
  ], 1.4),
  // Folds up in her own wings and looks away.
  sova: new Act([
    [0, { y: 0.1 }], [0.9, { squash: -0.08, chest: [0.24, 0, 0], head: [0.4, 0.5, 0.1], right: [-0.45, 0, 0.5], left: [-0.45, 0.05, 0.55], gun: 0.6 }], [2.2, { squash: -0.05, chest: [0.28, 0, 0.03], head: [0.42, 0.75, 0.16], right: [-0.45, 0, 0.5], left: [-0.45, 0.05, 0.55], gun: 0.6 }], [3.5, { squash: -0.08, chest: [0.24, 0, 0], head: [0.4, 0.5, 0.1], right: [-0.45, 0, 0.5], left: [-0.45, 0.05, 0.55], gun: 0.6 }],
  ], 0.9),
  // Out of steam; the arms keep swinging for a while.
  bolt: new Act([
    [0, {}], [0.3, { chest: [-0.08, 0, 0], head: [-0.1, 0, 0], right: [0.5, 0, 0.3], left: [0.5, 0, 0.3], gun: 0 }], [1.2, { chest: [0.7, 0, 0], head: [0.6, 0, 0.3], squash: -0.06, right: [0.1, -0.95, 0.25], left: [0.1, -0.95, 0.25], gun: 1.2, legs: [-0.12, 0.25, -0.12, 0.25, 0] }], [1.45, { chest: [0.6, 0, 0], head: [0.5, 0, 0.3], squash: -0.05, right: [0.1, -0.95, 0.2], left: [0.1, -0.95, 0.2], gun: 1.2, legs: [-0.12, 0.25, -0.12, 0.25, 0] }], [2.0, { chest: [0.72, 0, 0], head: [0.64, 0, 0.32], squash: -0.07, right: [0.1, -0.95, 0.25], left: [0.1, -0.95, 0.25], gun: 1.2, legs: [-0.12, 0.25, -0.12, 0.25, 0] }], [4.0, { chest: [0.72, 0, 0], head: [0.64, 0, 0.32], squash: -0.07, right: [0.1, -0.95, 0.25], left: [0.1, -0.95, 0.25], gun: 1.2, legs: [-0.12, 0.25, -0.12, 0.25, 0] }],
  ], 2.0, (e, t) => { const k = Math.exp(-Math.max(0, t - 1.2) * 0.5), on = Math.min(1, t); e.right[2] += sin(t * 4) * 0.3 * k * on; e.left[2] -= sin(t * 4 + 0.8) * 0.3 * k * on; }),
  // Crouches with both paws over the ears.
  hvat: new Act([
    [0, {}], [0.4, { chest: [0, 0.5, 0], head: [0, 0.6, 0], right: [0.5, -0.2, 0.3], left: [0.5, -0.2, 0.3] }], [0.8, { chest: [0, -0.5, 0], head: [0, -0.6, 0], right: [0.5, -0.2, 0.3], left: [0.5, -0.2, 0.3] }], [1.3, { y: -0.2, chest: [0.4, 0, 0], head: [0.5, 0, 0], right: [0.05, 0.62, 0.3], left: [0.05, 0.62, 0.3], gun: -0.4, legs: [-1.1, 1.8, -1.1, 1.8, 0.1] }], [2.3, { y: -0.18, chest: [0.36, 0, 0.04], head: [0.44, 0.1, 0], right: [0.05, 0.62, 0.3], left: [0.05, 0.62, 0.3], gun: -0.4, legs: [-1.1, 1.8, -1.1, 1.8, 0.1] }], [3.3, { y: -0.2, chest: [0.4, 0, 0], head: [0.5, 0, 0], right: [0.05, 0.62, 0.3], left: [0.05, 0.62, 0.3], gun: -0.4, legs: [-1.1, 1.8, -1.1, 1.8, 0.1] }],
  ], 1.3, (e, t) => { if (t > 1.3) e.chest[2] += sin(t * 40) * 0.012; }),
  // Closes for the day.
  dillo: new Act([
    [0, {}], [0.7, { chest: [0.3, 0, 0], head: [0.4, 0, 0], right: [0.2, -0.8, 0.3], left: [0.2, -0.8, 0.3] }], [1.4, { y: -0.22, squash: -0.06, chest: [0.95, 0, 0], head: [0.9, 0, 0], right: [-0.1, -0.7, 0.35], left: [-0.1, -0.7, 0.35], gun: 1.3, legs: [-1.4, 2.0, -1.4, 2.0, 0.05] }], [2.4, { y: -0.22, squash: -0.02, tip: 0.05, chest: [0.92, 0, 0], head: [0.86, 0, 0], right: [-0.1, -0.7, 0.35], left: [-0.1, -0.7, 0.35], gun: 1.3, legs: [-1.4, 2.0, -1.4, 2.0, 0.05] }], [3.4, { y: -0.22, squash: -0.06, tip: -0.05, chest: [0.95, 0, 0], head: [0.9, 0, 0], right: [-0.1, -0.7, 0.35], left: [-0.1, -0.7, 0.35], gun: 1.3, legs: [-1.4, 2.0, -1.4, 2.0, 0.05] }], [4.4, { y: -0.22, squash: -0.06, chest: [0.95, 0, 0], head: [0.9, 0, 0], right: [-0.1, -0.7, 0.35], left: [-0.1, -0.7, 0.35], gun: 1.3, legs: [-1.4, 2.0, -1.4, 2.0, 0.05] }],
  ], 1.4),
  // Both hands on the wrong chord, then silence.
  tonk: new Act([
    [0, {}], [0.35, { right: [0.4, 0.5, 0.4], left: [0.4, 0.5, 0.4], chest: [-0.12, 0, 0], gun: 0 }], [0.55, { squash: -0.14, right: [-0.3, -0.5, 0.6], left: [-0.3, -0.5, 0.6], chest: [0.2, 0, 0], gun: 0.8 }], [1.4, { squash: -0.06, chest: [0.26, 0, 0.03], tip: 0.03, right: [0.15, -0.92, 0.3], left: [0.15, -0.92, 0.3], gun: 1.2, legs: [-0.15, 0.3, -0.15, 0.3, 0] }], [2.6, { squash: -0.09, chest: [0.3, 0, -0.03], tip: -0.03, right: [0.15, -0.92, 0.3], left: [0.15, -0.92, 0.3], gun: 1.2, legs: [-0.15, 0.3, -0.15, 0.3, 0] }], [3.8, { squash: -0.06, chest: [0.26, 0, 0.03], tip: 0.03, right: [0.15, -0.92, 0.3], left: [0.15, -0.92, 0.3], gun: 1.2, legs: [-0.15, 0.3, -0.15, 0.3, 0] }],
  ], 1.4),
  // Short circuit; every so often it bites again.
  iskra: new Act([
    [0, {}], [0.5, { chest: [0.1, 0.2, 0], head: [0.2, 0.3, 0], right: [0.1, -0.1, 0.7], left: [0.0, -0.15, 0.7], gun: 0.2 }], [1.4, { chest: [0.3, 0, 0], head: [0.45, 0, 0], right: [0.14, -0.94, 0.12], left: [0.14, -0.94, 0.12], gun: 1.1 }], [2.4, { chest: [0.32, 0, 0.03], head: [0.46, 0.15, 0], right: [0.14, -0.94, 0.12], left: [0.14, -0.94, 0.12], gun: 1.1 }], [3.4, { chest: [0.3, 0, 0], head: [0.45, 0, 0], right: [0.14, -0.94, 0.12], left: [0.14, -0.94, 0.12], gun: 1.1 }],
  ], 1.4, (e, t) => { const k = Math.exp(-((t + 1.1) % 2.1) * 7) * sin(t * 70); e.chest[2] += k * 0.12; e.head[2] -= k * 0.16; e.right[0] += Math.abs(k) * 0.35; e.left[0] += Math.abs(k) * 0.35; e.y += Math.abs(k) * 0.05; }),
};
