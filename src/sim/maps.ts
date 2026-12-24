/**
 * Arena layouts. Only the top-left quarter is authored (11 columns x 16 rows);
 * it is mirrored both ways so neither gang gets an advantage.
 *
 *  . sand     # rock      K cactus    C crate (breakable)   T powder barrel (explodes)
 *  b sagebrush (hides)    W water     F fence (blocks walking, not bullets)
 *  R rails (a train runs over them)   X the gold mine
 */
export type Tile = '.' | '#' | 'K' | 'C' | 'T' | 'b' | 'W' | 'F' | 'R' | 'X';

export interface MapDef {
  id: string;
  mood: 'noon' | 'sunset' | 'dusk' | 'snow';
  train: boolean;
  quarter: string[];
}

export const MAP_W = 21;
export const MAP_H = 31;

export const MAPS: MapDef[] = [
  {
    id: 'canyon', mood: 'noon', train: false,
    quarter: [
      '...........',
      '...........',
      '.KK...#....',
      '.bb...#....',
      '.bb......CC',
      '......K....',
      '##.........',
      'bb..##..bb.',
      'bb..#...bbb',
      '....#......',
      '..T....##..',
      '......bb#..',
      'K.....bb...',
      'KK.........',
      '...##......',
      'bb..#.....X',
    ],
  },
  {
    id: 'station', mood: 'sunset', train: true,
    quarter: [
      '...........',
      '...........',
      '..CC...FFF.',
      '..CC.......',
      'b.....##...',
      'bb....##..T',
      'bb.........',
      '...CC..bb..',
      '#..C...bbb.',
      '#..........',
      '....##....C',
      '.T..##...CC',
      '......b....',
      'bb....bb...',
      '...........',
      'RRRRRRRRRRX',
    ],
  },
  {
    id: 'ford', mood: 'dusk', train: false,
    quarter: [
      '...........',
      '...........',
      '...K...##..',
      '.bb....#...',
      '.bb........',
      '.....CC....',
      'K.........b',
      'KK..bb...bb',
      '....bb.....',
      '.........T.',
      'WWW..WWWW..',
      'WWW..WWWW..',
      '...........',
      '.bb..#..bb.',
      '.bb..#.....',
      '..........X',
    ],
  },
  {
    id: 'pass', mood: 'snow', train: false,
    quarter: [
      '...........',
      '...........',
      '.CC........',
      '.CC..bb.##.',
      '.....bb.#..',
      '##.........',
      '#....T...bb',
      '...##...bbb',
      'bb.##......',
      'bb......C..',
      '....bb..CC.',
      '.K..bb.....',
      '.K......##.',
      '........#..',
      '..##.......',
      '..#..bb...X',
    ],
  },
  {
    id: 'gulch', mood: 'noon', train: false,
    quarter: [
      '...........',
      '...........',
      '..bb..FF...',
      '..bb.......',
      '......##...',
      '.CC...##.bb',
      '.C.......bb',
      '....K......',
      'bb..K..CC..',
      'bbb....C...',
      '....##.....',
      '.T..#...bb.',
      '......b.bb.',
      '..CC..b....',
      '..C........',
      '.....##...X',
    ],
  },
];

export function expandMap(def: MapDef): Tile[] {
  const out: Tile[] = [];
  for (let z = 0; z < MAP_H; z++) {
    const row = def.quarter[z < 16 ? z : 30 - z];
    for (let x = 0; x < MAP_W; x++) out.push(row[x < 11 ? x : 20 - x] as Tile);
  }
  return out;
}

export const blocksWalk = (t: Tile): boolean => t === '#' || t === 'K' || t === 'C' || t === 'T' || t === 'W' || t === 'F';
export const blocksShot = (t: Tile): boolean => t === '#' || t === 'K' || t === 'C' || t === 'T';
