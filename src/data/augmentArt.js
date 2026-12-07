import { BASE } from '../baseUrl.js';
import atlases from './perkAtlases.json';

// Stable row-major cells from the locally generated perk illustrations.
const definitions = {
  vault_training: ['a', 0, 'Combat training', 'A Vault dweller trains with weights.'],
  rad_resist: ['a', 1, 'Survival', 'A dweller shelters from radiation beneath a protective umbrella.'],
  scavenger: ['a', 2, 'Scavenging', 'A scavenger discovers bottle caps in a supply crate.'],
  overclocked: ['a', 3, 'Technology', 'A dweller tunes an energetic retro computer.'],
  wasteland_hard: ['a', 4, 'Survival', 'A hardy dweller carries supplies through the wasteland.'],
  trigger_disc: ['a', 5, 'Marksmanship', 'A dweller takes careful aim during target practice.'],
  pack_rat: ['b', 0, 'Logistics', 'A resourceful dweller carries an overflowing supply pack.'],
  arms_dealer: ['b', 1, 'Armory', 'A dweller presents a well-stocked weapons workbench.'],
  fast_learner: ['b', 2, 'Education', 'An eager dweller studies a manual beneath a bright idea bulb.'],
  field_medic: ['b', 3, 'Medicine', 'A Vault medic tends to a seated companion.'],
  guerrilla: ['b', 4, 'Field tactics', 'A careful scout studies the field from cover.'],
  fortified: ['b', 5, 'Defense', 'A dweller holds a protective position behind sandbags.'],
  nuka_addict: ['c', 0, 'Nuka-power', 'A cheerful dweller enjoys a red Nuka-Cola bottle.'],
  econ_scale: ['c', 1, 'Caps & trade', 'A dweller counts a generous pile of bottle caps.'],
  lucky_find: ['c', 2, 'Good fortune', 'A lucky dweller opens a crate of useful salvage.'],
  high_roller: ['c', 3, 'Lucky 38', 'A confident dweller rolls dice beside a pile of chips.'],
  mysterious_stranger: ['c', 4, 'Special assistance', 'A mysterious stranger in a fedora arrives with a knowing wink.'],
  hardened: ['c', 5, 'Survival', 'An unfazed dweller wears a hardhat beneath falling rubble.'],
  trigger_disc_2: ['d', 0, 'Marksmanship', 'Two dwellers practice their marksmanship together.'],
  vault_resilience: ['d', 1, 'Teamwork', 'Three Vault dwellers link arms beneath a protective arc.'],
  aug_cait_drug: ['d', 2, 'Companion perk', 'Cait prepares her medical kit and supplies.'],
  aug_robot_dog: ['d', 3, 'Companion perk', 'Dogmeat stands beside a friendly upgraded robot dog.'],
  aug_virgil_fev: ['d', 4, 'Companion perk', 'Virgil examines a sealed sample vial.'],
};

export const AUGMENT_ART_IDS = Object.freeze(Object.keys(definitions));
export function getAugmentArt(augment) {
  const id = typeof augment === 'string' ? augment : augment?.id;
  if (!Object.hasOwn(definitions, id)) return null;
  const [sheet, index, category, alt] = definitions[id], atlas = atlases[sheet];
  const cellWidth = atlas.width / atlas.columns, cellHeight = atlas.height / atlas.rows;
  return {
    id, url: `${BASE}/images/perks/${atlas.file}`, width: atlas.width, height: atlas.height,
    bounds: [index % atlas.columns * cellWidth, Math.floor(index / atlas.columns) * cellHeight, cellWidth, cellHeight],
    category, alt, number: String(AUGMENT_ART_IDS.indexOf(id) + 1).padStart(2, '0'),
  };
}
