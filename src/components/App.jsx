import React, { lazy, Suspense, useEffect, useState } from 'react';
import './CommandCenter.css';
import MainMenu from './MainMenu.jsx';

const BattleLab = lazy(() => import('./BattleLab.jsx'));
const Campaign = lazy(() => import('./Game.jsx'));
const PracticeRoom = lazy(() => import('./PracticeRoom.jsx'));
const UnitBenchmark = lazy(() => import('./UnitBenchmark.jsx'));
const CharacterArtReview = lazy(() => import('./CharacterArtReview.jsx'));
const PerkGallery = lazy(() => import('./PerkGallery.jsx'));
const TraitGallery = lazy(() => import('./TraitGallery.jsx'));
const ItemGallery = lazy(() => import('./ItemGallery.jsx'));

const MODES = ['menu', 'lab', 'practice', 'benchmark', 'campaign', 'art-review', 'perk-review', 'trait-review', 'item-review'];

export const modeFromHash = hash => {
  if (!hash || hash === '#' || hash === '#home' || hash === '#menu') return 'menu';
  if (hash === '#item-review') return 'item-review';
  if (hash === '#trait-review') return 'trait-review';
  if (hash === '#perk-review') return 'perk-review';
  if (hash === '#art-review') return 'art-review';
  if (/^#practice(?:=|$)/.test(hash)) return 'practice';
  if (/^#benchmark(?:=|$)/.test(hash)) return 'benchmark';
  if (hash === '#campaign') return 'campaign';
  return 'lab';
};

const hashForMode = mode => (mode === 'menu' ? 'home' : mode);

export default function App() {
  const [mode, setMode] = useState(() => modeFromHash(window.location.hash));
  const [labTransfer, setLabTransfer] = useState(null);
  const [benchmarkUnit, setBenchmarkUnit] = useState(null);
  useEffect(() => {
    const onHashChange = () => setMode(modeFromHash(window.location.hash));
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const navigate = next => {
    if (!MODES.includes(next)) return;
    window.location.hash = hashForMode(next);
    setMode(next);
  };
  const sendToLab = squad => {
    setLabTransfer({ id: Date.now(), squad });
    navigate('lab');
  };
  const openBenchmark = unit => { setBenchmarkUnit(unit || null); navigate('benchmark'); };
  return <Suspense fallback={<div role="status" style={{ minHeight: '100vh', background: '#0a1118', color: '#d4ad67', padding: 40, fontFamily: 'monospace', fontSize: 18 }}>Opening command terminal…</div>}>
    {mode === 'menu' && <MainMenu onNavigate={navigate} />}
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
