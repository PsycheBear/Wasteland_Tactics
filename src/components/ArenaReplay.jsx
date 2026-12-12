import React, { useState } from 'react';
import { UNIT_DATABASE } from '../data/units.js';
import { getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import { IMAGES } from '../data/images.js';
import { BASE } from '../baseUrl.js';
import { actorCombatPresentation } from '../threeD/hex3D.js';
import './ArenaReplay.css';

const position = unit => ({ x: (unit.col + 0.5) * 96 / 7 + (unit.row % 2 ? 4 : 0), y: (unit.row + 0.5) * 12.5 });
const eventColor = type => ({ magic: '#c4a4ff', physical: '#f5dba1', true: '#fff', heal: '#90e9aa', revive: '#90e9aa' }[type] || '#d4ad67');

function Standee({ unit, time, events, targets }) {
  const [failed, setFailed] = useState(false);
  const def = UNIT_DATABASE[unit.id];
  const src = hasPortrait(def?.portraitBase) ? getPortraitUrl(def.portraitBase, unit.stars || 1, unit.id) : IMAGES[unit.id]?.[unit.stars || 1] || IMAGES[unit.id]?.[1];
  const p = position(unit);
  const { action, targetUid, deathAge } = actorCombatPresentation(unit, time, events);
  const target = targets.get(targetUid);
  const facing = target && position(target).x < p.x ? -1 : 1;
  const role = unit.role || def?.role || '';
  return <div className={`arena-unit ${unit.alive ? '' : 'is-defeated'}`} data-side={unit.side} data-action={action} data-role={role} data-attack-mode={unit.attackMode || ''} style={{ left: `${p.x}%`, top: `${p.y}%`, zIndex: 10 + unit.row, '--facing': facing, opacity: deathAge === null ? undefined : Math.min(1, Math.max(0, (1.2 - deathAge) / .8)) }} aria-hidden="true">
    <span className="arena-unit-shadow" />
    {src && !failed ? <img className="arena-unit-art" src={src} alt="" draggable={false} onError={() => setFailed(true)} /> : <span className="arena-unit-placeholder">{def?.name?.slice(0, 2) || 'SY'}</span>}
    <span className="arena-unit-stars">{unit.summoned ? 'SYNTH' : '★'.repeat(unit.stars || 1)}</span>
    <span className="arena-unit-name">{unit.summoned ? 'Synth' : def?.name?.split(' ')[0] || unit.id}</span>
    <span className="arena-unit-hp"><i style={{ width: `${Math.max(0, Math.min(100, unit.hp / Math.max(1, unit.maxHp) * 100))}%` }} /></span>
    <span className="arena-unit-ap"><i style={{ width: `${Math.max(0, Math.min(100, unit.ap / (unit.apMax || 100) * 100))}%` }} /></span>
    {unit.shield > 0 && <span className="arena-unit-shield">{Math.round(unit.shield)}</span>}
    {['casting', 'cast', 'windup', 'stunned', 'attack', 'hit', 'ability', 'victory'].includes(action) && <span className="arena-unit-status">{action === 'cast' ? 'CAST' : String(action).toUpperCase()}</span>}
  </div>;
}

/** A seekable renderer: everything on screen comes from the selected replay frame. */
export default function ArenaReplay({ frame, events = [], playing = false, speed = 1, gridOnly = false }) {
  const units = frame?.units || [];
  const byId = gridOnly ? null : new Map(units.map(unit => [unit.uid, unit]));
  const recent = gridOnly ? [] : events.filter(event => event.time <= (frame?.time || 0) && event.time > (frame?.time || 0) - 0.28 && ['physical', 'magic', 'true', 'heal', 'ability', 'death'].includes(event.type)).slice(-20);
  return <div className="arena-replay" data-playing={playing} style={{ '--arena-texture': `url("${BASE}/arena-1.webp")`, '--wt-anim-speed': speed }} aria-label="Combat replay arena">
    <div className="arena-replay-grid">{Array.from({ length: 8 }, (_, row) => <div className="arena-replay-row" key={row} style={{ marginLeft: row % 2 ? '4%' : 0 }}>
      {Array.from({ length: 7 }, (_, col) => {
        const side = row < 4 ? 'red' : 'blue';
        const localRow = side === 'red' ? 3 - row : row - 4;
        const live = units.find(unit => unit.alive && unit.row === row && unit.col === col);
        const name = live?.summoned ? 'Synth summon' : UNIT_DATABASE[live?.id]?.name;
        const label = `${side} row ${localRow + 1} column ${col + 1}${live ? `: ${name}, ${live.stars || 1} stars` : ': empty'}`;
        return <button className={`arena-replay-cell ${live ? 'is-occupied' : ''}`} key={col} disabled aria-label={label} title={live ? `${name}: ${Math.round(live.hp)}/${Math.round(live.maxHp)} HP · ${live.action}` : label} data-side={live?.side || side}><span /></button>;
      })}
    </div>)}</div>
    <div className="arena-midline" aria-hidden="true" />
    {!gridOnly && units.map(unit => <Standee unit={unit} time={frame.time} events={events} targets={byId} key={unit.uid} />)}
    <svg className="arena-replay-effects" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      {recent.map((event, index) => {
        const source = byId.get(event.sourceUid);
        const target = byId.get(event.targetUid);
        if (!target) return null;
        const a = source ? position(source) : position(target);
        const b = position(target);
        return <g key={`${event.time}-${event.type}-${index}`} style={{ color: eventColor(event.type) }}>
          {source && event.type !== 'death' && <line x1={a.x} y1={a.y - 3} x2={b.x} y2={b.y - 3} stroke="currentColor" strokeWidth={event.type === 'magic' ? '.36' : '.2'} strokeDasharray={event.type === 'physical' ? '1.8 .8' : undefined} opacity=".8" />}
          <circle cx={b.x} cy={b.y - 3} r={event.type === 'death' ? '2' : '1.1'} fill="none" stroke="currentColor" strokeWidth=".25" />
          {event.amount > 0 && <text x={b.x} y={b.y - 9} textAnchor="middle" fill="currentColor" stroke="#080e14" strokeWidth=".12" paintOrder="stroke" fontSize="2.5" fontWeight="700">{event.type === 'heal' ? '+' : ''}{Math.round(event.amount)}</text>}
        </g>;
      })}
    </svg>
  </div>;
}
