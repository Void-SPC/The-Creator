import * as THREE from 'three';
import type { BrawlerId } from '../sim/brawlers.ts';

/** `hue` repaints one colour of the outfit and leaves faces alone; `ramp` recasts the whole figure in a material. */
export type Skin = { hue: [key: number, width: number, to: number, sat: number, val: number] } | { ramp: [string, string, string]; metal: number; rough: number; glow: number };
const GOLD: Skin = { ramp: ['#5e3512', '#dda645', '#fbe9b4'], metal: 0.6, rough: 0.36, glow: 0.06 };
const GHOST: Skin = { ramp: ['#2c4658', '#86b8b6', '#eef6ee'], metal: 0, rough: 0.5, glow: 0.12 };
export const SKINS: Record<BrawlerId, [Skin, Skin]> = {
  marta: [{ hue: [0.58, 0.12, 0.97, 1.15, 1.05] }, GOLD],
  barney: [{ hue: [0.62, 0.16, 0.4, 1.5, 1.5] }, { ramp: ['#133a72', '#4fb2ec', '#f2fdff'], metal: 0.1, rough: 0.22, glow: 0.1 }],
  fitil: [{ hue: [0.66, 0.2, 0.9, 3.2, 2.6] }, { ramp: ['#1a0a10', '#e03a0c', '#ffe066'], metal: 0, rough: 0.5, glow: 0.4 }],
  harry: [{ hue: [0.48, 0.12, 0.98, 1.3, 1.25] }, GOLD],
  doc: [{ hue: [0.41, 0.12, 0.58, 1.1, 1.3] }, GHOST],
  tuz: [{ hue: [0.96, 0.07, 0.3, 1.1, 1.0] }, GHOST],
  sova: [{ hue: [0.73, 0.1, 0.03, 1.1, 1.15] }, { ramp: ['#4a5a78', '#dfe8f4', '#ffffff'], metal: 0, rough: 0.8, glow: 0.05 }],
  bolt: [{ hue: [0.05, 0.07, 0.6, 1.0, 1.1] }, GOLD],
  hvat: [{ hue: [0.49, 0.1, 0.97, 1.25, 1.15] }, GHOST],
  dillo: [{ hue: [0.58, 0.1, 0.35, 1.0, 1.1] }, GOLD],
  tonk: [{ hue: [0.05, 0.05, 0.58, 0.8, 1.15] }, GHOST],
  iskra: [{ hue: [0.54, 0.08, 0.9, 1.0, 1.15] }, GOLD],
};
export const skinUniforms = () => ({ uSk: { value: new THREE.Vector4(0, 0, 0, 0) }, uSkB: { value: new THREE.Vector4(1, 1, 0, 0) }, uR0: { value: new THREE.Color() }, uR1: { value: new THREE.Color() }, uR2: { value: new THREE.Color() } });
export function applySkin(u: ReturnType<typeof skinUniforms>, id: BrawlerId, n: number) {
  const s = n === 1 || n === 2 ? SKINS[id][n - 1] : null;
  if (!s) { u.uSk.value.x = 0; return; }
  if ('hue' in s) { u.uSk.value.set(1, s.hue[0], s.hue[1], s.hue[2]); u.uSkB.value.set(s.hue[3], s.hue[4], 0, 0); }
  else { u.uSk.value.set(2, s.metal, s.rough, s.glow); u.uR0.value.set(s.ramp[0]); u.uR1.value.set(s.ramp[1]); u.uR2.value.set(s.ramp[2]); }
}
export const SKIN_GLSL = {
  head: `uniform vec4 uSk, uSkB; uniform vec3 uR0, uR1, uR2;
    vec3 toHsv(vec3 c){ vec4 K = vec4(0.0,-1.0/3.0,2.0/3.0,-1.0); vec4 p = mix(vec4(c.bg,K.wz), vec4(c.gb,K.xy), step(c.b,c.g)); vec4 q = mix(vec4(p.xyw,c.r), vec4(c.r,p.yzx), step(p.x,c.r)); float d = q.x - min(q.w,q.y); return vec3(abs(q.z + (q.w-q.y)/(6.0*d+1e-5)), d/(q.x+1e-5), q.x); }
    vec3 toRgb(vec3 c){ vec3 p = abs(fract(c.xxx + vec3(1.0,2.0/3.0,1.0/3.0)) * 6.0 - 3.0); return c.z * mix(vec3(1.0), clamp(p - 1.0, 0.0, 1.0), c.y); }`,
  color: `if (uSk.x > 1.5) { float l = sqrt(dot(diffuseColor.rgb, vec3(0.3, 0.55, 0.15))); diffuseColor.rgb = l < 0.5 ? mix(uR0, uR1, l * 2.0) : mix(uR1, uR2, l * 2.0 - 1.0); }
    else if (uSk.x > 0.5) { vec3 h = toHsv(sqrt(diffuseColor.rgb)); float d = abs(fract(h.x - uSk.y + 0.5) - 0.5), k = smoothstep(uSk.z, uSk.z * 0.7, d) * smoothstep(0.08, 0.2, h.y); vec3 n = toRgb(vec3(uSk.w, min(1.0, h.y * uSkB.x), min(1.0, h.z * uSkB.y))); diffuseColor.rgb = mix(diffuseColor.rgb, n * n, k); }`,
};
