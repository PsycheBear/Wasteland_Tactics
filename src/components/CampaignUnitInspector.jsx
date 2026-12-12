import React, { useId, useState } from 'react';
import { BASE } from '../baseUrl.js';
import { IMAGES } from '../data/images.js';
import { UNIT_DATABASE } from '../data/units.js';
import { TRAITS } from '../data/traits.js';
import { COMPLETED_ITEMS, ITEM_COMPONENTS } from '../data/items.js';
import roster from '../data/illustratedRoster.json';
import raiders from '../data/illustratedRaiders.json';
import { getPortraitUrl } from '../lib/portraitPath.js';
import { getStarMultiplier } from '../systems/combatRules.js';
import { actorWeaponProfile } from '../threeD/hex3D.js';
import './CampaignUnitInspector.css';

const gear = { ...ITEM_COMPONENTS, ...COMPLETED_ITEMS };
const clamp = (value, max) => Math.max(0, Math.min(value, max));
const number = value => Math.round(value).toLocaleString('en-US');
const percent = value => Math.round(value * 100) + '%';

// The pre-fight preview includes the star tier and equipped gear. Combat
// values already incorporate those modifiers, position and team bonuses.
function readStats(unit, live, items) {
  const tier = getStarMultiplier(unit.stars);
  const bonus = key => items.reduce((sum, item) =>
    sum + (item?.stat === key ? item.value : item?.effects?.[key] || 0), 0);
  const health = live?.maxHp ?? Math.round((unit.hp || 0) * tier + bonus('hp') + (unit.scalingBonus?.hp || 0));
  const baseCapacity = unit.apMax || 0;
  const firstCast = unit.id === 'deacon' && unit.stars >= 3 ? Math.floor(baseCapacity / 2) : baseCapacity;
  const capacity = live?.manaMax ?? live?.apMax ?? firstCast;
  const attack = live?.atk ?? (unit.atk || 0) * tier + bonus('atk') + (unit.scalingBonus?.atk || 0);
  const defense = live?.def ?? (unit.def || 0) + bonus('def') + (unit.scalingBonus?.def || 0);
  const apGain = live?.apGain ?? (unit.apGain || 0) * (1 + bonus('apGain') + bonus('apGainBonus'));
  const apOnHit = live?.apOnHit ?? unit.apOnHit ?? 0;
  const crit = 1 - (1 - clamp(live?.itemCritChance ?? bonus('critChance'), 1)) * (1 - clamp(live?.critBonus ?? 0, 1));
  return {
    health, hp: live?.currentHp ?? health,
    capacity, ap: live?.mana ?? live?.ap ?? Math.floor(baseCapacity * bonus('startAp')),
    apGain, apOnHit,
    stats: [
      ['Attack', number(attack), '#ffab5f', 'm14 2 6 2 2 6-9 8-3-3-4 4-2-2 4-4-3-3zM4 14l6 6'],
      ['AP per attack', number(apGain), '#9ce2ca', 'M14 2 5 14h6l-1 8 9-12h-6z'],
      ['Ability power bonus', percent(live?.itemAbilityPower ?? bonus('abilityPower')), '#daa5ff', 'm12 2 2 7 7 3-7 2-2 8-3-8-7-2 7-3z'],
      ['Defense', number(defense), '#f4cb71', 'M12 2 3 6v4q0 7 9 12 9-5 9-12V6zM12 7v10q5-4 5-8z'],
      ['Damage reduction', percent(live?.damageResist ?? bonus('damageReduction')), '#72d7f6', 'M5 7h14l2 8-9 6-9-6zM8 3h8M8 13h8'],
      ['Attacks per second', (live?.attackSpeed ?? unit.attackSpeed ?? 1).toFixed(2), '#f5de96', 'M3 18a10 10 0 1 1 18 0M12 15l5-7M4 12h2m12 0h2M11 15a1 1 0 1 1 2 0 1 1 0 0 1-2 0'],
      ['Critical chance', percent(crit), '#f58269', 'm4 4 7 4 4-6 1 7 6-2-5 6 5 4-8-1-3 6-1-7-8 2 5-6z'],
      ['Armor penetration', percent(live?.defPierce ?? bonus('defPierce')), '#efa37a', 'M4 18 20 3l-2 8m2-8-8 2M4 10l10 10M4 6l14 14'],
      ['Dodge chance', percent(clamp(live?.dodge ?? bonus('dodge'), 1)), '#b9da9d', 'm3 5 7 7-7 7m9-14 7 7-7 7'],
      ['AP when hit', number(apOnHit), '#7dccf1', 'm12 2-7 10a7 7 0 1 0 14 0zM8 14h8m-4-4v8'],
    ],
  };
}

function Portrait({ unit, src }) {
  const clip = 'inspector-' + useId().replace(/:/g, '');
  const art = roster[unit.id] || raiders[unit.creepArt];
  if (!art) return src ? <img className="ci-portrait" src={src} alt="" /> : null;
  const [x, y, width, height] = art.bounds;
  const crop = ['deathclaw', 'dogmeat', 'robot-dog'].includes(unit.id) ? .86 : .52;
  return <svg className="ci-portrait" viewBox={[x, y, width, height * crop].join(' ')} preserveAspectRatio="xMidYMin meet" aria-hidden="true">
    <defs><clipPath id={clip}><rect x={x} y={y} width={width} height={height * crop} /></clipPath></defs>
    <image href={`${BASE}/${art.url}`} width={art.width} height={art.height} clipPath={`url(#${clip})`} />
  </svg>;
}

function Meter({ label, value, max, kind }) {
  const filled = Math.round(clamp(value, max));
  return <div className={`ci-meter ci-${kind}`} role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={filled}>
    <i style={{ width: `${max ? clamp(value, max) / max * 100 : 0}%` }} />
    <b>{number(filled)} / {number(max)}</b>
  </div>;
}

function Formation({ row }) {
  return <svg viewBox="0 0 52 33" aria-hidden="true">{[[17, 8], [35, 8], [8, 24], [26, 24], [44, 24]].map(([x, y], i) =>
    <path key={i} d={`M${x} ${y - 7.5}l6.5 3.8v7.4l-6.5 3.8-6.5-3.8v-7.4z`} stroke="currentColor" strokeWidth="1.8"
      fill={(i < 2 ? 'Front' : 'Back') === row ? 'currentColor' : 'none'} />)}</svg>;
}

function Panel({ unit, live, location, index, phase, onClose, onSell, onDeploy, onRecall, lore, loreHint }) {
  const id = useId();
  const [tip, setTip] = useState(null);
  const stars = unit.stars || 1;
  const itemKeys = live?.items ?? unit.items ?? [];
  const items = itemKeys.map(key => gear[key]);
  const { health, hp, capacity, ap, stats, apGain, apOnHit } = readStats(unit, live, items);
  const profile = actorWeaponProfile({ ...unit, ...live, position: location === 'board' ? index : live?.position });
  const dual = unit.range === 'dual' && !live && location !== 'board';
  const mode = dual ? 'Dual' : profile.attackMode === 'melee' ? 'Melee' : 'Ranged';
  const role = TRAITS[unit.role];
  const position = location === 'board' ? index : live?.position;
  const row = location === 'bench' ? 'Bench' : Number.isInteger(position) ? position >= 7 ? 'Front' : 'Back' : dual ? 'Dual' : mode === 'Melee' ? 'Front' : 'Back';
  const price = unit.cost * (stars === 3 ? 9 : stars === 2 ? 3 : 1);
  const src = unit.creepArt ? `${BASE}/images/creeps/${unit.creepArt}.${unit.creepArtExt || 'png'}`
    : getPortraitUrl(unit.portraitBase, stars, unit.id) || IMAGES[unit.id]?.[stars] || IMAGES[unit.id]?.[1];
  const canSell = onSell && (location === 'bench' || (location === 'board' && phase !== 'combat'));
  const move = phase === 'prep' && (location === 'bench' ? onDeploy : location === 'board' && onRecall);
  const trigger = key => ({
    'aria-describedby': tip === key ? id : undefined,
    onMouseEnter: () => setTip(key), onFocus: () => setTip(key), onClick: () => setTip(key),
    onMouseLeave: () => setTip(null), onBlur: () => setTip(null),
  });
  const activeItem = typeof tip === 'number' ? items[tip] : null;
  const combinations = activeItem && !activeItem.recipe ? Object.values(COMPLETED_ITEMS).filter(item => item.recipe.includes(itemKeys[tip])).slice(0, 3) : [];
  const passiveActive = unit.notStarUpgradable || stars >= 3;
  return <section className="campaign-unit-inspector" aria-label={`${unit.name} unit information`} data-cost={unit.cost}
    onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); if (tip !== null) setTip(null); else onClose?.(); } }}>
    <div className="ci-rank" aria-label={`${stars} star${stars === 1 ? '' : 's'}`}><span aria-hidden="true">{'★'.repeat(stars)}</span></div>
    <header className="ci-banner" style={{ '--ci-art': `url("${BASE}/images/environments/vault-training-wall-v4.png")` }}>
      <Portrait unit={unit} src={src} />
      <div className="ci-traits">{(unit.traits || []).map(trait => TRAITS[trait] &&
        <span key={trait}><img src={TRAITS[trait].iconImg} alt="" />{TRAITS[trait].name}</span>)}</div>
      <button type="button" className="ci-close" aria-label="Close unit information" onClick={onClose}>×</button>
    </header>
    <div className="ci-name">
      <h3>{unit.name}</h3>
      {unit.cost > 0 && !unit.isCreep && !unit.isBoss && <span aria-label={`Recruitment cost ${unit.cost} caps`}><img src={IMAGES.caps} alt="" />{unit.cost}</span>}
    </div>
    <Meter label="Health" value={hp} max={health} kind="health" />
    {capacity > 0 && <Meter label="Ability charge" value={ap} max={capacity} kind="charge" />}
    <div className="ci-body">
      <div className="ci-tiles">
        {unit.ability ? <button type="button" className="ci-ability" aria-label={`Ability · ${unit.ability}`} {...trigger('ability')}>
          {src && <img src={src} alt="" />}<span>Ability</span>
        </button> : <span className="ci-tile">{unit.isBoss ? 'Boss' : 'Enemy'}</span>}
        <span className="ci-tile"><Formation row={row} />{row}</span>
        <span className="ci-tile" title={dual ? 'Melee in front, ranged in back' : `${mode} attack range`}>
          <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.4" aria-hidden="true"><circle cx="16" cy="16" r="11" /><path d="M16 0v8m0 16v8M0 16h8m16 0h8"/><circle cx="16" cy="16" r="2.6" fill="currentColor" /></svg>
          {dual ? `1 / ${unit.attackRange}` : `${profile.attackRange} Hex`}
        </span>
      </div>
      <div className="ci-tiles ci-equipment" role="group" aria-label="Equipped items">
        {Array.from({ length: 3 }, (_, i) => items[i]
          ? <button type="button" key={i} aria-label={items[i].name} {...trigger(i)}><img src={items[i].iconImg} alt="" /></button>
          : <span className="ci-slot" key={i} aria-label={`Empty item slot ${i + 1}`} />)}
      </div>
      <div className="ci-role">{role && <img src={role.iconImg} alt="" />}<b>{mode} {role?.name || unit.role}</b></div>
      <dl className="ci-stats" aria-label={live ? 'Combat stats' : 'Stats with stars and equipment before team bonuses'}>
        {stats.map(([label, value, color, path]) => <div key={label} title={label}>
          <dt><svg viewBox="0 0 24 24" stroke={color} strokeWidth="2.3" strokeLinejoin="round" strokeLinecap="round" fill="none" aria-hidden="true"><path d={path}/></svg><span>{label}</span></dt>
          <dd>{value}</dd>
        </div>)}
      </dl>
      {(move || canSell) && <footer className="ci-actions">
        {move && <button type="button" onClick={move}>{location === 'bench' ? 'Deploy to board' : 'Return to bench'}</button>}
        {canSell && <button type="button" className="ci-sell" aria-label={`Sell for ${price} caps`} onClick={() => onSell(location, index)}>Sell <img src={IMAGES.caps} alt="" />{price}</button>}
      </footer>}
      {lore && <blockquote>{lore}</blockquote>}
      {loreHint && <small>Hold Shift or long-press for lore</small>}
    </div>
    {tip === 'ability' && <aside className="ci-flyout" id={id} role="tooltip" aria-label={unit.ability}>
      <header>{src && <img src={src} alt="" />}<h4>{unit.ability}</h4><strong>{capacity} AP</strong></header>
      <p><b>Active</b> {unit.abilityDesc}</p>
      {unit.passiveDesc && <p><b>{passiveActive ? 'Passive' : '3-star passive'}</b> {unit.passiveDesc}</p>}
      <footer><span>AP per attack <b>{number(apGain)}</b></span><span>AP when hit <b>{number(apOnHit)}</b></span></footer>
    </aside>}
    {activeItem && <aside className="ci-flyout" id={id} role="tooltip" aria-label={activeItem.name}>
      <header><img src={activeItem.iconImg} alt="" /><h4>{activeItem.name}</h4></header>
      <p>{activeItem.desc}</p>
      {!!combinations.length && <p><b>Combines into</b> {combinations.map(item => item.name).join(', ')}</p>}
    </aside>}
  </section>;
}

export default function CampaignUnitInspector({ selected, board, bench, combatUnits, phase, ...actions }) {
  if (!selected?.unit) return null;
  const { location, index } = selected;
  const slots = location === 'bench' ? bench : location === 'board' ? board : null;
  // Equipping an item replaces the unit object while selection keeps its UID.
  const unit = slots ? slots[index] : selected.unit;
  if (!unit || unit.uid !== selected.unit.uid) return null;
  const live = phase === 'combat' && location === 'board' ? combatUnits?.find(actor => actor?.uid === unit.uid)
    : unit.currentHp != null ? unit : null;
  const details = { ...UNIT_DATABASE[unit.id], ...unit };
  // The augment changes the ID while an existing selection can still carry Dogmeat's name.
  if (unit.id === 'robot-dog') details.name = UNIT_DATABASE['robot-dog'].name;
  return <Panel key={unit.uid || unit.id} unit={details} live={live} location={location} index={index} phase={phase} {...actions} />;
}
