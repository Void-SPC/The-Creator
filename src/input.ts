import { screen } from './screen.ts';
import type { AimHint } from './render/view.ts';

export interface Controls { mx: number; mz: number; fire: { x: number; z: number; auto: boolean } | null; super: { x: number; z: number; auto: boolean } | null }
interface Stick { id: number; x0: number; y0: number; x: number; y: number; t: number }

/** How far a thumb travels for full deflection. */
const R = () => Math.max(38, Math.min(62, screen.h * 0.14));

/** Keyboard + mouse on desktop, two floating sticks and a super button on touch. */
export class InputHub {
  readonly keys = new Set<string>();
  touch = matchMedia('(pointer: coarse)').matches;
  private mouse = { x: screen.w / 2, y: screen.h / 3, down: false, click: false, sup: false, supUp: false };
  private move: Stick | null = null; private aimS: Stick | null = null; private supS: Stick | null = null;
  private released: { x: number; z: number; auto: boolean; sup: boolean } | null = null;
  private readonly el: HTMLElement;
  private readonly parts: Record<'move' | 'aim' | 'super', { base: HTMLElement; knob: HTMLElement }>;
  private readonly off = new AbortController();
  enabled = true;

  constructor(el: HTMLElement) {
    this.el = el;
    const g = (n: string) => { const base = el.querySelector<HTMLElement>(`[data-stick=${n}]`)!; return { base, knob: base.firstElementChild as HTMLElement }; };
    this.parts = { move: g('move'), aim: g('aim'), super: g('super') };
    const o = { signal: this.off.signal };
    addEventListener('keydown', (e) => { if (/^(Arrow|Space)/.test(e.code)) e.preventDefault(); if (e.repeat) return; this.keys.add(e.code); if (e.code === 'Space' || e.code === 'KeyE') this.mouse.sup = true; }, o);
    addEventListener('keyup', (e) => { this.keys.delete(e.code); if ((e.code === 'Space' || e.code === 'KeyE') && this.mouse.sup) { this.mouse.sup = false; this.mouse.supUp = true; } }, o);
    addEventListener('blur', () => { this.keys.clear(); this.mouse.down = this.mouse.sup = false; this.move = this.aimS = this.supS = null; this.draw(); }, o);
    el.addEventListener('contextmenu', (e) => e.preventDefault(), o);
    el.addEventListener('pointerdown', (e) => this.down(e), o);
    addEventListener('pointermove', (e) => this.moveTo(e), o);
    addEventListener('pointerup', (e) => this.up(e, false), o); addEventListener('pointercancel', (e) => this.up(e, true), o);
    this.showTouch();
  }
  private showTouch() { this.el.classList.toggle('touch', this.touch); this.draw(); }
  private down(ev: PointerEvent) {
    if (!this.enabled || (ev.target as HTMLElement).closest('button')) return;
    const [X, Y] = screen.at(ev.clientX, ev.clientY), e = { clientX: X, clientY: Y, pointerType: ev.pointerType, button: ev.button, pointerId: ev.pointerId, preventDefault: () => ev.preventDefault() };
    if (e.pointerType === 'mouse') { if (this.touch) { this.touch = false; this.showTouch(); } this.mouse.x = e.clientX; this.mouse.y = e.clientY; if (e.button === 0) this.mouse.down = this.mouse.click = true; if (e.button === 2) this.mouse.sup = true; return; }
    e.preventDefault();
    if (!this.touch) { this.touch = true; this.showTouch(); }
    const s: Stick = { id: e.pointerId, x0: e.clientX, y0: e.clientY, x: e.clientX, y: e.clientY, t: performance.now() };
    const b = this.parts.super.base.getBoundingClientRect(), [bx, by] = screen.at(b.x + b.width / 2, b.y + b.height / 2);
    if (Math.hypot(e.clientX - bx, e.clientY - by) < b.width * 0.62) { s.x0 = bx; s.y0 = by; this.supS = s; }
    else if (e.clientX < screen.w * 0.45) this.move ??= s; else this.aimS ??= s;
    this.draw();
  }
  private moveTo(ev: PointerEvent) {
    const [X, Y] = screen.at(ev.clientX, ev.clientY), e = { clientX: X, clientY: Y, pointerType: ev.pointerType, pointerId: ev.pointerId };
    if (e.pointerType === 'mouse') { this.mouse.x = e.clientX; this.mouse.y = e.clientY; return; }
    for (const s of [this.move, this.aimS, this.supS]) if (s?.id === e.pointerId) {
      s.x = e.clientX; s.y = e.clientY;
      if (s === this.move) { const d = Math.hypot(s.x - s.x0, s.y - s.y0); if (d > R()) { s.x0 += ((s.x - s.x0) * (d - R())) / d; s.y0 += ((s.y - s.y0) * (d - R())) / d; } }
    }
    this.draw();
  }
  private up(e: PointerEvent, cancel: boolean) {
    if (e.pointerType === 'mouse') { if (e.button === 0) this.mouse.down = false; if (e.button === 2 && this.mouse.sup) { this.mouse.sup = false; this.mouse.supUp = true; } return; }
    if (this.move?.id === e.pointerId) this.move = null;
    for (const k of ['aimS', 'supS'] as const) { const s = this[k]; if (s?.id !== e.pointerId) continue; const v = this.vec(s), d = Math.hypot(v[0], v[1]); if (!cancel && (d > 0.25 || performance.now() - s.t < 350)) this.released = { x: v[0], z: v[1], auto: d <= 0.25, sup: k === 'supS' }; this[k] = null; }
    this.draw();
  }
  private vec(s: Stick): [number, number] { const x = (s.x - s.x0) / R(), y = (s.y - s.y0) / R(), d = Math.hypot(x, y); return d > 1 ? [x / d, y / d] : [x, y]; }
  private draw() {
    const put = (p: { base: HTMLElement; knob: HTMLElement }, s: Stick | null, float: boolean) => { if (s && float) { p.base.style.left = s.x0 + 'px'; p.base.style.top = s.y0 + 'px'; p.base.style.right = p.base.style.bottom = 'auto'; } else if (float) p.base.removeAttribute('style'); const v = s ? this.vec(s) : [0, 0]; p.knob.style.transform = `translate(${v[0] * R() * 0.65}px, ${v[1] * R() * 0.65}px)`; p.base.classList.toggle('on', !!s); };
    put(this.parts.move, this.move, true); put(this.parts.aim, this.aimS, true); put(this.parts.super, this.supS, false);
  }

  /** `reach` turns stick deflection into tiles for thrown attacks. */
  read(ground: (x: number, y: number) => [number, number], reach: number, superReach: number): Controls {
    const k = this.keys, out: Controls = { mx: 0, mz: 0, fire: null, super: null };
    if (!this.enabled) { this.released = null; this.mouse.supUp = this.mouse.click = false; return out; }
    out.mx = +(k.has('KeyD') || k.has('ArrowRight')) - +(k.has('KeyA') || k.has('ArrowLeft'));
    out.mz = +(k.has('KeyS') || k.has('ArrowDown')) - +(k.has('KeyW') || k.has('ArrowUp'));
    if (this.move) { const v = this.vec(this.move), d = Math.hypot(...v); if (d > 0.15) { out.mx = v[0] / Math.max(d, 0.6); out.mz = v[1] / Math.max(d, 0.6); } }
    if (!this.touch) {
      const [x, z] = ground(this.mouse.x, this.mouse.y);
      if (this.mouse.down || this.mouse.click) out.fire = { x, z, auto: false };
      if (this.mouse.supUp) out.super = { x, z, auto: false };
    }
    this.mouse.supUp = this.mouse.click = false;
    if (this.released) { const r = this.released, q = r.sup ? superReach : reach; out[r.sup ? 'super' : 'fire'] = { x: r.x * q, z: r.z * q, auto: r.auto }; this.released = null; }
    return out;
  }
  hint(ground: (x: number, y: number) => [number, number], reach: number, superReach: number): AimHint | null {
    if (!this.enabled) return null;
    if (!this.touch) { const [x, z] = ground(this.mouse.x, this.mouse.y); return { x, z, super: this.mouse.sup }; }
    const s = this.supS ?? this.aimS; if (!s) return null;
    const v = this.vec(s), q = s === this.supS ? superReach : reach; return Math.hypot(...v) > 0.25 ? { x: v[0] * q, z: v[1] * q, super: s === this.supS } : null;
  }
  dispose() { this.off.abort(); }
}
