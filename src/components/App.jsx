import React, { lazy, Suspense, useEffect, useState } from 'react';
import './CommandCenter.css';
import MainMenu from './MainMenu.jsx';
import Collection from './Collection.jsx';
import { VaultStamp } from './LaunchControls.jsx';

const BattleLab = lazy(() => import('./BattleLab.jsx'));
const Campaign = lazy(() => import('./Game.jsx'));
const PracticeRoom = lazy(() => import('./PracticeRoom.jsx'));
const UnitBenchmark = lazy(() => import('./UnitBenchmark.jsx'));
const CharacterArtReview = lazy(() => import('./CharacterArtReview.jsx'));
const PerkGallery = lazy(() => import('./PerkGallery.jsx'));
const TraitGallery = lazy(() => import('./TraitGallery.jsx'));
const ItemGallery = lazy(() => import('./ItemGallery.jsx'));
const Leaderboard = lazy(() => import('./Leaderboard.jsx'));

const MODES = ['menu', 'collection', 'leaderboard', 'lab', 'practice', 'benchmark', 'campaign', 'art-review', 'perk-review', 'trait-review', 'item-review'];

export const modeFromHash = hash => {
  if (!hash || hash === '#' || hash === '#home' || hash === '#menu') return 'menu';
  const route = hash.slice(1);
  if (MODES.includes(route)) return route;
  if (/^#practice(?:=|$)/.test(hash)) return 'practice';
  if (/^#benchmark(?:=|$)/.test(hash)) return 'benchmark';
  return 'lab';
};

const hashForMode = mode => (mode === 'menu' ? 'home' : mode);

export default function App() {
  const [mode, setMode] = useState(() => modeFromHash(window.location.hash));
  const [campaignTab, setCampaignTab] = useState('main');
  const [labTransfer, setLabTransfer] = useState(null);
  const [benchmarkUnit, setBenchmarkUnit] = useState(null);
  useEffect(() => {
    const onHashChange = () => {
      const next = modeFromHash(window.location.hash);
      if (next !== 'campaign') setCampaignTab('main');
      setMode(next);
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);
  const navigate = (next, tab = 'main') => {
    if (!MODES.includes(next)) return;
    if (next === 'campaign') setCampaignTab(tab);
    window.location.hash = hashForMode(next);
    setMode(next);
  };
  const sendToLab = squad => {
    setLabTransfer({ id: Date.now(), squad });
    navigate('lab');
  };
  const openBenchmark = unit => { setBenchmarkUnit(unit || null); navigate('benchmark'); };
  return <Suspense fallback={
    <div role="status" className="launch-room wt-shelter-fallback">
      <span aria-hidden="true"><VaultStamp /></span>
      Opening Vault 38…
    </div>
  }>
    {mode === 'menu' && <MainMenu onNavigate={navigate} />}
    {mode === 'collection' && <Collection onNavigate={navigate} />}
    {mode === 'leaderboard' && <Leaderboard onNavigate={navigate} />}
    {mode === 'item-review' && <ItemGallery onNavigate={navigate} />}
    {mode === 'trait-review' && <TraitGallery onNavigate={navigate} />}
    {mode === 'perk-review' && <PerkGallery onNavigate={navigate} />}
    {mode === 'art-review' && <CharacterArtReview onNavigate={navigate} />}
    {mode === 'lab' && <BattleLab onCampaign={() => navigate('campaign')} onNavigate={navigate} incomingSquad={labTransfer} onTransferConsumed={() => setLabTransfer(null)} onBenchmark={openBenchmark} />}
    {mode === 'practice' && <PracticeRoom onNavigate={navigate} onSendToLab={sendToLab} />}
    {mode === 'benchmark' && <UnitBenchmark onNavigate={navigate} initialUnit={benchmarkUnit} onInitialUnitConsumed={() => setBenchmarkUnit(null)} onSendToLab={sendToLab} />}
    {mode === 'campaign' && <Campaign onHome={() => navigate('menu')} initialMenuTab={campaignTab} onOpenLab={() => navigate('lab')} onOpenPractice={() => navigate('practice')} onAnalyzeSquad={sendToLab} />}
  </Suspense>;
}
