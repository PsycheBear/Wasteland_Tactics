import React from 'react';
import { LAUNCH_ART, LaunchIcon, OverseerButton } from '../LaunchControls.jsx';
import './VaultServices.css';

function Volume({ value, onChange, onRestart }) {
  return <details className="vault-radio"
    onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) e.currentTarget.open = false; }}
    onKeyDown={e => {
      if (e.key !== 'Escape') return;
      e.currentTarget.open = false;
      e.currentTarget.querySelector('summary').focus();
    }}>
    <summary aria-label="Volume controls" title="Volume controls"><LaunchIcon name="audio" /></summary>
    <div className="vault-radio-controls">
      <label>Master volume <span>{value}%</span>
        <input type="range" min="0" max="100" value={value} onChange={e => onChange(Number(e.target.value))} />
      </label>
      <button type="button" onClick={onRestart}><LaunchIcon name="replay" /> Restart track</button>
    </div>
  </details>;
}

export default function VaultServices({
  active, onTab, onOpenLab, onOpenPractice, onOpenBenchmark, onProfile, tactician, rank,
  volume, onVolume, onRestart, children,
}) {
  const controls = [
    ['main', 'HOME', 'back'],
    ['cosmetics', 'ARMORY', 'cosmetics'],
    ['shop', 'SHOP', 'shop'],
    ['settings', 'SETTINGS', 'settings'],
    ['lab', 'BATTLE LAB', 'lab', onOpenLab],
    ['practice', 'PRACTICE', 'practice', onOpenPractice],
    ['benchmark', 'LOADOUT LAB', 'benchmark', onOpenBenchmark],
  ];
  return <main className="vault-services" style={LAUNCH_ART}>
    <div className="launch-background" aria-hidden="true" />
    <header className="vault-toolbar">
      <OverseerButton tactician={tactician} rank={rank} onClick={onProfile} />
      <nav aria-label="Vault menu">
        {controls.filter(c => c.length === 3 || c[3]).map(([id, label, icon, action]) =>
          <button type="button" key={id} aria-current={active === id ? 'page' : undefined}
            onClick={action || (() => onTab(id))}>
            <LaunchIcon name={icon}/>{label}
          </button>)}
      </nav>
      <Volume value={volume} onChange={onVolume} onRestart={onRestart}/>
    </header>
    <div className="vault-service-body">{children}</div>
  </main>;
}
