import * as THREE from 'three';
import './ui/style.css';
import { BRAWLER_IDS } from './sim/brawlers.ts';
import { CELL, brawlerGeometry } from './models/library.ts';
import { Pictures, Stage } from './render/stage.ts';
import { Sound } from './audio.ts';
import { Battle } from './battle.ts';
import { loadSave, settle, storeSave } from './meta.ts';
import { screen } from './screen.ts';
import { bio, modeName, setLang, t, type Key } from './text.ts';
import { Screens } from './ui/screens.ts';

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const save = loadSave(), sound = new Sound(); setLang(save.lang); sound.vol = { sfx: save.sfx, music: save.music };
const app = $('app'), gl = $<HTMLCanvasElement>('gl'), over = $<HTMLCanvasElement>('over'), pen = over.getContext('2d')!;
$('load-title').textContent = t('title'); $('load-text').textContent = t('loading');

let renderer: THREE.WebGLRenderer;
try { renderer = new THREE.WebGLRenderer({ canvas: gl, antialias: true, powerPreference: 'high-performance' }); } catch (e) { $('load-text').textContent = t('nogl'); throw e; }
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.NoToneMapping;

// ---------------------------------------------------------------- sharpness

/** "Sharpest" always draws every pixel of the display. The others may step down a little when frames get slow. */
const PRESET = { low: { max: 1.25, floor: 0.9, cell: CELL.battleLite, hero: 0.034 }, mid: { max: 2, floor: 1.25, cell: CELL.battleMid, hero: CELL.heroLite }, high: { max: 3, floor: 3, cell: CELL.battle, hero: CELL.hero } };
const preset = () => PRESET[save.quality] ?? PRESET.mid;
let ratio = 1, slow = 0, frames = 0, battle: Battle | null = null, turning = 0;
const stage = new Stage(renderer), pics = new Pictures(renderer);
function quality() { ratio = Math.min(devicePixelRatio, preset().max); stage.cells = [CELL.battleMid, preset().hero]; resize(); }
function resize() {
  screen.fit(app); document.documentElement.classList.toggle('turned', screen.turned);
  renderer.setPixelRatio(ratio); renderer.setSize(screen.w, screen.h, false);
  const k = Math.min(3, devicePixelRatio); over.width = screen.w * k; over.height = screen.h * k; stage.resize(); battle?.view.resize(); ui?.tags();
}
addEventListener('resize', resize);
addEventListener('pointerdown', () => { sound.wake(); if (matchMedia('(pointer: coarse)').matches && !turning) { turning = 1; document.documentElement.requestFullscreen?.().then(() => (window.screen.orientation as unknown as { lock?(o: string): Promise<void> }).lock?.('landscape')).catch(() => {}); } }, true);
addEventListener('keydown', () => sound.wake(), true);
document.addEventListener('visibilitychange', () => sound.pause(document.hidden));
app.addEventListener('contextmenu', (e) => { if ((e.target as HTMLElement).tagName !== 'INPUT') e.preventDefault(); });

// ---------------------------------------------------------------- battle

const bar = (k: number) => { document.querySelector<HTMLElement>('#loading em')!.style.width = Math.round(k * 100) + '%'; };
const curtain = () => { const L = $('loading'); L.classList.add('out'); setTimeout(() => { if (L.classList.contains('out')) L.hidden = true; }, 320); };
async function play(training: boolean) {
  sound.wake(); battle?.dispose();
  const b = (battle = new Battle({ renderer, pen, save, sound, training, hq: save.quality !== 'low', cell: preset().cell, finish: (r) => { const g = settle(save, r); storeSave(save); leave(); ui.result(r, g); } }));
  const L = $('loading'), pic = (i: number) => { const s = b.seats[i]; return `<div class="card ${s.team ? 'f' : ''}"><img alt="" data-pic="${s.brawler}:${s.skin ?? 0}"><div class="nm t">${bio(s.brawler, 'name')}</div></div>`; };
  L.hidden = false; L.className = 'fight'; bar(0); $('load-title').textContent = training ? t('tryout') : modeName(b.mode); $('load-text').textContent = t(('tip' + (1 + Math.floor(Math.random() * 4))) as Key);
  $('load-teams').innerHTML = training ? pic(0) : b.mode === 'last' ? b.seats.map((_, i) => pic(i)).join('') : `${[0, 1, 2].map(pic).join('')}<b class="t">${t('versus')}</b>${[3, 4, 5].map(pic).join('')}`;
  ui.hide(); ui.paint(L); await new Promise((r) => setTimeout(r, 60));
  await b.view.load(bar); if (battle !== b) return; b.view.resize(); b.start(); curtain();
}
function leave() { battle?.dispose(); battle = null; pen.setTransform(1, 0, 0, 1, 0, 0); pen.clearRect(0, 0, over.width, over.height); sound.mode = 'menu'; }
$('leave').onclick = () => { sound.play('click'); leave(); ui.draw(true); };

const ui: Screens = new Screens({ save, stage, pics, play: (tr) => void play(tr), say: (n, g = 1) => sound.play(n, g), quality, volume: () => { sound.vol = { sfx: save.sfx, music: save.music }; sound.setVol(); } });

// Spin or poke the fighter on the menu screens.
let held = false, px = 0, moved = 0;
gl.addEventListener('pointerdown', (e) => { if (battle) return; held = true; px = screen.at(e.clientX, e.clientY)[0]; moved = 0; });
addEventListener('pointermove', (e) => { if (!held) return; const x = screen.at(e.clientX, e.clientY)[0]; stage.drag(x - px); moved += Math.abs(x - px); px = x; });
addEventListener('pointerup', () => { if (held && moved < 8 && !battle && ui.live) ui.poke(); held = false; });

// ---------------------------------------------------------------- loop

let last = performance.now();
function loop(at: number) {
  requestAnimationFrame(loop);
  const raw = (at - last) / 1000, dt = Math.min(0.1, raw); last = at;
  if (battle) battle.frame(dt); else if (ui.live) { stage.frame(dt); ui.tags(); } else return;
  if (raw < 0.25) { slow += raw; if (++frames >= 60) { const avg = slow / frames, p = preset(); frames = slow = 0; if (avg > 0.024 && ratio > p.floor && save.quality !== 'high') { ratio = Math.max(p.floor, ratio * 0.85); resize(); } } }
}
async function boot() {
  quality(); await document.fonts.load('900 40px Rubik', 'PЫع').catch(() => {});
  let n = 0; await Promise.all(BRAWLER_IDS.map((i) => brawlerGeometry(i, CELL.battleMid).then(() => bar(++n / 8))));
  ui.draw(true); await new Promise((r) => setTimeout(r, 80)); curtain(); requestAnimationFrame(loop); (window as unknown as { ready: number }).ready = 1;
}
if (import.meta.env.DEV) Object.assign(window, { dbg: { get battle() { return battle; }, save, renderer, play, ui, stage } });
void boot();
