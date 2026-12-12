import React from 'react';
import { BASE } from '../baseUrl.js';
import { IMAGES } from '../data/images.js';
import { TacticianArt } from './Tactician.jsx';
import './MainMenu.css';

export const LAUNCH_ART = {
  '--expedition': `url("${BASE}/images/environments/vault-expedition-v18.png")`,
  '--commonwealth': `url("${BASE}/images/environments/commonwealth-menu-v3.png")`,
};

export function LaunchRoom({ className, children }) {
  const [settings] = React.useState(() => {
    try { return JSON.parse(localStorage.getItem('wt_settings')); }
    catch { return null; }
  });
  return <main className={`launch-room ${className}`} style={LAUNCH_ART}
    data-reduced={!!settings?.reducedAnimations} data-theme={settings?.uiTheme || 'tactical'}>
    {children}
  </main>;
}

export function overseerRank(bestRound) {
  const ranks = ['Wastelander', 'Scavenger', 'Vault Dweller', 'Knight', 'Paladin', 'Elder'];
  const colors = ['#888888', '#cccccc', '#1eff00', '#4488ff', '#cc44ff', '#ffd700'];
  const i = Math.min(5, Math.floor(Math.max(0, Number(bestRound) || 0) / 5));
  return { name: ranks[i], color: colors[i], tier: i + 1 };
}

// A single-weight set of stamped enamel pictograms for the front end.
const icons = {
  audio: <path d="M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8m3-11q7 7 0 14"/>,
  replay: <path d="M3 10a9 9 0 1 1 1.6 7M3 4v6h6"/>,
  health: <path fill="currentColor" d="M12 21 3 12C-3 4 8 0 12 7c4-7 15-3 9 5z"/>,
  power: <path fill="currentColor" d="m14 2-11 12h8L9 22l12-13h-8z"/>,
  check: <path strokeWidth="3.2" d="m4 12 5 5L20 6"/>,
  chevron: <path strokeWidth="3" d="m9 5 7 7-7 7"/>,
  collection: <path d="M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14M5 9l4 .7M5 13l4 .7M15 9.7l4-.7m-4 4.7 4-.7"/>,
  lab: <><circle cx="12" cy="8" r="3.5"/><path d="M6 20a6 6 0 0 1 12 0H6zM5 7a3 3 0 0 0 0 6m-3 6v-1q0-3 3-3m14-8a3 3 0 0 1 0 6m3 6v-1q0-3-3-3"/></>,
  leaderboard: <path d="M6 3h12v5a6 7 0 0 1-12 0zM6 5H2q0 7 5 7m11-7h4q0 7-5 7m-5 3v3m-5 3h10l-1-3H8z"/>,
  practice: <><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 1v5m0 12v5M1 12h5m12 0h5"/></>,
  benchmark: <><rect x="2" y="7" width="20" height="13" rx="2"/><path d="M8 7V4h8v3M2 12h20m-12 0v3h4v-3"/></>,
  'art-review': <><rect x="5" y="3" width="15" height="18" rx="1.5"/><circle cx="12.5" cy="10" r="2.6"/><path d="M8 17c1-4.4 8-4.4 9 0M2 7h4m-4 5h4m-4 5h4"/></>,
  shop: <><path d="M2 10l2-6h16l2 6M4 13v8h16v-8M2 10q2.5 5 5 0 2.5 5 5 0 2.5 5 5 0 2.5 5 5 0M9 21v-5h6v5"/></>,
  cosmetics: <path d="M4 3h16v11c0 3-4 5.5-8 8-4-2.5-8-5-8-8zM4 9l8 5 8-5M4 5l8 5 8-5"/>,
  settings: <><path d="M10 2h4l.6 2.5 2 .9 2.4-1.2 2.6 3.3-1.7 2 .4 2.3 2.2 1.4-1 3.8-2.6-.1-1.5 1.7.2 2.2-3.6 1.4-1.5-2h-2l-1.6 2-3.5-1.6.4-2.5L4.1 16l-2.4-.2-.4-3.9 2.3-1 .6-2.1-1.3-2.3 3-2.6 2.2 1.3 1.5-.7z"/><circle cx="12" cy="12" r="3.8"/></>,
  back: <path d="M10 5l-7 7 7 7M3 12h18"/>,
  next: <path d="M14 5l7 7-7 7M21 12H3"/>,
  badge: <path d="M12 3l2.8 5.8 6.2 1-4.5 4.5 1 6.3-5.5-3-5.5 3 1-6.3L3 9.8l6.2-1z" fill="currentColor"/>,
};

export function LaunchIcon({ name }) {
  return <svg className="launch-symbol" aria-hidden="true" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{icons[name]}</svg>;
}

export function OverseerButton({ tactician, rank, onClick }) {
  return <button className="launch-profile" onClick={onClick} aria-label="Open profile and stats">
    <span className="launch-avatar"><TacticianArt id={tactician} portrait className="launch-portrait" /></span>
    <span className="launch-id"><strong>Overseer <small>#38</small></strong>
      <span className="launch-rank"><LaunchIcon name="badge"/>{rank.name}</span>
    </span>
  </button>;
}

export function VaultStamp() {
  return <span className="launch-stamp" aria-label="Vault 38">
    <svg viewBox="0 0 120 44" aria-hidden="true" fill="currentColor">
      <path d="M0 8h39v5H6zm10 9h27v5H16zm10 9h19v5H26zM120 8H81v5h33zm-10 9H83v5h21zm-10 9H81v5h13z"/>
      <circle cx="60" cy="21" r="19" stroke="currentColor" strokeWidth="3" fill="none"/>
      <text x="60" y="30" textAnchor="middle" fontSize="26" fontWeight="800">38</text>
    </svg>
  </span>;
}

export function LaunchActions({ caps, onTab, children }) {
  return <div className="launch-actions">
    <button className="launch-wallet" onClick={() => onTab('shop')} aria-label={`${caps} bottlecaps, open store`} title="Store">
      <img src={IMAGES.caps} alt="" />{Number(caps).toLocaleString()}<span>+</span>
    </button>
    {children}
    <button onClick={() => onTab('settings')} aria-label="SETTINGS" title="Settings"><LaunchIcon name="settings" /><span>Settings</span></button>
  </div>;
}

export function LaunchButton({ children, onClick }) {
  return <button type="button" className="launch-go" onClick={onClick}>
    <span className="launch-go-face">
      <svg aria-hidden="true" viewBox="0 0 32 32">
        <circle cx="16" cy="16" r="14" fill="none" stroke="currentColor" strokeDasharray="3.5 2" strokeWidth="3"/>
        <circle cx="16" cy="16" r="11" fill="none" stroke="currentColor" strokeWidth="1.75"/>
        <path d="M19 5L9 17h6l-2 10 10-13h-6z" fill="currentColor"/>
      </svg>
      <strong>{children}</strong>
      <svg aria-hidden="true" viewBox="0 0 30 24"><path d="M0 2l9 10-9 10h8l9-10-9-10zm12 0 9 10-9 10h8l9-10-9-10z" fill="currentColor"/></svg>
    </span>
  </button>;
}
