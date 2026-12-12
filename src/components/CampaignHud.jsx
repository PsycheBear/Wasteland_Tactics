import React, { useState } from 'react';
import { ROUNDS_PER_STAGE, isCarouselRound } from '../data/constants.js';
import { BOSS_DATABASE } from '../data/bosses.js';
import { getPveWave, isPveRound } from '../data/pveWaves.js';
import { TACTICIANS, TacticianArt } from './Tactician.jsx';
import { useGameLog } from '../game/uiStores.js';
import LogPanel from './panels/LogPanel.jsx';
import CampaignClock from './panels/CampaignClock.jsx';

const glyphs = {
  encounter: 'M4 10a8 8 0 1 1 16 0v5l-4 1v5H8v-5l-4-1z M8 10h2v2H8zm6 0h2v2h-2zM12 18v3',
  skirmish: 'M3 3l4 1 13 15-1 1-15-13zM21 3l-4 1-5 5m-3 4-5 6 1 1 6-5m5 1 3-3M5 13l4 4',
  boss: 'M4 18 2 6l6 5 4-8 4 8 6-5-2 12zM5 21h14',
  carousel: 'M3 12a9 9 0 1 1 3 7M3 6v6h6m3-4 2 4-2 4-2-4z',
  settings: 'M9 3h6l.5 3 2 1 3-.5 2 5-2 1.5v2l1 2-4 4-3-1-2 1-2 1-5-3v-3L2 14V9l3-1 1-2zM16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0',
  pause: 'M7 4h3v16H7zm7 0h3v16h-3z',
  play: 'M6 3v18l14-9z',
  arena: 'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',
  lab: 'M8 3h8m-6 1v6L3 20h18l-7-10V4M8 14h8',
};
export function HudIcon({ name }) {
  return <svg viewBox="0 0 24 24" width="19" height="19" fill={['pause','play'].includes(name) ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" aria-hidden="true"><path d={glyphs[name]} /></svg>;
}

const stageLabel = round => Math.ceil(round / ROUNDS_PER_STAGE) + '-' + ((round - 1) % ROUNDS_PER_STAGE + 1);
function encounter(round) {
  if (BOSS_DATABASE[round]) return ['boss', BOSS_DATABASE[round].name];
  if (isCarouselRound(round)) return ['carousel', 'Lucky 38 Carousel'];
  if (isPveRound(round)) return ['encounter', getPveWave(round)?.name || 'Encounter'];
  return ['skirmish', 'Skirmish'];
}

export function CampaignHud({ round, phase, timer, paused, difficulty, onPause, onSettings, onAnalyze, hasSquad, onView, view3D, opponent }) {
  const [kind, event] = encounter(round);
  const start = round - (round - 1) % ROUNDS_PER_STAGE;
  const phaseName = { prep: 'PREP', combat: 'COMBAT', gameover: 'DEFEAT', carousel: 'LUCKY 38' }[phase] || phase.toUpperCase();
  const togglePause = paused ? 'Resume game' : 'Pause game';
  const switchView = view3D ? 'Switch to tactical view' : 'Switch to Vault view';
  return <header className="vault-match-header">
    <nav aria-label="Match controls">
      <button type="button" onClick={onSettings} aria-label="Open settings" title="Open settings"><HudIcon name="settings" /></button>
      <button type="button" onClick={onPause} aria-label={togglePause} title={togglePause} aria-pressed={paused}><HudIcon name={paused ? 'play' : 'pause'} /></button>
      <button type="button" onClick={onView} title={switchView} aria-label={switchView}><HudIcon name="arena" /></button>
      {onAnalyze && phase === 'prep' && <button type="button" onClick={onAnalyze} aria-label="Analyze squad" title="Analyze squad in the Battle Lab" disabled={!hasSquad}><HudIcon name="lab" /></button>}
    </nav>
    <div className="vault-match-timeline" aria-label="Battle status">
      <strong title={event}><HudIcon name={kind} />{stageLabel(round)}</strong>
      <ol aria-label="Round progression">
        {Array.from({ length: ROUNDS_PER_STAGE * 2 }, (_, index) => {
          const value = start + index;
          const [type, label] = encounter(value);
          const title = stageLabel(value) + ' · ' + label;
          return <li key={value} aria-label={title} title={title} aria-current={value === round ? 'step' : undefined} className={value < round ? 'cleared' : ''}><HudIcon name={type} /></li>;
        })}
      </ol>
      <span className="wt-phase-badge">{paused ? 'PAUSED' : phaseName}</span>
      <CampaignClock phase={phase} timer={timer} paused={paused} />
    </div>
    <div className="vault-match-opponent">{difficulty !== 'normal' && <b>{difficulty} · </b>}{opponent && phase === 'combat' ? opponent : event}</div>
  </header>;
}

export function CampaignStandings({ ghosts, hp, level, round, phase, opponent, scoutIndex, onScout, tactician }) {
  const [logOpen, setLogOpen] = useState(false);
  const living = ghosts.filter(g => g.alive);
  const canScout = phase === 'prep' && round > 3 && !isPveRound(round) && !BOSS_DATABASE[round];
  const standings = [{ name: 'You', hp, level, alive: hp > 0, me: true }, ...ghosts].sort((a,b) => Number(b.alive) - Number(a.alive) || b.hp - a.hp);
  return <section className="vault-standings" aria-label="Players">
    {logOpen ? <div className="vault-log"><LogPanel round={round} /></div> : standings.map(player => {
      const index = living.indexOf(player);
      const scouting = canScout && index >= 0 && index === scoutIndex % living.length;
      const clickable = canScout && index >= 0;
      const id = player.me ? tactician : TACTICIANS[ghosts.indexOf(player) % TACTICIANS.length].id;
      const label = player.name + ' · Lv. ' + player.level + ' · ' + Math.max(player.hp, 0) + ' HP';
      return <button key={player.name} className="vault-player" type="button" aria-label={label}
        data-you={!!player.me} data-out={!player.alive} data-rival={scouting || opponent === player.name}
        title={clickable ? 'Scout ' + label : label} disabled={!clickable} onClick={() => onScout(index)}>
        <span>{player.name.replace('Brotherhood Knight', 'BoS Knight').replace('Minuteman General', 'Minuteman').replace('Wasteland Drifter', 'Drifter').replace('Institute Synth','Synth').replace('Railroad Agent','Railroad')}<i><b style={{width: Math.max(0, player.hp) + '%'}} /></i></span>
        <strong>{Math.max(0, player.hp)}</strong>
        <TacticianArt id={id} portrait />
      </button>;
    })}
    <button className="vault-log-toggle" type="button" aria-expanded={logOpen} onClick={() => setLogOpen(value => !value)}>{logOpen ? 'Show players' : 'Combat log'}</button>
  </section>;
}

// Important planning feedback remains visible even with the combat log closed.
export function PlanningNotice() {
  const log = useGameLog();
  const message = log[0];
  if (!message || !/^\[(WARN|UP|TECH|ITEM)\]/.test(message)) return null;
  return <div key={message} className="vault-planning-notice" role="status">{message.replace(/^\[\w+\]\s*/, '')}</div>;
}
