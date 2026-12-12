import React, { useEffect, useRef, useState } from 'react';
import { Engine } from '@babylonjs/core/Engines/engine.js';
import { createArenaScene } from '../threeD/createArenaScene.js';
import { isSelectedActor } from '../threeD/hex3D.js';
import ArenaTactician from './ArenaTactician.jsx';
import './Arena3D.css';

export const CAMPAIGN_BORDERLESS_KEY = 'wt_campaign_borderless';
const storedBorderless = () => {
  try { return localStorage.getItem(CAMPAIGN_BORDERLESS_KEY) !== '0'; }
  catch { return true; }
};

/** Thin React boundary: Babylon owns the canvas, rules own every unit and outcome. */
export default function Arena3D({ units = [], time = 0, events = [], selection = null, pendingPlacement = null, onCellClick, onUnitClick, onUnitMove, onDropCell, onReady, onBenchLayout, onInspectUnit, playerAvatar, benchOverlay, benchCount = 9, benchHoverIndex = null, draggedBenchIndex = null, readOnly = false, activeSide = 'blue', boardMode = 'full', paused = false, live = false, playing = false, playbackSpeed = 1, presentationSpeed = 1, particleFx = true, abilityVfx = true, reducedAnimations = false, allowedRows = null, onUnavailable, modelFactory }) {
  const canvas = useRef(null);
  const readouts = useRef(null);
  const tacticianAnchor = useRef(null);
  const contextStart = useRef(null);
  const controller = useRef(null);
  const latest = useRef(null);
  const [borderlessPreference, setBorderlessPreference] = useState(storedBorderless);
  const borderless = boardMode === 'campaign' && borderlessPreference;
  latest.current = { units, time, events, selection, pendingPlacement, readOnly, activeSide, boardMode, borderless, paused, live, playing, playbackSpeed, presentationSpeed, particleFx, abilityVfx, reducedAnimations, allowedRows, benchCount, benchHoverIndex, draggedBenchIndex, onBenchLayout, onCellClick, onUnitClick, onUnitMove, onDropCell, onReady, onUnavailable, modelFactory };
  const [unavailable, setUnavailable] = useState('');
  const [preparing, setPreparing] = useState(true);
  const [inspecting, setInspecting] = useState(false);
  const selectedUnit = units.find(unit => isSelectedActor(unit, selection));
  useEffect(() => { setInspecting(false); }, [selection?.side, selection?.id]);
  useEffect(() => {
    let engine;
    let arena;
    let observer;
    let stopped = false;
    const fail = message => {
      if (stopped) return;
      setPreparing(false);
      setUnavailable(message); latest.current.onUnavailable?.(message);
    };
    if (typeof window.WebGLRenderingContext === 'undefined' && typeof window.WebGL2RenderingContext === 'undefined') {
      fail('This device cannot open the 3D arena. The tactical board is still available.');
      return undefined;
    }
    const resize = () => { engine?.resize(); arena?.resize(); };
    const contextLost = event => { event.preventDefault(); fail('The 3D graphics context was lost. Switch to the tactical board to continue.'); };
    try {
      engine = new Engine(canvas.current, true, { stencil: true, preserveDrawingBuffer: false, powerPreference: 'high-performance' }, true);
      engine.setHardwareScalingLevel(1 / Math.min(window.devicePixelRatio || 1, 1.5));
      arena = createArenaScene(engine, canvas.current, {
        readoutCanvas: readouts.current,
        tacticianAnchor: tacticianAnchor.current,
        onCellClick: (...args) => latest.current.onCellClick?.(...args),
        onUnitClick: unit => latest.current.onUnitClick?.(unit),
        onUnitMove: (...args) => latest.current.onUnitMove?.(...args),
        onBenchLayout: slots => latest.current.onBenchLayout?.(slots),
        modelFactory: latest.current.modelFactory,
      });
      controller.current = arena;
      arena.update(latest.current); resize();
      arena.scene.executeWhenReady(() => { if (!stopped) setPreparing(false); });
      latest.current.onReady?.(arena);
      engine.runRenderLoop(() => arena.render(engine.getDeltaTime() / 1000));
      if (typeof ResizeObserver !== 'undefined') { observer = new ResizeObserver(resize); observer.observe(canvas.current); }
      window.addEventListener('resize', resize);
      canvas.current.addEventListener('webglcontextlost', contextLost);
    } catch {
      arena?.dispose(); engine?.dispose(); controller.current = null;
      fail('The 3D arena is unavailable in this browser. Use the tactical board to continue.');
    }
    const element = canvas.current;
    return () => {
      stopped = true;
      observer?.disconnect(); window.removeEventListener('resize', resize);
      element?.removeEventListener('webglcontextlost', contextLost);
      engine?.stopRenderLoop(); arena?.dispose(); engine?.dispose();
      controller.current = null; latest.current.onReady?.(null);
    };
  }, []);
  useEffect(() => {
    controller.current?.update({ units, time, events, selection, pendingPlacement, readOnly, activeSide, boardMode, borderless, paused, live, playing, playbackSpeed, presentationSpeed, particleFx, abilityVfx, reducedAnimations, allowedRows, benchCount, benchHoverIndex, draggedBenchIndex });
  }, [units, time, events, selection, pendingPlacement, readOnly, activeSide, boardMode, borderless, paused, live, playing, playbackSpeed, presentationSpeed, particleFx, abilityVfx, reducedAnimations, allowedRows, benchCount, benchHoverIndex, draggedBenchIndex]);
  const toggleBorderless = () => {
    const next = !borderlessPreference;
    setBorderlessPreference(next); setInspecting(false);
    try { localStorage.setItem(CAMPAIGN_BORDERLESS_KEY, next ? '1' : '0'); } catch { /* The view still works when storage is unavailable. */ }
  };
  const cameraHint = borderless ? 'Frontal view · Scroll to zoom' : 'Right-drag to orbit · Scroll to zoom';
  return <section className={`arena-3d ${borderless ? 'is-borderless' : ''} ${unavailable ? 'is-unavailable' : ''} ${pendingPlacement && !readOnly ? 'is-placing-unit' : ''}`} aria-label="3D Wasteland battlefield" aria-busy={preparing}>
    <canvas ref={canvas} className="arena-3d-canvas" aria-label={`Animated 3D Wasteland battlefield. ${borderless ? 'Aligned borderless view, scroll to zoom.' : 'Right-drag to rotate, scroll to zoom.'} Use the tactical board controls for keyboard deployment.`} tabIndex={0}
      // Focus before Babylon's native pointer handler, without moving the
      // page and changing the canvas coordinates between down and tap picks.
      onPointerDownCapture={event => {
        event.currentTarget.focus({ preventScroll: true });
        contextStart.current = event.button === 2 ? { x: event.clientX, y: event.clientY } : null;
      }}
      onContextMenu={event => {
        event.preventDefault();
        const start = contextStart.current;
        contextStart.current = null;
        if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 6) return;
        const scene = controller.current;
        if (!scene || boardMode !== 'campaign') return;
        const unit = scene.pickUnitAt?.(event.clientX, event.clientY);
        if (unit) onInspectUnit?.(event, unit);
        else scene.moveTacticianAt?.(event.clientX, event.clientY);
      }}
      onDragOver={event => { if (!readOnly) { event.preventDefault(); controller.current?.setHoverCell(controller.current.pickCellAt(event.clientX, event.clientY)); } }}
      onDragLeave={() => controller.current?.setHoverCell(null)}
      onDrop={event => {
        event.preventDefault();
        const target = controller.current?.pickCellAt(event.clientX, event.clientY);
        controller.current?.setHoverCell(null);
        if (!readOnly && target) onDropCell?.({ side: target.side, row: target.row, col: target.col }, event.dataTransfer);
      }} />
    <canvas ref={readouts} aria-hidden="true" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', pointerEvents: 'none' }} />
    {playerAvatar && boardMode === 'campaign' && !unavailable &&
      <ArenaTactician anchor={tacticianAnchor} player={playerAvatar} paused={paused} reduced={reducedAnimations} onDock={() => controller.current?.dockTactician?.()} />}
    {benchOverlay}
    {unavailable ? <div className="arena-3d-unavailable" role="status"><b>3D view unavailable</b><p>{unavailable}</p></div> : <>
      {preparing && <div className="arena-3d-preparing" role="status">Preparing battlefield and textures…</div>}
      <div className="arena-3d-badge"><span aria-hidden="true" />VAULT 38 · TRAINING FLOOR</div>
      <div className="arena-3d-camera" aria-label="3D camera controls"><button type="button" aria-label="Zoom in 3D arena" onClick={() => controller.current?.zoom(0.85)}>+</button><button type="button" aria-label="Zoom out 3D arena" onClick={() => controller.current?.zoom(1.15)}>−</button><button type="button" aria-label="Reset 3D camera" onClick={() => { controller.current?.resetCamera(); setInspecting(false); }}>Reset view</button></div>
      {boardMode === 'campaign' && <button type="button" className="arena-3d-borderless-toggle" aria-label="Borderless arena view" aria-pressed={borderless} title={borderless ? 'Show the Vault frame and enable free orbit' : 'Remove the arena frame and align the camera'} onClick={toggleBorderless}>Borderless view</button>}
      {selectedUnit && <button type="button" className="arena-3d-inspect" aria-label="Inspect selected unit" aria-pressed={inspecting} onClick={() => { if (controller.current?.focusUnit(selection)) setInspecting(true); }}>Inspect unit</button>}
      {pendingPlacement && !readOnly && <div className="arena-3d-placement" role="status"><strong>{pendingPlacement.name || 'Unit'} selected</strong><span>Click a highlighted hex to deploy, or use Deploy to board.</span></div>}
      <p className="arena-3d-hint">{readOnly ? cameraHint : pendingPlacement ? 'Choose a highlighted deployment hex' : `Select a unit, then click a deployment hex · ${cameraHint}`}</p>
    </>}
  </section>;
}
