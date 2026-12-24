export type BrawlerId = 'marta' | 'barney' | 'fitil' | 'doc' | 'sova' | 'bolt' | 'tuz' | 'harry' | 'hvat' | 'dillo' | 'tonk' | 'iskra';

export type Attack =
  | { kind: 'burst'; shots: number; gap: number; dmg: number; range: number; speed: number; r: number }
  | { kind: 'spread'; shots: number; arc: number; dmg: number; range: number; speed: number; r: number }
  | { kind: 'snipe'; dmg: number; farDmg: number; range: number; speed: number; r: number }
  | { kind: 'bounce'; dmg: number; range: number; speed: number; r: number; bounces: number }
  | { kind: 'cards'; shots: number; arc: number; dmg: number; range: number; speed: number; r: number }
  | { kind: 'lob'; dmg: number; range: number; time: number; radius: number; heal: number }
  /** A fan of shot fired while sliding the way he is running. */
  | { kind: 'slide'; shots: number; arc: number; dmg: number; range: number; speed: number; r: number; hop: number }
  /** A shock ring around the fighter; no aiming needed. */
  | { kind: 'quake'; dmg: number; range: number }
  /** Sound that widens as it flies and goes through people. */
  | { kind: 'wave'; dmg: number; range: number; speed: number; r: number; grow: number }
  /** Lightning that jumps on to whoever stands nearby. */
  | { kind: 'chain'; dmg: number; range: number; speed: number; r: number; jumps: number; leap: number };

export type Super =
  | { kind: 'lasso'; dmg: number; range: number; stun: number }
  | { kind: 'charge'; dmg: number; range: number; speed: number }
  | { kind: 'keg'; dmg: number; range: number; radius: number; time: number }
  | { kind: 'elixir'; heal: number; range: number; radius: number; time: number; life: number }
  | { kind: 'eagle'; dmg: number; range: number; r: number; speed: number }
  | { kind: 'smoke'; time: number; dmg: number; radius: number; range: number }
  | { kind: 'fortress'; time: number; range: number }
  | { kind: 'turret'; hp: number; dmg: number; range: number; every: number; place: number }
  | { kind: 'leap'; dmg: number; range: number; radius: number; time: number; steal: number }
  | { kind: 'roll'; dmg: number; range: number; speed: number; time: number }
  | { kind: 'encore'; heal: number; range: number; radius: number; time: number }
  | { kind: 'storm'; dmg: number; range: number; radius: number; time: number; life: number };

export type Rarity = 'start' | 'rare' | 'epic' | 'legend';
export interface BrawlerDef {
  id: BrawlerId;
  rarity: Rarity;
  hp: number;
  speed: number;
  reload: number;
  /** Total damage needed to fill the super. */
  superNeed: number;
  attack: Attack;
  super: Super;
  color: string;
  /** Price in purple nuggets; 0 for the starting three. */
  gems: number;
}

export const BRAWLERS: Record<BrawlerId, BrawlerDef> = {
  marta: {
    id: 'marta', color: '#2f8fd8', rarity: 'start', gems: 0,
    hp: 4000, speed: 3.25, reload: 1.55, superNeed: 5200,
    attack: { kind: 'burst', shots: 6, gap: 0.07, dmg: 480, range: 8.8, speed: 14, r: 0.13 },
    super: { kind: 'lasso', dmg: 700, range: 8.2, stun: 1.0 },
  },
  barney: {
    id: 'barney', color: '#c0392b', rarity: 'start', gems: 0,
    hp: 5400, speed: 3.05, reload: 1.6, superNeed: 7000,
    attack: { kind: 'spread', shots: 7, arc: 0.62, dmg: 225, range: 5.1, speed: 13, r: 0.13 },
    super: { kind: 'charge', dmg: 900, range: 7.5, speed: 12 },
  },
  fitil: {
    id: 'fitil', color: '#f0932b', rarity: 'start', gems: 0,
    hp: 3600, speed: 2.8, reload: 1.75, superNeed: 5000,
    attack: { kind: 'lob', dmg: 1720, range: 7.6, time: 0.64, radius: 1.6, heal: 0 },
    super: { kind: 'keg', dmg: 2300, range: 7.3, radius: 2.5, time: 0.95 },
  },
  harry: {
    id: 'harry', color: '#3f8f8a', rarity: 'rare', gems: 60,
    hp: 5400, speed: 2.6, reload: 1.6, superNeed: 6800,
    attack: { kind: 'spread', shots: 5, arc: 0.5, dmg: 310, range: 5.8, speed: 11.5, r: 0.17 },
    super: { kind: 'fortress', time: 2, range: 3 },
  },
  doc: {
    id: 'doc', color: '#27a06a', rarity: 'rare', gems: 60,
    hp: 4500, speed: 3.1, reload: 1.35, superNeed: 4600,
    attack: { kind: 'lob', dmg: 1040, range: 6.8, time: 0.6, radius: 1.35, heal: 650 },
    super: { kind: 'elixir', heal: 750, range: 6.6, radius: 2.7, time: 0.6, life: 4 },
  },
  tuz: {
    id: 'tuz', color: '#b03060', rarity: 'epic', gems: 120,
    hp: 3200, speed: 3.75, reload: 1.35, superNeed: 4800,
    attack: { kind: 'cards', shots: 3, arc: 0.34, dmg: 245, range: 5.6, speed: 12, r: 0.2 },
    super: { kind: 'smoke', time: 3.5, dmg: 500, radius: 1.8, range: 2 },
  },
  sova: {
    id: 'sova', color: '#8e5bd0', rarity: 'epic', gems: 120,
    hp: 3200, speed: 2.95, reload: 2.0, superNeed: 5000,
    attack: { kind: 'snipe', dmg: 1050, farDmg: 1950, range: 11, speed: 19, r: 0.15 },
    super: { kind: 'eagle', dmg: 1500, range: 14, r: 0.95, speed: 13 },
  },
  hvat: {
    id: 'hvat', color: '#cf8a4e', rarity: 'rare', gems: 60,
    hp: 3500, speed: 3.45, reload: 1.55, superNeed: 5000,
    attack: { kind: 'slide', shots: 4, arc: 0.36, dmg: 270, range: 6, speed: 13, r: 0.13, hop: 7.5 },
    super: { kind: 'leap', dmg: 800, range: 6.5, radius: 1.8, time: 0.55, steal: 2 },
  },
  dillo: {
    id: 'dillo', color: '#a9784f', rarity: 'rare', gems: 60,
    hp: 5600, speed: 3.05, reload: 1.35, superNeed: 6200,
    attack: { kind: 'quake', dmg: 980, range: 2.75 },
    super: { kind: 'roll', dmg: 650, range: 7, speed: 6.4, time: 3 },
  },
  tonk: {
    id: 'tonk', color: '#8a5ab0', rarity: 'epic', gems: 120,
    hp: 4500, speed: 2.8, reload: 1.75, superNeed: 5400,
    attack: { kind: 'wave', dmg: 900, range: 7.2, speed: 9.5, r: 0.3, grow: 0.8 },
    super: { kind: 'encore', heal: 240, range: 3.2, radius: 3.3, time: 5 },
  },
  iskra: {
    id: 'iskra', color: '#3fa7c4', rarity: 'legend', gems: 220,
    hp: 3500, speed: 3.15, reload: 1.6, superNeed: 5400,
    attack: { kind: 'chain', dmg: 1000, range: 8.4, speed: 17, r: 0.17, jumps: 2, leap: 3.4 },
    super: { kind: 'storm', dmg: 520, range: 8, radius: 2.4, time: 0.45, life: 2.2 },
  },
  bolt: {
    id: 'bolt', color: '#d9772b', rarity: 'legend', gems: 220,
    hp: 4000, speed: 2.7, reload: 1.7, superNeed: 5200,
    attack: { kind: 'bounce', dmg: 1200, range: 11, speed: 11.5, r: 0.26, bounces: 3 },
    super: { kind: 'turret', hp: 2600, dmg: 200, range: 6.6, every: 0.32, place: 3.5 },
  },
};

export const BRAWLER_IDS = Object.keys(BRAWLERS) as BrawlerId[];
export const MAX_LEVEL = 11;
export const levelMul = (level: number) => 1 + (level - 1) * 0.05;