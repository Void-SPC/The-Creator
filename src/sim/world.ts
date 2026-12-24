import { BRAWLERS, levelMul, type BrawlerId } from './brawlers.ts';
import { MAP_H, MAP_W, blocksShot, blocksWalk, expandMap, type MapDef, type Tile } from './maps.ts';

/**
 * The whole match, with no rendering, DOM or clock access: feed inputs, call step().
 * Everything random goes through `rand`, so a match replays exactly from its seed.
 */
export const DT = 1 / 60;
export const GOLD_TO_WIN = 10;
export const HOLD_TIME = 15;
export const MATCH_TIME = 210;
export const UNIT_R = 0.36;
export const AMMO = 3;
const RESPAWN = 4;
const TRAIN_EVERY = 24;
export const TRAIN_WARN = 3.2;
export const TRAIN_LEN = 12.2;
const TRAIN_SPEED = 13;

/** Gangs are 0 and 1. */
export type Team = number;
/** gold: hold ten nuggets. knock: best of three rounds, no returns. heist: crack their safe. */
export type Mode = 'gold' | 'knock' | 'heist';
export const TIME: Record<Mode, number> = { gold: 210, knock: 75, heist: 150 };
export const SAFE_HP = 26000;
export interface Input {
  mx: number; mz: number;
  /** Aim offset from the unit in tiles (direction and, for thrown attacks, distance). */
  ax: number; az: number;
  fire: boolean; super: boolean;
}
export const noInput = (): Input => ({ mx: 0, mz: 0, ax: 0, az: 0, fire: false, super: false });

export interface Unit {
  id: number; team: Team; brawler: BrawlerId; name: string; bot: boolean; level: number;
  x: number; z: number; vx: number; vz: number; face: number;
  hp: number; maxHp: number; ammo: number; charge: number; gold: number;
  alive: boolean; respawn: number; shield: number; stun: number; slow: number;
  sinceHurt: number; sinceAttack: number; reveal: number; cooldown: number; healTick: number;
  hidden: boolean; bush: boolean;
  /** Seconds of smoke left (Tuz) and of being locked shut (Harry). */
  smoke: number; fortress: number;
  burst: { left: number; t: number; dx: number; dz: number } | null;
  dash: { dx: number; dz: number; left: number; hit: number[] } | null;
  pull: { x: number; z: number; t: number } | null;
  kx: number; kz: number;
  /** Walking velocity, eased towards the stick. */
  wx: number; wz: number;
  input: Input;
  /** Hvat in the air: where from, where to. */
  leap: { sx: number; sz: number; x: number; z: number; t: number; time: number } | null;
  /** Dillo rolled into a ball: seconds left and heading. */
  roll: number; rx: number; rz: number; rolled: Record<number, number>;
  /** Marching to Tonk's music. */
  haste: number;
  kills: number; deaths: number; damage: number; healed: number; picked: number;
}
export interface Turret { safe?: boolean; id: number; owner: number; team: Team; x: number; z: number; hp: number; maxHp: number; cd: number; face: number; dmg: number; range: number; every: number }
export type ShotKind = 'bullet' | 'pellet' | 'rifle' | 'gear' | 'card' | 'coin' | 'lasso' | 'eagle' | 'turret' | 'note' | 'zap';
export interface Shot { id: number; kind: ShotKind; owner: number; team: Team; x: number; z: number; dx: number; dz: number; speed: number; r: number; dmg: number; farDmg: number; left: number; range: number; bounces: number; hit: number[]; back?: boolean; grow?: number; jumps?: number }
export type LobKind = 'dynamite' | 'keg' | 'bottle' | 'elixir' | 'storm';
export interface Lob { id: number; kind: LobKind; owner: number; team: Team; sx: number; sz: number; x: number; z: number; t: number; time: number; radius: number; dmg: number; heal: number; life: number }
export interface Zone { id: number; kind: 'elixir' | 'encore' | 'storm'; dmg: number; follow: number; owner: number; team: Team; x: number; z: number; radius: number; heal: number; left: number; tick: number }
export interface Nugget { id: number; x: number; z: number; fx: number; fz: number; t: number }

export type Ev =
  | { t: 'shot'; unit: number; kind: ShotKind | LobKind; x: number; z: number; dx: number; dz: number }
  | { t: 'hit'; x: number; z: number; target: number; dmg: number; by: number; kind: string }
  | { t: 'heal'; x: number; z: number; target: number; amount: number }
  | { t: 'spark'; x: number; z: number; kind: ShotKind }
  | { t: 'boom'; x: number; z: number; radius: number; kind: LobKind | 'barrel' | 'quake' | 'slam' | 'strike' }
  | { t: 'break'; x: number; z: number; tile: Tile }
  | { t: 'regrow'; x: number; z: number }
  | { t: 'death'; unit: number; by: number; x: number; z: number }
  | { t: 'spawn'; unit: number; x: number; z: number }
  | { t: 'mine'; id: number; x: number; z: number }
  | { t: 'pickup'; unit: number; x: number; z: number }
  | { t: 'super'; unit: number }
  | { t: 'smoke'; x: number; z: number }
  | { t: 'deflect'; x: number; z: number }
  | { t: 'charged'; unit: number }
  | { t: 'turret'; x: number; z: number; gone: boolean }
  | { t: 'lassoed'; unit: number; by: number }
  | { t: 'train'; phase: 'warn' | 'go' }
  | { t: 'hold'; team: Team | -1 }
  | { t: 'round'; winner: Team | -1; score: [number, number] }
  | { t: 'arc'; x: number; z: number; tx: number; tz: number }
  | { t: 'leap'; unit: number }
  | { t: 'end'; winner: Team | -1 };

export interface Seat { brawler: BrawlerId; name: string; team: Team; bot: boolean; level: number; skin?: number }
export interface Config { map: MapDef; seats: Seat[]; seed: number; training?: boolean; mode?: Mode }

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export class World {
  tiles: Tile[];
  units: Unit[] = [];
  turrets: Turret[] = [];
  shots: Shot[] = [];
  lobs: Lob[] = [];
  zones: Zone[] = [];
  nuggets: Nugget[] = [];
  events: Ev[] = [];
  time = 0;
  hold: { team: Team; left: number } | null = null;
  over: { winner: Team | -1 } | null = null;
  train = { t: TRAIN_EVERY - 6, x: -99, running: false, hit: [] as number[] };
  mineT = 3;
  readonly mine = { x: MAP_W / 2, z: MAP_H / 2 };
  private regrow: { i: number; t: number }[] = [];
  private nextId = 1;
  private seed: number;
  readonly cfg: Config;
  readonly mode: Mode;
  /** Knockout: rounds won, time left in the round and the pause between rounds. */
  rounds: [number, number] = [0, 0];
  roundT = 0;
  breakT = 0;

  constructor(cfg: Config) {
    this.cfg = cfg;
    this.seed = cfg.seed >>> 0 || 1;
    this.mode = cfg.mode ?? 'gold';
    this.tiles = expandMap(cfg.map);
    if (this.mode !== 'gold') this.tiles = this.tiles.map((t) => (t === 'X' ? '.' : t));
    for (const s of cfg.seats) {
      const maxHp = Math.round(BRAWLERS[s.brawler].hp * levelMul(s.level));
      const u: Unit = {
        id: this.nextId++, team: s.team, brawler: s.brawler, name: s.name, bot: s.bot, level: s.level,
        x: 0, z: 0, vx: 0, vz: 0, face: 0, hp: maxHp, maxHp, ammo: AMMO, charge: 0, gold: 0,
        alive: true, respawn: 0, shield: 1.5, stun: 0, slow: 0, sinceHurt: 9, sinceAttack: 9, reveal: 0, cooldown: 0, healTick: 0,
        hidden: false, bush: false, smoke: 0, fortress: 0, burst: null, dash: null, pull: null, kx: 0, kz: 0, wx: 0, wz: 0, input: noInput(),
        leap: null, roll: 0, rx: 0, rz: 0, rolled: {}, haste: 0, kills: 0, deaths: 0, damage: 0, healed: 0, picked: 0,
      };
      this.units.push(u);
      this.place(u);
    }
    if (this.mode === 'heist') for (const team of [0, 1]) {
      const x = MAP_W / 2, z = team === 0 ? MAP_H - 3.5 : 3.5;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) this.tiles[Math.floor(z + j) * MAP_W + Math.floor(x + i)] = '.';
      this.turrets.push({ safe: true, id: this.nextId++, owner: 0, team, x, z, hp: SAFE_HP, maxHp: SAFE_HP, cd: 0, face: team ? 0 : Math.PI, dmg: 0, range: 0, every: 1 });
    }
  }
  safeOf(team: Team) { return this.turrets.find((t) => t.safe && t.team === team); }
  aliveOf(team: Team) { let n = 0; for (const u of this.units) if (u.team === team && u.alive) n++; return n; }
  /** Seconds left on the clock. */
  get left() { return Math.max(0, TIME[this.mode] - (this.mode === 'knock' ? this.roundT : this.time)); }

  rand(): number {
    let t = (this.seed = (this.seed + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  tile(x: number, z: number): Tile {
    const i = Math.floor(x), j = Math.floor(z);
    return i < 0 || j < 0 || i >= MAP_W || j >= MAP_H ? '#' : this.tiles[j * MAP_W + i];
  }
  unit(id: number) { return this.units.find((u) => u.id === id); }
  teamGold(team: Team) { let n = 0; for (const u of this.units) if (u.team === team) n += u.gold; return n; }

  /** Can `team` see this unit? Sagebrush hides anyone who is quiet and not close. */
  visibleTo(u: Unit, team: Team): boolean {
    if (u.team === team || !u.hidden) return true;
    for (const o of this.units)
      if (o.team === team && o.alive && (o.x - u.x) ** 2 + (o.z - u.z) ** 2 < 2.2 ** 2) return true;
    return false;
  }

  private place(u: Unit) {
    const mates = this.units.filter((o) => o.team === u.team);
    u.x = MAP_W / 2 + (mates.indexOf(u) - 1) * 2.4;
    u.z = u.team === 0 ? MAP_H - 1.2 : 1.2;
    u.face = u.team === 0 ? Math.PI : 0;
  }

  step() {
    this.events.length = 0;
    if (this.over) return;
    this.time += DT;
    if (this.breakT > 0) { if ((this.breakT -= DT) <= 0) this.nextRound(); return; }
    for (const u of this.units) this.stepUnit(u);
    this.stepTurrets();
    this.stepShots();
    this.stepLobs();
    this.stepZones();
    if (!this.cfg.training) {
      if (this.mode === 'gold') this.stepGold(); else this.stepNuggets();
      if (this.mode === 'knock') this.stepKnock();
      if (this.mode === 'heist') this.stepHeist();
      if (this.over) return;
    }
    if (this.cfg.map.train) this.stepTrain();
    for (let k = this.regrow.length - 1; k >= 0; k--) {
      const g = this.regrow[k];
      const gx = (g.i % MAP_W) + 0.5, gz = Math.floor(g.i / MAP_W) + 0.5;
      if ((g.t -= DT) <= 0 && !this.units.some((u) => u.alive && Math.hypot(u.x - gx, u.z - gz) < 1.2)) {
        this.tiles[g.i] = 'T';
        this.events.push({ t: 'regrow', x: gx, z: gz });
        this.regrow.splice(k, 1);
      }
    }
  }

  // ---------------------------------------------------------------- units

  private stepUnit(u: Unit) {
    if (!u.alive) {
      if (this.mode === 'knock') return;
      if ((u.respawn -= DT) <= 0) {
        u.alive = true; u.hp = u.maxHp; u.ammo = AMMO; u.shield = 2; u.sinceHurt = 9; u.stun = u.slow = u.smoke = u.fortress = u.roll = u.haste = u.kx = u.kz = 0; u.leap = null;
        this.place(u);
        this.events.push({ t: 'spawn', unit: u.id, x: u.x, z: u.z });
      }
      return;
    }
    const def = BRAWLERS[u.brawler];
    const inp = u.input;
    u.shield = Math.max(0, u.shield - DT);
    u.stun = Math.max(0, u.stun - DT);
    u.slow = Math.max(0, u.slow - DT);
    u.reveal = Math.max(0, u.reveal - DT);
    u.cooldown = Math.max(0, u.cooldown - DT);
    u.smoke = Math.max(0, u.smoke - DT);
    u.fortress = Math.max(0, u.fortress - DT);
    u.haste = Math.max(0, u.haste - DT);
    u.sinceHurt += DT; u.sinceAttack += DT;
    if (!u.burst) u.ammo = Math.min(AMMO, u.ammo + DT / def.reload);

    // Resting heals.
    if (u.sinceHurt > 3 && u.sinceAttack > 3 && u.hp < u.maxHp) {
      if ((u.healTick += DT) >= 1) { u.healTick = 0; this.heal(u, u.maxHp * 0.14, null); }
    } else u.healTick = 0.6;

    const px = u.x, pz = u.z;
    if (u.pull) {
      const dx = u.pull.x - u.x, dz = u.pull.z - u.z, d = Math.hypot(dx, dz);
      u.pull.t -= DT;
      if (d < 0.35 || u.pull.t <= 0) u.pull = null;
      else { u.x += (dx / d) * 14 * DT; u.z += (dz / d) * 14 * DT; }
      this.collide(u);
    } else if (u.leap) this.stepLeap(u);
    else if (u.dash) this.stepDash(u);
    else if (u.roll > 0) this.stepRoll(u);
    else if (u.stun <= 0) {
      let mx = inp.mx, mz = inp.mz;
      const m = Math.hypot(mx, mz);
      if (m > 1) { mx /= m; mz /= m; }
      const sp = def.speed * (u.slow > 0 ? 0.6 : 1) * (u.smoke > 0 ? 1.2 : 1) * (u.fortress > 0 ? 0.45 : 1) * (u.haste > 0 ? 1.18 : 1);
      // A touch of weight: a tenth of a second to get going, less to stop.
      const g = 1 - Math.exp(-DT * (m > 0.05 ? 20 : 26)); u.wx += (mx * sp - u.wx) * g; u.wz += (mz * sp - u.wz) * g;
      u.x += u.wx * DT; u.z += u.wz * DT;
      if (u.sinceAttack > 0.4 && m > 0.1) u.face = Math.atan2(mx, mz);
    }
    if (u.stun > 0 || u.dash || u.roll > 0 || u.leap || u.pull) u.wx = u.wz = 0;
    if (u.kx || u.kz) {
      u.x += u.kx * DT; u.z += u.kz * DT;
      u.kx *= 0.88; u.kz *= 0.88;
      if (Math.abs(u.kx) + Math.abs(u.kz) < 0.2) u.kx = u.kz = 0;
    }
    if (!u.leap) this.collide(u);
    u.vx = (u.x - px) / DT; u.vz = (u.z - pz) / DT;

    u.bush = this.tile(u.x, u.z) === 'b';
    u.hidden = (u.bush || u.smoke > 0) && u.reveal <= 0;

    if (u.burst && u.stun <= 0) {
      const b = u.burst, a = def.attack;
      if ((b.t -= DT) <= 0 && a.kind === 'burst') {
        b.t = a.gap;
        const side = (b.left % 2 ? 1 : -1) * 0.09;
        this.shoot(u, 'bullet', b.dx, b.dz, a.speed, a.r, a.dmg, a.range, side);
        if (--b.left <= 0) u.burst = null;
      }
    }
    if (u.stun <= 0 && !u.dash && !u.pull && !u.burst && !u.leap && u.roll <= 0 && u.fortress <= 0 && u.cooldown <= 0) {
      if (inp.super && u.charge >= 1) this.castSuper(u);
      else if (inp.fire && u.ammo >= 1) this.attack(u);
    }
    inp.super = false;
  }

  private aim(u: Unit) {
    let { ax, az } = u.input;
    let d = Math.hypot(ax, az);
    if (d < 0.01) { ax = Math.sin(u.face); az = Math.cos(u.face); d = 1; }
    u.face = Math.atan2(ax, az);
    u.sinceAttack = 0; u.reveal = 1.4;
    return { dx: ax / d, dz: az / d, d };
  }

  private attack(u: Unit) {
    const a = BRAWLERS[u.brawler].attack;
    const { dx, dz, d } = this.aim(u);
    u.ammo -= 1;
    u.cooldown = 0.35;
    const sneak = u.smoke > 0 ? 2 : 1;
    u.smoke = 0;
    if (a.kind === 'burst') u.burst = { left: a.shots, t: 0, dx, dz };
    else if (a.kind === 'spread') {
      for (let i = 0; i < a.shots; i++) {
        const o = (i / (a.shots - 1) - 0.5) * a.arc, c = Math.cos(o), s = Math.sin(o);
        this.shoot(u, u.brawler === 'harry' ? 'coin' : 'pellet', dx * c - dz * s, dx * s + dz * c, a.speed * (0.94 + this.rand() * 0.12), a.r, a.dmg, a.range, 0, i > 0);
      }
    } else if (a.kind === 'cards') {
      for (let i = 0; i < a.shots; i++) {
        const o = (i / (a.shots - 1) - 0.5) * a.arc, c = Math.cos(o), s = Math.sin(o);
        this.shoot(u, 'card', dx * c - dz * s, dx * s + dz * c, a.speed, a.r, a.dmg * sneak, a.range, 0, i > 0);
      }
    } else if (a.kind === 'slide') {
      for (let i = 0; i < a.shots; i++) {
        const o = (i / (a.shots - 1) - 0.5) * a.arc, c = Math.cos(o), s = Math.sin(o);
        this.shoot(u, 'pellet', dx * c - dz * s, dx * s + dz * c, a.speed, a.r, a.dmg, a.range, 0, i > 0);
      }
      const m = Math.hypot(u.input.mx, u.input.mz);
      if (m > 0.2) { u.kx = (u.input.mx / m) * a.hop; u.kz = (u.input.mz / m) * a.hop; }
    } else if (a.kind === 'quake') {
      this.events.push({ t: 'shot', unit: u.id, kind: 'pellet', x: u.x, z: u.z, dx, dz }, { t: 'boom', x: u.x, z: u.z, radius: a.range, kind: 'quake' });
      this.blast(u, u.x, u.z, a.range, a.dmg * levelMul(u.level), 3.5, 'quake'); this.smash(u.x, u.z, a.range * 0.55, false);
    } else if (a.kind === 'wave') this.shoot(u, 'note', dx, dz, a.speed, a.r, a.dmg, a.range, 0).grow = a.grow;
    else if (a.kind === 'chain') this.shoot(u, 'zap', dx, dz, a.speed, a.r, a.dmg, a.range, 0).jumps = a.jumps;
    else if (a.kind === 'snipe') this.shoot(u, 'rifle', dx, dz, a.speed, a.r, a.dmg, a.range, 0).farDmg = a.farDmg * levelMul(u.level);
    else if (a.kind === 'bounce') this.shoot(u, 'gear', dx, dz, a.speed, a.r, a.dmg, a.range, 0).bounces = a.bounces;
    else {
      const r = clamp(d, 1, a.range);
      this.lob(u, a.heal ? 'bottle' : 'dynamite', u.x + dx * r, u.z + dz * r, a.time * (0.55 + (0.45 * r) / a.range), a.radius, a.dmg, a.heal, 0);
    }
  }

  private castSuper(u: Unit) {
    const s = BRAWLERS[u.brawler].super;
    const { dx, dz, d } = this.aim(u);
    u.charge = 0;
    u.cooldown = 0.45;
    this.events.push({ t: 'super', unit: u.id });
    switch (s.kind) {
      case 'lasso': this.shoot(u, 'lasso', dx, dz, 15, 0.32, s.dmg, s.range, 0); break;
      case 'eagle': this.shoot(u, 'eagle', dx, dz, s.speed, s.r, s.dmg, s.range, 0); break;
      case 'smoke':
        u.smoke = s.time; u.reveal = 0;
        this.events.push({ t: 'smoke', x: u.x, z: u.z });
        for (const o of this.units) if (o.team !== u.team && o.alive && Math.hypot(o.x - u.x, o.z - u.z) < s.radius) { this.hurt(o, s.dmg * levelMul(u.level), u, 'smoke'); o.slow = 1.5; }
        break;
      case 'fortress': u.fortress = s.time; u.stun = 0; u.slow = 0; break;
      case 'charge': u.dash = { dx, dz, left: s.range / s.speed, hit: [] }; u.shield = 0; break;
      case 'keg': { const r = clamp(d, 1, s.range); this.lob(u, 'keg', u.x + dx * r, u.z + dz * r, s.time, s.radius, s.dmg, 0, 0); break; }
      case 'elixir': { const r = clamp(d, 0, s.range); this.lob(u, 'elixir', u.x + dx * r, u.z + dz * r, s.time, s.radius, 0, s.heal, s.life); break; }
      case 'leap': {
        let r = clamp(d, 1, s.range);
        while (r > 0.1 && blocksWalk(this.tile(u.x + dx * r, u.z + dz * r))) r -= 0.25;
        u.leap = { sx: u.x, sz: u.z, x: clamp(u.x + dx * r, UNIT_R, MAP_W - UNIT_R), z: clamp(u.z + dz * r, UNIT_R, MAP_H - UNIT_R), t: 0, time: s.time };
        this.events.push({ t: 'leap', unit: u.id }); break;
      }
      case 'roll': u.roll = s.time; u.rx = dx; u.rz = dz; u.rolled = {}; break;
      case 'encore': this.zones = this.zones.filter((o) => o.kind !== 'encore' || o.owner !== u.id); this.zones.push({ id: this.nextId++, kind: 'encore', dmg: 0, follow: u.id, owner: u.id, team: u.team, x: u.x, z: u.z, radius: s.radius, heal: s.heal * levelMul(u.level), left: s.time, tick: 0 }); break;
      case 'storm': { const r = clamp(d, 1, s.range); this.lob(u, 'storm', u.x + dx * r, u.z + dz * r, s.time, s.radius, s.dmg, 0, s.life); break; }
      case 'turret': {
        let r = clamp(d, 0.6, s.place);
        while (r > 0.1 && blocksWalk(this.tile(u.x + dx * r, u.z + dz * r))) r -= 0.25;
        for (const o of this.turrets) if (o.owner === u.id) o.hp = 0;
        const m = levelMul(u.level);
        this.turrets.push({ id: this.nextId++, owner: u.id, team: u.team, x: u.x + dx * r, z: u.z + dz * r, hp: s.hp * m, maxHp: s.hp * m, cd: 0.6, face: Math.atan2(dx, dz), dmg: s.dmg * m, range: s.range, every: s.every });
        this.events.push({ t: 'turret', x: u.x + dx * r, z: u.z + dz * r, gone: false });
      }
    }
  }

  /** Everyone of the other gang in a circle, safes and turrets included. */
  private blast(u: Unit, x: number, z: number, r: number, dmg: number, push: number, kind: string) {
    const hit: Unit[] = [];
    for (const o of this.units) if (o.team !== u.team && o.alive && Math.hypot(o.x - x, o.z - z) < r + UNIT_R * 0.6 && this.clearShot(x, z, o.x, o.z)) { hit.push(o); this.hurt(o, dmg, u, kind); if (o.fortress <= 0) this.knock(o, x, z, push); }
    for (const t of this.turrets) if (t.team !== u.team && t.hp > 0 && Math.hypot(t.x - x, t.z - z) < r + (t.safe ? 0.8 : 0.3)) this.hurtTurret(t, dmg, u);
    return hit;
  }
  private stepLeap(u: Unit) {
    const l = u.leap!, s = BRAWLERS[u.brawler].super; l.t += DT;
    const k = Math.min(1, l.t / l.time); u.x = l.sx + (l.x - l.sx) * k; u.z = l.sz + (l.z - l.sz) * k; u.face = Math.atan2(l.x - l.sx, l.z - l.sz);
    if (k < 1) return;
    u.leap = null; if (s.kind !== 'leap') return;
    this.events.push({ t: 'boom', x: u.x, z: u.z, radius: s.radius, kind: 'slam' });
    // Light fingers: nuggets go straight from their pockets to his.
    for (const o of this.blast(u, u.x, u.z, s.radius, s.dmg * levelMul(u.level), 5, 'slam')) { const n = Math.min(s.steal, o.gold); if (n) { o.gold -= n; u.gold += n; u.picked += n; this.events.push({ t: 'pickup', unit: u.id, x: o.x, z: o.z }); } }
    this.smash(u.x, u.z, 0.8, false);
  }
  private stepRoll(u: Unit) {
    const s = BRAWLERS[u.brawler].super, inp = u.input; if (s.kind !== 'roll') { u.roll = 0; return; }
    u.roll = Math.max(0, u.roll - DT); u.reveal = 1; u.sinceAttack = 0;
    const m = Math.hypot(inp.mx, inp.mz);
    if (m > 0.1) { u.rx += (inp.mx / m) * DT * 5; u.rz += (inp.mz / m) * DT * 5; const l = Math.hypot(u.rx, u.rz) || 1; u.rx /= l; u.rz /= l; }
    const nx = u.x + u.rx * s.speed * DT, nz = u.z + u.rz * s.speed * DT;
    this.smash(nx + u.rx * 0.4, nz + u.rz * 0.4, 0.5, false);
    u.x = nx; u.z = nz; this.collide(u);
    // Off the wall like a billiard ball.
    const ex = u.x - nx, ez = u.z - nz, e = Math.hypot(ex, ez);
    if (e > 0.02) { const ax = ex / e, az = ez / e, k = u.rx * ax + u.rz * az; if (k < 0) { u.rx -= 2 * k * ax; u.rz -= 2 * k * az; } }
    u.face = Math.atan2(u.rx, u.rz);
    for (const o of this.units) if (o.team !== u.team && o.alive && Math.hypot(o.x - u.x, o.z - u.z) < 0.95 && this.time - (u.rolled[o.id] ?? -9) > 0.7) { u.rolled[o.id] = this.time; this.hurt(o, s.dmg * levelMul(u.level), u, 'roll'); if (o.fortress <= 0) this.knock(o, u.x, u.z, 8); }
    for (const t of this.turrets) if (t.team !== u.team && t.hp > 0 && Math.hypot(t.x - u.x, t.z - u.z) < (t.safe ? 1.35 : 0.8) && this.time - (u.rolled[t.id] ?? -9) > 0.7) { u.rolled[t.id] = this.time; this.hurtTurret(t, s.dmg * levelMul(u.level), u); const l = Math.hypot(u.x - t.x, u.z - t.z) || 1; u.rx = (u.x - t.x) / l; u.rz = (u.z - t.z) / l; }
  }

  private stepDash(u: Unit) {
    const s = BRAWLERS[u.brawler].super;
    const d = u.dash!;
    if (s.kind !== 'charge') { u.dash = null; return; }
    const nx = u.x + d.dx * s.speed * DT, nz = u.z + d.dz * s.speed * DT;
    this.smash(nx + d.dx * 0.5, nz + d.dz * 0.5, 0.6, true);
    u.x = nx; u.z = nz;
    const before = [u.x, u.z];
    this.collide(u);
    const stuck = Math.hypot(u.x - before[0], u.z - before[1]) > s.speed * DT * 0.8;
    for (const o of this.units) {
      if (o.team === u.team || !o.alive || d.hit.includes(o.id)) continue;
      if (Math.hypot(o.x - u.x, o.z - u.z) < 0.95) {
        d.hit.push(o.id);
        this.hurt(o, s.dmg * levelMul(u.level), u, 'charge');
        const side = Math.sign((o.x - u.x) * -d.dz + (o.z - u.z) * d.dx) || 1;
        if (o.fortress > 0) continue;
        o.kx = d.dx * 7 - d.dz * side * 6; o.kz = d.dz * 7 + d.dx * side * 6;
      }
    }
    for (const o of this.turrets)
      if (o.team !== u.team && !d.hit.includes(o.id) && Math.hypot(o.x - u.x, o.z - u.z) < 1) { d.hit.push(o.id); this.hurtTurret(o, s.dmg * 1.5, u); }
    u.reveal = 1; u.sinceAttack = 0;
    if ((d.left -= DT) <= 0 || stuck) u.dash = null;
  }

  /** Push a round body out of solid tiles and the arena edge. */
  private collide(u: { x: number; z: number }) {
    u.x = clamp(u.x, UNIT_R, MAP_W - UNIT_R);
    u.z = clamp(u.z, UNIT_R, MAP_H - UNIT_R);
    for (let pass = 0; pass < 2; pass++) {
      const cx = Math.floor(u.x), cz = Math.floor(u.z);
      for (let j = cz - 1; j <= cz + 1; j++)
        for (let i = cx - 1; i <= cx + 1; i++) {
          if (i < 0 || j < 0 || i >= MAP_W || j >= MAP_H || !blocksWalk(this.tiles[j * MAP_W + i])) continue;
          const nx = clamp(u.x, i, i + 1), nz = clamp(u.z, j, j + 1);
          const dx = u.x - nx, dz = u.z - nz, d2 = dx * dx + dz * dz;
          if (d2 >= UNIT_R * UNIT_R) continue;
          if (d2 > 1e-9) { const d = Math.sqrt(d2), p = (UNIT_R - d) / d; u.x += dx * p; u.z += dz * p; }
          else {
            // Centre is inside the tile: leave through the nearest open side.
            const sides = [
              { p: u.x - i, x: i - UNIT_R, z: u.z, t: this.tile(i - 0.5, u.z) }, { p: i + 1 - u.x, x: i + 1 + UNIT_R, z: u.z, t: this.tile(i + 1.5, u.z) },
              { p: u.z - j, x: u.x, z: j - UNIT_R, t: this.tile(u.x, j - 0.5) }, { p: j + 1 - u.z, x: u.x, z: j + 1 + UNIT_R, t: this.tile(u.x, j + 1.5) },
            ].filter((s) => !blocksWalk(s.t)).sort((a, b) => a.p - b.p);
            if (sides[0]) { u.x = sides[0].x; u.z = sides[0].z; }
          }
        }
    }
  }

  // ---------------------------------------------------------------- damage

  hurt(u: Unit, raw: number, by: Unit | null, kind: string) {
    if (!u.alive || u.shield > 0 || u.fortress > 0 || u.leap) return;
    const dmg = Math.round(raw * (u.roll > 0 ? 0.6 : 1));
    u.hp -= dmg; u.sinceHurt = 0; u.reveal = Math.max(u.reveal, 0.8);
    this.events.push({ t: 'hit', x: u.x, z: u.z, target: u.id, dmg, by: by?.id ?? 0, kind });
    if (by && by.team !== u.team) { by.damage += dmg; this.addCharge(by, dmg); }
    if (u.hp > 0) return;
    u.hp = 0; u.alive = false; u.smoke = u.fortress = u.roll = u.haste = 0; u.leap = null; u.respawn = RESPAWN; u.deaths++;
    u.burst = u.dash = u.pull = null; u.vx = u.vz = 0;
    if (by && by !== u) by.kills++;
    this.events.push({ t: 'death', unit: u.id, by: by?.id ?? 0, x: u.x, z: u.z });
    for (let i = 0; i < u.gold; i++) this.dropNugget(u.x, u.z, 0.5 + this.rand() * 1.1);
    u.gold = 0;
  }
  private addCharge(u: Unit, amount: number) {
    if (u.charge >= 1) return;
    u.charge = Math.min(1, u.charge + amount / (BRAWLERS[u.brawler].superNeed * levelMul(u.level)));
    if (u.charge >= 1) this.events.push({ t: 'charged', unit: u.id });
  }
  private heal(u: Unit, amount: number, by: Unit | null) {
    const n = Math.round(Math.min(amount, u.maxHp - u.hp));
    if (n <= 0) return;
    u.hp += n;
    this.events.push({ t: 'heal', x: u.x, z: u.z, target: u.id, amount: n });
    if (by) { by.healed += n; if (by !== u) this.addCharge(by, n * 0.6); }
  }
  private hurtTurret(t: Turret, dmg: number, by: Unit | null) {
    t.hp -= dmg;
    this.events.push({ t: 'hit', x: t.x, z: t.z, target: t.id, dmg: Math.round(dmg), by: by?.id ?? 0, kind: 'turret' });
    if (by) { this.addCharge(by, dmg * (t.safe ? 0.35 : 0.5)); if (t.safe) by.damage += Math.round(dmg); }
  }

  /** Break crates and set off barrels in a circle. `rock` also breaks stone. */
  private smash(x: number, z: number, r: number, rock: boolean) {
    for (let j = Math.floor(z - r); j <= z + r; j++)
      for (let i = Math.floor(x - r); i <= x + r; i++) {
        if (i < 0 || j < 0 || i >= MAP_W || j >= MAP_H) continue;
        const dx = x - clamp(x, i, i + 1), dz = z - clamp(z, j, j + 1);
        if (dx * dx + dz * dz > r * r) continue;
        const k = j * MAP_W + i, t = this.tiles[k];
        if (t === 'T') this.barrel(k, null);
        else if (t === 'C' || t === 'F' || (rock && (t === '#' || t === 'K' || t === 'b'))) {
          this.tiles[k] = '.';
          this.events.push({ t: 'break', x: i + 0.5, z: j + 0.5, tile: t });
        }
      }
  }

  private barrel(k: number, by: Unit | null) {
    const x = (k % MAP_W) + 0.5, z = Math.floor(k / MAP_W) + 0.5;
    this.tiles[k] = '.';
    this.regrow.push({ i: k, t: 18 });
    this.events.push({ t: 'break', x, z, tile: 'T' });
    this.events.push({ t: 'boom', x, z, radius: 1.9, kind: 'barrel' });
    // Powder has no friends: it hurts both gangs.
    for (const u of this.units) if (u.alive && Math.hypot(u.x - x, u.z - z) < 1.9 + UNIT_R) { this.hurt(u, 1200, by, 'barrel'); this.knock(u, x, z, 8); }
    this.smash(x, z, 1.4, false);
  }
  private knock(u: Unit, x: number, z: number, f: number) {
    const dx = u.x - x, dz = u.z - z, d = Math.hypot(dx, dz) || 1;
    u.kx = (dx / d) * f; u.kz = (dz / d) * f;
  }

  // ---------------------------------------------------------------- projectiles

  private shoot(u: Unit, kind: ShotKind, dx: number, dz: number, speed: number, r: number, dmg: number, range: number, side: number, quiet = false): Shot {
    const m = levelMul(u.level);
    const s: Shot = { id: this.nextId++, kind, owner: u.id, team: u.team, x: u.x + dx * 0.35 - dz * side, z: u.z + dz * 0.35 + dx * side, dx, dz, speed, r, dmg: dmg * m, farDmg: dmg * m, left: range - 0.35, range, bounces: 0, hit: [] };
    this.shots.push(s);
    u.sinceAttack = 0; u.reveal = 1.4;
    if (!quiet) this.events.push({ t: 'shot', unit: u.id, kind, x: s.x, z: s.z, dx, dz });
    return s;
  }
  private lob(u: Unit, kind: LobKind, x: number, z: number, time: number, radius: number, dmg: number, heal: number, life: number) {
    const m = levelMul(u.level);
    x = clamp(x, 0.3, MAP_W - 0.3); z = clamp(z, 0.3, MAP_H - 0.3);
    this.lobs.push({ id: this.nextId++, kind, owner: u.id, team: u.team, sx: u.x, sz: u.z, x, z, t: 0, time, radius, dmg: dmg * m, heal: heal * m, life });
    const d = Math.hypot(x - u.x, z - u.z) || 1;
    this.events.push({ t: 'shot', unit: u.id, kind, x: u.x, z: u.z, dx: (x - u.x) / d, dz: (z - u.z) / d });
  }

  private stepShots() {
    for (let k = this.shots.length - 1; k >= 0; k--) {
      const s = this.shots[k];
      const steps = Math.ceil((s.speed * DT) / 0.15);
      let dead = false;
      for (let i = 0; i < steps && !dead; i++) dead = this.moveShot(s, (s.speed * DT) / steps);
      if (dead) this.shots.splice(k, 1);
    }
  }

  private moveShot(s: Shot, d: number): boolean {
    const ox = s.x, oz = s.z;
    const owner = this.unit(s.owner) ?? null;
    if (s.back) {
      // Cards fly home, wherever their owner is now, and home is through walls.
      if (!owner?.alive) return true;
      const hx = owner.x - s.x, hz = owner.z - s.z, h = Math.hypot(hx, hz);
      if (h < 0.4) return true;
      s.dx = hx / h; s.dz = hz / h; s.left = 1;
    }
    s.x += s.dx * d; s.z += s.dz * d; s.left -= d;
    if (s.grow) s.r += (s.grow / s.range) * d;
    if (s.kind !== 'eagle' && !s.back) {
      const out = s.x < 0 || s.z < 0 || s.x >= MAP_W || s.z >= MAP_H;
      const t = this.tile(s.x, s.z);
      if (out || blocksShot(t)) {
        if (t === 'T' && !out) { this.barrel(Math.floor(s.z) * MAP_W + Math.floor(s.x), owner); return true; }
        this.events.push({ t: 'spark', x: ox, z: oz, kind: s.kind });
        if (s.kind === 'card' && !s.back) { s.x = ox; s.z = oz; s.back = true; s.hit.length = 0; return false; }
        if (s.bounces > 0) {
          s.bounces--;
          const hitX = this.solidShot(s.x, oz), hitZ = this.solidShot(ox, s.z);
          if (hitX || !hitZ) s.dx = -s.dx;
          if (hitZ || !hitX) s.dz = -s.dz;
          s.x = ox; s.z = oz; s.hit.length = 0;
          s.left = Math.max(s.left, 3);
          return false;
        }
        return true;
      }
    }
    for (const u of this.units) {
      if (u.team === s.team || !u.alive || s.hit.includes(u.id)) continue;
      const rr = s.r + UNIT_R + 0.04;
      if ((u.x - s.x) ** 2 + (u.z - s.z) ** 2 > rr * rr) continue;
      s.hit.push(u.id);
      if (u.fortress > 0 && s.kind !== 'eagle' && s.kind !== 'lasso') {
        this.events.push({ t: 'deflect', x: s.x, z: s.z });
        if (s.back) return true;
        // Bounce it back at whoever fired, now on our side.
        const tx = (owner?.x ?? s.x - s.dx) - s.x, tz = (owner?.z ?? s.z - s.dz) - s.z, tl = Math.hypot(tx, tz) || 1;
        const kind = s.kind === 'card' ? 'bullet' : s.kind;
        this.shots.push({ ...s, id: this.nextId++, kind, owner: u.id, team: u.team, dx: tx / tl, dz: tz / tl, left: Math.max(4, s.range * 0.8), dmg: s.dmg * 0.7, farDmg: s.farDmg * 0.7, bounces: 0, hit: [] });
        return true;
      }
      const far = clamp((s.range - s.left) / s.range, 0, 1);
      const shielded = u.shield > 0 || u.fortress > 0;
      this.hurt(u, s.dmg + (s.farDmg - s.dmg) * far, owner, s.kind);
      if (s.kind === 'card' || s.kind === 'note') continue;
      if (s.jumps) this.chain(s, u, owner);
      if (s.kind === 'eagle') { u.reveal = 3; this.knock(u, u.x - s.dx, u.z - s.dz, 5); continue; }
      if (s.kind === 'lasso' && u.alive && !shielded && owner?.alive) {
        const sup = BRAWLERS.marta.super;
        u.pull = { x: owner.x + s.dx * 0.95, z: owner.z + s.dz * 0.95, t: 0.7 };
        u.stun = sup.kind === 'lasso' ? sup.stun : 1;
        u.burst = u.dash = null;
        this.events.push({ t: 'lassoed', unit: u.id, by: owner.id });
      }
      return true;
    }
    for (const t of this.turrets) {
      if (t.team === s.team || s.hit.includes(t.id) || (t.x - s.x) ** 2 + (t.z - s.z) ** 2 > (s.r + (t.safe ? 0.85 : 0.45)) ** 2) continue;
      s.hit.push(t.id);
      this.hurtTurret(t, s.dmg, owner);
      if (s.kind !== 'eagle' && s.kind !== 'card' && s.kind !== 'note') return true;
    }
    if (s.kind === 'card' && s.left <= 0 && !s.back) { s.back = true; s.hit.length = 0; return false; }
    return s.left <= 0;
  }
  /** The spark hops on, weaker with every hop. */
  private chain(s: Shot, from: Unit, owner: Unit | null) {
    const a = owner && BRAWLERS[owner.brawler].attack, leap = a && a.kind === 'chain' ? a.leap : 3; let cur = from, dmg = s.dmg;
    for (let i = 0; i < s.jumps!; i++) {
      let next: Unit | null = null, bd = leap;
      for (const o of this.units) { const d = Math.hypot(o.x - cur.x, o.z - cur.z); if (o.team !== s.team && o.alive && !s.hit.includes(o.id) && d < bd) { bd = d; next = o; } }
      if (!next) break;
      dmg *= 0.6; s.hit.push(next.id); this.events.push({ t: 'arc', x: cur.x, z: cur.z, tx: next.x, tz: next.z }); this.hurt(next, dmg, owner, 'zap'); cur = next;
    }
  }
  private solidShot(x: number, z: number) { return x < 0 || z < 0 || x >= MAP_W || z >= MAP_H || blocksShot(this.tile(x, z)); }

  private stepLobs() {
    for (let k = this.lobs.length - 1; k >= 0; k--) {
      const l = this.lobs[k];
      if ((l.t += DT) < l.time) continue;
      this.lobs.splice(k, 1);
      const owner = this.unit(l.owner) ?? null;
      this.events.push({ t: 'boom', x: l.x, z: l.z, radius: l.radius, kind: l.kind });
      if (l.kind === 'elixir') { this.zones.push({ id: this.nextId++, kind: 'elixir', dmg: 0, follow: 0, owner: l.owner, team: l.team, x: l.x, z: l.z, radius: l.radius, heal: l.heal, left: l.life, tick: 0 }); continue; }
      if (l.kind === 'storm') { this.zones.push({ id: this.nextId++, kind: 'storm', dmg: l.dmg, follow: 0, owner: l.owner, team: l.team, x: l.x, z: l.z, radius: l.radius, heal: 0, left: l.life, tick: 0.1 }); continue; }
      for (const u of this.units) {
        if (!u.alive || Math.hypot(u.x - l.x, u.z - l.z) > l.radius + UNIT_R * 0.7) continue;
        if (u.team !== l.team) { this.hurt(u, l.dmg, owner, l.kind); if (l.kind === 'keg') this.knock(u, l.x, l.z, 11); }
        else if (l.heal) this.heal(u, u.id === l.owner ? l.heal * 0.5 : l.heal, owner);
      }
      for (const t of this.turrets) if (t.team !== l.team && t.hp > 0 && Math.hypot(t.x - l.x, t.z - l.z) < l.radius + (t.safe ? 0.7 : 0.3)) this.hurtTurret(t, l.dmg, owner);
      if (l.kind === 'keg') this.smash(l.x, l.z, l.radius * 0.8, true);
      else if (l.kind === 'dynamite') this.smash(l.x, l.z, 0.7, false);
    }
  }

  private stepZones() {
    for (let k = this.zones.length - 1; k >= 0; k--) {
      const z = this.zones[k], owner = this.unit(z.owner) ?? null;
      if (z.follow) { if (!owner?.alive) { this.zones.splice(k, 1); continue; } z.x = owner.x; z.z = owner.z; }
      const tick = (z.tick -= DT) <= 0;
      if (tick) z.tick = 0.5;
      if (tick && z.kind === 'storm') for (let i = 0; i < 2; i++) { const a = this.rand() * 6.283, r = Math.sqrt(this.rand()) * z.radius * 0.8; this.events.push({ t: 'boom', x: z.x + Math.cos(a) * r, z: z.z + Math.sin(a) * r, radius: 0.9, kind: 'strike' }); }
      for (const u of this.units) {
        if (!u.alive || Math.hypot(u.x - z.x, u.z - z.z) > z.radius) continue;
        if (u.team !== z.team) { u.slow = 0.2; if (tick && z.dmg) this.hurt(u, z.dmg, owner, 'storm'); }
        else if (z.kind !== 'storm') { if (z.kind === 'encore') u.haste = 0.25; if (tick) this.heal(u, z.heal / 2, owner); }
      }
      if (tick && z.dmg) for (const t of this.turrets) if (t.team !== z.team && t.hp > 0 && Math.hypot(t.x - z.x, t.z - z.z) < z.radius + 0.5) this.hurtTurret(t, z.dmg, owner);
      if ((z.left -= DT) <= 0) this.zones.splice(k, 1);
    }
  }

  private stepTurrets() {
    for (let k = this.turrets.length - 1; k >= 0; k--) {
      const t = this.turrets[k];
      if (t.safe) continue;
      const owner = this.unit(t.owner)!;
      if (t.hp <= 0) { this.turrets.splice(k, 1); this.events.push({ t: 'turret', x: t.x, z: t.z, gone: true }); continue; }
      let best: Unit | null = null, bd = t.range;
      for (const u of this.units) {
        if (u.team === t.team || !u.alive || u.hidden) continue;
        const d = Math.hypot(u.x - t.x, u.z - t.z);
        if (d < bd && this.clearShot(t.x, t.z, u.x, u.z)) { bd = d; best = u; }
      }
      t.cd -= DT;
      if (!best) continue;
      t.face = Math.atan2(best.x - t.x, best.z - t.z);
      if (t.cd > 0) continue;
      t.cd = t.every;
      const a = t.face + (this.rand() - 0.5) * 0.1, dx = Math.sin(a), dz = Math.cos(a);
      this.shots.push({ id: this.nextId++, kind: 'turret', owner: owner.id, team: t.team, x: t.x + dx * 0.5, z: t.z + dz * 0.5, dx, dz, speed: 13, r: 0.1, dmg: t.dmg, farDmg: t.dmg, left: t.range, range: t.range, bounces: 0, hit: [] });
      this.events.push({ t: 'shot', unit: 0, kind: 'turret', x: t.x + dx * 0.6, z: t.z + dz * 0.6, dx, dz });
    }
  }

  clearShot(x0: number, z0: number, x1: number, z1: number, test: (t: Tile) => boolean = blocksShot): boolean {
    const d = Math.hypot(x1 - x0, z1 - z0), n = Math.ceil(d / 0.2);
    for (let i = 1; i < n; i++) if (test(this.tile(x0 + ((x1 - x0) * i) / n, z0 + ((z1 - z0) * i) / n))) return false;
    return true;
  }

  // ---------------------------------------------------------------- objective

  private dropNugget(x: number, z: number, dist: number): Nugget {
    let fx = x, fz = z;
    for (let k = 0; k < 12; k++) {
      const a = this.rand() * Math.PI * 2;
      fx = clamp(x + Math.cos(a) * dist, 0.4, MAP_W - 0.4); fz = clamp(z + Math.sin(a) * dist, 0.4, MAP_H - 0.4);
      if (!blocksWalk(this.tile(fx, fz)) && this.clearShot(x, z, fx, fz, blocksWalk)) break;
      fx = x; fz = z;
    }
    const n: Nugget = { id: this.nextId++, x: fx, z: fz, fx: x, fz: z, t: 0 };
    this.nuggets.push(n);
    return n;
  }

  private stepGold() {
    if ((this.mineT -= DT) <= 0 && this.nuggets.length < 14) {
      this.mineT = 6.5;
      const n = this.dropNugget(this.mine.x, this.mine.z, 0.9 + this.rand() * 0.7);
      this.events.push({ t: 'mine', id: n.id, x: n.x, z: n.z });
    }
    this.stepNuggets();
    if (this.over) return;
    const a = this.teamGold(0), b = this.teamGold(1);
    const lead: Team | -1 = a >= GOLD_TO_WIN && a > b ? 0 : b >= GOLD_TO_WIN && b > a ? 1 : -1;
    if (lead === -1) { if (this.hold) { this.hold = null; this.events.push({ t: 'hold', team: -1 }); } }
    else if (this.hold?.team !== lead) { this.hold = { team: lead, left: HOLD_TIME }; this.events.push({ t: 'hold', team: lead }); }
    else if ((this.hold.left -= DT) <= 0) return this.finish(lead);
    if (this.time >= MATCH_TIME && !this.hold) this.finish(a > b ? 0 : b > a ? 1 : -1);
  }
  private stepNuggets() {
    for (let k = this.nuggets.length - 1; k >= 0; k--) {
      const n = this.nuggets[k];
      if ((n.t += DT) < 0.55) continue;
      let best: Unit | null = null, bd = 0.8;
      for (const u of this.units) {
        const d = Math.hypot(u.x - n.x, u.z - n.z);
        if (u.alive && d < bd) { bd = d; best = u; }
      }
      if (!best) continue;
      best.gold++; best.picked++;
      this.nuggets.splice(k, 1);
      this.events.push({ t: 'pickup', unit: best.id, x: n.x, z: n.z });
    }
  }

  private stepKnock() {
    this.roundT += DT;
    const a = this.aliveOf(0), b = this.aliveOf(1), late = this.roundT >= TIME.knock;
    if (a && b && !late) return;
    const hp = (t: Team) => this.units.reduce((n, u) => n + (u.team === t && u.alive ? 1 + u.hp / u.maxHp : 0), 0);
    const w: Team | -1 = hp(0) > hp(1) ? 0 : hp(1) > hp(0) ? 1 : -1;
    if (w >= 0) this.rounds[w]++; else { this.rounds[0]++; this.rounds[1]++; }
    this.events.push({ t: 'round', winner: w, score: [...this.rounds] });
    const [p, q] = this.rounds;
    if (Math.max(p, q) >= 2 && p !== q) this.finish(p > q ? 0 : 1); else if (p >= 2 && q >= 2) this.finish(-1);
    else this.breakT = 2.4;
  }
  private nextRound() {
    this.breakT = this.roundT = 0; this.shots.length = this.lobs.length = this.zones.length = this.turrets.length = this.nuggets.length = 0;
    for (const u of this.units) {
      Object.assign(u, { alive: true, hp: u.maxHp, ammo: AMMO, shield: 1.5, stun: 0, slow: 0, smoke: 0, fortress: 0, roll: 0, haste: 0, leap: null, kx: 0, kz: 0, burst: null, dash: null, pull: null, sinceHurt: 9, reveal: 0 });
      this.place(u); this.events.push({ t: 'spawn', unit: u.id, x: u.x, z: u.z });
    }
  }

  private stepHeist() {
    const a = this.safeOf(0)!, b = this.safeOf(1)!;
    if (a.hp > 0 && b.hp > 0 && this.time < TIME.heist) { for (const u of this.units) if (u.alive) for (const s of [a, b]) { const d = Math.hypot(u.x - s.x, u.z - s.z); if (d < 1.15 && d > 0.001) { u.x = s.x + ((u.x - s.x) / d) * 1.15; u.z = s.z + ((u.z - s.z) / d) * 1.15; } } return; }
    this.finish(a.hp > b.hp ? 0 : b.hp > a.hp ? 1 : -1);
  }

  private finish(winner: Team | -1) { this.over = { winner }; this.events.push({ t: 'end', winner }); }

  private stepTrain() {
    const tr = this.train, before = tr.t;
    tr.t -= DT;
    if (!tr.running) {
      if (before > TRAIN_WARN && tr.t <= TRAIN_WARN) this.events.push({ t: 'train', phase: 'warn' });
      if (tr.t > 0) return;
      tr.running = true; tr.x = -6; tr.hit = [];
      this.events.push({ t: 'train', phase: 'go' });
    }
    tr.x += TRAIN_SPEED * DT;
    const cz = MAP_H / 2;
    for (const u of this.units) {
      if (!u.alive || tr.hit.includes(u.id) || Math.abs(u.z - cz) > 0.85 || u.x > tr.x + 0.3 || u.x < tr.x - TRAIN_LEN) continue;
      tr.hit.push(u.id);
      u.shield = 0;
      this.hurt(u, 2600, null, 'train');
      u.kz = (u.z >= cz ? 1 : -1) * 14; u.kx = 5;
    }
    for (const t of this.turrets) if (!t.safe && Math.abs(t.z - cz) < 1 && t.x < tr.x && t.x > tr.x - TRAIN_LEN) t.hp = 0;
    if (tr.x > MAP_W + TRAIN_LEN + 6) { tr.running = false; tr.x = -99; tr.t = TRAIN_EVERY; }
  }
}
