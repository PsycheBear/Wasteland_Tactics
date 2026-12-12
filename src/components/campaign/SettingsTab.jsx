import React, { useState } from 'react';
import { DEFAULT_GAME_KEYS } from '../../lib/gameKeybindings.js';
import { sound } from '../../systems/audio.js';
import './VaultPanel.css';
import './SettingsTab.css';

const SLIDERS = [
  ['volume', 'Master Volume', 80],
  ['musicVolume', 'Music Volume', 80],
  ['sfxVolume', 'SFX Volume', 100],
];

const BINDINGS = [
  ['fight', 'Start Combat'], ['refresh', 'Refresh Shop'], ['buyxp', 'Buy XP'],
  ['terminal', 'Toggle Terminal'], ['sell', 'Sell Selected Unit'],
  ...[1, 2, 3, 4, 5].map(n => [`buy${n}`, `Buy Shop Slot ${n}`]),
];

const SYMBOLS = {
  audio: <path d="M3 9h4l6-5v16l-6-5H3z M16 8q4 4 0 8 M19 5q7 7 0 14" />,
  display: <path d="M3 4h18v13H3z M12 17v3 M7 20h10 M7 8h3 M7 8v3" />,
  game: <path d="M3 6h9m4 0h5M3 12h4m4 0h10M3 18h11m4 0h3M12 4h4v4h-4zM7 10h4v4H7zM14 16h4v4h-4z" />,
  save: <path d="M3 3h14l4 4v14H3z M7 3v6h9V3 M7 21v-8h10v8 M13 6h.2" />,
  keys: <path d="M2 5h20v14H2z M6 9h1m4 0h1m4 0h1M6 12h1m4 0h1m4 0h1M8 15h8" />,
};

function Section({ title, symbol, children }) {
  return <section>
    <h2>
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        {SYMBOLS[symbol]}
      </svg>
      {title}
    </h2>
    {children}
  </section>;
}

function Options({ title, value, options, onChange }) {
  return <div role="group" aria-label={title}>
    <div className="settings-label">{title}</div>
    <div className="settings-options">
      {options.map(([id, label]) => <button type="button" key={id} aria-pressed={id === value}
        onClick={() => onChange(id)}>{label}</button>)}
    </div>
  </div>;
}

function Toggle({ label, checked, onChange, help }) {
  return <button type="button" role="switch" aria-label={label} aria-checked={checked}
    aria-describedby={help ? 'auto-fight-help' : undefined} onClick={() => onChange(!checked)}>
    <span>{label}{help && <small id="auto-fight-help">{help}</small>}</span>
    <span aria-hidden="true" className="settings-toggle" />
  </button>;
}

function Keybindings({ bindings, onChange }) {
  const [active, setActive] = useState(null);
  const bind = (event, id) => {
    if (active !== id || event.repeat || event.ctrlKey || event.altKey || event.metaKey) return;
    if (event.key === 'Tab') return;
    event.preventDefault();
    setActive(null);
    if (event.key === 'Escape') return;
    const key = event.key === ' ' ? 'Space' : event.key.length === 1 ? event.key.toUpperCase() : event.key;
    onChange({ ...bindings, [id]: key });
  };
  return <Section title="Keybinds" symbol="keys">
    <small aria-live="polite">{active ? 'Press a key or Esc to cancel.' : 'Select a shortcut to change its key.'}</small>
    <div className="settings-keys">
      {BINDINGS.map(([id, label]) => {
        const key = bindings?.[id] || DEFAULT_GAME_KEYS[id];
        return <div key={id}>
          <span>{label}</span>
          <button type="button" aria-label={`${label}, ${key}`} aria-pressed={active === id}
            onClick={e => { sound.terminalTab(); e.currentTarget.focus(); setActive(active === id ? null : id); }}
            onKeyDown={event => bind(event, id)} onBlur={() => setActive(null)}>
            {active === id ? '…' : key}
          </button>
        </div>;
      })}
    </div>
  </Section>;
}

export default function SettingsTab({ settings, setSettings, onDataDialog, onTutorial, onDevTools }) {
  const [exportMessage, setExportMessage] = useState('');
  const autoFight = settings.autoFight !== false;
  const change = (key, value) => {
    if (key !== 'keybinds') sound.terminalTab();
    setSettings(prev => ({ ...prev, [key]: value }));
  };
  const exportSave = async () => {
    sound.terminalTab();
    try {
      await navigator.clipboard.writeText(JSON.stringify({ settings, save: localStorage.getItem('wt_save') }));
      setExportMessage('Save copied to clipboard.');
    } catch {
      setExportMessage('Clipboard unavailable. Allow clipboard access to export your save.');
    }
  };
  const openDialog = id => { sound.terminalTab(); onDataDialog(id); };
  return <div className="vault-panel-scroll vault-settings wt-tab-content">
    <div className="vault-panel settings-console">
      <h1>Settings</h1>
      <div className="settings-columns">
        <div>
          <Section title="Audio" symbol="audio">
            {SLIDERS.map(([key, label, fallback]) => {
              const value = settings[key] ?? fallback;
              return <label key={key} className="settings-slider">
                <span>{label}</span><strong aria-hidden="true">{value}%</strong>
                <input type="range" min="0" max="100" value={value} aria-valuetext={`${value}%`}
                  style={{ '--audio-level': `${value}%` }}
                  onChange={event => {
                    const next = event.currentTarget.valueAsNumber;
                    setSettings(prev => ({ ...prev, [key]: next }));
                  }} />
              </label>;
            })}
          </Section>
          <Section title="Display" symbol="display">
            <Options title="Font Size" value={settings.fontSize || 'medium'}
              options={[['small', 'Small'], ['medium', 'Default'], ['large', 'Large']]}
              onChange={value => change('fontSize', value)} />
            <Toggle label="Reduced Animations" checked={!!settings.reducedAnimations} onChange={value => change('reducedAnimations', value)} />
            <label className="settings-language">Language
              <select value={settings.language || 'en'} onChange={event => change('language', event.target.value)}>
                <option value="en">English</option>
                <option value="es" disabled>Español (Coming Soon)</option>
                <option value="fr" disabled>Français (Coming Soon)</option>
                <option value="de" disabled>Deutsch (Coming Soon)</option>
                <option value="ja" disabled>日本語 (Coming Soon)</option>
              </select>
            </label>
          </Section>
        </div>
        <div>
          <Section title="Gameplay" symbol="game">
            <Options title="Animation Speed" value={settings.animationSpeed || 1}
              options={[0.5, 1, 1.5, 2, 3].map(v => [v, `${v}x`])} onChange={value => change('animationSpeed', value)} />
            <Options title="Prep Timer" value={settings.prepTimer || 30}
              options={[15, 30, 45, 60].map(v => [v, `${v}s`])} onChange={value => change('prepTimer', value)} />
            <Toggle label="Auto-Fight" checked={autoFight} onChange={value => change('autoFight', value)}
              help={autoFight ? 'Combat starts when the prep timer ends.' : 'Unlimited prep. Select Fight when ready.'} />
          </Section>
          <Section title="Data" symbol="save">
            <div className="settings-data">
              <button type="button" onClick={exportSave}>EXPORT SAVE</button>
              <button type="button" onClick={() => openDialog('import')}>IMPORT SAVE</button>
              <button type="button" className="settings-reset" onClick={() => openDialog('reset-shop')}>RESET SHOP ONLY</button>
              <button type="button" className="settings-delete" onClick={() => openDialog('reset-all')}>RESET ALL DATA</button>
            </div>
            {exportMessage && <small role="status">{exportMessage}</small>}
            <button type="button" className="settings-tutorial" onClick={() => { sound.terminalTab(); onTutorial(); }}>REPLAY TUTORIAL</button>
          </Section>
        </div>
        <div>
          <Keybindings bindings={settings.keybinds} onChange={value => change('keybinds', value)} />
        </div>
      </div>
      <footer>
        <details>
          <summary>Controls</summary>
          <dl>
            <dt>Left click</dt><dd>Select, buy or place units.</dd>
            <dt>Right click</dt><dd>Inspect a unit or move your Tactician on the Vault floor.</dd>
            <dt>Drag a unit</dt><dd>Move between the bench and board.</dd>
            <dt>Drag an item</dt><dd>Equip it on a unit.</dd>
            <dt>1–9, 0</dt><dd>Switch tabs in the Overseer Terminal.</dd>
          </dl>
        </details>
        <details>
          <summary>Credits</summary>
          <dl>
            <dt>Design &amp; development</dt><dd>Psychede1icBear &amp; StacheNuggets</dd>
            <dt>Built with</dt><dd>React 18 &amp; Vite 6</dd>
            <dt>Inspired by</dt><dd>Teamfight Tactics &amp; Fallout 4</dd>
          </dl>
        </details>
        <button type="button" title="Inspect and adjust UI elements" onClick={onDevTools}>DEV TOOLS</button>
      </footer>
    </div>
  </div>;
}
