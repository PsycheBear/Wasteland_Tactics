import React, { useEffect, useMemo, useRef, useState } from 'react';
import CommandHeader from './CommandHeader.jsx';
import { UNIT_DATABASE } from '../data/units.js';
import { TRAITS } from '../data/traits.js';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';
import { getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import { IMAGES } from '../data/images.js';
import { DEFAULT_BENCHMARK_CONFIG, decodeBenchmarkConfig, encodeBenchmarkConfig, normalizeBenchmarkConfig, sampleBenchmarkAt } from '../systems/unitBenchmark.js';
import './UnitBenchmark.css';

const ITEMS = { ...ITEM_COMPONENTS, ...COMPLETED_ITEMS };
const STORAGE_KEY = 'wt_benchmark_v1';
const COLORS = { empty: '#8297a6', current: '#d4ad67', alternate: '#62c8df', candidate: '#c0a1ed' };
const format = value => typeof value === 'number' && Number.isFinite(value) ? value.toLocaleString(undefined, { maximumFractionDigits: 1 }) : '—';
const signed = value => `${value > 0 ? '+' : ''}${format(value)}`;
const loadoutLabel = items => items.length ? items.map(id => ITEMS[id]?.name).join(' + ') : 'No equipment';

function initialConfig(initialUnit) {
  let config;
  try { config = decodeBenchmarkConfig(localStorage.getItem(STORAGE_KEY) || ''); } catch { config = structuredClone(DEFAULT_BENCHMARK_CONFIG); }
  if (initialUnit && UNIT_DATABASE[initialUnit.unitId]) config.unit = { unitId: initialUnit.unitId, stars: initialUnit.stars, items: [...initialUnit.items] };
  return normalizeBenchmarkConfig(config);
}
function Portrait({ id, stars }) {
  const definition = UNIT_DATABASE[id];
  const [failed, setFailed] = useState(false);
  const src = hasPortrait(definition.portraitBase) ? getPortraitUrl(definition.portraitBase, stars, id) : IMAGES[id]?.[stars] || IMAGES[id]?.[1];
  useEffect(() => setFailed(false), [src]);
  return !failed && src ? <img className="bench-portrait" src={src} alt="" onError={() => setFailed(true)} /> : <span className="bench-portrait">{definition.name.slice(0, 2)}</span>;
}
function EquipmentSelect({ label, value, onChange, disabled }) {
  return <label className="command-field bench-slot"><span>{label}</span><select aria-label={label} value={value || ''} disabled={disabled} onChange={event => onChange(event.target.value)}><option value="">Empty slot</option><optgroup label="Completed equipment">{Object.entries(COMPLETED_ITEMS).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</optgroup><optgroup label="Components">{Object.entries(ITEM_COMPONENTS).map(([id, item]) => <option key={id} value={id}>{item.name}</option>)}</optgroup></select></label>;
}
function CurveChart({ series, selectedKey, metric, duration, cursor, onCursor }) {
  const valueKey = metric === 'mana' ? 'ap' : metric === 'dps' ? 'dps' : 'cumulativeDamage';
  const title = metric === 'mana' ? 'Mana over time' : metric === 'dps' ? 'Average DPS over time' : 'Cumulative damage over time';
  const width = 900, height = 280, left = 65, right = 22, top = 22, bottom = 40;
  const max = Math.max(1, ...series.flatMap(entry => entry.timeline.map(point => point[valueKey] || 0))) * 1.08;
  const x = time => left + time / duration * (width - left - right);
  const y = value => height - bottom - value / max * (height - top - bottom);
  const selected = series.find(entry => entry.key === selectedKey) || series[0];
  const casts = (selected?.events || []).filter(event => event.type === 'cast' || event.type === 'ability');
  return <div className="bench-chart">
    <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-labelledby="bench-chart-title bench-chart-description">
      <title id="bench-chart-title">{title}</title><desc id="bench-chart-description">Comparison across {duration} seconds. Colored lines show the average of the same trial seeds for each loadout. The data table below provides sampled numeric values. Vertical purple marks show casts from the selected loadout's first trial.</desc>
      {[0, 1, 2, 3, 4].map(index => { const value = max * index / 4; return <g key={index}><line x1={left} x2={width - right} y1={y(value)} y2={y(value)} className="bench-gridline" /><text x={left - 10} y={y(value) + 4} textAnchor="end">{format(value)}</text></g>; })}
      {[0, 1, 2, 3, 4, 5, 6].map(index => { const time = duration * index / 6; return <text key={index} x={x(time)} y={height - 13} textAnchor="middle">{format(time)}s</text>; })}
      {casts.slice(0, 45).map((event, index) => <line key={index} x1={x(event.time)} x2={x(event.time)} y1={top} y2={height - bottom} className="bench-cast-mark"><title>{format(event.time)}s: ability cast in first trial</title></line>)}
      {series.map(entry => <path key={entry.key} d={entry.timeline.map((point, index) => `${index ? 'L' : 'M'}${x(point.time).toFixed(2)},${y(point[valueKey] || 0).toFixed(2)}`).join(' ')} fill="none" stroke={COLORS[entry.key] || COLORS.candidate} strokeWidth={entry.key === selected.key ? 3 : 2} strokeDasharray={entry.key === 'empty' ? '5 5' : undefined} />)}
      <line x1={x(cursor)} x2={x(cursor)} y1={top} y2={height - bottom} className="bench-cursor" />
    </svg>
    <label className="bench-scrubber"><span>Inspect {format(cursor)}s</span><input type="range" min="0" max={duration} step="0.25" value={cursor} aria-label="Inspect benchmark time" onChange={event => onCursor(Number(event.target.value))} /></label>
    <div className="bench-chart-legend">{series.map(entry => <span key={entry.key}><i style={{ background: COLORS[entry.key] || COLORS.candidate }} />{entry.label}</span>)}<span><i className="bench-cast-key" />First-trial casts</span></div>
  </div>;
}

export default function UnitBenchmark({ onNavigate, initialUnit, onSendToLab, onInitialUnitConsumed }) {
  const [config, setConfig] = useState(() => initialConfig(initialUnit));
  const [result, setResult] = useState(null);
  const [selectedKey, setSelectedKey] = useState('current');
  const [chartMetric, setChartMetric] = useState('damage');
  const [cursor, setCursor] = useState(15);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState(null);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [modal, setModal] = useState(null);
  const [json, setJson] = useState('');
  const worker = useRef(null);
  const requestId = useRef(0);
  const lastInitial = useRef(JSON.stringify(initialUnit));
  const dialog = useRef(null);
  const definition = UNIT_DATABASE[config.unit.unitId];
  const selected = result?.series.find(entry => entry.key === selectedKey) || result?.series.find(entry => entry.key === 'current');
  const baseSeries = result?.series.filter(entry => ['empty', 'current', 'alternate'].includes(entry.key)) || [];
  const chartSeries = selected && !baseSeries.some(entry => entry.key === selected.key) ? [...baseSeries, selected] : baseSeries;
  const point = selected ? sampleBenchmarkAt(selected.timeline, cursor) : null;
  const roster = useMemo(() => Object.entries(UNIT_DATABASE).filter(([id]) => id !== 'robot-dog').sort((a, b) => a[1].name.localeCompare(b[1].name)), []);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, encodeBenchmarkConfig(config)); } catch { /* Partial edits and unavailable storage are safe. */ }
  }, [config]);
  useEffect(() => () => { ++requestId.current; worker.current?.terminate(); }, []);
  useEffect(() => {
    const fingerprint = JSON.stringify(initialUnit);
    if (fingerprint === lastInitial.current) { if (initialUnit) onInitialUnitConsumed?.(); return; }
    lastInitial.current = fingerprint;
    if (!initialUnit || !UNIT_DATABASE[initialUnit.unitId]) return;
    ++requestId.current; worker.current?.terminate(); worker.current = null;
    setRunning(false); setResult(null); setSelectedKey('current');
    setConfig(old => ({ ...old, unit: { unitId: initialUnit.unitId, stars: initialUnit.stars, items: [...initialUnit.items] } }));
    onInitialUnitConsumed?.();
  }, [initialUnit, onInitialUnitConsumed]);
  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 5000);
    return () => clearTimeout(timer);
  }, [notice]);
  useEffect(() => {
    if (!modal) return;
    const previous = document.activeElement;
    const nodes = () => Array.from(dialog.current?.querySelectorAll('button,textarea,input,select') || []).filter(node => !node.disabled);
    nodes()[0]?.focus();
    const onKey = event => {
      if (event.key === 'Escape') setModal(null);
      if (event.key === 'Tab') {
        const list = nodes();
        if (event.shiftKey && document.activeElement === list[0]) { event.preventDefault(); list.at(-1)?.focus(); }
        if (!event.shiftKey && document.activeElement === list.at(-1)) { event.preventDefault(); list[0]?.focus(); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('keydown', onKey); previous?.focus(); };
  }, [modal]);

  const edit = update => { if (running) return; setConfig(old => typeof update === 'function' ? update(old) : update); setResult(null); setError(''); setSelectedKey('current'); };
  const changeItem = (alternate, index, value) => edit(old => {
    const items = [...(alternate ? old.alternateItems : old.unit.items)];
    items[index] = value;
    return alternate ? { ...old, alternateItems: items.filter(Boolean) } : { ...old, unit: { ...old.unit, items: items.filter(Boolean) } };
  });
  const updateNumber = (key, value, target = false) => edit(old => target ? { ...old, target: { ...old.target, [key]: Number(value) } } : { ...old, [key]: Number(value) });
  const cancel = () => { ++requestId.current; worker.current?.terminate(); worker.current = null; setRunning(false); setProgress(null); };
  const run = () => {
    let normalized;
    try { normalized = normalizeBenchmarkConfig(config); } catch (err) { setError(err.message); return; }
    setError(''); setRunning(true); setProgress(null);
    worker.current?.terminate();
    const identity = ++requestId.current;
    try {
      const active = new Worker(new URL('../workers/unitBenchmark.worker.js', import.meta.url), { type: 'module' });
      worker.current = active;
      const fail = message => { if (identity !== requestId.current) return; setError(message); setRunning(false); active.terminate(); worker.current = null; };
      active.onmessage = ({ data }) => {
        if (identity !== requestId.current || data.requestId !== identity) return;
        if (data.error) { fail(data.error); return; }
        if (data.progress) { setProgress(data.progress); return; }
        setResult(data.result); setSelectedKey('current'); setCursor(Math.min(15, normalized.duration)); setRunning(false); setProgress(null); active.terminate(); worker.current = null;
      };
      active.onerror = () => fail('The benchmark worker could not run. Reload and try again.');
      active.postMessage({ requestId: identity, config: normalized });
    } catch { setRunning(false); setError('This browser could not start the benchmark worker.'); }
  };
  const sendToLab = () => {
    const unit = selected?.unit || { ...config.unit, id: 'benchmark-unit', row: 0, col: 3 };
    onSendToLab?.([{ ...unit, id: `benchmark-${unit.unitId}`, row: 0, col: 3, items: [...unit.items] }]);
  };
  const openExport = () => { try { setJson(encodeBenchmarkConfig(config)); setModal('export'); setError(''); } catch (err) { setError(err.message); } };
  const importExperiment = () => {
    try { edit(decodeBenchmarkConfig(json)); setModal(null); setNotice('Experiment loaded. Run the benchmark to calculate results.'); } catch (err) { setError(err.message); }
  };
  const totalRuns = (config.candidateItemIds.length + 3) * config.trials;

  return <main className="command-page unit-benchmark">
    <CommandHeader mode="benchmark" onNavigate={onNavigate} disabled={running} actions={<><button className="command-btn quiet" disabled={running} onClick={() => { setJson(''); setError(''); setModal('import'); }}>Import</button><button className="command-btn" disabled={running} onClick={openExport}>Export experiment</button></>} />
    <section className="command-intro bench-intro"><div><div className="command-kicker">VAULT-TEC ORDNANCE RESEARCH</div><h1>Loadout Lab</h1><p>Put your equipment to the test. Same unit, same targets, same seeds.</p></div><p className="bench-muted">A controlled firing range for<br />damage, mana, and ability timing.</p></section>
    {error && !modal && <div className="command-error" role="alert">{error}</div>}
    {notice && <div className="command-note" role="status">{notice}</div>}
    <div className="bench-layout">
      <aside className="command-panel bench-setup">
        <div className="bench-section-heading"><h2>Test subject</h2><span>CONFIGURATION</span></div>
        <fieldset disabled={running}>
          <label className="command-field">Unit<select aria-label="Benchmark unit" value={config.unit.unitId} onChange={event => edit(old => ({ ...old, unit: { ...old.unit, unitId: event.target.value, stars: UNIT_DATABASE[event.target.value].notStarUpgradable ? 1 : old.unit.stars } }))}>{roster.map(([id, unit]) => <option key={id} value={id}>{unit.name} · {unit.cost} caps</option>)}</select></label>
          <div className="bench-subject"><Portrait id={config.unit.unitId} stars={config.unit.stars} /><div><h3>{definition.name}</h3><p>{definition.traits.map(id => TRAITS[id]?.name).join(' · ')}</p><small>{definition.ability}</small></div></div>
          <div className="bench-stars" aria-label="Benchmark star level">{[1, 2, 3].map(stars => <button key={stars} aria-label={`${stars} star benchmark unit`} aria-pressed={config.unit.stars === stars} className={config.unit.stars === stars ? 'is-active' : ''} disabled={!!definition.notStarUpgradable && stars !== 1} onClick={() => edit(old => ({ ...old, unit: { ...old.unit, stars } }))}>{'★'.repeat(stars)}</button>)}</div>
          <p className="bench-ability">{definition.abilityDesc}</p>
          <div className="bench-loadout-title"><h3>Loadout A</h3><button className="command-btn quiet small" onClick={() => edit(old => ({ ...old, unit: { ...old.unit, items: [] } }))}>Clear</button></div>
          {[0, 1, 2].map(index => <EquipmentSelect key={index} label={`Loadout A slot ${index + 1}`} value={config.unit.items[index]} onChange={value => changeItem(false, index, value)} />)}
          <div className="bench-loadout-title"><h3>Loadout B</h3><button className="command-btn quiet small" onClick={() => edit(old => ({ ...old, alternateItems: [...old.unit.items] }))}>Copy A</button></div>
          {[0, 1, 2].map(index => <EquipmentSelect key={index} label={`Loadout B slot ${index + 1}`} value={config.alternateItems[index]} onChange={value => changeItem(true, index, value)} />)}
          <details className="bench-ranking-options"><summary>Equipment ranking options</summary><label className="command-field">Candidate pool<select aria-label="Candidate equipment pool" value={config.candidateItemIds.length === Object.keys(ITEMS).length ? 'all' : config.candidateItemIds.length === Object.keys(ITEM_COMPONENTS).length ? 'components' : config.candidateItemIds.length === 0 ? 'none' : 'completed'} onChange={event => edit(old => ({ ...old, candidateItemIds: event.target.value === 'none' ? [] : Object.keys(event.target.value === 'all' ? ITEMS : event.target.value === 'components' ? ITEM_COMPONENTS : COMPLETED_ITEMS) }))}><option value="completed">Completed equipment</option><option value="components">Components</option><option value="all">All equipment</option><option value="none">A/B comparison only</option></select></label>{config.unit.items.length === 3 ? <label className="command-field">Slot to replace<select aria-label="Ranking replacement slot" value={config.replaceSlot} onChange={event => updateNumber('replaceSlot', event.target.value)}>{config.unit.items.map((item, index) => <option key={index} value={index}>Slot {index + 1} · {ITEMS[item].name}</option>)}</select></label> : <p>Each candidate fills the next empty slot in A. Other equipment stays fixed.</p>}</details>
        </fieldset>
      </aside>
      <div className="bench-main">
        <section className="command-panel bench-environment">
          <div className="bench-section-heading"><h2>Firing range</h2><span>CONTROLLED TARGETS</span></div>
          <fieldset disabled={running} className="bench-target-fields">
            <label className="command-field">Target HP<input aria-label="Target HP" type="number" min="100" max="100000" step="100" value={config.target.hp} onChange={event => updateNumber('hp', event.target.value, true)} /></label>
            <label className="command-field">Defense<input aria-label="Target defense" type="number" min="0" max="1000" value={config.target.def} onChange={event => updateNumber('def', event.target.value, true)} /></label>
            <label className="command-field">Energy resist %<input aria-label="Target energy resistance" type="number" min="0" max="90" value={config.target.energyResist} onChange={event => updateNumber('energyResist', event.target.value, true)} /></label>
            <label className="command-field">Target count<select aria-label="Target count" value={config.target.count} onChange={event => updateNumber('count', event.target.value, true)}>{[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n} {n === 1 ? 'dummy' : 'dummies'}</option>)}</select></label>
            <label className="command-field">Duration (seconds)<input aria-label="Benchmark duration" type="number" min="5" max="60" value={config.duration} onChange={event => updateNumber('duration', event.target.value)} /></label>
            <label className="command-field">Trial seeds<select aria-label="Benchmark trial count" value={config.trials} onChange={event => updateNumber('trials', event.target.value)}>{[1, 5, 10, 20, 30].map(n => <option key={n} value={n}>{n} trials</option>)}</select></label>
            <label className="command-field">Starting seed<input aria-label="Benchmark seed" type="number" min="0" max="4294967295" value={config.seed} onChange={event => updateNumber('seed', event.target.value)} /></label>
          </fieldset>
          <div className="bench-runbar"><p>{running ? `Calculating ${progress?.completed || 0}/${progress?.total || config.candidateItemIds.length + 3} loadouts…` : `${config.candidateItemIds.length + 3} loadouts · ${totalRuns} simulated trials`}<small>Stationary dummies replenish HP. They do not attack.</small></p>{running ? <button className="command-btn" onClick={cancel}>Cancel benchmark</button> : <button className="command-btn primary" onClick={run}>Run benchmark</button>}</div>
        </section>
        {result ? <>
          <section className="command-panel bench-output">
            <div className="bench-section-heading"><h2>Performance readout</h2><span>{result.config.trials} SAME-SEED TRIALS / LOADOUT</span></div>
            <div className="bench-output-toolbar"><label className="command-field">Inspect loadout<select aria-label="Inspect benchmark loadout" value={selected.key} onChange={event => setSelectedKey(event.target.value)}>{result.series.map(entry => <option key={entry.key} value={entry.key}>{entry.label}</option>)}</select></label><button className="command-btn" disabled={!onSendToLab || running} onClick={sendToLab}>Send loadout to Team Planner</button></div>
            <p className="bench-current-items">{loadoutLabel(selected.unit.items)}</p>
            <div className="bench-metrics">{[['Total damage', selected.metrics.damage], ['Average DPS', selected.metrics.dps], ['Attacks', selected.metrics.attacks], ['Ability casts', selected.metrics.casts], ['First attack', selected.metrics.firstAttack, 's'], ['First cast', selected.metrics.firstCast, 's']].map(([label, value, suffix]) => <div key={label}><span>{label}</span><strong>{format(value)}{typeof value === 'number' && suffix}</strong></div>)}</div>
            <div className="bench-tabs" aria-label="Benchmark chart metric">{[['damage', 'Cumulative damage'], ['dps', 'DPS'], ['mana', 'Mana']].map(([id, label]) => <button key={id} aria-pressed={chartMetric === id} className={chartMetric === id ? 'is-active' : ''} onClick={() => setChartMetric(id)}>{label}</button>)}</div>
            <CurveChart series={chartSeries} selectedKey={selected.key} metric={chartMetric} duration={result.config.duration} cursor={cursor} onCursor={setCursor} />
            <div className="bench-timing"><span><b>{format(cursor)}s</b> sample</span><span>Attack speed <b>{format(point?.attackSpeed)}/s</b></span><span>Attack progress <b>{format((point?.attackProgress || 0) * 100)}%</b></span><span>Mana <b>{format(point?.ap)} / {format(point?.apMax)}</b></span><span>Cast remaining <b>{format(point?.castRemaining)}s</b></span><span>Mana lock (trial 1) <b>{point?.manaLocked ? 'Active' : 'Ready'}</b></span></div>
            <div className="bench-table-wrap"><table className="bench-table"><caption>Average cumulative damage at fixed times</caption><thead><tr><th scope="col">Loadout</th>{result.sampleTimes.map(time => <th scope="col" key={time}>{time}s</th>)}</tr></thead><tbody>{chartSeries.map(entry => <tr key={entry.key}><th scope="row">{entry.label}</th>{result.sampleTimes.map(time => <td key={time}>{format(sampleBenchmarkAt(entry.timeline, time)?.cumulativeDamage)}</td>)}</tr>)}</tbody></table></div>
            <details className="bench-events"><summary>Ability events · selected loadout, first trial</summary>{(selected.events || []).filter(event => ['cast', 'ability'].includes(event.type)).length ? selected.events.filter(event => ['cast', 'ability'].includes(event.type)).map((event, index) => <p key={index}><b>{format(event.time)}s</b> {event.label || definition.ability}</p>) : <p>No ability casts in this trial window.</p>}</details>
          </section>
          <section className="command-panel bench-rankings"><div className="bench-section-heading"><h2>Equipment comparison</h2><span>{result.config.unit.items.length === 3 ? `REPLACE SLOT ${result.config.replaceSlot + 1}` : 'ADD ONE ITEM TO A'}</span></div>
            <p className="bench-ranking-explainer">Ranked by average total damage. Every row uses the same unit, targets, duration, and trial seeds. Changes compare with Loadout A.</p>
            <div className="bench-table-wrap"><table className="bench-table"><caption className="bench-visually-hidden">Loadout and candidate results compared with Loadout A</caption><thead><tr><th scope="col">Loadout</th><th scope="col">Damage</th><th scope="col">DPS</th><th scope="col">Δ damage</th><th scope="col">Δ %</th><th scope="col">Casts</th></tr></thead><tbody>{[...baseSeries, ...result.ranking].map(entry => <tr key={entry.key} className={selected.key === entry.key ? 'is-selected' : ''}><th scope="row"><button onClick={() => setSelectedKey(entry.key)}>{entry.itemId && <img src={ITEMS[entry.itemId].iconImg} alt="" />}{entry.label}</button></th><td>{format(entry.metrics.damage)}</td><td>{format(entry.metrics.dps)}</td><td className={entry.vsCurrent.absolute > 0 ? 'bench-positive' : entry.vsCurrent.absolute < 0 ? 'bench-negative' : ''}>{signed(entry.vsCurrent.absolute)}</td><td>{entry.vsCurrent.percent === null ? 'N/A (zero baseline)' : `${signed(entry.vsCurrent.percent)}%`}</td><td>{format(entry.metrics.casts)}</td></tr>)}</tbody></table></div>
          </section>
          <section className="command-note bench-model-note"><h3>Reading the experiment</h3><p>The no-equipment baseline is always included. DPS is cumulative damage divided by elapsed time; displayed numeric results and curves are means across trials. First attack and first cast average the trials where those events occurred. Ability markers and mana-lock state use the first trial. Damage on replenishing dummies measures output, not survival or campaign win probability.</p>{result.warnings.map(warning => <p key={warning}>{warning}</p>)}</section>
        </> : <section className="command-panel bench-empty"><div className="bench-crosshair" aria-hidden="true">+</div><h2>Find the loadout that earns its slot.</h2><p>Choose a unit, assemble A and B, then run the same experiment against an unarmed target. Compare equipment, inspect ability timing, and take the winning loadout into Team Planner.</p><div><span>No-equipment control</span><span>Side-by-side loadouts</span><span>One-item rankings</span></div><p className="bench-empty-note">Damage-focused benchmarks do not measure defensive item value. Team Planner and Loadout Lab use the same experimental combat model. Campaign augments, bosses, economy, and permanent round growth are excluded.</p></section>}
      </div>
    </div>
    {modal && <div className="bench-modal-backdrop" onClick={event => { if (event.target === event.currentTarget) setModal(null); }}><section className="bench-modal command-panel" ref={dialog} role="dialog" aria-modal="true" aria-labelledby="bench-modal-title"><h2 id="bench-modal-title">{modal === 'import' ? 'Load an experiment' : 'Export this experiment'}</h2><p>Experiment JSON includes the unit, both loadouts, target settings, seed, and candidate pool. Results are recalculated when you run it.</p><label className="command-field">Experiment JSON<textarea rows="11" aria-label="Benchmark experiment JSON" readOnly={modal === 'export'} value={json} onChange={event => setJson(event.target.value)} onFocus={event => { if (modal === 'export') event.target.select(); }} /></label>{error && <p className="command-error" role="alert">{error}</p>}<div className="bench-modal-actions"><button className="command-btn" onClick={() => setModal(null)}>Close</button><button className="command-btn primary" onClick={modal === 'import' ? importExperiment : async () => { try { await navigator.clipboard.writeText(json); setNotice('Experiment JSON copied.'); } catch { setNotice('Select and copy the experiment JSON from the field.'); } }}>{modal === 'import' ? 'Load experiment' : 'Copy JSON'}</button></div></section></div>}
  </main>;
}
