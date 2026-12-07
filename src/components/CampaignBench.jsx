import React, { useId, useState } from 'react';
import { BASE } from '../baseUrl.js';
import { UNIT_DATABASE } from '../data/units.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';
import { IMAGES } from '../data/images.js';
import { getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import illustratedRoster from '../data/illustratedRoster.json';
import './CampaignBench.css';

const DEFAULT_RESERVES = Object.freeze(Array(9).fill(null));

/** Display original painted bitmap art without bringing the 3D runtime into the dock. */
function ReserveFigure({ unit, name, definition }) {
  const [failed, setFailed] = useState(false);
  const [portraitFailed, setPortraitFailed] = useState(false);
  const clipId = `reserve-paint-${useId().replace(/:/g, '')}`;
  const id = unit.id || unit.unitId;
  const asset = Object.hasOwn(illustratedRoster, id) ? illustratedRoster[id] : null;
  const portrait = hasPortrait(definition.portraitBase) || id === 'robot-dog'
    ? getPortraitUrl(definition.portraitBase, unit.stars, id)
    : IMAGES[id]?.[unit.stars] || IMAGES[id]?.[1];
  if (asset && !failed) return <svg className="reserve-bench-painted" viewBox={asset.bounds.join(' ')} preserveAspectRatio="xMidYMax meet" role="img" aria-label={`${name} reserve figure`}>
    <defs><clipPath id={clipId} clipPathUnits="userSpaceOnUse"><rect x={asset.bounds[0]} y={asset.bounds[1]} width={asset.bounds[2]} height={asset.bounds[3]} /></clipPath></defs>
    <image href={`${BASE}/${asset.url}`} width={asset.width} height={asset.height} clipPath={`url(#${clipId})`} onError={() => setFailed(true)} />
  </svg>;
  if (portrait && !portraitFailed) return <img className="reserve-bench-portrait" src={portrait} alt={`${name} reserve figure`} draggable="false" onError={() => setPortraitFailed(true)} />;
  return <span className="reserve-bench-art-unavailable" role="img" aria-label={`${name} illustration unavailable`}>{name.split(' ').slice(0, 2).map(word => word[0]).join('')}</span>;
}

/** Campaign retains selection, drag, inventory and merge authority. */
export default function CampaignBench({
  bench = DEFAULT_RESERVES, selected = null, draggedFrom = null, dragOverTarget = null,
  itemDrag = null, selectedItem = null, phase = 'prep', onUnitClick,
  onUnitPointerDown, onUnitContextMenu, integrated = false, projectedSlots = [],
}) {
  const benchId = useId();
  const occupied = bench.filter(Boolean).length;
  const canArrange = phase === 'prep';
  // Scene projections are CSS-pixel rectangles in the containing arena viewport.
  // Missing/off-camera slots stay keyboard accessible without painting a second bench.
  const projections = new Map(projectedSlots.filter(slot => Number.isInteger(slot?.index) && slot.index >= 0 && slot.index < bench.length
    && [slot.x, slot.y, slot.width, slot.height].every(Number.isFinite) && slot.width > 0 && slot.height > 0).map(slot => [slot.index, slot]));
  const projected = [...projections.values()].sort((a, b) => a.index - b.index);
  const headingPosition = integrated && projected.length ? {
    '--reserve-label-left': `${projected[0].x}px`,
    '--reserve-label-top': `${Math.max(...projected.map(slot => slot.y + slot.height)) + 4}px`,
  } : undefined;
  return <section className={`reserve-bench${integrated ? ' is-integrated' : ''}`} aria-label="Reserve bench">
    <div className={`reserve-bench-heading${integrated && !projected.length ? ' is-unanchored' : ''}`} style={headingPosition}><h2>RESERVES</h2><span aria-live="polite" aria-label={`${occupied} of ${bench.length} reserve slots occupied`}>{occupied} / {bench.length}</span></div>
    <div className="reserve-bench-scroll">
      <div className="reserve-bench-track" style={integrated ? undefined : { gridTemplateColumns: `repeat(${Math.max(1, bench.length)}, minmax(48px, 1fr))`, width: `${Math.max(100, bench.length / 9 * 100)}%`, minWidth: `${bench.length * 48}px` }}>
        {bench.map((unit, index) => {
          const id = unit?.id || unit?.unitId;
          const definition = UNIT_DATABASE[id] || {};
          const name = unit?.name || definition.name || id || 'Companion';
          const stars = unit?.stars || 1;
          const selectedHere = selected?.location === 'bench' && selected?.index === index;
          const draggingHere = draggedFrom?.location === 'bench' && draggedFrom?.index === index;
          const overHere = canArrange && dragOverTarget?.location === 'bench' && dragOverTarget?.index === index;
          const itemTarget = !!(overHere && itemDrag && unit);
          const projected = integrated ? projections.get(index) : null;
          const className = ['reserve-bench-position', unit ? 'is-occupied' : 'is-empty', selectedHere && 'is-selected', draggingHere && 'is-drag-source', overHere && !itemDrag && 'is-unit-target', itemTarget && 'is-item-target', selectedItem && unit && canArrange && 'can-equip', integrated && (projected ? 'is-projected' : 'is-unprojected')].filter(Boolean).join(' ');
          const label = unit ? `${name}, ${stars} star, cost ${unit.cost ?? definition.cost ?? 1}` : `Bench slot ${index + 1}: empty`;
          return <div key={index} className={`${className} wt-bench-slot`} data-slot-location="bench" data-slot-index={index}
            style={projected ? { left: projected.x, top: projected.y, width: projected.width, height: projected.height } : undefined}>
            <button type="button" className="reserve-bench-seat" data-unit-uid={unit?.uid} data-unit-id={id}
              aria-label={label} aria-pressed={unit ? selectedHere : undefined} disabled={!unit && !canArrange}
              title={unit ? `${name} · ${definition.notStarUpgradable ? 'Unique companion' : `${stars} star${stars > 1 ? 's' : ''}`} · ${canArrange ? 'Select or drag to deploy' : 'Right-click to inspect'}` : `Reserve slot ${index + 1}`}
              onClick={event => { event.stopPropagation(); onUnitClick?.(event, unit || null, 'bench', index); }}
              onPointerDown={event => { if (unit && canArrange && event.button === 0) onUnitPointerDown?.(event, 'bench', index, unit); }}
              onContextMenu={event => { if (unit) { event.preventDefault(); onUnitContextMenu?.(event, unit); } }}>
              {unit ? <>
                {!integrated && <span className="reserve-bench-figure"><ReserveFigure key={id} unit={unit} name={name} definition={definition} /></span>}
                <span className={`reserve-bench-stars${definition.notStarUpgradable ? ' is-unique' : ''}`} aria-hidden="true">{definition.notStarUpgradable ? 'UNIQUE' : '★'.repeat(Math.min(3, stars))}</span>
                {!!unit.items?.length && <span className="reserve-bench-equipment" role="group" aria-label={`${name} equipment`}>{unit.items.slice(0, 3).map((itemId, itemIndex) => {
                  const item = ITEM_COMPONENTS[itemId] || COMPLETED_ITEMS[itemId];
                  return item ? <img key={`${itemId}-${itemIndex}`} src={item.iconImg} alt={item.name} draggable="false" /> : null;
                })}</span>}
                <span id={`${benchId}-${index}`} className="reserve-bench-name" aria-hidden="true">{name}</span>
              </> : <span className="reserve-bench-empty-number" aria-hidden="true">{String(index + 1).padStart(2, '0')}</span>}
              {integrated && <span className="reserve-bench-accessible-label" aria-hidden="true">{label}</span>}
            </button>
          </div>;
        })}
      </div>
    </div>
  </section>;
}
