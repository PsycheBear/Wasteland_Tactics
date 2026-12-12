import React, { useState } from 'react';
import { BASE } from '../baseUrl.js';
import { hasRun, loadPlayerStats } from '../hooks/useSave.js';
import { LAUNCH_ART, LaunchActions, LaunchButton, LaunchIcon, overseerRank } from './LaunchControls.jsx';
import { loadTactician, TacticianArt } from './Tactician.jsx';

const MODES = [
  ['art-review', 'Character Gallery'],
  ['lab', 'Battle Lab'],
  ['practice', 'Practice'],
  ['benchmark', 'Loadout Lab'],
  ['shop', 'Shop'],
];

const GUIDES = [
  { id: 'trait-review', title: 'Factions & roles', art: '04-synergies' },
  { id: 'item-review', title: 'Supply locker', art: '06-equipment' },
  { id: 'perk-review', title: 'Perk collection', art: '01-welcome' },
];

function FieldGuide({ onNavigate }) {
  const [index, setIndex] = useState(0);
  const guide = GUIDES[index];
  return <aside className="launch-feature" aria-label="Field guide">
    <button className="launch-cover" onClick={() => onNavigate(guide.id)} aria-label={`Open ${guide.title}`}>
      <img key={guide.id} src={`${BASE}/images/tutorial/${guide.art}-v8.webp`} alt="" />
      <span className="launch-issue">Field guide &nbsp; 0{index + 1}</span>
      <strong aria-live="polite">{guide.title}<LaunchIcon name="next" /></strong>
    </button>
    <div className="launch-index">{GUIDES.map((entry, i) =>
      <button key={entry.id} aria-pressed={i === index} aria-label={`Show ${entry.title}`} title={entry.title} onClick={() => setIndex(i)} />
    )}</div>
  </aside>;
}

function homeSnapshot() {
  let caps = 0, reduced = false;
  try {
    caps = Number(localStorage.getItem('wt_caps')) || 0;
    reduced = !!JSON.parse(localStorage.getItem('wt_settings'))?.reducedAnimations;
  } catch { /* Local preferences are optional. */ }
  return { caps, reduced, saved: hasRun(), tactician: loadTactician(), rank: overseerRank(loadPlayerStats()?.bestRound) };
}

export default function MainMenu({ onNavigate }) {
  const [profile] = useState(homeSnapshot);
  const openPanel = tab => onNavigate('campaign', tab);
  return <main className="launch-room launch-home" data-reduced={profile.reduced} style={LAUNCH_ART}>
    <div className="launch-background" aria-hidden="true" />
    <div className="launch-safe">
      <header className="launch-header">
        <button className="launch-profile" onClick={() => openPanel('profile')} aria-label="Open profile and stats">
          <span className="launch-avatar"><TacticianArt id={profile.tactician} portrait className="launch-portrait" /></span>
          <span><strong>Overseer <small>#38</small></strong><span className="launch-rank"><LaunchIcon name="badge"/>{profile.rank.name}</span></span>
        </button>
        <LaunchActions caps={profile.caps} onTab={openPanel} />
      </header>
      <div className="launch-home-nav">
        <h1><img src={`${BASE}/logo.png`} alt="Wasteland Tactics" /></h1>
        <nav aria-label="Game modes and collections">
          {MODES.map(([id, label]) => <button type="button" key={id} onClick={() => id === 'shop' ? openPanel(id) : onNavigate(id)}>
            <LaunchIcon name={id} /><span>{label}</span>
          </button>)}
        </nav>
      </div>
      <FieldGuide onNavigate={onNavigate} />
      <div className="launch-footer">
        <span className="launch-location">Vault 38 <i/> Commonwealth</span>
        <div className="launch-buttons">
          {profile.saved && <span className="launch-checkpoint" role="status">Checkpoint available</span>}
          <LaunchButton onClick={() => onNavigate('campaign')}>PLAY</LaunchButton>
        </div>
      </div>
    </div>
  </main>;
}
