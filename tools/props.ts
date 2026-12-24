import { PROP_IDS, PROP_CELL, buildProp, PROP_THIN } from '../src/models/props.ts';
import { mesh } from '../src/models/mesher.ts';
console.log(PROP_IDS.map((id) => `${id} ${mesh(buildProp(id).parts, PROP_CELL[id] ?? 0.04, ['root'], false, PROP_THIN).tris}`).join('\n'));
