import React from 'react';

export const COMMAND_MODES = [
  { id: 'menu', label: 'Home' },
  { id: 'lab', label: 'Battle Lab' },
  { id: 'practice', label: 'Practice' },
  { id: 'benchmark', label: 'Loadout Lab' },
  { id: 'campaign', label: 'Campaign' },
  { id: 'art-review', label: 'Character Gallery' },
];

export default function CommandHeader({ mode, onNavigate, actions, disabled = false }) {
  return <header className="command-header">
    <button type="button" className="command-brand" aria-label="Return to title screen" onClick={() => { if (mode !== 'menu') onNavigate?.('menu'); }}>
      <span className="command-brand-mark" aria-hidden="true">W</span>
      <span>WASTELAND <b>TACTICS</b><small>COMMONWEALTH COMMAND CENTER</small></span>
    </button>
    <nav className="command-nav" aria-label="Game mode">{COMMAND_MODES.map(item => <button key={item.id} className={mode === item.id ? 'is-active' : ''} aria-current={mode === item.id ? 'page' : undefined} disabled={disabled && mode !== item.id} onClick={() => { if (mode !== item.id) onNavigate?.(item.id); }}>{item.label}</button>)}</nav>
    <div className="command-actions">{actions}</div>
  </header>;
}
