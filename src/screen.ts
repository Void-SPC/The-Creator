/**
 * The game is always drawn wide. When a phone is held upright (or the page cannot rotate),
 * the whole app is turned a quarter, so the player just tips the phone on its side.
 */
export const screen = {
  w: 1, h: 1, turned: false,
  /** Browser pixels to app pixels. */
  at(x: number, y: number): [number, number] { return this.turned ? [y, innerWidth - x] : [x, y]; },
  fit(app: HTMLElement) {
    this.turned = innerWidth / innerHeight < 0.85;
    this.w = this.turned ? innerHeight : innerWidth; this.h = this.turned ? innerWidth : innerHeight;
    const s = app.style; s.width = this.w + 'px'; s.height = this.h + 'px'; s.transform = this.turned ? `translateX(${innerWidth}px) rotate(90deg)` : '';
    s.setProperty('--u', Math.min(this.h / 923, this.w / 1560) + 'px');
  },
};
