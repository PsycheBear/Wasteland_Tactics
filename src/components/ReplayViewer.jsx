// ReplayViewer — steps through a stored combat log.
//
// Replay format (see useSave.js): { time, round, opponent, log: any[], result }
// `log` is a flat array of log entries (combat.js emits these as strings or
// React-renderable nodes — we just render them as-is and step an index).
//
// Controls: prev/next arrows, play/pause, and a 0.5x / 1x / 2x speed picker.
// The viewer paints over the parent panel and closes via `onClose`.

import React, { useEffect, useRef, useState } from 'react';
import { loadReplays } from '../hooks/useSave.js';
import Modal from './Modal.jsx';
import './campaign/VaultPanel.css';
import './ProfilePanel.css';

const SPEEDS = [0.5, 1, 2];
const BASE_INTERVAL_MS = 500; // 1x speed = one action every 500ms

export default function ReplayViewer({ onClose, initialReplay = null }) {
  const [replays] = useState(() => loadReplays());
  const [selectedIdx, setSelectedIdx] = useState(() => {
    if (initialReplay && Array.isArray(replays)) {
      const i = replays.findIndex(r => r.time === initialReplay.time);
      return i >= 0 ? i : 0;
    }
    return 0;
  });
  const replay = replays?.[selectedIdx] || null;
  const log = replay?.log || [];

  const [step, setStep] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const timerRef = useRef(null);
  const logRef = useRef(null);

  // Reset step pointer when switching replays.
  useEffect(() => { setStep(0); setPlaying(false); }, [selectedIdx]);

  // Keep the highlighted action visible without moving the outer dialog.
  useEffect(() => {
    const pane = logRef.current;
    if (pane) pane.scrollTop = pane.scrollHeight;
  }, [selectedIdx, step]);

  // Play loop — interval scaled by speed multiplier.
  useEffect(() => {
    clearInterval(timerRef.current);
    if (!playing) return;
    timerRef.current = setInterval(() => {
      setStep(s => {
        if (s + 1 >= log.length) { setPlaying(false); return s; }
        return s + 1;
      });
    }, BASE_INTERVAL_MS / speed);
    return () => clearInterval(timerRef.current);
  }, [playing, speed, log.length]);

  const fmtTime = (t) => {
    try { return new Date(t).toLocaleString(); } catch { return ''; }
  };

  return (
    <Modal onClose={onClose} label="Combat replays" zIndex="var(--z-toast)" panelClassName="vault-panel archive-panel"
      scrimStyle={{ background: '#041724bd', backdropFilter: 'blur(5px)' }}>
      <header>
        <h1>REPLAYS</h1>
        <button onClick={onClose}>Close</button>
      </header>
      <div className="archive-content">
        {replays.length === 0 ? (
          <p className="archive-empty">No replays saved yet. Finish a combat round to record one.</p>
        ) : (
          <>
            <div className="archive-actions" role="group" aria-label="Saved battles">
              {replays.map((r, i) => (
                <button key={r.time} onClick={() => setSelectedIdx(i)} aria-pressed={i === selectedIdx}>
                  R{r.round} · {r.opponent || '?'} · {r.result === 'win' ? 'W' : 'L'}
                </button>
              ))}
            </div>
            <section>
              <div className="archive-progress">
                <time>{replay && fmtTime(replay.time)}</time>
                <span>Step {Math.min(step + 1, log.length)} / {log.length}</span>
              </div>
              <div className="archive-log archive-replay" ref={logRef}>
                {log.slice(0, step + 1).map((entry, idx) => (
                  <div key={idx} aria-current={idx === step ? 'step' : undefined}>
                    {typeof entry === 'string' ? entry : (entry?.text || JSON.stringify(entry))}
                  </div>
                ))}
                {log.length === 0 && <div>Log empty.</div>}
              </div>
            </section>
            <div className="archive-actions archive-transport">
              <button onClick={() => setStep(s => Math.max(0, s - 1))} disabled={step <= 0}>◀ Prev</button>
              <button className="archive-primary" onClick={() => setPlaying(p => !p)} disabled={!log.length}>{playing ? 'Pause' : 'Play'}</button>
              <button onClick={() => setStep(s => Math.min(log.length - 1, s + 1))} disabled={step >= log.length - 1}>Next ▶</button>
              <div className="archive-actions" role="group" aria-label="Speed">
                <span>Speed</span>
                {SPEEDS.map(s => (
                  <button key={s} onClick={() => setSpeed(s)} aria-pressed={speed === s}>{s}x</button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}
