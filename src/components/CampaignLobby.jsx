import React from 'react';
import { DIFFICULTY_MODES, getDifficultyMode } from '../data/difficulty.js';
import { saveStoredDifficulty } from './DifficultySelector.jsx';
import { IMAGES } from '../data/images.js';
import { LAUNCH_ART, LaunchActions, LaunchButton, LaunchIcon, VaultStamp } from './LaunchControls.jsx';
import { TACTICIANS, getTactician, TacticianArt } from './Tactician.jsx';

function Lift() {
  return <svg className="lobby-lift" viewBox="0 0 400 172" aria-hidden="true">
    <defs>
      <linearGradient id="lift-side">
        <stop stopColor="#142f3d"/><stop offset=".28" stopColor="#3a6780"/><stop offset=".285" stopColor="#173747"/>
        <stop offset=".72" stopColor="#23475b"/><stop offset=".73" stopColor="#102735"/><stop offset="1" stopColor="#305269"/>
      </linearGradient>
      <radialGradient id="lift-light"><stop stopColor="#ffec9b"/><stop offset=".62" stopColor="#efae45"/><stop offset="1" stopColor="#965928"/></radialGradient>
    </defs>
    <g stroke="#101f27" strokeWidth="5" strokeLinejoin="round">
      <path d="M10 72L392 72V99L286 164H114L10 99Z" fill="url(#lift-side)" />
      <path d="M10 72L114 10H286L392 72L286 137H114Z" fill="#315b71" />
      <path d="M27 72L119 18H281L375 72L281 127H119Z" fill="url(#lift-light)" />
      <path d="M55 72L131 30H269L345 72L269 116H131Z" fill="none" stroke="#ffecad" strokeWidth="3"/>
      <path d="M13 84L114 147H285L389 83" fill="none" stroke="#c48c40" strokeWidth="4"/>
      <path d="M52 98l30 18M318 116l30-18" stroke="#264656" strokeWidth="17"/>
      <path d="M52 98l30 18M318 116l30-18" stroke="#ffe6a2" strokeWidth="5"/>
    </g>
    <ellipse cx="200" cy="72" rx="88" ry="29" fill="none" stroke="#a5672c" strokeWidth="4" strokeDasharray="64 10"/>
    <ellipse className="lobby-shadow" cx="200" cy="72" rx="70" ry="17" fill="#41291e" opacity=".48"/>
  </svg>;
}

function Difficulty({ id, onChange }) {
  const mode = getDifficultyMode(id);
  return <div className="lobby-difficulty">
    <div className="lobby-map">
      <VaultStamp />
      <span className="launch-eyebrow">Solo campaign</span>
      <h1>The Commonwealth</h1>
    </div>
    <div className="lobby-options">
      <h2>Difficulty</h2>
      <div role="group" aria-label="Campaign difficulty" className="lobby-levels">
        {DIFFICULTY_MODES.map(option => <button type="button" key={option.id} aria-pressed={option.id === mode.id}
          onClick={() => { saveStoredDifficulty(option.id); onChange(option.id); }}>{option.name}</button>)}
      </div>
      <dl aria-live="polite" className="lobby-modifiers">
        <div><dt><LaunchIcon name="health"/> Enemy health</dt><dd>{Math.round(mode.enemyHpMult * 100)}%</dd></div>
        <div><dt><LaunchIcon name="power"/> Enemy attack</dt><dd>{Math.round(mode.enemyAtkMult * 100)}%</dd></div>
        <div><dt><img src={IMAGES.caps} alt=""/> Cap income</dt><dd>{Math.round(mode.goldMult * 100)}%</dd></div>
      </dl>
    </div>
  </div>;
}

export default function CampaignLobby({ tactician, onTactician, difficulty, onDifficulty, caps, hasSave, onStart, onHome, onPractice, onPanel, reduced }) {
  const selected = getTactician(tactician);
  return <main className="launch-room launch-lobby" style={LAUNCH_ART} data-reduced={!!reduced}>
    <div className="launch-background" aria-hidden="true" />
    <div className="launch-safe">
      <header className="launch-header">
        <div className="launch-buttons">
          {onHome ? <button className="launch-back" onClick={onHome} aria-label="Back to home"><LaunchIcon name="back" /><span>Home</span></button>
            : <strong className="launch-eyebrow">Wasteland Tactics</strong>}
          {onPractice && <button className="launch-back" onClick={onPractice} title="Practice without spending your caps"><LaunchIcon name="practice" />Practice</button>}
        </div>
        <LaunchActions caps={caps} onTab={onPanel}>
          <button onClick={() => onPanel('cosmetics')} aria-label="Loadouts" title="Loadouts"><LaunchIcon name="cosmetics" /><span>Loadouts</span></button>
        </LaunchActions>
      </header>
      <section className="lobby-selection" aria-label="Campaign lobby">
        <div className="lobby-portraits" role="group" aria-label="Choose a Tactician">
          {TACTICIANS.map(({ id, name }) => <button type="button" key={id} aria-label={name} title={name}
            aria-pressed={id === selected.id} onClick={() => onTactician(id)}>
            <TacticianArt id={id} portrait className="launch-portrait" />
            {tactician === id && <LaunchIcon name="check"/>}
          </button>)}
        </div>
        <div className="lobby-stage">
          <div className="lobby-spot" />
          <div className="lobby-podium" key={selected.id}>
            <Lift />
            <div className="lobby-figure"><TacticianArt id={selected.id} className="lobby-tactician"/></div>
          </div>
          <div className="lobby-nameplate" aria-live="polite"><small>Tactician</small>{selected.name}</div>
          <span className="lobby-note">Your avatar stays out of combat</span>
        </div>
        <Difficulty id={difficulty} onChange={onDifficulty}/>
      </section>
      <footer className="launch-footer">
        <button type="button" className="launch-back" onClick={() => onPanel('profile')}><LaunchIcon name="art-review"/> Profile &amp; replays</button>
        <div className="launch-buttons">
          {hasSave && <button type="button" className="launch-continue" onClick={() => onStart(true)}>CONTINUE</button>}
          <LaunchButton onClick={() => onStart(false)}>START</LaunchButton>
        </div>
      </footer>
    </div>
  </main>;
}
