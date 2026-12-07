import React, { useId, useState } from 'react';
import { BASE } from '../baseUrl.js';
import { UNIT_DATABASE } from '../data/units.js';
import { SHOP_ODDS } from '../data/constants.js';
import { TRAITS } from '../data/traits.js';
import { IMAGES } from '../data/images.js';
import illustratedRoster from '../data/illustratedRoster.json';
import { getHeaderUrl, getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import './CampaignShop.css';

export const SHOP_TIER_COLORS = ['#b8c4b5', '#80b484', '#6aa7c8', '#b094c8', '#e2bc56'];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function CapIcon() {
  return <img className="ct-shop-cap" src={IMAGES.caps} alt="" aria-hidden="true" draggable="false" />;
}

function LockIcon({ locked = false }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={locked ? 'M5.5 9V6a4.5 4.5 0 0 1 9 0v3' : 'M5.5 9V6a4.5 4.5 0 0 1 9 0'} /><rect x="4" y="8.5" width="12" height="9" rx="1.8"/><path d="M10 12v2.5"/></svg>;
}

/** Reuses the same high-resolution ink-and-paint identity as the arena. */
function ShopArtwork({ unit }) {
  const clipId = `shop-art-${useId().replace(/:/g, '')}`;
  const [paintFailed, setPaintFailed] = useState(false);
  const [fallback, setFallback] = useState(0);
  const asset = illustratedRoster[unit.id];
  const def = UNIT_DATABASE[unit.id];
  const creature = ['dogmeat', 'robot-dog', 'deathclaw'].includes(unit.id);
  if (asset && !paintFailed) {
    const [x, y, width, height] = asset.bounds;
    const crop = [x, y, width, height * (creature ? 1 : .59)];
    return <svg className={`ct-shop-portrait ${creature ? 'is-creature' : ''}`} viewBox={crop.join(' ')} preserveAspectRatio={creature ? 'xMidYMid meet' : 'xMidYMin meet'} role="img" aria-label={`${unit.name} recruitment artwork`}>
      <defs><clipPath id={clipId} clipPathUnits="userSpaceOnUse"><rect x={x} y={y} width={width} height={crop[3]} /></clipPath></defs>
      <image href={`${BASE}/${asset.url}`} width={asset.width} height={asset.height} clipPath={`url(#${clipId})`} onError={() => setPaintFailed(true)} />
    </svg>;
  }
  const sources = [...new Set([
    hasPortrait(def?.portraitBase) && getHeaderUrl(def.portraitBase),
    hasPortrait(def?.portraitBase) && getPortraitUrl(def.portraitBase, 1, unit.id),
    IMAGES[unit.id]?.[1],
  ].filter(Boolean))];
  return sources[fallback]
    ? <img className="ct-shop-fallback-art" src={sources[fallback]} alt={`${unit.name} recruitment artwork`} onError={() => setFallback(value => value + 1)} />
    : <span className="ct-shop-missing-art" aria-hidden="true">{unit.name.split(' ').map(word => word[0]).slice(0, 2).join('')}</span>;
}

/** Campaign owns every transaction; this dock only presents the current shop. */
export default function CampaignShop({
  shop = [], shopLocked = false, gold = 0, level = 3, xp = 0, xpNeeded = 4,
  phase = 'prep', refreshing = false, onBuy, onRefresh, onBuyXp,
  onToggleLock, onInspect, onHover, actions,
}) {
  const odds = SHOP_ODDS[clamp(level, 1, 11)] || SHOP_ODDS[11];
  const experiencePercent = xpNeeded > 0 ? clamp(xp / xpNeeded * 100, 0, 100) : 100;
  const canManageShop = phase === 'prep';
  return <section className="campaign-shop" aria-label="Companion recruitment shop" data-has-actions={!!actions} data-shop-locked={shopLocked} style={{ '--shop-wall-art': `url("${BASE}/images/environments/vault-training-wall-v4.png")` }}>
    <div className="ct-shop-rail">
      <div className="ct-shop-level"><strong>Lv. {level}</strong><span>{level >= 9 ? 'MAX' : `${xp}/${xpNeeded} XP`}</span><div className="ct-shop-xp" role="progressbar" aria-label="Experience progress" aria-valuemin={0} aria-valuemax={xpNeeded} aria-valuenow={xp}><i style={{ width: `${experiencePercent}%` }} /></div></div>
      <div className="ct-shop-odds" aria-label={`Recruitment odds at level ${level}`}><span className="ct-shop-odds-label">RECRUIT ODDS</span>{odds.map((chance, index) => <span key={index} title={`${index + 1}-cap companions: ${chance}%`} aria-label={`${index + 1}-cost: ${chance}%`} style={{ '--tier-color': SHOP_TIER_COLORS[index] }}><i aria-hidden="true" />{chance}%</span>)}</div>
      <div className="ct-shop-caps" aria-label={`${gold} caps available`}><CapIcon /><strong>{gold}</strong></div>
      <button className="ct-shop-lock" type="button" onClick={() => onToggleLock?.()} aria-label={shopLocked ? 'Unlock shop' : 'Lock shop'} aria-pressed={shopLocked} title={shopLocked ? 'Shop locked: keep all remaining offers between rounds. Click to unlock.' : 'Lock the whole shop to keep all remaining offers between rounds.'}><LockIcon locked={shopLocked} /><span>{shopLocked ? 'Locked' : 'Lock'}</span></button>
    </div>
    <div className="ct-shop-body">
      <div className="ct-shop-controls">
        <button className="ct-shop-economy ct-shop-buy-xp" type="button" onClick={onBuyXp} disabled={!canManageShop || gold < 4 || level >= 9} aria-label="BUY XP for 4 caps" title={level >= 9 ? 'Maximum level reached' : 'Buy 4 experience'}><span><b>Buy XP</b><small><CapIcon />4</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 14 8-8 8 8-3 3-5-5-5 5Z"/><path d="m7 19 5-5 5 5-2 2-3-3-3 3Z"/></svg></button>
        <button className="ct-shop-economy ct-shop-refresh" type="button" onClick={onRefresh} disabled={!canManageShop || gold < 2} aria-label="REROLL shop for 2 caps" title="Refresh the whole shop for 2 caps and release its lock"><span><b>Refresh</b><small><CapIcon />2</small></span><svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M19 8a8 8 0 1 0 1 6"/><path d="M19 3v6h-6"/></svg></button>
      </div>
      <div className={`ct-shop-cards ${refreshing ? 'is-refreshing' : ''}`}>
        {Array.from({ length: 5 }, (_, index) => {
          const unit = shop[index];
          const affordable = !!unit && gold >= unit.cost;
          const traits = (UNIT_DATABASE[unit?.id]?.traits || unit?.traits || []).map(id => TRAITS[id]).filter(Boolean);
          return <article key={unit ? `${index}-${unit.uid || unit.id}` : `sold-${index}`} aria-label={`Shop slot ${index + 1}: ${unit?.name || 'sold'}`} className={`ct-shop-card ${unit ? '' : 'is-sold'} ${unit && !affordable ? 'is-unaffordable' : ''}`} data-cost={unit?.cost || undefined} data-shop-slot={index} style={{ '--tier-color': SHOP_TIER_COLORS[clamp((unit?.cost || 1) - 1, 0, 4)] }}
            onContextMenu={event => { event.preventDefault(); if (unit) onInspect?.(event, unit); }} onMouseEnter={() => { if (unit) onHover?.(unit); }}>
            <button className="ct-shop-buy" type="button" disabled={!affordable} aria-label={unit ? `Buy ${unit.name} from shop slot ${index + 1} for ${unit.cost} caps` : `Shop slot ${index + 1}: sold`} onClick={() => onBuy?.(index)}>
              {unit ? <>
                <span className="ct-shop-splash"><ShopArtwork unit={unit} /><span className="ct-shop-traits">{traits.map(trait => <span key={trait.name} title={trait.name}>{trait.iconImg ? <img src={trait.iconImg} alt="" /> : <i aria-hidden="true" />}{trait.name}</span>)}</span></span>
                <span className="ct-shop-card-footer"><strong>{unit.name}</strong><span className="ct-shop-price"><CapIcon /><b>{unit.cost}</b></span></span>
              </> : <><span className="ct-shop-shutter"><span>RECRUITED</span><i aria-hidden="true" /></span><span className="ct-shop-sold-footer">SLOT {index + 1}</span></>}
            </button>
          </article>;
        })}
      </div>
      {actions && <div className="ct-shop-actions">{actions}</div>}
    </div>
  </section>;
}
