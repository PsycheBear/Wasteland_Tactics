import React, { useState, useEffect, useRef, useCallback } from 'react';
import { UNIT_DATABASE } from '../data/units.js';

const BOOT_SEQUENCE = [
  { text: '', delay: 200 },
  { text: 'VAULT-TEC INDUSTRIES · OVERSEER BRIEFING', delay: 0, style: 'header' },
  { text: 'COMMONWEALTH TRAINING PROTOCOL · VAULT 38', delay: 80, style: 'dim' },
  { text: '–––––––––––––––––––––––––––––––––––––––––––––––', delay: 80, style: 'dim' },
  { text: '', delay: 100 },
  { text: '> Opening Vault 38 command room…', delay: 300 },
  { text: '  [OK] Enamel panels online', delay: 200, style: 'success' },
  { text: '> Loading Wasteland Tactics roster…', delay: 250 },
  { text: '  [OK] Core modules ready', delay: 180, style: 'success' },
  { text: '> Warming combat subsystems…', delay: 200 },
  { text: '  ├─ Training arena geometry............... SET', delay: 150, style: 'sub' },
  { text: `  ├─ Dweller database (${Object.keys(UNIT_DATABASE).length} records)......... LOADED`, delay: 120, style: 'sub' },
  { text: '  ├─ Synergy chalkboard................... READY', delay: 130, style: 'sub' },
  { text: '  ├─ Lucky 38 lounge link................. LINKED', delay: 140, style: 'sub' },
  { text: '  └─ Overseer controls.................... ARMED', delay: 120, style: 'sub' },
  { text: '  [OK] All systems operational', delay: 200, style: 'success' },
  { text: '> Scanning Commonwealth frequencies…', delay: 350 },
  { text: '  [OK] Hostiles logged for today\'s trial', delay: 200, style: 'success' },
  { text: '> Preparing vault briefing…', delay: 300 },
  { text: '  [OK] Briefing board unlocked', delay: 200, style: 'success' },
  { text: '', delay: 100 },
  { text: '–––––––––––––––––––––––––––––––––––––––––––––––', delay: 80, style: 'dim' },
  { text: '> SYSTEM READY. WELCOME, OVERSEER.', delay: 200, style: 'ready' },
  { text: '', delay: 100 },
  { text: 'Press any key to continue…', delay: 0, style: 'blink' },
];

const TIPS = [
  'War. War never changes.',
  'A 3-star unit requires nine copies total.',
  'Sell units you don\'t need to fund rerolls.',
  'The Lucky 38 awaits the bold and the foolish.',
  'Synergies are the key to victory in the wasteland.',
  'Items combine automatically when paired on a unit.',
  'Boss rounds appear every 7 rounds. Prepare accordingly.',
  'Place melee units in front, ranged units in back.',
  'Save your caps and earn interest — up to +5 per round.',
  'High Roller augment gives you a free re-spin at the Lucky 38.',
  'Select a reserve and click a highlighted hex to deploy it.',
  'Use Deploy to board to place the selected reserve automatically.',
  'Buy XP to increase the number of units you can deploy.',
];

const LINE_CLASS = {
  header: 'is-header',
  dim: 'is-dim',
  success: 'is-success',
  sub: 'is-sub',
  ready: 'is-ready',
  blink: 'is-blink',
};

export default function LoadingScreen({ onComplete }) {
  const [lines, setLines] = useState([]);
  const [phase, setPhase] = useState('boot');
  const [tipIndex] = useState(() => Math.floor(Math.random() * TIPS.length));
  const doneRef = useRef(false);
  const complete = useCallback(() => {
    if (doneRef.current) return;
    doneRef.current = true;
    onComplete?.();
  }, [onComplete]);

  useEffect(() => {
    const timers = [];
    let cumDelay = 200;
    BOOT_SEQUENCE.forEach((entry, i) => {
      cumDelay += entry.delay * 0.5;
      timers.push(setTimeout(() => {
        setLines(prev => [...prev, entry]);
        if (i === BOOT_SEQUENCE.length - 1) setPhase('ready');
      }, cumDelay));
      cumDelay += 30 + entry.text.length;
    });
    return () => timers.forEach(clearTimeout);
  }, []);

  useEffect(() => {
    const handler = event => {
      if (event.type === 'click' && phase !== 'ready') return;
      if (phase !== 'ready' && !['Enter', ' ', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      complete();
    };
    document.addEventListener('click', handler);
    document.addEventListener('keydown', handler);
    return () => {
      document.removeEventListener('click', handler);
      document.removeEventListener('keydown', handler);
    };
  }, [phase, complete]);

  return (
    <div role="dialog" aria-modal="true" aria-label="Entering the Wasteland" className="wt-shelter-boot">
      <button type="button" className="wt-shelter-boot-enter" onClick={complete} autoFocus>
        Enter the Wasteland
      </button>
      <div className="wt-shelter-boot-panel">
        {lines.map((entry, i) => (
          <div key={i} className={`wt-shelter-boot-line ${LINE_CLASS[entry.style] || ''}`}>
            {entry.text || '\u00A0'}
          </div>
        ))}
        {phase === 'boot' && <span className="wt-shelter-boot-cursor" aria-hidden="true">█</span>}
      </div>
      <div className="wt-shelter-boot-footer">
        <strong>VAULT-TEC INDUSTRIES</strong>
        <span>&ldquo;{TIPS[tipIndex]}&rdquo;</span>
      </div>
    </div>
  );
}
