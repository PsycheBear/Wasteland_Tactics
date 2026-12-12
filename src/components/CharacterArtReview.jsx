import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BASE } from '../baseUrl.js';
import { UNIT_DATABASE } from '../data/units.js';
import { IMAGES } from '../data/images.js';
import { getPortraitUrl, hasPortrait } from '../lib/portraitPath.js';
import { getIllustratedRosterAsset } from '../threeD/illustratedRoster.js';
import { createIllustratedPiper } from '../threeD/illustratedPiper.js';
import { createIllustratedCutout, validateCutoutAsset } from '../threeD/illustratedCutout.js';
import Arena3D from './Arena3D.jsx';
import CommandHeader from './CommandHeader.jsx';
import './CharacterArtReview.css';

const REVIEW_UID = 'blue:piper-review';
const POSES = [
  { label: 'Idle', action: 'idle' },
  { label: 'Walk', action: 'move' },
  { label: 'Attack', action: 'attack' },
  { label: 'Cast', action: 'casting' },
  { label: 'Hit', action: 'hit' },
  { label: 'Dodge', action: 'dodge' },
  { label: 'Death', action: 'death' },
  { label: 'Victory', action: 'victory' },
];
const VIEWS = [
  { id: 'front', label: 'Front', alpha: Math.PI / 2 },
  { id: 'three-quarter', label: 'Three-quarter', alpha: Math.PI / 4 },
  { id: 'side', label: 'Side', alpha: 0 },
];
const ACCEPTANCE = [
  ['Face', 'Small ink eyes, expressive brows and mouth, warm flat skin.'],
  ['Proportions', 'An oversized oval head with shaped shoulders and compact hands.'],
  ['Silhouette', 'Distinctive hair, headwear, costume and equipment identify each character.'],
  ['Line', 'A clear dark contour with finer facial and clothing marks.'],
  ['Shading', 'Muted painted colors and simple shadows, without plastic shine.'],
  ['Perspective', 'Orbit the room while the painted character stays readable.'],
];

function frameCharacter(controller, view) {
  if (!controller) return;
  controller.focusUnit(REVIEW_UID);
  controller.zoom(.8);
  controller.camera.upperBetaLimit = 1.5;
  controller.camera.lowerAlphaLimit = null;
  controller.camera.upperAlphaLimit = null;
  controller.camera.beta = 1.4;
  // The orthographic camera sits outside the room. Clip nearby wall fixtures
  // during close inspection so a side orbit cannot put a pipe across the art.
  controller.camera.minZ = Math.max(.1, (controller.camera.radius || 24) - 4);
  controller.camera.alpha = VIEWS.find(candidate => candidate.id === view)?.alpha ?? Math.PI / 2;
}

export default function CharacterArtReview({ onNavigate }) {
  const [style, setStyle] = useState('painted');
  const [unitId, setUnitId] = useState('piper');
  const [pose, setPose] = useState('idle');
  const [poseReplay, setPoseReplay] = useState(0);
  const [view, setView] = useState('front');
  const [asset, setAsset] = useState(null);
  const [assetStatus, setAssetStatus] = useState('loading');
  const [retry, setRetry] = useState(0);
  const [graphicsError, setGraphicsError] = useState(false);
  const controller = useRef(null);
  const currentView = useRef(view);
  currentView.current = view;

  useEffect(() => {
    const request = new AbortController();
    let active = true;
    setAssetStatus('loading');
    fetch(`${BASE}/models/illustrated/piper-v6.json`, { signal: request.signal })
      .then(response => {
        if (!response.ok) throw new Error('Painted character unavailable');
        return response.json();
      })
      .then(data => {
        const next = validateCutoutAsset({ ...data, url: `${BASE}/${data.url}` });
        if (active) { setAsset(next); setAssetStatus('ready'); }
      })
      .catch(() => { if (active) setAssetStatus('error'); });
    return () => { active = false; request.abort(); };
  }, [retry]);

  const definition = UNIT_DATABASE[unitId];
  const activeAsset = unitId === 'piper' ? asset : getIllustratedRosterAsset(unitId);
  const portrait = hasPortrait(definition.portraitBase) ? getPortraitUrl(definition.portraitBase, 1, unitId) : IMAGES[unitId]?.[1];
  const chooseCharacter = next => { setUnitId(next); setStyle('painted'); setGraphicsError(false); };
  const units = useMemo(() => [{
    uid: REVIEW_UID, id: unitId, name: definition.name, side: 'blue', row: 5, col: 3,
    hp: pose === 'death' ? 0 : 100, maxHp: 100, ap: 0, apMax: 100, alive: pose !== 'death', stars: 1, showHud: false,
    action: pose, previewPose: pose, castRemaining: pose === 'casting' ? 1 : 0, attackSpeed: 1,
  }], [pose, unitId, definition.name]);
  const modelFactory = useMemo(() => (scene, unit) => {
    const options = { uid: unit.uid, unitId: unit.id, side: unit.side, stars: unit.stars };
    return style === 'painted'
      ? createIllustratedCutout(scene, { ...options, asset: activeAsset, cameraFacing: true })
      : createIllustratedPiper(scene, options);
  }, [style, activeAsset]);
  const onReady = useCallback(next => {
    controller.current = next;
    if (next) frameCharacter(next, currentView.current);
  }, []);
  const chooseStyle = next => { if (next !== style) { setGraphicsError(false); setStyle(next); } };
  const chooseView = next => { setView(next); currentView.current = next; frameCharacter(controller.current, next); };
  const choosePose = next => { setPose(next); if (next === 'death') setPoseReplay(value => value + 1); };
  const readyToRender = style === 'sculpted' || (unitId === 'piper' ? assetStatus === 'ready' : !!activeAsset);

  return <main className="command-page character-art-review">
    <CommandHeader mode="art-review" onNavigate={onNavigate} actions={<a className="command-btn quiet" href="#lab" onClick={event => { if (onNavigate) { event.preventDefault(); onNavigate('lab'); } }}>Back to Battle Lab</a>} />
    <section className="command-intro art-review-intro">
      <div><div className="command-kicker">VAULT 38 · CHARACTER GALLERY</div><h1>Meet the <span>Wasteland crew.</span></h1><p>Inspect every painted character inside the 3D Vault. <a href="#perk-review" onClick={event => { if (onNavigate) { event.preventDefault(); onNavigate('perk-review'); } }}>Browse perk cards</a> · <a href="#trait-review" onClick={event => { if (onNavigate) { event.preventDefault(); onNavigate('trait-review'); } }}>Browse trait badges</a> · <a href="#item-review" onClick={event => { if (onNavigate) { event.preventDefault(); onNavigate('item-review'); } }}>Browse equipment</a></p></div>
      <span className="art-review-pilot">39 illustrated characters</span>
    </section>
    <div className="art-review-layout">
      <aside className="command-panel art-review-reference" aria-label="Character art references">
        <header><h2>{definition.name}</h2><p>Choose a character, then try a pose or orbit the Vault.</p></header>
        <label className="art-review-roster-label" htmlFor="art-review-character">Character</label>
        <select id="art-review-character" className="art-review-roster-select" value={unitId} onChange={event => chooseCharacter(event.target.value)}>{Object.entries(UNIT_DATABASE).map(([id, def]) => <option key={id} value={id}>{def.name}</option>)}</select>
        <div className="art-review-reference-images">
          <figure className="art-review-original"><div><img src={portrait} alt={`${definition.name} roster portrait`} /></div><figcaption>Roster portrait</figcaption></figure>
          <figure className="art-review-fullbody"><div>{activeAsset && <svg viewBox={activeAsset.bounds.join(' ')} role="img" aria-label={`${definition.name} full-body painted illustration`}><image href={activeAsset.url} width={activeAsset.width} height={activeAsset.height} /></svg>}</div><figcaption>Full-body illustration</figcaption></figure>
        </div>
        <p className="command-note">Painted 2.5D is used throughout Campaign, Battle Lab and Practice.</p>
      </aside>
      <section className="command-panel art-review-stage" aria-label="Interactive character gallery">
        <div className="art-review-style-picker" role="group" aria-label="Character rendering style">
          <button type="button" aria-pressed={style === 'painted'} className={style === 'painted' ? 'is-active' : ''} onClick={() => chooseStyle('painted')}>Painted 2.5D</button>
          {unitId === 'piper' && <button type="button" aria-pressed={style === 'sculpted'} className={style === 'sculpted' ? 'is-active' : ''} onClick={() => chooseStyle('sculpted')}>Sculpted 3D</button>}
        </div>
        <p className="art-review-tradeoff" aria-live="polite">{style === 'painted'
          ? 'Painted layers preserve the drawn face and clothing, staying turned toward the camera as you orbit. The character is illustrated 2.5D inside the 3D Vault.'
          : 'A fully sculpted body supports every camera angle. This pilot tests how closely its face and silhouette match the illustration.'}</p>
        <div className="art-review-canvas">
          {readyToRender ? <Arena3D key={`${style}:${unitId}:${poseReplay}`} units={units} time={0} events={[]} selection={null} readOnly={false} live={false} modelFactory={modelFactory} onReady={onReady} onUnavailable={() => setGraphicsError(true)} />
            : assetStatus === 'error' ? <div className="art-review-loading" role="alert"><h3>Painted Piper could not load.</h3><p>Try again, or compare the sculpted pilot.</p><button className="command-btn" onClick={() => setRetry(value => value + 1)}>Try again</button></div>
              : <div className="art-review-loading" role="status">Preparing painted Piper…</div>}
        </div>
        <div className="art-review-controls">
          <div role="group" aria-label="Character pose"><span>Pose</span>{POSES.map(option => <button type="button" key={option.action} aria-pressed={pose === option.action} onClick={() => choosePose(option.action)}>{option.label}</button>)}</div>
          <div role="group" aria-label="Character camera view"><span>View</span>{VIEWS.map(option => <button type="button" key={option.id} aria-pressed={view === option.id} disabled={!readyToRender || graphicsError} onClick={() => chooseView(option.id)}>{option.label}</button>)}<button type="button" disabled={!readyToRender || graphicsError} onClick={() => chooseView('front')}>Reset camera</button></div>
        </div>
        <p className="command-note art-review-orbit-note">Right-drag to orbit. Scroll to zoom. Use the pose buttons to inspect character motion.</p>
      </section>
    </div>
    <section className="command-panel art-review-checklist" aria-label="Visual acceptance criteria"><h2>What should match</h2><div>{ACCEPTANCE.map(([title, description]) => <p key={title}><strong>{title}</strong><span>{description}</span></p>)}</div></section>
  </main>;
}
