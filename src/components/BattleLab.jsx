import React, { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { UNIT_DATABASE } from '../data/units.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';
import { TRAITS } from '../data/traits.js';
import { COST_COLORS } from '../data/constants.js';
import { getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import { IMAGES } from '../data/images.js';
import { BASE } from '../baseUrl.js';
import { BATTLE_LAB_PRESETS, cloneLabPreset, createLabUnit } from '../data/battleLabPresets.js';
import { decodeLabConfig, encodeLabConfig, readLabHash } from '../lib/battleLabCodec.js';
import { prepareLabSquad } from '../lib/labHandoff.js';
import CommandHeader from './CommandHeader.jsx';
import ArenaReplay from './ArenaReplay.jsx';
import { useLabPlayback } from './useLabPlayback.js';
import { labSceneUnits } from '../threeD/adapters.js';
import './BattleLab.css';

const Arena3D = lazy(() => import('./Arena3D.jsx'));

const ITEMS = { ...ITEM_COMPONENTS, ...COMPLETED_ITEMS };
const SIDES = ['blue', 'red'];
const STORE_KEY = 'wt_battle_lab_v1';
const number = n => Math.round(n || 0).toLocaleString();
const percent = n => `${Math.round((n || 0) * 100)}%`;
const leaveSharedSetup = () => {
  if (window.location.hash.startsWith('#lab=')) window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#lab`);
};
function describeEvent(event, names) {
  if (typeof event === 'string') return event;
  if (event.text || event.message) return event.text || event.message;
  const source = names.get(event.sourceUid) || 'Unit';
  const target = names.get(event.targetUid) || 'unit';
  const amount = number(event.amount);
  const action = event.type === 'windup' ? `${source} targeted ${target}`
    : event.type === 'cast-start' ? `${source} readied ${event.label}`
    : event.type === 'attack' ? `${source} attacked ${target}`
    : event.type === 'ability' ? `${source} cast ${event.label}`
    : event.type === 'heal' ? `${source} healed ${target} for ${amount}`
      : event.type === 'death' ? `${source} eliminated ${target}`
        : event.type === 'revive' ? `${source} revived ${target}`
          : event.type === 'dodge' ? `${target} dodged ${source}`
            : `${source} hit ${target} for ${amount} ${event.type === 'magic' ? 'energy' : event.type} damage`;
  return `${Number(event.time || 0).toFixed(1)}s · ${action}`;
}

function initialConfig() {
  const shared = readLabHash(window.location.hash);
  if (shared) return { ...shared, presetId: '', blueName: 'Blue squad', redName: 'Red squad' };
  try {
    const saved = localStorage.getItem(STORE_KEY);
    if (saved) return { ...decodeLabConfig(saved), presetId: '', blueName: 'Blue squad', redName: 'Red squad' };
  } catch { /* A bad lab save must never prevent opening the game. */ }
  const preset = cloneLabPreset('first-contact');
  return { ...preset, presetId: preset.id, seed: 1337 };
}

function Portrait({ unitId, stars = 1, className = 'lab-portrait' }) {
  const def = UNIT_DATABASE[unitId];
  const [failed, setFailed] = useState(false);
  const src = hasPortrait(def?.portraitBase) ? getPortraitUrl(def?.portraitBase, stars, unitId) : IMAGES[unitId]?.[stars] || IMAGES[unitId]?.[1];
  useEffect(() => setFailed(false), [src]);
  return src && !failed ? <img className={className} src={src} alt="" loading="lazy" draggable={false} onError={() => setFailed(true)} />
    : <span className={className} aria-hidden="true">{def?.name?.slice(0, 2).toUpperCase()}</span>;
}

function TraitList({ squad }) {
  const counts = {};
  for (const unit of squad) for (const trait of UNIT_DATABASE[unit.unitId]?.traits || []) counts[trait] = (counts[trait] || 0) + 1;
  return <div className="lab-trait-list" aria-label="Squad traits">{Object.entries(counts).sort((a, b) => b[1] - a[1]).map(([id, count]) => {
    const trait = TRAITS[id];
    if (!trait) return null;
    const tiers = Object.keys(trait.bonuses).map(Number).sort((a, b) => a - b);
    const tier = tiers.filter(n => count >= n).at(-1);
    return <span key={id} className={`lab-trait ${tier ? 'active' : ''}`} title={tier ? trait.bonuses[tier] : `Next: ${tiers[0]} units — ${trait.bonuses[tiers[0]]}`}><img src={trait.iconImg} alt="" width="22" height="22" /><b>{count}</b> {trait.name} <small>{tiers.join(' / ')}</small></span>;
  })}</div>;
}

export default function BattleLab({ onCampaign, onNavigate, incomingSquad, onTransferConsumed, onBenchmark }) {
  const [config, setConfig] = useState(initialConfig);
  const [activeSide, setActiveSide] = useState('blue');
  const [selection, setSelection] = useState(null);
  const [tab, setTab] = useState('units');
  const [search, setSearch] = useState('');
  const [cost, setCost] = useState(0);
  const [iterations, setIterations] = useState(100);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [running, setRunning] = useState(false);
  const [result, setResult] = useState(null);
  const [baseline, setBaseline] = useState(null);
  const [replaying, setReplaying] = useState(false);
  const playback = useLabPlayback(result?.representative);
  const { playing, frame, frameIndex, speed } = playback;
  const [metric, setMetric] = useState('damage');
  const [inspectorTab, setInspectorTab] = useState('unit');
  const [modal, setModal] = useState(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState(() => window.location.hash.startsWith('#lab=') && !readLabHash(window.location.hash) ? 'This shared matchup could not be read. A saved or preset squad has been loaded.' : '');
  const [notice, setNotice] = useState('');
  const [arenaView, setArenaView] = useState(() => { const linkedView = new URLSearchParams(window.location.search).get('view'); if (linkedView === '3d' || linkedView === 'flat') return linkedView; try { return localStorage.getItem('wt_arena_view') === 'flat' ? 'flat' : '3d'; } catch { return '3d'; } });
  const consumedTransfer = useRef(null);
  const worker = useRef(null);
  const dialog = useRef(null);
  const selectionUnit = config[selection?.side]?.find(u => u.id === selection?.id);
  const selectedDef = UNIT_DATABASE[selectionUnit?.unitId];
  const frames = result?.representative.frames || [];
  const replayNames = new Map((frames.at(-1)?.units || []).map(u => [u.uid, u.summoned ? 'Synth summon' : UNIT_DATABASE[u.id]?.name || u.id]));
  const replayLog = (result?.representative.events || []).filter(event => !replaying || (event.time || 0) <= (frame?.time || 0));
  const visibleRoster = useMemo(() => Object.entries(UNIT_DATABASE).filter(([id, def]) => id !== 'robot-dog' && (!cost || def.cost === cost) && `${def.name} ${def.traits.map(t => TRAITS[t]?.name).join(' ')}`.toLowerCase().includes(search.toLowerCase())).sort((a, b) => a[1].cost - b[1].cost || a[1].name.localeCompare(b[1].name)), [search, cost]);
  const visibleItems = useMemo(() => Object.entries(ITEMS).filter(([, item]) => `${item.name} ${item.desc}`.toLowerCase().includes(search.toLowerCase())), [search]);

  useEffect(() => {
    try { localStorage.setItem(STORE_KEY, encodeLabConfig(config)); } catch { /* Storage may be disabled or full. */ }
  }, [config]);
  useEffect(() => {
    if (!incomingSquad || consumedTransfer.current === incomingSquad.id) return;
    consumedTransfer.current = incomingSquad.id;
    try {
      const { squad, skipped } = prepareLabSquad(incomingSquad.squad);
      leaveSharedSetup();
      setConfig(old => ({ ...old, blue: squad, blueName: 'Transferred squad', presetId: '' }));
      setSelection(null); setResult(null); setBaseline(null); playback.seek(0); setReplaying(false); setError(''); setActiveSide('blue');
      setNotice(`Copied ${squad.length} ${squad.length === 1 ? 'unit' : 'units'} into blue.${skipped ? ` Skipped ${skipped} to fit the squad. Kept the strongest copy of each unit.` : ''}`);
    } catch (err) { setError(err.message); }
    onTransferConsumed?.();
  }, [incomingSquad, onTransferConsumed]);
  useEffect(() => { try { localStorage.setItem('wt_arena_view', arenaView); } catch { /* Optional preference. */ } }, [arenaView]);
  useEffect(() => {
    const loadHash = () => {
      if (!window.location.hash.startsWith('#lab=')) return;
      const shared = readLabHash(window.location.hash);
      if (!shared) { setError('This shared matchup could not be read. Check the complete link.'); return; }
      setConfig({ ...shared, presetId: '', blueName: 'Blue squad', redName: 'Red squad' });
      setSelection(null); setResult(null); setBaseline(null); playback.seek(0); setReplaying(false); setError('');
      worker.current?.terminate(); worker.current = null; setRunning(false);
    };
    window.addEventListener('hashchange', loadHash);
    return () => window.removeEventListener('hashchange', loadHash);
  }, []);
  useEffect(() => () => { worker.current?.terminate(); worker.current = null; }, []);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement;
    const focusable = () => Array.from(dialog.current?.querySelectorAll('button, textarea, input, [tabindex="0"]') || []).filter(el => !el.disabled);
    focusable()[0]?.focus();
    const onKey = event => {
      if (event.key === 'Escape') setModal(null);
      if (event.key === 'Tab') {
        const nodes = focusable();
        if (event.shiftKey && document.activeElement === nodes[0]) { event.preventDefault(); nodes.at(-1)?.focus(); }
        if (!event.shiftKey && document.activeElement === nodes.at(-1)) { event.preventDefault(); nodes[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [modal]);

  const edit = update => {
    leaveSharedSetup();
    setConfig(old => ({ ...update(old), presetId: '' }));
    if (result) setBaseline(result);
    setResult(null); playback.seek(0); setReplaying(false); setError('');
  };
  const selectUnit = (side, unit) => { setSelection({ side, id: unit.id }); setActiveSide(side); setInspectorTab('unit'); };
  const chooseSide = side => {
    if (side !== activeSide) {
      setSelection(null);
      setActiveSide(side);
    }
  };
  const clearSide = side => {
    edit(old => ({ ...old, [side]: [], [`${side}Name`]: side === 'blue' ? 'Blue squad' : 'Red squad' }));
    setSelection(null);
    setActiveSide(side);
    setTab('units');
    setSearch('');
    setCost(0);
  };
  const addUnit = unitId => {
    if (running) return;
    const squad = config[activeSide];
    if (squad.some(u => u.unitId === unitId)) { selectUnit(activeSide, squad.find(u => u.unitId === unitId)); setNotice('Already deployed. Select a hex to reposition this unit.'); return; }
    if (squad.length >= 8) { setError('Each squad can deploy up to 8 unique units. Remove a unit to make room.'); return; }
    const front = UNIT_DATABASE[unitId].range === 'melee' || UNIT_DATABASE[unitId].role === 'vanguard';
    const rows = front ? [0, 1, 2, 3] : [3, 2, 1, 0];
    const cells = rows.flatMap(row => [3, 2, 4, 1, 5, 0, 6].map(col => ({ row, col })));
    const spot = cells.find(p => !squad.some(u => u.row === p.row && u.col === p.col));
    const unit = createLabUnit(unitId, spot.row, spot.col, { stars: 2 });
    edit(old => ({ ...old, [activeSide]: [...old[activeSide], unit] }));
    selectUnit(activeSide, unit);
  };
  const place = (side, row, col, source = selection, allowSwap = false) => {
    if (running || replaying) return;
    const target = config[side].find(u => u.row === row && u.col === col);
    const moving = config[source?.side]?.find(u => u.id === source?.id);
    if (target && !allowSwap) {
      if (selection?.side === side && selection?.id === target.id) setSelection(null);
      else selectUnit(side, target);
      return;
    }
    if (!moving || target?.id === moving.id) { if (target) selectUnit(side, target); else { setSelection(null); setActiveSide(side); } return; }
    if (side !== source.side && config[side].some(u => u.unitId === moving.unitId && u.id !== target?.id)) { setError('A squad can contain only one of each unit.'); return; }
    if (side !== source.side && !target && config[side].length >= 8) { setError('The destination squad is full.'); return; }
    if (target && source.side !== side && config[source.side].some(u => u.unitId === target.unitId && u.id !== moving.id)) { setError('This swap would duplicate a unit.'); return; }
    edit(old => {
      const next = { ...old, blue: old.blue.filter(u => u.id !== moving.id && u.id !== target?.id), red: old.red.filter(u => u.id !== moving.id && u.id !== target?.id) };
      next[side] = [...next[side], { ...moving, row, col }];
      if (target) next[source.side] = [...next[source.side], { ...target, row: moving.row, col: moving.col }];
      return next;
    });
    setSelection(null); setActiveSide(side);
  };
  const updateSelected = update => {
    if (!selectionUnit || running) return;
    edit(old => ({ ...old, [selection.side]: old[selection.side].map(u => u.id === selection.id ? update(u) : u) }));
  };
  const equip = itemId => {
    if (!selectionUnit) { setError('Select a deployed unit before equipping gear.'); return; }
    if (selectionUnit.items.length >= 3) { setError('This unit has 3 items. Remove one from its loadout first.'); return; }
    updateSelected(u => ({ ...u, items: [...u.items, itemId] }));
  };
  const loadPreset = id => {
    leaveSharedSetup();
    const preset = id === 'empty'
      ? { name: 'Empty boards', blue: [], red: [] }
      : cloneLabPreset(id);
    setConfig({ ...preset, presetId: id, seed: config.seed });
    setActiveSide('blue'); setTab('units'); setSearch(''); setCost(0);
    setSelection(null); setResult(null); setBaseline(null); playback.seek(0); setReplaying(false); setError('');
    setNotice(`Loaded ${preset.name}.`);
  };
  const run = () => {
    if (!config.blue.length || !config.red.length) { setError('Deploy at least one unit on each side before simulating.'); return; }
    setRunning(true); setError(''); playback.pause();
    const previous = result || baseline;
    worker.current?.terminate();
    try {
      const activeWorker = new Worker(new URL('../workers/battleLab.worker.js', import.meta.url), { type: 'module' });
      worker.current = activeWorker;
      const fail = message => { if (worker.current !== activeWorker) return; setError(message); setRunning(false); activeWorker.terminate(); worker.current = null; };
      activeWorker.onmessage = ({ data }) => {
        if (worker.current !== activeWorker) return;
        if (data.error) { fail(data.error); return; }
        setBaseline(previous); setResult(data.result); setRunning(false); playback.seek(0); setReplaying(true); setInspectorTab('report');
        activeWorker.terminate(); worker.current = null;
      };
      activeWorker.onerror = () => fail('The simulation worker could not start. Reload the page and try again.');
      activeWorker.postMessage({ blue: config.blue, red: config.red, options: { seed: config.seed, iterations } });
    } catch { worker.current?.terminate(); worker.current = null; setRunning(false); setError('The simulation worker is unavailable in this browser.'); }
  };
  const openShare = () => {
    const url = new URL(window.location.href);
    url.hash = encodeLabConfig(config);
    setCode(url.toString()); setError(''); setModal('share');
  };
  const importCode = () => {
    try {
      const imported = decodeLabConfig(code);
      edit(() => ({ ...imported, blueName: 'Blue squad', redName: 'Red squad' }));
      setBaseline(null); setSelection(null); setModal(null); setNotice('Matchup imported. Both squads are ready.');
    } catch (err) { setError(err.message); }
  };
  const copyCode = async () => {
    try { await navigator.clipboard.writeText(code); setNotice('Matchup link copied.'); } catch { setNotice('Select and copy the link in the field.'); }
  };
  const statRows = result?.units.filter(u => u.side === activeSide).sort((a, b) => (b[metric] || 0) - (a[metric] || 0)) || [];
  const maxMetric = Math.max(1, ...statRows.map(u => u[metric] || 0));
  const named = side => {
    const name = config[`${side}Name`];
    if (name && name !== 'Blue squad' && name !== 'Red squad') return name;
    return side === 'blue' ? 'Your squad' : 'Opponent';
  };
  const renderHalf = side => <section className="lab-half-board" data-side={side} aria-label={`${side} deployment board`}>
    {(side === 'red' ? [3, 2, 1, 0] : [0, 1, 2, 3]).map(row => {
      const globalRow = side === 'red' ? 3 - row : 4 + row;
      return <div className="lab-hex-row" key={row} data-offset={globalRow % 2}>
        {Array.from({ length: 7 }, (_, col) => {
          const original = config[side].find(u => u.row === row && u.col === col);
          const live = replaying ? frame?.units.find(u => u.alive && u.row === globalRow && u.col === col) : null;
          const unitId = replaying ? live?.id : original?.unitId;
          const unit = UNIT_DATABASE[unitId];
          const stars = replaying ? live?.stars || result?.representative.units.find(u => u.uid === live?.uid)?.stars : original?.stars;
          const cellSide = live?.side || side;
          const selected = !!original && !replaying && selection?.side === side && selection?.id === original.id;
          const label = `${side} row ${row + 1} column ${col + 1}${unit ? `: ${unit.name}, ${stars} stars` : ': empty'}`;
          const combatLabel = live ? `${live.summoned ? 'Synth summon' : unit?.name} · ${number(live.hp)} / ${number(live.maxHp)} HP${live.shield ? ` · ${number(live.shield)} shield` : ''} · ${live.action}` : label;
          return <button key={col} className={`lab-hex ${unit ? 'occupied' : ''} ${selected ? 'selected' : ''}`} data-side={cellSide} data-action={live?.action} aria-label={label} aria-pressed={selected} title={combatLabel} disabled={running || replaying}
            draggable={!!original && !running && !replaying} onDragStart={event => { event.dataTransfer.setData('application/wt-unit', JSON.stringify({ side, id: original.id })); event.dataTransfer.effectAllowed = 'move'; selectUnit(side, original); }}
            onDragOver={event => { if (!replaying && !running) event.preventDefault(); }} onDrop={event => { event.preventDefault(); try { place(side, row, col, JSON.parse(event.dataTransfer.getData('application/wt-unit')), true); } catch { /* Ignore unrelated drops. */ } }}
            onClick={() => place(side, row, col)}>
            <span className="lab-hex-face" />
            <span className="lab-hex-content">{unit ? <><Portrait className="lab-hex-portrait" unitId={unitId} stars={stars} /><span className="lab-hex-stars">{live?.summoned ? 'SYNTH' : '★'.repeat(stars || 1)}</span><span className="lab-hex-name">{live?.summoned ? 'Synth' : unit.name.split(' ')[0]}</span>
              <span className="lab-health"><span style={{ width: `${live ? Math.max(0, live.hp / live.maxHp * 100) : 100}%` }} /></span>
              {replaying && <span className="lab-mana"><span style={{ width: `${Math.min(100, (live?.ap || 0) / (live?.apMax || 100) * 100)}%` }} /></span>}
            </> : <span className="lab-cell-coordinate">{String.fromCharCode(65 + col)}{row + 1}</span>}</span>
          </button>;
        })}
      </div>;
    })}
  </section>;

  return <main className="command-page battle-lab" style={{ '--lab-arena-texture': `url("${BASE}/arena-1.webp")` }}>
    <CommandHeader mode="lab" disabled={running} onNavigate={next => next === 'campaign' && !onNavigate ? onCampaign?.() : onNavigate?.(next)} actions={<><button className="lab-btn quiet" disabled={running} onClick={() => { setCode(''); setError(''); setModal('import'); }}>Import</button><button className="lab-btn" disabled={running} onClick={openShare}>Share matchup</button></>} />
    <section className="lab-intro">
      <div className="lab-title"><div className="lab-eyebrow">Vault 38 · Operations</div><h1>Team Planner</h1></div>
      <label className="lab-field">Matchup preset<select aria-label="Matchup preset" value={config.presetId || ''} disabled={running} onChange={event => loadPreset(event.target.value)}><option value="" disabled>Custom matchup</option><option value="empty">Empty boards</option>{BATTLE_LAB_PRESETS.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}</select></label>
      <label className="lab-field">Arena view<select aria-label="Arena view" value={arenaView} onChange={event => setArenaView(event.target.value)}><option value="3d">3D models</option><option value="flat">Tactical</option></select></label>
      <button className="lab-btn" aria-expanded={settingsOpen} aria-controls="lab-settings" onClick={() => setSettingsOpen(open => !open)}>Battle settings<span aria-hidden="true">{settingsOpen ? '▴' : '▾'}</span></button>
      {running ? <button className="lab-btn" onClick={() => { worker.current?.terminate(); worker.current = null; setRunning(false); }}>Cancel simulation</button> : <button className="lab-btn primary" disabled={!config.blue.length || !config.red.length} onClick={run}>Simulate {iterations} battles</button>}
    </section>
    {settingsOpen && <div className="lab-toolbar" id="lab-settings">
      <label className="lab-field">Random seed<input aria-label="Random seed" type="number" min="0" max="4294967295" value={config.seed} disabled={running} onChange={event => edit(old => ({ ...old, seed: Math.max(0, Math.min(4294967295, Math.floor(Number(event.target.value) || 0))) }))} /></label>
      <label className="lab-field">Simulations<select aria-label="Simulation count" value={iterations} disabled={running} onChange={event => setIterations(Number(event.target.value))}>{[25, 100, 250].map(n => <option value={n} key={n}>{n} battles</option>)}</select></label>
      <button className="lab-btn quiet" disabled={running} onClick={() => { edit(old => ({ ...old, blue: old.red, red: old.blue, blueName: old.redName, redName: old.blueName })); setSelection(null); }}>Swap sides</button>
      <p>Use the same seed and battle count to compare different lineups.</p>
    </div>}
    {error && !modal && <div className="lab-error" role="alert">{error}<button className="lab-btn small quiet" onClick={() => setError('')}>Dismiss</button></div>}
    {notice && <div className="lab-notice" role="status">{notice}</div>}
    <div className="lab-layout">
      <aside className="lab-panel lab-roster">
        <div className="lab-panel-heading"><h2>Armory</h2><span>{tab === 'units' ? `${visibleRoster.length} units` : `${visibleItems.length} items`}</span></div>
        <div className="lab-tabs lab-side-picker" aria-label="Active squad">{SIDES.map(side => <button key={side} className={activeSide === side ? 'is-active' : ''} data-side={side} aria-pressed={activeSide === side} onClick={() => chooseSide(side)}>{side === 'blue' ? 'Blue' : 'Red'} · {config[side].length}/8</button>)}</div>
        <div className="lab-tabs" aria-label="Armory category">{['units', 'items'].map(t => <button key={t} className={tab === t ? 'is-active' : ''} aria-pressed={tab === t} onClick={() => { setTab(t); setSearch(''); }}>{t === 'units' ? 'Units' : 'Equipment'}</button>)}</div>
        <input className="lab-search" type="search" aria-label="Search armory" placeholder={tab === 'units' ? 'Search units or factions…' : 'Search equipment…'} value={search} onChange={event => setSearch(event.target.value)} />
        {tab === 'units' ? <><div className="lab-cost-filters" aria-label="Filter by cost">{[0, 1, 2, 3, 4, 5].map(n => <button key={n} aria-label={n ? `Cost ${n}` : 'All costs'} className={cost === n ? 'is-active' : ''} aria-pressed={cost === n} onClick={() => setCost(n)}>{n || 'All'}</button>)}</div>
          <div className="lab-roster-grid">{visibleRoster.map(([id, def]) => <button key={id} className={`lab-roster-card ${config[activeSide].some(u => u.unitId === id) ? 'selected' : ''}`} disabled={running || replaying} aria-label={`Add ${def.name} to ${activeSide}`} onClick={() => addUnit(id)} style={{ '--unit-color': COST_COLORS[def.cost] }}><Portrait unitId={id} /><span className="lab-unit-cost">{def.cost}</span><span className="lab-unit-name">{def.name}</span><small>{TRAITS[def.faction]?.name}</small></button>)}</div></>
          : <div className="lab-item-list">{visibleItems.map(([id, item]) => <button key={id} className="lab-item-option" disabled={running || replaying} onClick={() => equip(id)} title={item.desc}><img src={item.iconImg} alt="" /><span><b>{item.name}</b><small>{item.desc}</small></span></button>)}</div>}
        {!(tab === 'units' ? visibleRoster.length : visibleItems.length) && <p className="lab-empty">No matches. Try a different search.</p>}
      </aside>
      <section className="lab-arena-column" aria-label="Battlefield">
        <div className="lab-arena" data-view={arenaView}>
          <div className="lab-board-toolbar"><div className="lab-team-label" data-side="red"><span>RED SQUAD</span><h2>{named('red')}</h2></div><span>{config.red.length}/8 deployed</span><button className="lab-btn small quiet" disabled={running || replaying || !config.red.length} onClick={() => clearSide('red')}>Clear red</button></div>
          <TraitList squad={config.red} />
          <div className={`lab-combat-surface ${arenaView === '3d' ? 'has-real-3d' : ''}`}>
            {arenaView === '3d' && <Suspense fallback={<div className="arena-loading" role="status">Loading 3D arena…</div>}><Arena3D units={replaying ? frame?.units || [] : labSceneUnits(config)} time={replaying ? frame?.time || 0 : 0} events={replaying ? result.representative.events : []} playing={replaying && playing} paused={replaying && !playing} playbackSpeed={speed} selection={selection} readOnly={replaying || running} activeSide={activeSide}
              onUnitClick={unit => { if (!replaying) place(unit.side, unit.side === 'red' ? 3 - unit.row : unit.row - 4, unit.col); }}
              onCellClick={(side, row, col) => place(side, row, col)}
              onUnitMove={(unit, cell) => place(cell.side, cell.row, cell.col, { side: unit.side, id: unit.instanceId }, true)}
              onDropCell={(cell, transfer) => { try { place(cell.side, cell.row, cell.col, JSON.parse(transfer.getData('application/wt-unit')), true); } catch { /* Ignore unrelated drops. */ } }}
              onUnavailable={() => { setArenaView('flat'); setNotice('3D is unavailable in this browser. Tactical view is ready.'); }}
            /></Suspense>}
            <div className={arenaView === '3d' ? 'arena-accessible-grid' : ''}>
            {replaying ? <ArenaReplay frame={frame} events={result.representative.events} playing={playing} speed={speed} gridOnly={arenaView === '3d'} /> : <>
              {renderHalf('red')}
              <div className="lab-no-mans-land"><span />COMMONWEALTH PROVING GROUND<span /></div>
              {renderHalf('blue')}
            </>}
            </div>
          </div>
          {replaying && <div className="lab-replay-clock">{Math.min(frame?.time || 0, result.representative.duration).toFixed(1)}s / {result.representative.duration.toFixed(1)}s</div>}
          <TraitList squad={config.blue} />
          <div className="lab-board-footer"><div className="lab-team-label" data-side="blue"><span>BLUE SQUAD</span><h2>{named('blue')}</h2></div><span>{config.blue.length}/8 deployed</span><button className="lab-btn small quiet" disabled={running || replaying || !config.blue.length} onClick={() => clearSide('blue')}>Clear blue</button></div>
        </div>
        {replaying && frames.length > 0 && <div className="lab-panel lab-replay-controls">
          <div>
            <button className="lab-btn small" onClick={playback.toggle}>{playing ? 'Pause replay' : 'Play replay'}</button>
            <button className="lab-btn small quiet" onClick={() => playback.seek(0)}>Restart</button>
            <label>Speed<select aria-label="Replay speed" value={speed} onChange={event => playback.changeSpeed(Number(event.target.value))}>{[0.5, 1, 2, 4].map(n => <option key={n} value={n}>{n}×</option>)}</select></label>
          </div>
          <input className="lab-timeline" aria-label="Replay timeline" type="range" min="0" max={frames.length - 1} value={frameIndex} onChange={event => playback.seek(Number(event.target.value))} />
          <span className="lab-help">Representative battle · {result.representative.winner === 'draw' ? 'draw' : `${result.representative.winner} victory`}</span>
        </div>}
        <div className="lab-runbar"><div className="lab-help">{running ? 'Simulating battles…' : replaying ? 'Press Play, scrub the timeline, or edit your squads.' : selectionUnit ? `${selectedDef.name} selected. Click an empty hex to move. Drag to swap units.` : 'Pick a squad in the armory, then choose a unit to deploy.'}</div>{replaying && <button className="lab-btn" onClick={() => { setReplaying(false); playback.pause(); setSelection(null); }}>Edit boards</button>}{result && !replaying && <button className="lab-btn" onClick={() => { setReplaying(true); playback.seek(0); }}>View replay</button>}</div>
      </section>
      <aside className="lab-panel lab-inspector" aria-label="Squad details">
        {result && <div className="lab-tabs" aria-label="Inspector view"><button className={inspectorTab === 'unit' ? 'is-active' : ''} aria-pressed={inspectorTab === 'unit'} onClick={() => setInspectorTab('unit')}>Unit inspector</button><button className={inspectorTab === 'report' ? 'is-active' : ''} aria-pressed={inspectorTab === 'report'} onClick={() => setInspectorTab('report')}>Combat report</button></div>}
        {result && inspectorTab === 'report' ? <div className="lab-results"><div className="lab-panel-heading"><h2>Combat report</h2><span>{result.iterations} battles</span></div>
          <div className="lab-probability"><div data-side="blue"><span>Blue wins</span><strong>{percent(result.winRate.blue)}</strong></div><div data-side="red"><span>Red wins</span><strong>{percent(result.winRate.red)}</strong></div></div>
          <div className="lab-probability-bar" aria-label={`Blue ${percent(result.winRate.blue)}, red ${percent(result.winRate.red)}, draws ${percent(result.winRate.draw)}`}><span data-side="blue" style={{ width: percent(result.winRate.blue) }} /><span data-side="draw" style={{ width: percent(result.winRate.draw) }} /><span data-side="red" style={{ width: percent(result.winRate.red) }} /></div>
          <div className="lab-summary-grid"><div><span>Avg. duration</span><b>{result.meanDuration.toFixed(1)}s</b></div><div><span>Draws</span><b>{result.wins.draw}</b></div></div>
          {baseline && <p className="lab-help">Blue: {result.winRate.blue >= baseline.winRate.blue ? '+' : ''}{((result.winRate.blue - baseline.winRate.blue) * 100).toFixed(0)} percentage points vs. previous run.</p>}
          <div className="lab-panel-heading"><h3>Unit performance</h3><span>Battle average</span></div>
          <div className="lab-tabs">{SIDES.map(side => <button key={side} className={activeSide === side ? 'is-active' : ''} aria-pressed={activeSide === side} onClick={() => chooseSide(side)}>{side === 'blue' ? 'Blue' : 'Red'}</button>)}</div>
          <label className="lab-field">Metric<select aria-label="Performance metric" value={metric} onChange={event => setMetric(event.target.value)}><option value="damage">Damage dealt</option><option value="tanking">Damage taken</option><option value="healing">Healing</option><option value="kills">Eliminations</option></select></label>
          <div className="lab-damage-list">{statRows.map(unit => <div className="lab-damage-row" key={unit.uid}><Portrait unitId={unit.id} stars={unit.stars} /><div><div><b>{UNIT_DATABASE[unit.id]?.name}</b><span>{metric === 'kills' ? (unit.kills || 0).toFixed(1) : number(unit[metric])}</span></div><div className="lab-damage-track">{metric === 'damage' ? ['physical', 'magic', 'true'].map(type => <span className="lab-damage-segment" key={type} data-type={type} style={{ width: `${unit[type] / maxMetric * 100}%` }} />) : <span className="lab-damage-segment" data-type={metric} style={{ width: `${(unit[metric] || 0) / maxMetric * 100}%` }} />}</div></div></div>)}</div>
          {metric === 'damage' && <div className="lab-legend"><span data-type="physical">Physical</span><span data-type="magic">Energy</span><span data-type="true">True</span></div>}
          <p className="lab-help">Win rates cover this simulation only. Campaign results may vary.</p>
          <details className="lab-log"><summary>Replay combat log</summary>{replayLog.length ? replayLog.slice(-35).map((event, index) => <p key={index}>{describeEvent(event, replayNames)}</p>) : <p>Combat has not started at this point in the replay.</p>}</details>
        </div> : <>
          <div className="lab-panel-heading">
            <h2>{selectionUnit ? 'Unit inspector' : activeSide === 'blue' ? 'Blue lineup' : 'Red lineup'}</h2>
            {selectionUnit ? <button className="lab-btn small" onClick={() => setSelection(null)}>Lineup</button> : <span>{config[activeSide].length}/8</span>}
          </div>
          {selectionUnit ? <><div className="lab-selected-unit"><Portrait unitId={selectionUnit.unitId} stars={selectionUnit.stars} /><div><h3>{selectedDef.name}</h3><p>{selectedDef.traits.map(t => TRAITS[t]?.name).join(' · ')}</p></div></div>
            <div className="lab-star-picker" aria-label="Unit star level">{[1, 2, 3].map(stars => <button key={stars} aria-label={`Set ${selectedDef.name} to ${stars} stars`} aria-pressed={selectionUnit.stars === stars} className={selectionUnit.stars === stars ? 'is-active' : ''} disabled={running || (selectedDef.notStarUpgradable && stars > 1)} onClick={() => updateSelected(u => ({ ...u, stars }))}>{'★'.repeat(stars)}</button>)}</div>
            <div className="lab-stats"><div><span>Base HP</span><b>{number(selectedDef.hp)}</b></div><div><span>Attack</span><b>{selectedDef.atk}</b></div><div><span>Defense</span><b>{selectedDef.def}</b></div><div><span>Range</span><b>{selectedDef.attackRange} hex</b></div></div>
            <h3>{selectedDef.ability}</h3><p>{selectedDef.abilityDesc}</p><p className="lab-help">{selectedDef.passiveDesc}</p>
            {onBenchmark && <button className="lab-btn" disabled={running} onClick={() => onBenchmark(selectionUnit)}>Analyze this loadout</button>}
            <div className="lab-panel-heading"><h3>Equipment</h3><span>{selectionUnit.items.length}/3</span></div><div className="lab-equipment">{Array.from({ length: 3 }, (_, index) => {
              const item = ITEMS[selectionUnit.items[index]];
              return <button key={index} className="lab-item-slot" title={item ? item.desc : 'Choose equipment from the armory'} aria-label={item ? `Remove ${item.name} from ${selectedDef.name}` : `Equip item slot ${index + 1}`} disabled={running} onClick={() => item ? updateSelected(u => ({ ...u, items: u.items.filter((_, i) => i !== index) })) : (setTab('items'), setSearch(''))}>{item ? <><img src={item.iconImg} alt="" /><span>{item.name}</span></> : <span>+ Equip</span>}</button>;
            })}</div><button className="lab-btn danger" disabled={running} onClick={() => { edit(old => ({ ...old, [selection.side]: old[selection.side].filter(u => u.id !== selection.id) })); setSelection(null); }}>Remove unit</button>
          </> : <>
            <div className="lab-lineup">
              {config[activeSide].map(unit => <button key={unit.id} disabled={running} aria-label={`Inspect ${UNIT_DATABASE[unit.unitId].name}`} onClick={() => selectUnit(activeSide, unit)}>
                <Portrait unitId={unit.unitId} stars={unit.stars} />
                <span>{UNIT_DATABASE[unit.unitId].name}<small>{'★'.repeat(unit.stars)}</small></span>
                {unit.items.map((id, index) => <img className="lab-lineup-item" key={index} src={ITEMS[id].iconImg} title={ITEMS[id].name} alt={ITEMS[id].name} />)}
              </button>)}
            </div>
            <p className="lab-help">{config[activeSide].length ? 'Select a unit to change its stars or equipment.' : 'Choose units from the armory to fill this squad.'}</p>
            {onBenchmark && <button className="lab-btn" disabled={running} onClick={() => onBenchmark()}>Loadout Lab</button>}
          </>}
        </>}
      </aside>
    </div>
    <footer className="lab-footer"><span>WASTELAND TACTICS / TEAM PLANNER</span><span>Seeded combat · Local saves · No caps required</span><button className="lab-btn quiet small" onClick={() => setModal('about')}>About the model</button></footer>
    {modal && <div className="lab-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setModal(null); }}><section className="lab-modal" role="dialog" aria-modal="true" aria-labelledby="lab-dialog-title" ref={dialog}><button className="lab-modal-close lab-btn quiet" aria-label="Close dialog" onClick={() => setModal(null)}>×</button><h2 id="lab-dialog-title">{modal === 'import' ? 'Import a matchup' : modal === 'share' ? 'Share this matchup' : 'Inside Team Planner'}</h2>
      {modal === 'about' ? <><p>An independent sandbox inspired by the build, simulate, and replay workflow of <a href="https://noxutft.com/tft-simulator" target="_blank" rel="noreferrer">NoxuTFT</a>.</p><p>Team Planner uses Wasteland Tactics unit stats, trait definitions, and equipment. Its separate, seeded hex combat model approximates abilities, combat passives, summons, and item interactions. Campaign augments, permanent round growth, shops, and boss mechanics are outside this model.</p><p>Repeated battles vary crits, dodge, and combat timing. Reusing the same squads, seed, and battle count reproduces the result. Reported rates apply only to these simulated battles.</p><p>Your matchup saves locally in this browser. Campaign progress has its own save.</p></>
        : <><p>{modal === 'import' ? 'Paste a Team Planner link or matchup code. It includes both squads, positions, stars, gear, and the random seed.' : 'This link contains both squads and their complete loadouts. Anyone with the link can open the same setup.'}</p><label className="lab-field">{modal === 'import' ? 'Matchup link or code' : 'Matchup link'}<textarea aria-label="Matchup link or code" rows="5" value={code} readOnly={modal === 'share'} onChange={event => setCode(event.target.value)} onFocus={event => { if (modal === 'share') event.target.select(); }} /></label>{error && <div className="lab-error" role="alert">{error}</div>}<div className="lab-modal-actions"><button className="lab-btn" onClick={() => setModal(null)}>Close</button><button className="lab-btn primary" onClick={modal === 'import' ? importCode : copyCode}>{modal === 'import' ? 'Load matchup' : 'Copy link'}</button></div></>}
    </section></div>}
  </main>;
}
