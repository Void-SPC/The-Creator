import { BRAWLERS } from './brawlers.ts';
import { MAP_H, MAP_W, blocksWalk } from './maps.ts';
import { AMMO, TRAIN_WARN, UNIT_R, World, type Turret, type Unit } from './world.ts';

/** One driver per bot. `skill` runs from 0 (greenhorn) to 1 (gunslinger). */
export class Bot {
  private think = 0;
  private path: [number, number][] = [];
  private foe: Unit | null = null;
  private strafe = 1;
  private strafeT = 0;
  private aimLag = 0;
  private fleeing = false;
  private safe: Turret | null = null;
  private crate: [number, number] | null = null;
  private readonly world: World;
  readonly me: Unit;
  private readonly skill: number;
  private readonly passive: boolean;

  constructor(world: World, me: Unit, skill: number, passive = false) {
    this.world = world; this.me = me; this.skill = skill; this.passive = passive;
    this.think = world.rand() * 0.3;
  }

  update(dt: number) {
    const w = this.world, me = this.me, inp = me.input;
    inp.fire = false; inp.super = false; inp.mx = inp.mz = 0;
    if (!me.alive) { this.path = []; this.foe = null; return; }
    if (this.passive) return;
    if ((this.think -= dt) <= 0) { this.think = 0.22 + w.rand() * 0.12; this.decide(); }
    if ((this.strafeT -= dt) <= 0) { this.strafeT = 0.5 + w.rand() * 1.1; this.strafe = w.rand() < 0.5 ? -1 : 1; }
    this.walk();
    this.fight(dt);
  }

  private reach() { const a = BRAWLERS[this.me.brawler].attack; return a.kind === 'bounce' ? 7.5 : a.range; }

  private decide() {
    const w = this.world, me = this.me;
    const foes = w.units.filter((u) => u.team !== me.team && u.alive && w.visibleTo(u, me.team));
    const old = this.foe;
    this.foe = null;
    let best = Infinity;
    for (const f of foes) {
      const s = Math.hypot(f.x - me.x, f.z - me.z) + (f.hp / f.maxHp) * 2.5 - f.gold * 0.4 - (f === old ? 1 : 0);
      if (s < best) { best = s; this.foe = f; }
    }
    if (this.foe !== old) this.aimLag = 0.45 - this.skill * 0.35;

    const hp = me.hp / me.maxHp;
    if (hp < 0.32) this.fleeing = true;
    if (hp > 0.75) this.fleeing = false;
    const home: [number, number] = [MAP_W / 2 + (me.id % 3 - 1) * 3, me.team === 0 ? MAP_H - 2.5 : 2.5];
    const side = me.team === 0 ? 1 : -1;
    const ours = w.hold?.team === me.team, theirs = !!w.hold && !ours;
    let goal: [number, number];

    const loot = w.nuggets.filter((n) => n.t > 0.3).sort((a, b) => Math.hypot(a.x - me.x, a.z - me.z) - Math.hypot(b.x - me.x, b.z - me.z))[0];
    const near = this.foe ? Math.hypot(this.foe.x - me.x, this.foe.z - me.z) : 99;
    const safe = w.mode === 'heist' ? w.safeOf(1 - me.team) : undefined, own = w.mode === 'heist' ? w.safeOf(me.team) : undefined;
    this.safe = safe && Math.hypot(safe.x - me.x, safe.z - me.z) < this.reach() + 0.7 ? safe : null;
    if (w.mode === 'last') {
      const m = 2.5 + w.storm, k = MAP_W / MAP_H, clear = me.x > m * k && me.x < MAP_W - m * k && me.z > m && me.z < MAP_H - m;
      let crate: [number, number] | null = null, cd = 9;
      for (const i of w.loot) { const x = (i % MAP_W) + 0.5, z = Math.floor(i / MAP_W) + 0.5, d = Math.hypot(x - me.x, z - me.z); if (d < cd && !w.inStorm(x, z)) { cd = d; crate = [x, z]; } }
      this.crate = crate && cd < this.reach() * 0.8 && w.clearShot(me.x, me.z, me.x + (crate[0] - me.x) * (1 - 0.8 / cd), me.z + (crate[1] - me.z) * (1 - 0.8 / cd)) ? crate : null;
      if (!clear) goal = [MAP_W / 2 + (me.id % 3 - 1) * 2, MAP_H / 2 + (me.id % 5 - 2)];
      else if (this.fleeing && this.foe) goal = [me.x * 2 - this.foe.x, me.z * 2 - this.foe.z];
      else if (loot && Math.hypot(loot.x - me.x, loot.z - me.z) < 7) goal = [loot.x, loot.z];
      else if (this.foe && near < 8) goal = [this.foe.x, this.foe.z];
      else if (crate) goal = [crate[0], crate[1]];
      else goal = [MAP_W / 2 + Math.sin(me.id * 2.4 + w.time * 0.08) * 4, MAP_H / 2 + Math.cos(me.id * 2.4 + w.time * 0.08) * 6];
    } else if (w.mode === 'knock') goal = this.fleeing && near < 9 ? home : this.foe && near < 12 ? [this.foe.x, this.foe.z] : [MAP_W / 2 + (me.id % 3 - 1) * 5, MAP_H / 2 + side * (w.roundT < 12 ? 4 : -4)];
    else if (safe && own) goal = this.fleeing && near < 9 ? home : me.id % 3 === 0 && foes.some((f) => Math.hypot(f.x - own.x, f.z - own.z) < 7) ? [own.x, own.z - side * 2] : this.foe && near < 5 ? [this.foe.x, this.foe.z] : [safe.x + (me.id % 3 - 1) * 2, safe.z + side * Math.min(4.5, this.reach() * 0.7)];
    else if (this.fleeing && !(theirs && w.hold!.left < 6)) goal = near < 9 ? home : [me.x, me.z];
    else if (ours && me.gold > 0) goal = [home[0], home[1] - side * 3];
    else if (theirs) {
      const rich = foes.concat().sort((a, b) => b.gold - a.gold)[0];
      goal = rich ? [rich.x, rich.z] : [MAP_W / 2, me.team === 0 ? 5 : MAP_H - 5];
    } else if (loot && Math.hypot(loot.x - me.x, loot.z - me.z) < (near < 4 ? 2.5 : 9)) goal = [loot.x, loot.z];
    else if (me.gold >= 5) goal = [w.mine.x + (me.id % 3 - 1) * 3, w.mine.z + side * 6];
    else if (this.foe && near < 11) goal = [this.foe.x, this.foe.z];
    else goal = [w.mine.x + (me.id % 3 - 1) * 2.6, w.mine.z + side * 1.8];
    this.path = this.route(goal[0], goal[1]);
  }

  /** Breadth-first search over tiles, from the goal back to us. */
  private route(gx: number, gz: number): [number, number][] {
    const w = this.world;
    const cell = (x: number, z: number) => Math.min(MAP_H - 1, Math.max(0, Math.floor(z))) * MAP_W + Math.min(MAP_W - 1, Math.max(0, Math.floor(x)));
    const start = cell(this.me.x, this.me.z), goal = cell(gx, gz);
    const from = new Int16Array(MAP_W * MAP_H).fill(-1);
    // Safes are solid too: their tile and the four beside it.
    const solid = new Set(w.turrets.filter((t) => t.safe && t.hp > 0).flatMap((t) => { const c = cell(t.x, t.z); return [c, c - 1, c + 1, c - MAP_W, c + MAP_W]; })), shut = (n: number) => blocksWalk(w.tiles[n]) || solid.has(n);
    const queue = [goal];
    from[goal] = goal;
    for (let h = 0; h < queue.length && from[start] < 0; h++) {
      const c = queue[h], x = c % MAP_W, z = (c / MAP_W) | 0;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const nx = x + dx, nz = z + dz;
        if (nx < 0 || nz < 0 || nx >= MAP_W || nz >= MAP_H) continue;
        const n = nz * MAP_W + nx;
        if (from[n] >= 0 || (n !== start && shut(n))) continue;
        if (dx && dz && n !== start && (shut(z * MAP_W + nx) || shut(nz * MAP_W + x))) continue;
        from[n] = c;
        queue.push(n);
      }
    }
    if (from[start] < 0) return [];
    const out: [number, number][] = [];
    for (let c = start; c !== goal; ) { c = from[c]; out.push([(c % MAP_W) + 0.5, ((c / MAP_W) | 0) + 0.5]); }
    if (out.length) out[out.length - 1] = [gx, gz];
    return out;
  }

  private walk() {
    const w = this.world, me = this.me, inp = me.input;
    while (this.path.length && Math.hypot(this.path[0][0] - me.x, this.path[0][1] - me.z) < 0.35) this.path.shift();
    let mx = 0, mz = 0;
    if (this.path.length) { mx = this.path[0][0] - me.x; mz = this.path[0][1] - me.z; }

    const f = this.foe;
    if (f && !this.fleeing) {
      const dx = f.x - me.x, dz = f.z - me.z, d = Math.hypot(dx, dz) || 1;
      const want = this.reach() * (me.brawler === 'barney' || me.brawler === 'harry' ? 0.4 : me.brawler === 'tuz' ? 0.6 : 0.74);
      const see = BRAWLERS[me.brawler].attack.kind === 'lob' || w.clearShot(me.x, me.z, f.x, f.z);
      if (see && d < this.reach() * 1.05) {
        // Dance around the target instead of walking straight at it.
        const push = d < want * 0.8 ? -1 : d > want * 1.1 ? 0.8 : 0;
        const out = me.ammo < 1 && me.brawler !== 'barney' ? -0.7 : 0;
        const cx = (dx / d) * (push + out) - (dz / d) * this.strafe * 0.9, cz = (dz / d) * (push + out) + (dx / d) * this.strafe * 0.9;
        if (!blocksWalk(w.tile(me.x + cx * 0.7, me.z + cz * 0.7))) { mx = cx; mz = cz; } else this.strafe *= -1;
      }
    }
    // Sidestep bullets and get out from under dynamite.
    if (this.skill > 0.25) {
      for (const s of w.shots) {
        if (s.team === me.team) continue;
        const rx = me.x - s.x, rz = me.z - s.z, along = rx * s.dx + rz * s.dz;
        if (along < 0 || along > 1.5 + this.skill * 3.5) continue;
        const off = rx * -s.dz + rz * s.dx;
        if (Math.abs(off) < s.r + UNIT_R + 0.25) { const k = off >= 0 ? 1 : -1; mx += -s.dz * k * 2 * this.skill; mz += s.dx * k * 2 * this.skill; break; }
      }
      for (const l of w.lobs) {
        if (l.team === me.team) continue;
        const rx = me.x - l.x, rz = me.z - l.z, d = Math.hypot(rx, rz) || 0.1;
        if (d < l.radius + 0.6) { mx = rx / d; mz = rz / d; }
      }
    }
    // Nobody stands on the rails when the bell rings.
    if (w.cfg.map.train && (w.train.running || w.train.t < TRAIN_WARN * (0.4 + this.skill * 0.6))) {
      const o = me.z - MAP_H / 2, passed = w.train.running && w.train.x > me.x + 12;
      if (!passed) {
        if (Math.abs(o) < 1.3) { mx *= 0.2; mz = o >= 0 ? 1.5 : -1.5; }
        else if (Math.abs(o) < 2 && Math.sign(mz) !== Math.sign(o)) mz = 0;
      }
    }
    for (const u of w.units) {
      if (u === me || !u.alive || u.team !== me.team) continue;
      const dx = me.x - u.x, dz = me.z - u.z, d = Math.hypot(dx, dz);
      if (d < 0.9 && d > 0.001) { mx += (dx / d) * 0.5; mz += (dz / d) * 0.5; }
    }
    const m = Math.hypot(mx, mz);
    if (m > 0.05) { inp.mx = mx / m; inp.mz = mz / m; }
  }

  private fight(dt: number) {
    const w = this.world, me = this.me, f = this.foe, inp = me.input, def = BRAWLERS[me.brawler];
    if ((this.aimLag -= dt) > 0) return;
    if (!f || !f.alive || Math.hypot(f.x - me.x, f.z - me.z) > this.reach() * 1.1) {
      // Nobody to fight: work on the safe or a crate.
      const t = this.safe && this.safe.hp > 0 ? [this.safe.x, this.safe.z] : this.crate;
      if (t && me.ammo >= 1.5) { inp.ax = t[0] - me.x; inp.az = t[1] - me.z; inp.fire = true; }
      return;
    }
    const a = def.attack, s = def.super;
    const d = Math.hypot(f.x - me.x, f.z - me.z);
    const fly = a.kind === 'lob' ? a.time * 0.85 : d / a.speed;
    const lead = 0.25 + this.skill * 0.6, miss = (1 - this.skill) * 0.22 + 0.03;
    const px = f.x + f.vx * fly * lead - me.x, pz = f.z + f.vz * fly * lead - me.z;
    const e = (w.rand() - 0.5) * 2 * miss, c = Math.cos(e), n = Math.sin(e);
    inp.ax = px * c - pz * n; inp.az = px * n + pz * c;
    const see = w.clearShot(me.x, me.z, f.x, f.z);
    const pd = Math.hypot(px, pz);

    if (me.charge >= 1 && f.shield <= 0) {
      const ok =
        s.kind === 'lasso' ? see && d < s.range * 0.85 && d > 2 :
        s.kind === 'charge' ? d < s.range * 0.8 && d > 1.5 && w.clearShot(me.x, me.z, f.x, f.z, (t): boolean => t === '#' || t === 'K' || t === 'W') :
        s.kind === 'keg' ? pd < s.range :
        s.kind === 'eagle' ? d < 10 :
        s.kind === 'turret' ? d < 7 :
        s.kind === 'smoke' ? d < 5 || me.hp < me.maxHp * 0.4 :
        s.kind === 'fortress' ? d < 6 && (me.hp < me.maxHp * 0.5 || me.gold > 3) :
        me.hp < me.maxHp * 0.55 || w.units.some((u) => u.team === me.team && u.alive && u.hp < u.maxHp * 0.5 && Math.hypot(u.x - me.x, u.z - me.z) < 5);
      if (ok) {
        inp.super = true;
        if (s.kind === 'elixir') {
          const hurt = w.units.filter((u) => u.team === me.team && u.alive && Math.hypot(u.x - me.x, u.z - me.z) < 5).sort((p, q) => p.hp / p.maxHp - q.hp / q.maxHp)[0] ?? me;
          inp.ax = hurt.x - me.x; inp.az = hurt.z - me.z;
        }
        return;
      }
    }
    const reserve = d < this.reach() * 0.5 || f.hp < f.maxHp * 0.35 ? 1 : 1 + (AMMO - 1) * 0.45;
    if (f.shield <= 0.2 && f.fortress <= 0.2 && me.ammo >= reserve && pd < this.reach() * 0.97 && (a.kind === 'lob' || see || (a.kind === 'bounce' && w.rand() < 0.01))) inp.fire = true;
  }
}
