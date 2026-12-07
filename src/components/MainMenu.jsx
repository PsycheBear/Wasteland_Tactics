import React, { useMemo } from 'react';
import { BASE } from '../baseUrl.js';
import './MainMenu.css';

const MODES = [
  {
    id: 'campaign',
    label: 'Campaign',
    kicker: 'Vault survival run',
    description: 'Draft a squad, fight through the Commonwealth, and climb the Vault 38 leaderboard.',
    primary: true,
  },
  {
    id: 'lab',
    label: 'Battle Lab',
    kicker: 'Seeded simulators',
    description: 'Build two squads, run repeated battles, and scrub a 3D replay.',
  },
  {
    id: 'practice',
    label: 'Practice',
    kicker: 'Shop drills',
    description: 'Rehearse purchases, upgrades, and timed shop transitions.',
  },
  {
    id: 'benchmark',
    label: 'Loadout Lab',
    kicker: 'Item science',
    description: 'Compare loadouts against stationary targets and rank replacements.',
  },
  {
    id: 'art-review',
    label: 'Character Gallery',
    kicker: 'Painted roster',
    description: 'Inspect every illustrated dweller with pose and camera controls.',
  },
];

function hasCampaignSave() {
  try {
    return !!localStorage.getItem('wt_save');
  } catch {
    return false;
  }
}

export default function MainMenu({ onNavigate }) {
  const saveReady = useMemo(() => hasCampaignSave(), []);
  const open = id => onNavigate?.(id);

  return (
    <main
      className="command-page main-menu"
      style={{ '--menu-art': `url(${BASE}/images/environments/commonwealth-menu-v3.png)` }}
    >
      <div className="main-menu-stage" aria-hidden="true" />
      <div className="main-menu-veil" aria-hidden="true" />

      <section className="main-menu-panel" aria-labelledby="main-menu-title">
        <p className="command-kicker main-menu-kicker">Vault-Tec · Overseer Briefing</p>
        <div className="main-menu-brand">
          <span className="command-brand-mark" aria-hidden="true">W</span>
          <div>
            <p className="main-menu-product">Wasteland Tactics</p>
            <h1 id="main-menu-title">Welcome to Vault 38.</h1>
          </div>
        </div>
        <p className="main-menu-lede">
          A cutaway vault training room, expressive dwellers, and blue-and-gold command surfaces.
          Choose a mode to begin. Deep links and local saves stay exactly where you left them.
        </p>

        <div className="main-menu-actions">
          <button type="button" className="command-btn primary main-menu-play" onClick={() => open('campaign')}>
            {saveReady ? 'Open Campaign' : 'Enter Campaign'}
          </button>
          {saveReady && (
            <p className="main-menu-save-note" role="status">
              A checkpoint is waiting on the campaign title screen — use CONTINUE there to resume.
            </p>
          )}
        </div>

        <ul className="main-menu-grid">
          {MODES.map(mode => (
            <li key={mode.id}>
              <button
                type="button"
                className={`main-menu-card${mode.primary ? ' is-primary' : ''}`}
                aria-label={mode.label}
                onClick={() => open(mode.id)}
              >
                <span className="main-menu-card-kicker">{mode.kicker}</span>
                <span className="main-menu-card-label">{mode.label}</span>
                <span className="main-menu-card-copy">{mode.description}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}
