import React, { lazy, Suspense, useEffect, useState } from 'react';
import './CommandCenter.css';

const BattleLab = lazy(() => import('./BattleLab.jsx'));
const Campaign = lazy(() => import('./Game.jsx'));
const PracticeRoom = lazy(() => import('./PracticeRoom.jsx'));
const UnitBenchmark = lazy(() => import('./UnitBenchmark.jsx'));
const CharacterArtReview = lazy(() => import('./CharacterArtReview.jsx'));
const PerkGallery = lazy(() => import('./PerkGallery.jsx'));
const TraitGallery = lazy(() => import('./TraitGallery.jsx'));
const ItemGallery = lazy(() => import('./ItemGallery.jsx'));

export const modeFromHash = hash => {
  if (hash === '#item-review') return 'item-review';
  if (hash === '#trait-review') return 'trait-review';
  if (hash === '#perk-review') return 'perk-review';
  if (hash === '#art-review') return 'art-review';
  if (/^#practice(?:=|$)/.test(hash)) return 'practice';
  if (/^#benchmark(?:=|$)/.test(hash)) return 'benchmark';
  return hash === '#campaign' ? 'campaign' : 'lab';
};

export default function App() {
  const [mode, setMode] = useState(() => modeFromHash(window.location.hash));
  const [labTransfer, setLabTransfer] = useState(null);
  const [benchmarkUnit, setBenchmarkUnit] = useState(null);
  useEffect(() => {
    const navigate = () => setMode(modeFromHash(window.location.hash));
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  const navigate = next => {
    if (!['lab', 'practice', 'benchmark', 'campaign', 'art-review', 'perk-review', 'trait-review', 'item-review'].includes(next)) return;
    window.location.hash = next;
    setMode(next);
  };
  const sendToLab = squad => {
    setLabTransfer({ id: Date.now(), squad });
    navigate('lab');
  };
  const openBenchmark = unit => { setBenchmarkUnit(unit || null); navigate('benchmark'); };
  return <Suspense fallback={<div role="status" style={{ minHeight: '100vh', background: '#0a1118', color: '#d4ad67', padding: 40, fontFamily: 'monospace', fontSize: 18 }}>Opening command terminal…</div>}>
    {mode === 'item-review' && <ItemGallery onNavigate={navigate} />}
    {mode === 'trait-review' && <TraitGallery onNavigate={navigate} />}
    {mode === 'perk-review' && <PerkGallery onNavigate={navigate} />}
    {mode === 'art-review' && <CharacterArtReview onNavigate={navigate} />}
    {mode === 'lab' && <BattleLab onCampaign={() => navigate('campaign')} onNavigate={navigate} incomingSquad={labTransfer} onTransferConsumed={() => setLabTransfer(null)} onBenchmark={openBenchmark} />}
    {mode === 'practice' && <PracticeRoom onNavigate={navigate} onSendToLab={sendToLab} />}
    {mode === 'benchmark' && <UnitBenchmark onNavigate={navigate} initialUnit={benchmarkUnit} onInitialUnitConsumed={() => setBenchmarkUnit(null)} onSendToLab={sendToLab} />}
    {mode === 'campaign' && <Campaign onOpenLab={() => navigate('lab')} onOpenPractice={() => navigate('practice')} onOpenBenchmark={() => openBenchmark()} onAnalyzeSquad={sendToLab} />}
  </Suspense>;
}
