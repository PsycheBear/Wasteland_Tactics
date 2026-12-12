import React from 'react';
import { useCombatTick } from '../../game/uiStores.js';
import { CAMPAIGN_COMBAT_SECONDS, CAMPAIGN_STEP_SECONDS } from '../../systems/combatRules.js';

// Keep high-frequency combat updates inside the clock, away from the shop.
export default function CampaignClock({ phase, timer, paused }) {
  const tick = useCombatTick();
  const combat = phase === 'combat';
  const remaining = combat ? Math.max(0, Math.ceil(CAMPAIGN_COMBAT_SECONDS - tick * CAMPAIGN_STEP_SECONDS)) : timer;
  const manual = remaining === null;
  const hint = 'Unlimited prep. Select Fight when ready.';
  return <div className="wt-stat-block campaign-clock">
    <span className="wt-stat-label">{paused ? 'PAUSED' : combat ? 'COMBAT' : manual ? 'MANUAL' : 'TIMER'}</span>
    {manual ? <strong className="wt-stat-value" role="timer" title={hint} aria-label={hint}>∞</strong>
      : <strong className={`wt-stat-value ${remaining <= 5 ? 'wt-timer-urgent' : ''}`}>{remaining}s</strong>}
    {combat && <span className="campaign-clock-progress" aria-hidden="true"><i style={{ width: `${Math.max(0, Math.min(100, remaining / CAMPAIGN_COMBAT_SECONDS * 100))}%` }} /></span>}
  </div>;
}
