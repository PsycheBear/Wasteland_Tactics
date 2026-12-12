import React, { useState } from 'react';
import { DIFFICULTY_MODES } from '../data/difficulty.js';
import { campaignStandings } from '../hooks/useSave.js';
import { LaunchButton, LaunchIcon, LaunchRoom, VaultStamp, overseerRank } from './LaunchControls.jsx';
import { TacticianArt, loadTactician } from './Tactician.jsx';
import './campaign/VaultPanel.css';
import './Leaderboard.css';

function CampaignRecords({ records }) {
  if (!records.length) return <div className="records-empty">
    <LaunchIcon name="leaderboard" />
    <h2>No rounds on file</h2>
    <p>Finish a campaign to post your first score.</p>
  </div>;

  return <table aria-label="Best campaigns on this device">
    <thead><tr><th>Rank</th><th>Round</th><th>Difficulty</th><th>Level</th><th>Date</th></tr></thead>
    <tbody>{records.map(({ time, round, level, difficultyId }, index) => {
      const rank = records.findIndex(record => record.round === round) + 1;
      const mode = DIFFICULTY_MODES.find(entry => entry.id === difficultyId);
      return <tr key={index} className={rank === 1 ? 'records-first' : undefined}>
        <th scope="row">#{rank}</th>
        <td>{round}</td>
        <td>{mode?.name ?? '—'}</td>
        <td>{Number.isInteger(level) ? level : '—'}</td>
        <td>{Number.isFinite(time) ? new Date(time).toLocaleDateString() : 'Legacy'}</td>
      </tr>;
    })}</tbody>
  </table>;
}

export default function Leaderboard({ onNavigate }) {
  const [{ runs, bestRound, records }] = useState(() => campaignStandings());
  const [tactician] = useState(loadTactician);
  return <LaunchRoom className="records-room">
    <div className="launch-background" aria-hidden="true" />
    <header className="launch-header">
      <button className="launch-back" onClick={() => onNavigate('menu')}><LaunchIcon name="back" />Home</button>
      <span className="launch-location"><VaultStamp />Vault 38</span>
    </header>
    <div className="vault-panel-scroll">
      <section className="vault-panel">
        <h1>Leaderboard</h1>
        <div className="records-layout">
          <div className="records-profile">
            <div className="records-portrait"><TacticianArt id={tactician} portrait /></div>
            <div>
              <h2>Overseer #38</h2>
              <span className="launch-rank"><LaunchIcon name="badge" />{overseerRank(bestRound).name}</span>
            </div>
            <dl>
              <div><dt>Best round</dt><dd>{bestRound || '—'}</dd></div>
              <div><dt>Campaigns</dt><dd>{runs}</dd></div>
            </dl>
          </div>
          <div className="records-scores">
            <div className="records-label"><span>Top 10 campaigns</span><small>This device</small></div>
            <CampaignRecords records={records} />
          </div>
        </div>
      </section>
    </div>
    <footer className="launch-footer">
      <LaunchButton onClick={() => onNavigate('campaign')}>PLAY</LaunchButton>
    </footer>
  </LaunchRoom>;
}
