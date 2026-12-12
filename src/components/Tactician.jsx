import React from 'react';
import { BASE } from '../baseUrl.js';

// Cosmetic identities live outside the recruit database, shop pool and combat state.
export const TACTICIANS = [
  { id: 'sparky', name: 'Sparky' },
  { id: 'rivet', name: 'Rivet' },
  { id: 'bix', name: 'Bix' },
];

export const getTactician = id => TACTICIANS.find(entry => entry.id === id) || TACTICIANS[0];

export function loadTactician() {
  try { return getTactician(localStorage.getItem('wt_tactician')).id; }
  catch { return TACTICIANS[0].id; }
}

export function TacticianArt({ id, portrait = false, className }) {
  const character = getTactician(id);
  const tile = TACTICIANS.indexOf(character) * 724;
  const crop = portrait ? [tile + 63, 0, 598, 598] : [tile, 0, 724, 724];
  return <svg className={className} data-tactician={character.id} viewBox={crop.join(' ')}
    preserveAspectRatio={portrait ? 'xMidYMid slice' : 'xMidYMid meet'} overflow="hidden" aria-hidden="true">
    <image href={`${BASE}/images/tacticians-v17.png`} width="2172" height="724" />
  </svg>;
}
