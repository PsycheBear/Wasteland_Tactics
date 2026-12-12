import React, { useCallback, useEffect, useRef, useState } from 'react';
import { BASE } from '../baseUrl.js';
import { getDifficultyMode } from '../data/difficulty.js';
import { getTactician, loadTactician, TacticianArt } from './Tactician.jsx';
import { LAUNCH_ART } from './LaunchControls.jsx';
import './LoadingScreen.css';

function warmImage(path) {
  return new Promise(resolve => {
    const image = new Image();
    // Optional artwork should never hold up a run. The arena has fallbacks.
    image.onload = image.onerror = resolve;
    image.src = `${BASE}/${path}`;
  });
}

function prepareCampaign(use3D) {
  const jobs = [warmImage('images/icons/bottlecap.png'), warmImage('images/tutorial/01-welcome-v8.webp')];
  if (use3D) jobs.push(
    import('./CampaignArena.jsx'),
    import('./Arena3D.jsx'),
    warmImage('images/environments/vault-training-wall-v4.png'),
    warmImage('models/textures/wasteland-world-atlas-v3.png'),
    warmImage('models/illustrated/raiders-v17.png'),
  );
  return jobs;
}

export default function LoadingScreen({ onComplete, tactician = loadTactician(), difficulty, campaign3D = true, reduced = false }) {
  const [progress, setProgress] = useState(0);
  const done = useRef(false);
  const callback = useRef(onComplete);
  callback.current = onComplete;
  const complete = useCallback(() => {
    if (done.current) return;
    done.current = true;
    callback.current?.();
  }, []);
  useEffect(() => {
    const handler = event => {
      if (event.repeat || !['Enter', ' ', 'Escape'].includes(event.key)) return;
      event.preventDefault();
      complete();
    };
    document.addEventListener('keydown', handler);
    let cancelled = false;
    const jobs = prepareCampaign(campaign3D);
    let settled = 0;
    const advance = () => {
      if (!cancelled && !done.current) setProgress(Math.round(100 * ++settled / jobs.length));
    };
    const ready = Promise.all(jobs.map(job => job.then(advance, advance)));
    // Allow the card a beat even on a warm cache. Enter bypasses this and all
    // preloading. The timeout releases slow connections to the regular loader.
    let hold;
    const minimum = new Promise(resolve => { hold = setTimeout(resolve, reduced ? 350 : 1700); });
    Promise.all([ready, minimum]).then(() => { if (!cancelled) complete(); });
    const deadline = setTimeout(complete, 8000);
    return () => {
      cancelled = true;
      clearTimeout(hold);
      clearTimeout(deadline);
      document.removeEventListener('keydown', handler);
    };
  }, [campaign3D, complete, reduced]);

  const selected = getTactician(tactician);
  return <div role="dialog" aria-modal="true" aria-label="Entering the Wasteland"
    className="launch-room launch-loading" data-reduced={!!reduced} style={LAUNCH_ART}>
    <div className="launch-background" aria-hidden="true" />
    <article className="launch-pass">
      <div className="launch-pass-face">
        <div className="launch-pass-sun" />
        <TacticianArt id={selected.id} className="launch-pass-art" />
        <div className="launch-pass-label">
          <small>Tactician</small>
          <h1>{selected.name}</h1>
          <span>Campaign &nbsp; / &nbsp; {getDifficultyMode(difficulty).name}</span>
        </div>
      </div>
    </article>
    <div className="launch-loading-footer">
      <span>{progress < 100 ? 'Preparing the vault' : 'Vault ready'}</span>
      <div className="launch-meter" role="progressbar" aria-label="Campaign loading" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
        <i style={{ width: `${progress}%` }} />
      </div>
      <strong>{progress}%</strong>
      <button type="button" onClick={complete} autoFocus>Enter the Wasteland</button>
    </div>
  </div>;
}
