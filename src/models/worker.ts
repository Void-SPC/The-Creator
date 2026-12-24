import type { BrawlerId } from '../sim/brawlers.ts';
import { BONES, buildBrawler } from './brawlers.ts';
import { buildProp, PROP_THIN, type PropId } from './props.ts';
import { mesh } from './mesher.ts';

export interface Job { key: number; brawler?: BrawlerId; look?: number; prop?: PropId; cell: number }
self.onmessage = (e: MessageEvent<Job>) => {
  const { key, brawler, look, prop, cell } = e.data;
  const m = brawler ? mesh(buildBrawler(brawler, look).sculpt.parts, cell, BONES) : mesh(buildProp(prop!).parts, cell, ['root'], true, PROP_THIN);
  const { position, normal, color, mat, skinIndex, skinWeight, index } = m;
  (self as unknown as Worker).postMessage({ key, m }, [position, normal, color, mat, skinIndex, skinWeight, index].map((a) => a.buffer as ArrayBuffer));
};
