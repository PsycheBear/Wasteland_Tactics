// ProfilePanel — lifetime stats + recent errors + build export/import.
//
// Stats source: localStorage `wt_player_stats` (read via useSave helpers).
// Errors: the ring buffer in lib/logger.js.
// Build codec: lib/buildCodec.js (Export → clipboard, Import → parses pasted
// text and calls back into the parent's onImport handler if provided).
//
// Replay viewer is opened by toggling local UI state inside this modal; it
// renders <ReplayViewer> when the user clicks "View Replays".

import React, { useState } from 'react';
import { loadPlayerStats } from '../hooks/useSave.js';
import { getRecentErrors } from '../lib/logger.js';
import { encode as encodeBuild, decode as decodeBuild } from '../lib/buildCodec.js';
import ReplayViewer from './ReplayViewer.jsx';
import Modal from './Modal.jsx';
import './campaign/VaultPanel.css';
import './ProfilePanel.css';

export default function ProfilePanel({ onClose, currentBuild = null, onImport = null }) {
  const [stats] = useState(() => loadPlayerStats());
  const [errors] = useState(() => getRecentErrors());
  const [importText, setImportText] = useState('');
  const [importMsg, setImportMsg] = useState('');
  const [showReplays, setShowReplays] = useState(false);

  const bossRecord = stats.bossRecord || {};

  const handleExport = async () => {
    if (!currentBuild) { setImportMsg('No active build to export.'); return; }
    try {
      const code = encodeBuild(currentBuild);
      try {
        await navigator.clipboard.writeText(code);
        setImportMsg('Build code copied to clipboard.');
      } catch (_) {
        setImportMsg(code); // fall back to showing the code so the user can copy manually
      }
    } catch (e) {
      setImportMsg(`Export failed: ${e.message}`);
    }
  };

  const handleImport = () => {
    try {
      const parsed = decodeBuild(importText);
      if (typeof onImport === 'function') onImport(parsed);
      setImportMsg('Build imported.');
    } catch (e) {
      setImportMsg(`Import failed: ${e.message}`);
    }
  };

  if (showReplays) {
    return <ReplayViewer onClose={() => setShowReplays(false)} />;
  }

  return (
    <Modal onClose={onClose} label="Vault-Tec profile" panelClassName="vault-panel archive-panel"
      scrimStyle={{ background: '#041724bd', backdropFilter: 'blur(5px)' }}>
      <header>
        <h1>VAULT-TEC PROFILE</h1>
        <button onClick={onClose}>Close</button>
      </header>
      <div className="archive-content">
        <section>
          <h2>Lifetime Stats</h2>
          <dl className="archive-stats">
            <div><dt>Runs played</dt><dd>{stats.runs ?? 0}</dd></div>
            <div><dt>Best round</dt><dd>{stats.bestRound ?? 0}</dd></div>
            <div><dt>Total bottlecaps earned</dt><dd>{stats.totalGold ?? 0}</dd></div>
            <div><dt>Favorite trait</dt><dd>{stats.favoriteTrait || 'n/a'}</dd></div>
          </dl>
        </section>

        <section>
          <h2>Boss Record</h2>
          {Object.keys(bossRecord).length === 0 ? (
            <p>No boss outcomes recorded yet.</p>
          ) : (
            <dl className="archive-bosses">
              {Object.entries(bossRecord).map(([name, rec]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd className={rec.wins > rec.losses ? 'archive-positive' : 'archive-negative'}>{rec.wins}W / {rec.losses}L</dd>
                </div>
              ))}
            </dl>
          )}
        </section>

        <section>
          <h2>Build Codes</h2>
          <textarea aria-label="Build code" value={importText} onChange={e => setImportText(e.target.value)}
            placeholder="Paste a build code here to import…" />
          <div className="archive-actions">
            <button onClick={handleImport}>Import Build</button>
            <button onClick={handleExport}>Export Build</button>
          </div>
          {importMsg && <p role="status">{importMsg}</p>}
        </section>

        <section>
          <h2>Recent Errors</h2>
          {errors.length === 0 ? <p>No errors logged.</p> : (
            <div className="archive-log archive-negative">
              {errors.slice().reverse().map((e, i) => (
                <div key={i}>
                  <time>[{new Date(e.time).toLocaleTimeString()}]</time> {e.message}
                </div>
              ))}
            </div>
          )}
        </section>
        <button className="archive-primary" onClick={() => setShowReplays(true)}>View Replays</button>
      </div>
    </Modal>
  );
}
