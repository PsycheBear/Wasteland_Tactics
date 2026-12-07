import { BASE } from '../baseUrl.js';
import { acquirePaletteAtlasMaterials, paletteAtlasRect } from './characterMaterials.js';

export const WORLD_ATLAS_URL = `${BASE}/models/textures/wasteland-world-atlas-v3.png`;
export const WORLD_ATLAS_SURFACES = Object.freeze(Object.fromEntries([
  ['sand', 0, 0, 0.64706], ['concrete', 1, 0, 0.63137], ['steel', 2, 0, 0.58431], ['rust', 3, 0, 0.61569],
  ['wood', 0, 1, 0.55686], ['paintedmetal', 1, 1, 0.58039], ['rubble', 2, 1, 0.56471], ['rubber', 3, 1, 0.46667],
].map(([name, col, row, median]) => [name, Object.freeze({ col, row, median })])));
const WORLD_ATLAS = Object.freeze({
  url: WORLD_ATLAS_URL, surfaces: WORLD_ATLAS_SURFACES, prefix: 'wasteland-world', emissive: 0, ambient: 0,
  layout: Object.freeze({ columns: 4, rows: 2, width: 1774, height: 887, inset: 0.035 }),
  aliases: Object.freeze({ ground: 'sand', metal: 'steel', 'painted-metal': 'paintedmetal', rock: 'rubble' }),
});
export const worldAtlasRect = surface => paletteAtlasRect(surface, WORLD_ATLAS);
export const acquireWorldMaterials = (scene, options) => acquirePaletteAtlasMaterials(scene, WORLD_ATLAS, options);
