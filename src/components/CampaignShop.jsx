import React, { useId, useState } from 'react';
import { BASE } from '../baseUrl.js';
import { UNIT_DATABASE } from '../data/units.js';
import { SHOP_ODDS } from '../data/constants.js';
import { TRAITS } from '../data/traits.js';
import { IMAGES } from '../data/images.js';
import illustratedRoster from '../data/illustratedRoster.json';
import { getHeaderUrl, getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import './CampaignShop.css';

export const SHOP_TIER_COLORS = ['#b6c0bb', '#75d697', '#67beff', '#dd9bf8', '#ffbf4d'];
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));

function CapIcon() {
  return <img className="ct-shop-cap" src={IMAGES.caps} alt="" aria-hidden="true" draggable="false" />;
}

function LockIcon({ locked = false }) {
  return <svg viewBox="0 0 20 20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d={locked ? 'M5.5 9V6a4.5 4.5 0 0 1 9 0v3' : 'M5.5 9V6a4.5 4.5 0 0 1 9 0'} /><rect x="4" y="8.5" width="12" height="9" rx="1.8"/><path d="M10 12v2.5"/></svg>;
}

function Streak({ count }) {
  const title = count > 0 ? `Win streak of ${count}` : count < 0 ? `Loss streak of ${-count}` : 'No streak';
  return <div className="ct-shop-streak" data-result={count > 0 ? 'win' : count < 0 ? 'loss' : 'none'} aria-label={title} title={title}>
    <svg viewBox="0 0 20 24" aria-hidden="true" fill="currentColor">
      <path d="M10 23C3 23 0 17 2 11c.4-1.2 1.3-2.8 2.6-4.1-.2 3 1.1 4.2 1.1 4.2S10.2 7.6 8.2 1c4 1.8 7 5.8 7.1 10.3 1.6-1.2 1.7-3.3 1.7-3.3s2.3 2.7 2 6.5C18.6 20.2 14.6 23 10 23Z" />
      <path fill="#142f39" d="M10 21c-3 0-4.2-3-3-5.2L10.4 11c-.1 2 2.8 4 2.7 6.5C13 19.4 11.9 21 10 21Z" />
    </svg>
    <strong>{Math.abs(count)}</strong>
  </div>;
}

function EmptyOffer() {
  return <span className="ct-shop-shutter" aria-hidden="true">
    <svg viewBox="0 0 96 40" fill="none" stroke="currentColor" strokeWidth="5" strokeLinecap="round">
      <circle cx="48" cy="20" r="15"/><circle cx="48" cy="20" r="5" fill="currentColor" stroke="none"/>
      <path d="M8 12h26m-30 8h28M12 28h22M62 12h26m-24 8h28M62 28h22"/>
    </svg>
  </span>;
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
  income, shop = [], shopLocked = false, gold = 0, streak = 0, level = 3, xp = 0, xpNeeded = 4,
  phase = 'prep', refreshing = false, onBuy, onRefresh, onBuyXp,
  onToggleLock, onInspect, onHover, actions,
}) {
  const odds = SHOP_ODDS[clamp(level, 1, 11)] || SHOP_ODDS[11];
  const atMax = level >= 9;
  const experiencePercent = !atMax && xpNeeded > 0 ? clamp(xp / xpNeeded * 100, 0, 100) : 100;
  const canManageShop = phase === 'prep';
  return <section className="campaign-shop" aria-label="Companion recruitment shop" data-has-actions={!!actions} data-shop-locked={shopLocked} style={{
    '--shop-wall-art': `url("${BASE}/images/environments/vault-training-wall-v4.png")`,
    '--shop-wasteland': `url("${BASE}/images/environments/commonwealth-menu-v3.png")`,
  }}>
    <div className="ct-shop-rail">
      <div className="ct-shop-level">
        <strong>Lv. {level}</strong><span>{atMax ? 'MAX' : `${xp}/${xpNeeded}`}</span>
        <div className="ct-shop-xp" role="progressbar" aria-label="Experience progress" aria-valuemin={0} aria-valuemax={atMax ? 1 : xpNeeded} aria-valuenow={atMax ? 1 : xp} aria-valuetext={atMax ? 'Maximum level' : `${xp} of ${xpNeeded} XP`}><i style={{ width: `${experiencePercent}%` }} /></div>
      </div>
      <div className="ct-shop-odds" aria-label={`Recruitment odds at level ${level}`}>{odds.map((chance, index) => <span key={index} title={`${index + 1}-cap companions: ${chance}%`} aria-label={`${index + 1}-cost: ${chance}%`} style={{ '--tier-color': SHOP_TIER_COLORS[index] }}><i aria-hidden="true" />{chance}%</span>)}</div>
      <div className="ct-shop-caps" title={income ? `Income +${income.total} caps · Base +${income.base} · Interest +${income.interest} · Streak +${income.streak}` : 'Available bottlecaps'} aria-label={`${gold} caps available`}><CapIcon /><strong>{gold}</strong></div>
      <Streak count={streak} />
      <button className="ct-shop-lock" type="button" onClick={() => onToggleLock?.()} aria-label={shopLocked ? 'Unlock shop' : 'Lock shop'} aria-pressed={shopLocked} title={shopLocked ? 'Shop locked: keep all remaining offers between rounds. Click to unlock.' : 'Lock the whole shop to keep all remaining offers between rounds.'}><LockIcon locked={shopLocked} /><span>{shopLocked ? 'Locked' : 'Lock'}</span></button>
    </div>
    <div className="ct-shop-body">
      <div className="ct-shop-controls">
        <button className="ct-shop-economy ct-shop-buy-xp" type="button" onClick={onBuyXp} disabled={!canManageShop || gold < 4 || level >= 9} aria-label="BUY XP for 4 caps" title={level >= 9 ? 'Maximum level reached' : 'Buy 4 experience'}><span><b>Buy XP</b><small><CapIcon />4</small></span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m4 14 8-8 8 8-3 3-5-5-5 5Z"/><path d="m7 19 5-5 5 5-2 2-3-3-3 3Z"/></svg></button>
        <button className="ct-shop-economy ct-shop-refresh" type="button" onClick={onRefresh} disabled={!canManageShop || gold < 2} aria-label="REROLL shop for 2 caps" title="Reroll the whole shop for 2 caps and release its lock"><span><b>Reroll</b><small><CapIcon />2</small></span><svg viewBox="0 0 24 24" aria-hidden="true" fill="none"><path d="M19 8a8 8 0 1 0 1 6"/><path d="M19 3v6h-6"/></svg></button>
      </div>
      <div className={`ct-shop-cards ${refreshing ? 'is-refreshing' : ''}`}>
        {Array.from({ length: 5 }, (_, index) => {
          const unit = shop[index];
          const affordable = !!unit && gold >= unit.cost;
          const traitIds = UNIT_DATABASE[unit?.id]?.traits || unit?.traits || [];
          const traits = traitIds.map(id => TRAITS[id]).filter(Boolean);
          return <article key={unit ? `${index}-${unit.uid || unit.id}` : `sold-${index}`} aria-label={`Shop slot ${index + 1}: ${unit?.name || 'sold'}`} className={`ct-shop-card ${unit ? '' : 'is-sold'} ${unit && !affordable ? 'is-unaffordable' : ''}`} data-cost={unit?.cost || undefined} data-shop-slot={index} data-faction={traitIds[0]} style={{ '--tier-color': SHOP_TIER_COLORS[clamp((unit?.cost || 1) - 1, 0, 4)] }}
            onContextMenu={event => { event.preventDefault(); if (unit) onInspect?.(event, unit); }} onMouseEnter={() => { if (unit) onHover?.(unit); }}>
            <button className="ct-shop-buy" type="button" disabled={!affordable} aria-label={unit ? `Buy ${unit.name} from shop slot ${index + 1} for ${unit.cost} caps` : `Shop slot ${index + 1}: sold`} onClick={() => onBuy?.(index)}>
              {unit ? <>
                <span className="ct-shop-splash"><ShopArtwork unit={unit} /><span className="ct-shop-traits">{traits.map(trait => <span key={trait.name} title={trait.name}>{trait.iconImg ? <img src={trait.iconImg} alt="" /> : <i aria-hidden="true" />}{trait.name}</span>)}</span></span>
                <span className="ct-shop-card-footer"><strong title={unit.name}>{unit.name}</strong><span className="ct-shop-price"><CapIcon /><b>{unit.cost}</b></span></span>
              </> : <EmptyOffer />}
            </button>
          </article>;
        })}
      </div>
    </div>
    {actions && <div className="ct-shop-actions">{actions}</div>}
  </section>;
}
