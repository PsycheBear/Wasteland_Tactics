import raiders from '../data/illustratedRaiders.json';
import roster from '../data/illustratedRoster.json';
import { UNIT_DATABASE } from '../data/units.js';
import { BASE } from '../baseUrl.js';
import { createIllustratedCutout, validateCutoutAsset } from './illustratedCutout.js';

const assets = new Map();
const freezeAsset = value => {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) { Object.values(value).forEach(freezeAsset); Object.freeze(value); }
  return value;
};
const encounters = Object.fromEntries(Object.entries(raiders).map(([id, asset]) =>
  [id, { ...asset, url: `${BASE}/${asset.url}` }]));

export function createEncounterCharacter(scene, options) {
  return createIllustratedCutout(scene, { ...options, asset: encounters[options.unitId], cameraFacing: true });
}

let nextInstance = 0;
export const ILLUSTRATED_ROSTER_IDS = Object.freeze(Object.keys(roster));
export const hasIllustratedRosterAsset = unitId => Object.hasOwn(UNIT_DATABASE, unitId) && Object.hasOwn(roster, unitId);

/** Stable immutable manifests allow every same-unit actor to share texture and GPU geometry. */
export function getIllustratedRosterAsset(unitId) {
  if (!Object.hasOwn(UNIT_DATABASE, unitId)) throw new Error(`No painted character exists for unknown unit: ${String(unitId)}.`);
  if (!hasIllustratedRosterAsset(unitId)) throw new Error(`Painted character art is missing for ${unitId}. Add its illustratedRoster.json entry; procedural fallback is disabled.`);
  if (!assets.has(unitId)) {
    const entry = roster[unitId];
    const url = typeof entry?.url === 'string' && entry.url.startsWith('models/') ? `${BASE}/${entry.url}` : entry?.url;
    try { assets.set(unitId, freezeAsset(validateCutoutAsset({ ...entry, url }))); }
    catch (error) { throw new Error(`Invalid painted character art for ${unitId}: ${error.message}`); }
  }
  return assets.get(unitId);
}

/** The approved default: painted articulated meshes facing the viewing camera inside the 3D room. */
export function createIllustratedRosterCharacter(scene, options = {}) {
  const { unitId, uid = `painted-${unitId}-${++nextInstance}` } = options;
  const asset = getIllustratedRosterAsset(unitId);
  const character = createIllustratedCutout(scene, { ...options, uid, asset, cameraFacing: true });
  character.root.metadata.characterStyle = 'painted';
  character.root.metadata.rosterUnitId = unitId;
  character.model = { ...character.model, characterStyle: 'painted', name: UNIT_DATABASE[unitId].name };
  return character;
}
