import React, { useState } from 'react';
import { BASE } from '../baseUrl.js';
import { hasRun, loadPlayerStats } from '../hooks/useSave.js';
import { LaunchActions, LaunchButton, LaunchIcon, LaunchRoom, OverseerButton, VaultStamp, overseerRank } from './LaunchControls.jsx';
import { loadTactician } from './Tactician.jsx';
import { GUIDES, GuideCover } from './Collection.jsx';

const MODES = [
  ['collection', 'Collection'],
  ['lab', 'Team Planner'],
  ['shop', 'Store', true],
  ['cosmetics', 'Loadouts', true],
  ['leaderboard', 'Leaderboard'],
];

const party = `${BASE}/images/environments/party`;

// The scene and cast shadows use the painted floor's coordinate system.
function Expedition() {
  return <div className="launch-background" role="img" aria-label="A Brotherhood knight, a Vault 38 dweller, the Ghoul and Dogmeat stride through the vault entrance.">
    <svg className="launch-expedition" viewBox="0 0 1672 941" preserveAspectRatio="xMidYMax meet" aria-hidden="true">
      <g fill="#172444" opacity=".73">
        <path d="M529 793l115 0-134 148H234l192-115 61 18zM690 829h65l-59 112H578zM775 890h61l42 51H728zM1071 806h53l120 135h-95zM1170 839h74l163 102h-149zM895 866l35-10 82 43 30-5 77 47H997z"/>
        <ellipse cx="491" cy="842" rx="87" ry="9"/>
        <ellipse cx="800" cy="898" rx="63" ry="8"/>
        <ellipse cx="1207" cy="841" rx="65" ry="7"/>
        <ellipse cx="1023" cy="900" rx="32" ry="6"/>
      </g>
      <image href={`${party}/knight.svg`} x="331" y="224" width="405" height="628" />
      <image href={`${party}/ghoul.svg`} x="966" y="211" width="370" height="640" />
      <image href={`${party}/dweller.svg`} x="600" y="149" width="416" height="760" />
      <image href={`${party}/dogmeat.svg`} x="860" y="574" width="284" height="335" />
    </svg>
  </div>;
}

function FieldGuide({ onNavigate }) {
  const [index, setIndex] = useState(0);
  return <aside className="launch-feature" aria-label="Field guide">
    <GuideCover index={index} onNavigate={onNavigate} />
    <div className="launch-index">{GUIDES.map((entry, i) =>
      <button key={entry.id} aria-pressed={i === index} aria-label={`Show ${entry.title}`} title={entry.title} onClick={() => setIndex(i)} />
    )}</div>
  </aside>;
}

function homeSnapshot() {
  let caps = 0;
  try {
    caps = Number(localStorage.getItem('wt_caps')) || 0;
  } catch { /* Local preferences are optional. */ }
  return {
    caps, saved: hasRun(), tactician: loadTactician(), rank: overseerRank(loadPlayerStats()?.bestRound),
  };
}

export default function MainMenu({ onNavigate }) {
  const [profile] = useState(homeSnapshot);
  const openPanel = tab => onNavigate('campaign', tab);
  return <LaunchRoom className="launch-home">
    <Expedition />
    <div className="launch-safe">
      <header className="launch-header">
        <OverseerButton tactician={profile.tactician} rank={profile.rank} onClick={() => openPanel('profile')} />
        <LaunchActions caps={profile.caps} onTab={openPanel} />
      </header>
      <div className="launch-home-nav">
        <h1><img src={`${BASE}/logo.png`} alt="Wasteland Tactics" /></h1>
        <nav aria-label="Game modes and collections">
          {MODES.map(([id, label, panel]) => <button type="button" key={id} onClick={() => panel ? openPanel(id) : onNavigate(id)}>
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
  </LaunchRoom>;
}
