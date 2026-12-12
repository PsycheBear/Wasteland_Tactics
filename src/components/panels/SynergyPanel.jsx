// Left-hand synergy panel — TFT-style tier ladders plus the active augment
// list. Memoized: it only re-renders when the board's synergies or the
// augment list actually change, not on every parent render.

import React from 'react';
import { GameIcon, createGameIcon } from '../GameIcon.jsx';
import { AUGMENT_POOL } from '../../data/augments.js';
import './SynergyPanel.css';

function SynergyPanel({ synergies, augments }) {
  return (
    <div className="wt-synergy-panel">
      <div className="wt-panel-header">SYNERGIES</div>
      {synergies.length === 0 ? <div className="wt-synergy-empty">No active synergies</div> : synergies.map(s => {
        // TFT-style tier ladder: surface every threshold (2, 3, ...) and highlight reached ones.
        // bonuses is keyed by count thresholds — derive the ladder from that data.
        const tiers = Object.keys(s.bonuses).map(Number).sort((a, b) => a - b);
        const reachedTiers = tiers.filter(t => s.count >= t);
        const activeTier = reachedTiers.length ? reachedTiers[reachedTiers.length - 1] : null;
        const nextTier = tiers.find(t => s.count < t);
        const displayBonus = activeTier ? s.bonuses[activeTier] : (nextTier ? `Need ${nextTier - s.count} more for ${s.bonuses[nextTier]}` : s.bonuses[tiers[0]]);
        return (
        <div key={s.trait} className={`wt-synergy-row wt-trait-row ${activeTier ? 'wt-synergy-row-active is-active' : 'is-inactive'}`} tabIndex={0} title={displayBonus} data-trait={s.trait} data-tier={reachedTiers.length} style={{ '--synergy-color': s.color }}>
          <div className="wt-trait-heading">
            <span className="wt-trait-badge"><GameIcon iconImg={s.iconImg} icon={s.icon} size={34} /><span aria-label={`${s.count} ${s.name} companions`} className="wt-trait-count">{s.count}</span></span>
            <div className="wt-trait-summary">
            <strong className="wt-trait-name">{s.name}</strong>
          {/* TFT-style tier ladder: 2 › 4 › 6 with reached tiers bright + active tier outlined. */}
          <div className="wt-trait-thresholds" aria-label={`${s.name} thresholds`}>
            {tiers.map((t, idx) => {
              const reached = s.count >= t;
              const isActive = t === activeTier;
              return (
                <React.Fragment key={t}>
                  <span
                    title={`${t}: ${s.bonuses[t]}`}
                    className={`${reached ? 'is-reached' : ''} ${isActive ? 'wt-synergy-tier-active' : ''}`}
                    aria-current={isActive ? 'step' : undefined}
                  >{t}</span>
                  {idx < tiers.length - 1 && (
                    <i aria-hidden="true">{'›'}</i>
                  )}
                </React.Fragment>
              );
            })}
          </div>
            </div>
          </div>
          <p className="wt-trait-effect">{displayBonus}</p>
        </div>
        );
      })}
      {augments.length > 0 && (
        <div className="vault-perks" style={{ marginTop: 8, borderTop: '1px solid var(--ui-border-dim)', paddingTop: 6 }}>
          <div style={{ fontSize: 10, fontWeight: 'bold', color: '#cc66ff', marginBottom: 4 }}>AUGMENTS</div>
          {augments.map(augId => {
            const aug = AUGMENT_POOL.find(a => a.id === augId);
            if (!aug) return null;
            return React.createElement('div', { key: augId, style: { fontSize: 9, marginBottom: 2, opacity: 0.8, display: 'flex', alignItems: 'center', gap: 3 } }, createGameIcon(aug.iconImg, aug.icon, 10), ` ${aug.name}`);
          })}
        </div>
      )}
    </div>
  );
}

export default React.memo(SynergyPanel);
