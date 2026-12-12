import React from 'react';
import { BASE } from '../baseUrl.js';
import { LaunchButton, LaunchIcon, LaunchRoom, VaultStamp } from './LaunchControls.jsx';
import './Collection.css';

export const GUIDES = [
  { id: 'art-review', title: 'Characters', art: '02-recruit' },
  { id: 'trait-review', title: 'Factions & roles', art: '04-synergies' },
  { id: 'item-review', title: 'Items', art: '06-equipment' },
  { id: 'perk-review', title: 'Perks', art: '01-welcome' },
];

export function GuideCover({ index, onNavigate }) {
  const guide = GUIDES[index];
  return <button className="launch-cover" onClick={() => onNavigate(guide.id)} aria-label={`Open ${guide.title}`}>
    <span className="launch-issue">Field guide <span>No. 0{index + 1}</span></span>
    <img key={guide.id} src={`${BASE}/images/tutorial/${guide.art}-v8.webp`} alt="" />
    <strong aria-live="polite">{guide.title}<LaunchIcon name="next" /></strong>
  </button>;
}

export default function Collection({ onNavigate }) {
  return <LaunchRoom className="guide-room">
    <div className="launch-background" aria-hidden="true" />
    <header className="launch-header">
      <button className="launch-back" onClick={() => onNavigate('menu')}><LaunchIcon name="back" />Home</button>
      <span className="launch-location"><VaultStamp />Vault 38</span>
    </header>
    <section aria-label="Field guides">
      <h1><LaunchIcon name="collection" />Collection</h1>
      <div className="guide-shelf">
        {GUIDES.map((guide, index) => <GuideCover key={guide.id} index={index} onNavigate={onNavigate} />)}
      </div>
    </section>
    <footer className="launch-footer">
      <button className="launch-back" onClick={() => onNavigate('lab')}><LaunchIcon name="lab" />Team Planner</button>
      <LaunchButton onClick={() => onNavigate('campaign')}>PLAY</LaunchButton>
    </footer>
  </LaunchRoom>;
}
