import React, { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CommandHeader from './CommandHeader.jsx';
import { UNIT_DATABASE } from '../data/units.js';
import { UNIT_KEYS, COST_COLORS, SHOP_ODDS, POOL_SIZES } from '../data/constants.js';
import { PRACTICE_SCENARIOS } from '../data/practiceScenarios.js';
import { createPracticeState, practiceAction, getPracticeTraits, getPracticeReview, practiceSquad, maxRemainingCopies, xpToNextLevel, copiesOf, PRACTICE_ITEMS, PRACTICE_STAT_KEYS } from '../systems/practice.js';
import { encodePractice, decodePractice, readPracticeHash } from '../lib/practiceCodec.js';
import { getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import { IMAGES } from '../data/images.js';
import { practiceSceneUnits } from '../threeD/adapters.js';
import './PracticeRoom.css';

const Arena3D = lazy(() => import('./Arena3D.jsx'));

const STORAGE_KEY = 'wt_practice_v1';
const KEYS_KEY = 'wt_practice_keys_v1';
const DEFAULT_KEYS = { buy1: '1', buy2: '2', buy3: '3', buy4: '4', buy5: '5', reroll: 'd', xp: 'f', sell: 'e' };
const KEY_LABELS = { buy1: 'Buy slot 1', buy2: 'Buy slot 2', buy3: 'Buy slot 3', buy4: 'Buy slot 4', buy5: 'Buy slot 5', reroll: 'Reroll', xp: 'Buy XP', sell: 'Sell selected' };
const formatTime = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
const startingCode = state => encodePractice({ ...state, timer: { ...state.timer, elapsed: 0, running: false, finished: false }, stats: Object.fromEntries(PRACTICE_STAT_KEYS.map(key => [key, 0])) });

function bootPractice() {
  const shared = readPracticeHash(window.location.hash);
  if (shared) return { state: shared, baseline: startingCode(shared), error: '' };
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
    if (saved?.current) {
      const state = decodePractice(saved.current);
      let baseline = saved.baseline;
      try { decodePractice(baseline); } catch { baseline = startingCode(state); }
      return { state, baseline, error: '' };
    }
  } catch { /* A damaged practice save must not affect the campaign. */ }
  const state = createPracticeState(PRACTICE_SCENARIOS[0].options);
  return { state, baseline: encodePractice(state), error: window.location.hash.startsWith('#practice=') ? 'This shared scenario could not be read. A fresh drill has been loaded.' : '' };
}

function loadBindings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEYS_KEY));
    if (saved && Object.keys(DEFAULT_KEYS).every(key => typeof saved[key] === 'string' && (saved[key].length === 1 || saved[key] === 'space'))
      && new Set(Object.values(saved)).size === Object.keys(DEFAULT_KEYS).length) return saved;
  } catch { /* Use safe defaults when storage is unavailable. */ }
  return DEFAULT_KEYS;
}

function UnitPicture({ unitId, stars = 1 }) {
  const def = UNIT_DATABASE[unitId];
  const [failed, setFailed] = useState(false);
  const src = hasPortrait(def?.portraitBase) ? getPortraitUrl(def?.portraitBase, stars, unitId) : IMAGES[unitId]?.[stars] || IMAGES[unitId]?.[1];
  useEffect(() => setFailed(false), [src]);
  return <span className="practice-picture"><span aria-hidden="true">{def?.name?.slice(0, 2).toUpperCase()}</span>{src && !failed && <img src={src} alt="" draggable={false} loading="lazy" onError={() => setFailed(true)} />}</span>;
}

function UnitContents({ unit }) {
  const def = UNIT_DATABASE[unit.unitId];
  return <><UnitPicture unitId={unit.unitId} stars={unit.stars} /><span className="practice-stars">{'★'.repeat(unit.stars)}</span><span className="practice-tile-name">{def.name}</span>{unit.items.length > 0 && <span className="practice-gear-count">{unit.items.length} gear</span>}</>;
}

export default function PracticeRoom({ onNavigate, onSendToLab }) {
  const [boot] = useState(bootPractice);
  const [state, setState] = useState(boot.state);
  const [baseline, setBaseline] = useState(boot.baseline);
  const [selection, setSelection] = useState(null);
  const [error, setError] = useState(boot.error);
  const [notice, setNotice] = useState('');
  const [presetId, setPresetId] = useState('');
  const [panel, setPanel] = useState('goals');
  const [search, setSearch] = useState('');
  const [equipment, setEquipment] = useState('scrap_metal');
  const [reviewing, setReviewing] = useState(!!boot.state.timer.finished || (boot.state.timer.limit > 0 && boot.state.timer.elapsed >= boot.state.timer.limit));
  const [modal, setModal] = useState(null);
  const [code, setCode] = useState('');
  const [bindings, setBindings] = useState(loadBindings);
  const [draftBindings, setDraftBindings] = useState(bindings);
  const [view3D, setView3D] = useState(() => { try { return localStorage.getItem('wt_practice_view') !== 'flat'; } catch { return true; } });
  const stateRef = useRef(state);
  const selectionRef = useRef(selection);
  const modalRef = useRef(null);
  selectionRef.current = selection;
  const selected = selection && state[selection.zone]?.[selection.index];
  const traits = useMemo(() => getPracticeTraits(state), [state.board]);
  const review = useMemo(() => getPracticeReview(state), [state]);
  useEffect(() => { try { localStorage.setItem('wt_practice_view', view3D ? '3d' : 'flat'); } catch { /* Optional display preference. */ } }, [view3D]);
  const finished = state.timer.finished || (state.timer.limit > 0 && state.timer.elapsed >= state.timer.limit);
  const roster = useMemo(() => UNIT_KEYS.filter(id => `${UNIT_DATABASE[id].name} ${UNIT_DATABASE[id].traits.join(' ')}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => UNIT_DATABASE[a].cost - UNIT_DATABASE[b].cost || UNIT_DATABASE[a].name.localeCompare(UNIT_DATABASE[b].name)), [search]);

  const replaceState = useCallback(next => { stateRef.current = next; setState(next); }, []);
  const leaveShared = () => { if (window.location.hash.startsWith('#practice=')) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#practice`); };
  const perform = useCallback(action => {
    const previous = stateRef.current;
    const result = practiceAction(previous, action);
    if (result.error) { setError(result.error); return false; }
    if (result.state !== previous) {
      if (action.type !== 'tick') { leaveShared(); setError(''); setPresetId(''); }
      replaceState(result.state);
      if (['move', 'sell'].includes(action.type)) setSelection(null);
      if (action.type === 'tick' && previous.timer.running && !result.state.timer.running) { setReviewing(true); setNotice('Time is up. Review your drill or restart the same scenario.'); }
    }
    return true;
  }, [replaceState]);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify({ current: encodePractice(state), baseline })); } catch { /* Storage may be unavailable. */ }
  }, [state, baseline]);
  useEffect(() => {
    if (!state.timer.running) return;
    let last = Date.now();
    const timer = window.setInterval(() => { const now = Date.now(); perform({ type: 'tick', seconds: (now - last) / 1000 }); last = now; }, 250);
    return () => clearInterval(timer);
  }, [state.timer.running, perform]);
  useEffect(() => {
    const onHash = () => {
      if (!window.location.hash.startsWith('#practice=')) return;
      const next = readPracticeHash(window.location.hash);
      if (!next) { setError('This shared scenario could not be read.'); return; }
      replaceState(next); setBaseline(startingCode(next)); setSelection(null); setReviewing(false); setError(''); setPresetId('');
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, [replaceState]);
  useEffect(() => {
    const onKey = event => {
      if (modal || event.ctrlKey || event.altKey || event.metaKey || event.repeat || event.target?.closest?.('input,select,textarea,[contenteditable="true"]')) return;
      const key = event.key === ' ' ? 'space' : event.key.toLowerCase();
      const action = Object.keys(bindings).find(id => bindings[id] === key);
      if (!action) return;
      event.preventDefault();
      if (action.startsWith('buy')) perform({ type: 'buy', index: Number(action.slice(3)) - 1 });
      else if (action === 'sell') perform({ type: 'sell', from: selectionRef.current });
      else perform({ type: action });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [bindings, modal, perform]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement;
    const nodes = () => Array.from(modalRef.current?.querySelectorAll('button,textarea,input') || []).filter(node => !node.disabled);
    nodes()[0]?.focus();
    const onKey = event => {
      if (event.key === 'Escape') setModal(null);
      if (event.key !== 'Tab') return;
      const list = nodes();
      if (event.shiftKey && document.activeElement === list[0]) { event.preventDefault(); list.at(-1)?.focus(); }
      else if (!event.shiftKey && document.activeElement === list.at(-1)) { event.preventDefault(); list[0]?.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [modal]);

  const chooseSlot = (zone, index) => {
    const unit = state[zone][index];
    if (unit) setSelection(old => old?.zone === zone && old.index === index ? null : { zone, index });
    else if (selection) perform({ type: 'move', from: selection, to: { zone, index } });
  };
  const dropOnSlot = (event, zone, index) => {
    event.preventDefault();
    const shopSlot = event.dataTransfer.getData('application/wt-practice-shop');
    if (/^[0-4]$/.test(shopSlot)) {
      const before = new Set([...stateRef.current.board, ...stateRef.current.bench].filter(Boolean).map(unit => unit.id));
      if (!perform({ type: 'buy', index: Number(shopSlot) })) return;
      const bought = stateRef.current.bench.findIndex(unit => unit && !before.has(unit.id));
      if (bought >= 0) perform({ type: 'move', from: { zone: 'bench', index: bought }, to: { zone, index } });
      else setNotice('Copies combined. The upgraded unit keeps its original slot.');
      return;
    }
    try { perform({ type: 'move', from: JSON.parse(event.dataTransfer.getData('application/wt-practice-unit')), to: { zone, index } }); } catch { /* Ignore other drag formats. */ }
  };
  const tile = (zone, index) => {
    const unit = state[zone][index];
    const picked = selection?.zone === zone && selection.index === index;
    const label = zone === 'board' ? `Deployment row ${Math.floor(index / 7) + 1} column ${index % 7 + 1}` : `Bench slot ${index + 1}`;
    return <button key={index} className={`practice-unit-slot ${zone === 'board' ? 'hex' : 'bench'} ${unit ? 'occupied' : ''} ${picked ? 'selected' : ''}`} aria-label={`${label}: ${unit ? `${UNIT_DATABASE[unit.unitId].name}, ${unit.stars} stars` : 'empty'}`} aria-pressed={picked}
      style={{ '--unit-color': unit ? COST_COLORS[UNIT_DATABASE[unit.unitId].cost] : undefined }} draggable={!!unit && !finished} onClick={() => chooseSlot(zone, index)}
      onDragStart={event => { event.dataTransfer.setData('application/wt-practice-unit', JSON.stringify({ zone, index })); event.dataTransfer.effectAllowed = 'move'; setSelection({ zone, index }); }}
      onDragOver={event => event.preventDefault()} onDrop={event => dropOnSlot(event, zone, index)}>
      {unit ? <UnitContents unit={unit} /> : <span className="practice-empty-coordinate">{zone === 'board' ? `${String.fromCharCode(65 + index % 7)}${Math.floor(index / 7) + 1}` : index + 1}</span>}
    </button>;
  };
  const resetTo = next => { leaveShared(); replaceState(next); setSelection(null); setReviewing(false); setError(''); };
  const loadPreset = id => { const preset = PRACTICE_SCENARIOS.find(value => value.id === id); const next = createPracticeState(preset.options); resetTo(next); setBaseline(encodePractice(next)); setPresetId(id); setNotice(`Loaded ${preset.name}.`); };
  const captureBaseline = () => { const next = decodePractice(startingCode(state)); resetTo(next); setBaseline(encodePractice(next)); setNotice('Starting scenario saved. Restart restores these units, shop, pool, caps, and random sequence.'); };
  const share = () => { perform({ type: 'timerPause' }); const url = new URL(window.location.href); url.hash = encodePractice(stateRef.current); setCode(url.toString()); setError(''); setModal('share'); };
  const importScenario = () => { try { const next = decodePractice(code); resetTo(next); setBaseline(startingCode(next)); setModal(null); setNotice('Practice scenario imported.'); } catch (err) { setError(err.message); } };
  const saveBindings = () => {
    const normalized = Object.fromEntries(Object.entries(draftBindings).map(([key, value]) => [key, value.trim().toLowerCase()]));
    if (Object.values(normalized).some(value => value.length !== 1 && value !== 'space') || new Set(Object.values(normalized)).size !== Object.keys(DEFAULT_KEYS).length) { setError('Choose a different single key for each action. Use “space” for the space bar.'); return; }
    setBindings(normalized); try { localStorage.setItem(KEYS_KEY, JSON.stringify(normalized)); } catch { /* Keep bindings in memory. */ } setError(''); setNotice('Practice keybindings saved.');
  };

  return <main className="command-page practice-room">
    <CommandHeader mode="practice" onNavigate={onNavigate} actions={<><button className="command-btn quiet" onClick={() => { perform({ type: 'timerPause' }); setCode(''); setError(''); setModal('import'); }}>Import scenario</button><button className="command-btn" onClick={share}>Share scenario</button></>} />
    <section className="command-intro practice-intro"><div><div className="command-kicker">VAULT-TEC FIELD TRAINING</div><h1>Practice Room<span>.</span></h1><p>Find your squad before the clock runs out.</p></div><div className="practice-timer" data-running={state.timer.running}><span>{state.timer.limit ? 'TIME REMAINING' : 'ELAPSED TIME'}</span><strong>{formatTime(state.timer.limit ? Math.max(0, state.timer.limit - state.timer.elapsed) : state.timer.elapsed)}</strong><button className="command-btn" disabled={finished} onClick={() => perform({ type: state.timer.running ? 'timerPause' : 'timerStart' })}>{finished ? 'Drill complete' : state.timer.running ? 'Pause drill' : 'Start drill'}</button></div></section>
    <div className="command-toolbar practice-toolbar">
      <label className="command-field">Scenario<select aria-label="Practice scenario" disabled={state.timer.running} value={presetId} onChange={event => loadPreset(event.target.value)}><option value="" disabled>Custom starting board</option>{PRACTICE_SCENARIOS.map(preset => <option key={preset.id} value={preset.id}>{preset.name}</option>)}</select></label>
      <label className="command-field">Caps<input type="number" aria-label="Practice caps" disabled={state.timer.running} min="0" max="9999" value={state.gold} onChange={event => perform({ type: 'gold', value: event.target.value })} /></label>
      <label className="command-field">Level<select aria-label="Practice level" disabled={state.timer.running} value={state.level} onChange={event => perform({ type: 'level', value: Number(event.target.value) })}>{[4, 5, 6, 7, 8].map(level => <option key={level}>{level}</option>)}</select></label>
      <label className="command-field">Timer (seconds)<input type="number" aria-label="Drill timer seconds" disabled={state.timer.running} min="0" max="600" value={state.timer.limit} onChange={event => perform({ type: 'timerLimit', value: event.target.value })} /></label>
      <label className="command-field">Shop seed<input type="number" aria-label="Practice seed" disabled={state.timer.running} min="0" max="4294967295" value={state.seed} onChange={event => perform({ type: 'seed', value: event.target.value })} /></label>
      <label className="command-field">Arena view<select aria-label="Practice arena view" value={view3D ? '3d' : 'flat'} onChange={event => setView3D(event.target.value === '3d')}><option value="3d">3D models</option><option value="flat">Tactical</option></select></label>
      <button className="command-btn quiet" disabled={state.timer.running} onClick={captureBaseline}>Save starting scenario</button><button className="command-btn" onClick={() => { resetTo(decodePractice(baseline)); setNotice('Same starting scenario restored.'); }}>Restart scenario</button>
    </div>
    {error && !modal && <div className="command-error" role="alert">{error}<button className="command-btn quiet" onClick={() => setError('')}>Dismiss</button></div>}
    {notice && <div className="practice-notice" role="status">{notice}</div>}
    <div className="practice-layout">
      <section className="practice-main" aria-label="Practice battlefield">
        <div className="command-panel practice-board-panel"><div className="practice-panel-heading"><div><span className="command-kicker">DEPLOYMENT</span><h2>Commonwealth training ground</h2></div><b>{state.board.filter(Boolean).length}/{state.level} deployed</b></div><div className="practice-traits">{traits.map(trait => <span key={trait.id} className={trait.tier ? 'active' : ''} title={trait.bonus || 'Add unique units to activate this trait.'}><b>{trait.count}</b> {trait.name}{trait.tier ? ` · ${trait.tier}` : ''}</span>)}</div>
          {view3D && <Suspense fallback={<div className="arena-loading" role="status">Loading 3D training ground…</div>}><Arena3D units={practiceSceneUnits(state)} boardMode="blue" time={0} readOnly={finished} selection={selected ? { side: 'blue', id: selected.id } : null}
            onUnitClick={unit => chooseSlot('board', unit.localIndex)}
            onCellClick={(side, row, col) => { if (side === 'blue') chooseSlot('board', row * 7 + col); }}
            onUnitMove={(unit, cell) => { if (cell.side === 'blue') perform({ type: 'move', from: { zone: 'board', index: unit.localIndex }, to: { zone: 'board', index: cell.row * 7 + cell.col } }); }}
            onDropCell={(cell, dataTransfer) => { if (cell.side === 'blue') dropOnSlot({ preventDefault() {}, dataTransfer }, 'board', cell.row * 7 + cell.col); }}
            onUnavailable={() => { setView3D(false); setNotice('3D is unavailable in this browser. Tactical training is ready.'); }}
          /></Suspense>}
          <div className={view3D ? 'arena-accessible-grid' : ''}><div className="practice-board" role="group" aria-label="Deployment board">{[0, 1, 2, 3].map(row => <div className="practice-hex-row" key={row} data-offset={row % 2}>{Array.from({ length: 7 }, (_, col) => tile('board', row * 7 + col))}</div>)}</div></div><p className="command-note">Frontline at the top. Click units to inspect; click an empty slot to move. Drag units to swap, or drag from the shop to buy and deploy.</p>
        </div>
        <div className="command-panel practice-bench-panel"><div className="practice-panel-heading"><h2>Bench</h2><span>{state.bench.filter(Boolean).length}/9 reserves</span></div><div className="practice-bench">{Array.from({ length: 9 }, (_, index) => tile('bench', index))}</div></div>
        <section className="command-panel practice-shop" aria-label="Unit shop"><div className="practice-panel-heading"><h2>Supply shop</h2><span>3 copies combine automatically</span></div><div className="practice-shop-body"><div className="practice-shop-actions"><button className="command-btn primary" disabled={finished || state.gold < 2} onClick={() => perform({ type: 'reroll' })}>Reroll · 2 caps <kbd>{bindings.reroll}</kbd></button><button className="command-btn" disabled={finished || state.gold < 4 || state.level >= 8} onClick={() => perform({ type: 'xp' })}>Buy XP · 4 caps <kbd>{bindings.xp}</kbd></button><span className="command-note">Level {state.level}{state.level < 8 ? ` · ${state.xp}/${xpToNextLevel(state.level)} XP` : ' · maximum'}</span></div><div className="practice-shop-cards">{state.shop.map((unitId, index) => {
          const def = UNIT_DATABASE[unitId];
          return <button key={index} className={`practice-shop-card ${state.goals.includes(unitId) ? 'target' : ''}`} style={{ '--unit-color': def ? COST_COLORS[def.cost] : '#28303d' }} aria-label={def ? `Buy ${def.name} from shop slot ${index + 1} for ${def.cost} caps` : `Shop slot ${index + 1}: sold`} disabled={finished || !def || state.gold < def.cost} draggable={!!def && !finished && state.gold >= def.cost} onDragStart={event => { event.dataTransfer.setData('application/wt-practice-shop', String(index)); event.dataTransfer.effectAllowed = 'copy'; }} onClick={() => perform({ type: 'buy', index })}>
            <kbd>{bindings[`buy${index + 1}`]}</kbd>{def ? <><UnitPicture unitId={unitId} /><b>{def.name}</b><span>{def.cost} caps{state.goals.includes(unitId) ? ' · TARGET' : ''}</span></> : <span>Requisitioned</span>}
          </button>;
        })}</div></div><div className="practice-shop-odds">Shop odds: {SHOP_ODDS[state.level].map((chance, index) => <span key={index} style={{ color: COST_COLORS[index + 1] }}>{index + 1}-cost {chance}%</span>)}</div></section>
        <div className="practice-bottom-actions"><button className="command-btn" onClick={() => { perform({ type: 'finish' }); setReviewing(true); }}>Finish & review</button><button className="command-btn primary" disabled={!state.board.some(Boolean)} onClick={() => { perform({ type: 'timerPause' }); const squad = practiceSquad(stateRef.current); onSendToLab?.(squad); }}>Test squad in Battle Lab</button><span className="command-note">The strongest deployed copy of each unit transfers to the lab.</span></div>
      </section>
      <aside className="practice-sidebar">
        <section className="command-panel practice-inspector"><div className="practice-panel-heading"><h2>{selected ? 'Unit loadout' : 'Your next move'}</h2></div>{selected ? <><div className="practice-selected"><UnitPicture unitId={selected.unitId} stars={selected.stars} /><div><h3>{UNIT_DATABASE[selected.unitId].name}</h3><p>{'★'.repeat(selected.stars)} · {copiesOf(selected)} pool {copiesOf(selected) === 1 ? 'copy' : 'copies'}</p></div></div><h3>{UNIT_DATABASE[selected.unitId].ability}</h3><p className="command-note">{UNIT_DATABASE[selected.unitId].abilityDesc}</p><div className="practice-equipped">{selected.items.map((id, index) => <button className="command-btn quiet" key={index} aria-label={`Unequip ${PRACTICE_ITEMS[id].name}`} disabled={finished} title={PRACTICE_ITEMS[id].desc} onClick={() => perform({ type: 'unequip', from: selection, itemIndex: index })}>{PRACTICE_ITEMS[id].name} ×</button>)}</div><button className="command-btn practice-sell" disabled={finished} onClick={() => perform({ type: 'sell', from: selection })}>Sell · {UNIT_DATABASE[selected.unitId].cost * copiesOf(selected)} caps <kbd>{bindings.sell}</kbd></button></> : <p className="command-note">Select a deployed unit or a reserve to equip gear or sell it. Buying a third matching copy upgrades automatically, including on a full bench.</p>}
          <div className="practice-panel-heading"><h3>Inventory</h3><span>{state.inventory.length} items</span></div><div className="practice-inventory">{state.inventory.map((id, index) => <button key={index} title={PRACTICE_ITEMS[id].desc} aria-label={`Equip ${PRACTICE_ITEMS[id].name} from inventory slot ${index + 1}`} disabled={finished} onClick={() => perform({ type: 'equip', to: selection, itemIndex: index })}><img src={PRACTICE_ITEMS[id].iconImg} alt="" /><span>{PRACTICE_ITEMS[id].name}</span></button>)}</div><p className="command-note">Click inventory gear to equip the selected unit. Compatible components combine on the unit.</p>
        </section>
        <section className="command-panel practice-setup"><div className="practice-tabs">{['goals', 'pool', 'gear'].map(tab => <button key={tab} className={panel === tab ? 'active' : ''} aria-pressed={panel === tab} onClick={() => { setPanel(tab); setSearch(''); }}>{tab === 'goals' ? 'Target squad' : tab === 'pool' ? 'Shared pool' : 'Equipment'}</button>)}</div>
          {panel === 'gear' ? <><label className="command-field">Sandbox equipment<select aria-label="Sandbox equipment" disabled={state.timer.running} value={equipment} onChange={event => setEquipment(event.target.value)}>{Object.entries(PRACTICE_ITEMS).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</select></label><button className="command-btn" disabled={state.timer.running} onClick={() => perform({ type: 'addItem', itemId: equipment })}>Add to inventory</button><p className="command-note">Equipment is free here so you can recreate a specific transition.</p></> : <><input className="practice-search" type="search" aria-label="Search practice roster" value={search} placeholder="Search units or factions…" onChange={event => setSearch(event.target.value)} /><p className="command-note">{panel === 'goals' ? 'Choose up to eight targets. Target shops are highlighted, and skipped copies count in your review.' : 'Remaining copies exclude your units and shop. Lower a value to represent opponents holding copies.'}</p><div className="practice-roster-list">{roster.map(id => <div className="practice-roster-entry" key={id}><UnitPicture unitId={id} /><span><b>{UNIT_DATABASE[id].name}</b><small>{UNIT_DATABASE[id].cost} caps{panel === 'pool' ? ` · pool ${POOL_SIZES[UNIT_DATABASE[id].cost]}` : ''}</small></span>{panel === 'goals' ? <input type="checkbox" aria-label={`Target ${UNIT_DATABASE[id].name}`} disabled={state.timer.running} checked={state.goals.includes(id)} onChange={() => perform({ type: 'goal', unitId: id })} /> : <input type="number" aria-label={`Remaining ${UNIT_DATABASE[id].name} copies`} disabled={state.timer.running} min="0" max={maxRemainingCopies(state, id)} value={state.pool[id]} onChange={event => perform({ type: 'pool', unitId: id, value: event.target.value })} />}</div>)}</div></>}
        </section>
        <section className={`command-panel practice-review ${reviewing ? 'finished' : ''}`} aria-label="Drill review"><div className="practice-panel-heading"><h2>{reviewing ? 'Drill review' : 'Live drill readout'}</h2><span>{formatTime(review.elapsed)}</span></div><div className="practice-review-grid">{[['Caps spent', review.spent], ['Upgrades', review.upgrades], ['Targets deployed', `${review.goalsDeployed}/${review.goalsTotal}`], ['Active traits', review.activeTraits], ['Targets skipped', review.missed], ['Rolls / minute', review.rollsPerMinute.toFixed(1)], ['Units bought', review.bought], ['Rerolls', review.rolls]].map(([label, value]) => <div key={label}><span>{label}</span><b>{value}</b></div>)}</div><p className="command-note">Skipped targets count unbought target copies when rerolling. Rolls per minute uses time on the drill clock.</p></section>
        <details className="command-panel practice-keybinds"><summary>Customize practice keys</summary><div className="practice-binding-grid">{Object.entries(KEY_LABELS).map(([id, label]) => <label className="command-field" key={id}>{label}<input aria-label={`${label} key`} maxLength="5" value={draftBindings[id]} onChange={event => setDraftBindings(old => ({ ...old, [id]: event.target.value }))} /></label>)}</div><button className="command-btn" onClick={saveBindings}>Save keybindings</button></details>
      </aside>
    </div>
    <footer className="practice-footer command-note">WASTELAND TACTICS / PRACTICE ROOM · Local scenarios · Seeded finite-pool shops · Campaign saves stay separate</footer>
    {modal && <div className="practice-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setModal(null); }}><section className="practice-modal command-panel" role="dialog" aria-modal="true" aria-labelledby="practice-dialog-title" ref={modalRef}><h2 id="practice-dialog-title">{modal === 'share' ? 'Share this practice scenario' : 'Import a practice scenario'}</h2><p className="command-note">Includes the board, bench, inventory, caps, level, XP, remaining pool, current shop, random state, timer, and target squad. Imported clocks start paused.</p><label className="command-field">Practice link or code<textarea aria-label="Practice link or code" rows="6" value={code} readOnly={modal === 'share'} onChange={event => setCode(event.target.value)} onFocus={event => { if (modal === 'share') event.target.select(); }} /></label>{error && <div className="command-error" role="alert">{error}</div>}<div className="practice-modal-actions"><button className="command-btn quiet" onClick={() => setModal(null)}>Close</button><button className="command-btn primary" onClick={modal === 'import' ? importScenario : async () => { try { await navigator.clipboard.writeText(code); setNotice('Practice link copied.'); } catch { setNotice('Select and copy the link in the field.'); } }}>{modal === 'import' ? 'Load scenario' : 'Copy link'}</button></div></section></div>}
  </main>;
}
