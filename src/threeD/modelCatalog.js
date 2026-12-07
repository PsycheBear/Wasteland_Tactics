import { UNIT_DATABASE } from '../data/units.js';

// Original procedural art direction: Shelter-like proportions, warm flat color,
// expressive faces, readable costumes, and dark illustrated silhouettes.
export const SHELTER_ART_DIRECTION = Object.freeze({
  name: 'Commonwealth shelter cartoon',
  source: 'Original articulated meshes refined against an ImageGen Shelter-style design sheet, with a generated local material atlas. Production character GLBs can replace them through the local asset pipeline.',
  groundY: 0,
  forward: '+Z',
  nominalHeight: 2.4,
  proportions: 'Chibi figures about 2.2 heads tall, with oversized expressive faces, short stocky bodies, compact limbs, chunky hands and boots, and clear illustrated costumes.',
  humanProportions: Object.freeze({ headScale: Object.freeze([1.36, 1.30, 1.10]), headCenterY: 1.68, bodyScale: Object.freeze([1.10, 0.82, 1.08]) }),
  outline: '#282328',
});

const FACTIONS = {
  'vault-dweller': { shirt: '#2866aa', pants: '#24538c', accent: '#edc950', boots: '#5b4030' },
  brotherhood: { shirt: '#7d8985', pants: '#455759', accent: '#d0a158', boots: '#444b4b' },
  minutemen: { shirt: '#467ba4', pants: '#89704e', accent: '#e0c58e', boots: '#5a4330' },
  railroad: { shirt: '#41655e', pants: '#424c43', accent: '#ceaa61', boots: '#49382b' },
  goodneighbor: { shirt: '#9b4d43', pants: '#4d4948', accent: '#dcba72', boots: '#513a32' },
  institute: { shirt: '#e4e5d8', pants: '#7b9794', accent: '#55b9b8', boots: '#4d6265' },
  'atom-cats': { shirt: '#414a50', pants: '#38434b', accent: '#edb751', boots: '#394049' },
  cabot: { shirt: '#bcaa89', pants: '#6b695f', accent: '#67b6ad', boots: '#604a3a' },
  wastelander: { shirt: '#9d7a50', pants: '#6b604e', accent: '#d1b46c', boots: '#584131' },
};
const SKIN = { peach: '#e9b583', fair: '#f0c59d', warm: '#cb986b', brown: '#9b684a', dark: '#75513e', ghoul: '#b4a17b', mutant: '#8caa72' };
const HAIR = { black: '#352d2a', brown: '#65452e', blond: '#d2b46b', ginger: '#b95c34', white: '#d5d0bc', gray: '#99978c' };

const FACE_PROFILES = {
  cade: ['square','calm'], curie: ['soft','cheerful'], glory: ['square','stern'], irma: ['soft','cheerful'],
  maccready: ['gaunt','stern'], magnolia: ['soft','cheerful'], moira: ['soft','cheerful'], preston: ['square','cheerful'],
  ronnie: ['square','stern'], sturges: ['square','cheerful'], tom: ['gaunt','cheerful'], cait: ['soft','stern'],
  deacon: ['gaunt','cheerful'], nick: ['gaunt','stern'], piper: ['soft','cheerful'], fahrenheit: ['square','stern'],
  hancock: ['gaunt','cheerful'], ingram: ['square','stern'], 'mother-isolde': ['gaunt','calm'], pickman: ['gaunt','stern'],
  strong: ['square','stern'], danse: ['square','stern'], desdemona: ['soft','stern'], 'jack-cabot': ['gaunt','calm'],
  kellogg: ['square','stern'], 'madison-li': ['soft','stern'], 'sarah-lyon': ['square','stern'], zeek: ['square','cheerful'],
  cross: ['square','stern'], dima: ['gaunt','calm'], maxson: ['square','stern'], shaun: ['gaunt','calm'],
  'silver-shroud': ['square','stern'], 'sole-survivor': ['square','cheerful'], virgil: ['square','stern'], 'x6-88': ['square','stern'],
};

const DEFINITIONS = {
  cade: { skin: SKIN.brown, hair: HAIR.black, hairStyle: 'short', beard: true, body: 'medical', shirt: '#d0d2bd', weapon: 'medical', badge: 'cross' },
  curie: { skin: SKIN.fair, hair: HAIR.brown, hairStyle: 'bob', body: 'medical', shirt: '#e4e2cd', accent: '#b64b48', weapon: 'medical', badge: 'cross', feminine: true },
  dogmeat: { kind: 'dog', shirt: '#a67542', accent: '#382e28', weapon: 'bite' },
  glory: { skin: SKIN.dark, hair: HAIR.white, hairStyle: 'short', shirt: '#4a5354', accent: '#aaa99d', weapon: 'minigun', feminine: true },
  irma: { skin: SKIN.warm, hair: HAIR.blond, hairStyle: 'bob', body: 'dress', shirt: '#9a4c61', accent: '#d9ab76', weapon: 'medical', feminine: true },
  maccready: { skin: SKIN.peach, hair: HAIR.brown, hairStyle: 'short', beard: true, headwear: 'cap', shirt: '#807455', weapon: 'rifle' },
  magnolia: { skin: SKIN.warm, hair: HAIR.black, hairStyle: 'bob', body: 'dress', shirt: '#a54942', accent: '#edc986', weapon: 'microphone', feminine: true },
  moira: { skin: SKIN.fair, hair: HAIR.ginger, hairStyle: 'pony', shirt: '#8e9b74', accent: '#c29b51', weapon: 'energy', feminine: true },
  preston: { skin: SKIN.brown, hair: HAIR.black, hairStyle: 'short', headwear: 'tricorn', body: 'coat', shirt: '#4478a0', accent: '#dec68f', weapon: 'musket' },
  ronnie: { skin: SKIN.peach, hair: HAIR.gray, hairStyle: 'short', headwear: 'tricorn', body: 'coat', shirt: '#88715a', weapon: 'musket', feminine: true },
  sturges: { skin: SKIN.warm, hair: HAIR.black, hairStyle: 'pompadour', body: 'overalls', shirt: '#607d8d', accent: '#d6b68d', weapon: 'wrench', goggles: true },
  tom: { skin: SKIN.brown, hair: HAIR.black, hairStyle: 'short', headwear: 'cap', shirt: '#72745d', weapon: 'wrench', goggles: true },
  cait: { skin: SKIN.fair, hair: HAIR.ginger, hairStyle: 'pony', body: 'vest', shirt: '#8d6b50', accent: '#d0b18a', weapon: 'bat', feminine: true },
  deacon: { skin: SKIN.fair, hair: HAIR.brown, hairStyle: 'bald', shirt: '#738ca1', accent: '#c3b588', weapon: 'pistol', glasses: 'sunglasses' },
  nick: { skin: SKIN.ghoul, hair: HAIR.gray, hairStyle: 'bald', headwear: 'fedora', body: 'coat', shirt: '#b19462', accent: '#c3ac7c', weapon: 'pistol', synth: true },
  piper: { skin: SKIN.fair, hair: HAIR.black, hairStyle: 'bob', headwear: 'cap', body: 'coat', shirt: '#b04d43', accent: '#dcc094', weapon: 'pistol', feminine: true },
  fahrenheit: { skin: SKIN.peach, hair: HAIR.ginger, hairStyle: 'mohawk', body: 'vest', shirt: '#514b46', accent: '#cf7744', weapon: 'minigun', feminine: true },
  hancock: { skin: SKIN.ghoul, hair: HAIR.brown, hairStyle: 'bald', headwear: 'tricorn', body: 'coat', shirt: '#a34f45', accent: '#d9bc81', weapon: 'knife', ghoul: true },
  ingram: { skin: SKIN.fair, hair: HAIR.brown, hairStyle: 'short', body: 'armor', shirt: '#7b8780', accent: '#c4a779', weapon: 'medical', feminine: true },
  'mother-isolde': { skin: SKIN.warm, hair: HAIR.gray, hairStyle: 'short', headwear: 'hood', body: 'robe', shirt: '#9b9170', accent: '#c9b152', weapon: 'radiation', badge: 'atom', feminine: true },
  pickman: { skin: SKIN.fair, hair: HAIR.black, hairStyle: 'swept', body: 'coat', shirt: '#494c45', accent: '#b95c4a', weapon: 'knife' },
  strong: { skin: SKIN.mutant, hair: HAIR.black, hairStyle: 'bald', body: 'mutant', shirt: '#716e52', pants: '#6a5f44', accent: '#c4b792', weapon: 'club' },
  danse: { skin: SKIN.peach, hair: HAIR.black, hairStyle: 'short', body: 'armor', shirt: '#88938d', accent: '#c79b66', weapon: 'energy' },
  desdemona: { skin: SKIN.fair, hair: HAIR.ginger, hairStyle: 'bob', body: 'coat', shirt: '#746354', accent: '#b5795a', weapon: 'pistol', feminine: true },
  'jack-cabot': { skin: SKIN.peach, hair: HAIR.brown, hairStyle: 'swept', body: 'medical', shirt: '#d7cfb5', accent: '#728a7b', weapon: 'energy' },
  kellogg: { skin: SKIN.warm, hair: HAIR.brown, hairStyle: 'bald', body: 'vest', shirt: '#79634f', accent: '#8e6659', weapon: 'pistol', scar: true, beard: true },
  'madison-li': { skin: SKIN.warm, hair: HAIR.black, hairStyle: 'bob', body: 'medical', shirt: '#dfdfce', accent: '#b96540', weapon: 'energy', feminine: true },
  'sarah-lyon': { skin: SKIN.fair, hair: HAIR.blond, hairStyle: 'pony', body: 'armor', shirt: '#929c97', accent: '#bd986d', weapon: 'energy', feminine: true },
  zeek: { skin: SKIN.peach, hair: HAIR.black, hairStyle: 'pompadour', body: 'armor', shirt: '#485258', accent: '#e4b754', weapon: 'fist' },
  cross: { skin: SKIN.dark, hair: HAIR.white, hairStyle: 'short', body: 'armor', shirt: '#8c8e7a', accent: '#b99863', weapon: 'hammer', feminine: true },
  dima: { skin: '#a9b5a1', hair: '#a8a590', hairStyle: 'bald', body: 'synth', shirt: '#bfcbc0', accent: '#6ab6a7', weapon: 'energy', synth: true },
  maxson: { skin: SKIN.peach, hair: HAIR.brown, hairStyle: 'swept', beard: true, body: 'coat', shirt: '#80654a', accent: '#c4ae80', weapon: 'minigun', fur: true },
  shaun: { skin: SKIN.peach, hair: HAIR.white, hairStyle: 'short', beard: true, body: 'medical', shirt: '#e6e5d6', accent: '#69b4b5', weapon: 'energy' },
  'silver-shroud': { skin: SKIN.peach, hair: HAIR.black, hairStyle: 'short', headwear: 'fedora', body: 'coat', shirt: '#818b8c', accent: '#d4d7cb', weapon: 'smg', mask: true },
  'sole-survivor': { skin: SKIN.peach, hair: HAIR.blond, hairStyle: 'swept', body: 'vault', shirt: '#326fae', pants: '#285c98', accent: '#e8c653', weapon: 'pistol', badge: 'vault' },
  virgil: { skin: '#8ba778', hair: HAIR.brown, hairStyle: 'short', body: 'mutant', shirt: '#d1d0b8', pants: '#6c7465', accent: '#70b7ac', weapon: 'radiation', glasses: 'round' },
  'x6-88': { skin: SKIN.dark, hair: HAIR.black, hairStyle: 'bald', body: 'coat', shirt: '#3e5050', accent: '#a5c6bf', weapon: 'energy', glasses: 'sunglasses' },
  deathclaw: { kind: 'deathclaw', skin: '#b28e59', shirt: '#b28e59', accent: '#e0c58c', weapon: 'claws' },
  'robot-dog': { kind: 'dog', robot: true, shirt: '#8b9691', accent: '#dab268', weapon: 'bite' },
};

export const SHELTER_MODEL_CATALOG = Object.freeze(Object.fromEntries(Object.entries(UNIT_DATABASE).map(([unitId, unit]) => {
  if (!DEFINITIONS[unitId]) throw new Error(`Missing Shelter character definition: ${unitId}`);
  const [faceShape,expression]=FACE_PROFILES[unitId]||['creature','stern'];
  return [unitId, Object.freeze({ unitId, name: unit.name, faction: unit.faction, artPass: 4, faceShape, expression, kind: 'human', body: 'suit', skin: SKIN.peach, hair: HAIR.brown, hairStyle: 'short', weapon: 'pistol', ...FACTIONS[unit.faction], ...DEFINITIONS[unitId] })];
})));

export function getShelterModel(unitId) {
  const entry = Object.hasOwn(SHELTER_MODEL_CATALOG, unitId) ? SHELTER_MODEL_CATALOG[unitId] : null;
  if (!entry) throw new Error(`No Shelter model is registered for ${String(unitId)}.`);
  return entry;
}
