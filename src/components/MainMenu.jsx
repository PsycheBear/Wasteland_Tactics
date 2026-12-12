import React, { useState } from 'react';
import { BASE } from '../baseUrl.js';
import { hasRun, loadPlayerStats } from '../hooks/useSave.js';
import { LAUNCH_ART, LaunchActions, LaunchButton, LaunchIcon, OverseerButton, VaultStamp, overseerRank } from './LaunchControls.jsx';
import { loadTactician } from './Tactician.jsx';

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
      <span className="launch-issue">Field guide <span>No. 0{index + 1}</span></span>
      <img key={guide.id} src={`${BASE}/images/tutorial/${guide.art}-v8.webp`} alt="" />
      <strong aria-live="polite">{guide.title}<LaunchIcon name="next" /></strong>
    </button>
    <div className="launch-index">{GUIDES.map((entry, i) =>
      <button key={entry.id} aria-pressed={i === index} aria-label={`Show ${entry.title}`} title={entry.title} onClick={() => setIndex(i)} />
    )}</div>
  </aside>;
}

function homeSnapshot() {
  let caps = 0, settings;
  try {
    caps = Number(localStorage.getItem('wt_caps')) || 0;
    settings = JSON.parse(localStorage.getItem('wt_settings'));
  } catch { /* Local preferences are optional. */ }
  return {
    caps, reduced: !!settings?.reducedAnimations, theme: settings?.uiTheme || 'tactical',
    saved: hasRun(), tactician: loadTactician(), rank: overseerRank(loadPlayerStats()?.bestRound),
  };
}

export default function MainMenu({ onNavigate }) {
  const [profile] = useState(homeSnapshot);
  const openPanel = tab => onNavigate('campaign', tab);
  return <main className="launch-room launch-home" data-reduced={profile.reduced} data-theme={profile.theme} style={LAUNCH_ART}>
    <div className="launch-background" aria-hidden="true" />
    <div className="launch-safe">
      <header className="launch-header">
        <OverseerButton tactician={profile.tactician} rank={profile.rank} onClick={() => openPanel('profile')} />
        <LaunchActions caps={profile.caps} onTab={openPanel} />
      </header>
      <div className="launch-home-nav">
        <h1><img src={`${BASE}/logo.png`} alt="Wasteland Tactics" /></h1>
        <nav aria-label="Game modes and collections">
          {MODES.map(([id, label]) => <button type="button" key={id} onClick={() => id === 'shop' ? openPanel(id) : onNavigate(id)}>
            <LaunchIcon name={id} /><span>{label}</span><LaunchIcon name="chevron"/>
          </button>)}
        </nav>
      </div>
      <FieldGuide onNavigate={onNavigate} />
      <div className="launch-footer">
        <span className="launch-location"><VaultStamp/> Commonwealth</span>
        <div className="launch-buttons">
          {profile.saved && <span className="launch-checkpoint" role="status">Checkpoint available</span>}
          <LaunchButton onClick={() => onNavigate('campaign')}>PLAY</LaunchButton>
        </div>
      </div>
    </div>
  </main>;
}
