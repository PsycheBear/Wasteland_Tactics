import React, { lazy, Suspense } from 'react';
import { useCombatTick } from '../game/uiStores.js';
import { campaignSceneUnits } from '../threeD/adapters.js';

const Arena3D = lazy(() => import('./Arena3D.jsx'));

// Keep the 100 ms combat subscription inside the arena, away from the full shop UI.
export default function CampaignArena({ board, bench = [], combatUnits, combatEnemies, previewEnemies, phase, animations, eventsRef, paused = false, presentationSpeed = 1, particleFx = true, abilityVfx = true, reducedAnimations = false, ...props }) {
  const tick = useCombatTick();
  const time = phase === 'combat' ? tick * 0.1 : 0;
  const events = phase === 'combat' ? eventsRef.current : [];
  const units = campaignSceneUnits({ board, bench, combatUnits, combatEnemies, previewEnemies, phase, animations, time, events });
  return <Suspense fallback={<div className="arena-loading">Loading 3D battlefield…</div>}><Arena3D {...props} boardMode={props.boardMode ?? 'campaign'} benchCount={bench.length} units={units} time={time} events={events} paused={paused} live={phase === 'combat'} readOnly={phase !== 'prep'} presentationSpeed={presentationSpeed} particleFx={particleFx} abilityVfx={abilityVfx} reducedAnimations={reducedAnimations} allowedRows={phase === 'prep' ? { blue: [0, 3], red: [] } : null} /></Suspense>;
}
