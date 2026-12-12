import React from 'react';
import { BASE } from '../../baseUrl.js';
import { sound } from '../../systems/audio.js';
import { TACTICIANS, getTactician, TacticianArt } from '../Tactician.jsx';
import './VaultPanel.css';
import './CampaignArmory.css';

const THEMES = [
  { id: 'tactical', name: 'Vault 38', desc: 'Blue enamel and yellow trim', colors: ['#ffce54', '#fff2cb', '#225677', '#102e40'] },
  { id: 'default', name: 'Pip-Boy', desc: 'Green terminal glass', colors: ['#83ff93', '#c3ffb4', '#206a44', '#09281e'] },
  { id: 'vault', name: 'Vault-Tec Blue', desc: 'Cobalt and cool steel', colors: ['#89deff', '#d7f7ff', '#2e65bd', '#142958'] },
  { id: 'nuka', name: 'Nuka-Cola Red', desc: 'Cherry red and cream', colors: ['#ffb691', '#fff2cf', '#c1362d', '#561e21'] },
];
const BOARDS = [
  { id: 'arena2', name: 'Dustbowl', image: 'arena-2.webp' },
  { id: 'arena1', name: 'Ruined Pit', image: 'arena-1.webp' },
  { id: 'arena3', name: 'The Cage', image: 'arena-3.webp' },
  { id: 'arena4', name: 'Fight Club', image: 'arena-4.webp' },
  { id: 'arena5', name: 'Rubble Ring', image: 'arena-5.webp' },
];
const DAMAGE = [
  { id: 'default', name: 'Classic', desc: 'Bold hits and criticals', color: '#ffcc00' },
  { id: 'minimal', name: 'Minimal', desc: 'Compact white numbers', color: '#ffffff' },
  { id: 'pip', name: 'Pip-Boy', desc: 'Green terminal numbers', color: '#75ff77' },
];
const EFFECTS = [
  { id: 'scanlines', name: 'CRT Scanlines', desc: 'Fine horizontal lines on the display' },
  { id: 'phosphor', name: 'Phosphor Glow', desc: 'A soft green glow in the center' },
  { id: 'crtMode', name: 'CRT Curve', desc: 'Curved glass with shaded edges' },
  { id: 'screenShake', name: 'Screen Shake', desc: 'Camera movement on heavy hits' },
  { id: 'particleFx', name: 'Combat Particles', desc: 'Impact sparks and healing wisps' },
  { id: 'abilityVfx', name: 'Ability Effects', desc: 'Light trails and shield flares' },
];
const CATEGORIES = {
  tacticians: { title: 'YOUR TACTICIAN', options: TACTICIANS },
  themes: { title: 'UI THEME', field: 'uiTheme', options: THEMES },
  boards: { title: 'ARENA BOARDS', field: 'boardSkin', options: BOARDS },
  effects: { title: 'VISUAL EFFECTS', options: EFFECTS },
  damage: { title: 'DAMAGE NUMBERS', field: 'dmgStyle', options: DAMAGE },
};
const equipped = (items, id) => items.find(item => item.id === id) || items[0];
const enabled = (settings, id) => settings[id] ?? (id !== 'crtMode');
const palette = ({ colors }) => ({
  '--sample-accent': colors[0], '--sample-cream': colors[1], '--sample-paint': colors[2], '--sample-ink': colors[3],
});

function Insignia({ id }) {
  return <svg viewBox="0 0 64 64" fill="none" stroke="currentColor" strokeWidth="4" strokeLinejoin="round" strokeLinecap="round">
    {id === 'tactical' && <>
      <circle cx="32" cy="32" r="24" strokeWidth="6" strokeDasharray="10 5" />
      <circle cx="32" cy="32" r="21" strokeWidth="3" />
      <path d="M37 17 22 34h10l-5 13 15-18H32z" strokeWidth="2" fill="currentColor" />
    </>}
    {id === 'default' && <>
      <rect x="7" y="11" width="50" height="37" rx="7" />
      <path d="m17 22 7 7-7 7m14 0h10M20 55h24" />
    </>}
    {id === 'vault' && <>
      {[0, 60, 120].map(angle => <ellipse key={angle} cx="32" cy="32" rx="28" ry="11" strokeWidth="3" transform={`rotate(${angle} 32 32)`}/>)}
      <circle cx="32" cy="32" r="5" fill="currentColor" stroke="none" />
    </>}
    {id === 'nuka' && <g transform="rotate(18 32 32)">
      <path d="M26 9v8c0 6-7 9-7 16v18q0 6 6 6h14q6 0 6-6V33c0-7-7-10-7-16V9M24 6h16M19 35h26M19 47h26" />
    </g>}
  </svg>;
}

function Swatch({ option, tab }) {
  if (tab === 'tacticians') return <TacticianArt id={option.id} portrait className="armory-portrait" />;
  if (tab === 'effects') return <span className="armory-switch" />;
  if (tab === 'boards') return <img className="armory-board" src={`${BASE}/${option.image}`} alt="" />;
  if (tab === 'damage') return <span className="armory-number" data-style={option.id} style={{ color: option.color }}>-247</span>;
  return <span className="armory-swatch" style={palette(option)}>
    <Insignia id={option.id} />
    <span>{option.colors.map(color => <i key={color} style={{ background: color }} />)}</span>
  </span>;
}

function ArmoryPreview({ settings, avatar }) {
  const theme = equipped(THEMES, settings.uiTheme);
  const board = equipped(BOARDS, settings.boardSkin);
  const damage = equipped(DAMAGE, settings.dmgStyle);
  const active = EFFECTS.filter(effect => enabled(settings, effect.id));
  return <aside className="armory-preview" aria-label="Live preview" style={palette(theme)}>
    <div className="armory-tv">
      <div className="armory-tuning">LIVE PREVIEW</div>
      <div className="armory-glass" aria-hidden="true" data-curve={enabled(settings, 'crtMode')}>
        {avatar ? (
          <div className="armory-stage" style={{ backgroundImage: `url("${BASE}/${board.image}")` }}>
            <TacticianArt id={avatar.id} className="armory-tactician" />
          </div>
        ) : <div className="armory-scene" data-shake={enabled(settings, 'screenShake')}
          style={{ backgroundImage: `url("${BASE}/${board.image}")` }}>
          <div className="armory-team" data-side="rival">
            {['cross', 'hancock', 'deacon'].map(id => <img key={id} alt="" src={`${BASE}/images/units/${id}/1.png`} />)}
          </div>
          <div className="armory-team">
            {['dogmeat', 'moira', 'cait'].map(id => <img key={id} alt="" src={`${BASE}/images/units/${id}/1.png`} />)}
          </div>
          <span className="armory-number" data-style={damage.id} style={{ color: damage.color }}>-247</span>
          {enabled(settings, 'abilityVfx') && <i className="armory-burst" />}
          {enabled(settings, 'particleFx') && <i className="armory-sparks" />}
        </div>}
        {enabled(settings, 'phosphor') && <i className="armory-phosphor" />}
        {enabled(settings, 'scanlines') && <i className="armory-scanlines" />}
      </div>
      <div className="armory-channel" aria-live="polite"><Insignia id={theme.id} /> {avatar ? avatar.name : theme.name}</div>
    </div>
    {!avatar && <dl>
      <div><dt>Board</dt><dd>{board.name}</dd></div>
      <div><dt>Damage</dt><dd>{damage.name}</dd></div>
      <div><dt>Effects</dt><dd title={active.map(effect => effect.name).join(', ')}>{active.length} / {EFFECTS.length}</dd></div>
    </dl>}
  </aside>;
}

export default function CampaignArmory({ armoryTab, setArmoryTab, settings, setSettings, tactician, onTactician }) {
  const { title, field, options } = CATEGORIES[armoryTab];
  const avatar = armoryTab === 'tacticians' ? getTactician(tactician) : null;
  const current = avatar || (field && equipped(options, settings[field]));
  function select(id) {
    sound.terminalTab();
    if (avatar) return onTactician(id);
    setSettings(previous => field
      ? { ...previous, [field]: id }
      : { ...previous, [id]: !enabled(previous, id) });
  }

  return <section className="vault-panel-scroll campaign-armory" aria-label="Loadouts">
    <div className="vault-panel">
      <h1>LOADOUTS</h1>
      <div className="vault-panel-tabs" role="group" aria-label="Loadout categories">
        {Object.keys(CATEGORIES).map(tab => <button type="button" key={tab} aria-pressed={armoryTab === tab}
          onClick={() => { sound.terminalTab(); setArmoryTab(tab); }}>{tab.toUpperCase()}</button>)}
      </div>
      <div className="armory-interior" data-avatar={!!avatar}>
        <div>
          <h2>{title}</h2>
          <div className="armory-options" data-tab={armoryTab}>
            {options.map(option => {
              const selected = current ? option === current : enabled(settings, option.id);
              return <button type="button" key={option.id} aria-pressed={selected} onClick={() => select(option.id)}>
                <span className="armory-art" aria-hidden="true"><Swatch option={option} tab={armoryTab} /></span>
                <span className="armory-caption">
                  <strong>{option.name}</strong>
                  {option.desc && <small>{option.desc}</small>}
                </span>
                {selected && current && <span className="armory-check" aria-hidden="true">{armoryTab === 'damage' ? 'ACTIVE' : 'EQUIPPED'}</span>}
              </button>;
            })}
          </div>
          {avatar && <p className="armory-note">Your tactician cheers from the sidelines without taking up a squad slot.</p>}
        </div>
        <ArmoryPreview settings={settings} avatar={avatar} />
      </div>
    </div>
  </section>;
}
