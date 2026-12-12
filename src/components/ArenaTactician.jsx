import React, { useEffect, useRef, useState } from 'react';
import { getTactician, TacticianArt } from './Tactician.jsx';
import './ArenaTactician.css';

export default function ArenaTactician({ anchor, player, paused, reduced, onDock }) {
  const { id, level, hp } = player;
  const name = getTactician(id).name;
  const [emote, setEmote] = useState(null);
  const [open, setOpen] = useState(false);
  const menu = useRef(null);
  useEffect(() => {
    if (!open) return;
    const close = event => {
      if (event.key === 'Escape' || (event.type === 'pointerdown' && !menu.current?.contains(event.target))) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', close);
    };
  }, [open]);
  const play = action => {
    setOpen(false);
    setEmote(previous => ({ action, count: (previous?.count ?? 0) + 1 }));
  };
  return <>
    <div ref={anchor} role="img" className="arena-tactician" data-paused={paused} data-reduced={reduced}
      aria-label={`${name}, your Tactician · Level ${level} · ${hp} player HP`}>
      <div className="tactician-tag">
        <strong>Overseer</strong>
        <div><b>{level}</b><i style={{ width: Math.min(100, Math.max(0, hp)) + '%' }}/></div>
      </div>
      <div className="tactician-flight">
        <TacticianArt id={id} />
        {emote && <span key={emote.count} className="tactician-emote" aria-hidden="true"
          onAnimationEnd={() => setEmote(null)}>{{ Cheer: '★', Love: '♥', Question: '?' }[emote.action]}</span>}
      </div>
    </div>
    <div ref={menu} className="tactician-actions">
      <button type="button" title={`${name} · Tactician actions`} aria-label="Tactician actions" aria-expanded={open}
        onClick={() => setOpen(value => !value)}><TacticianArt id={id} portrait /></button>
      {open && <section aria-label="Tactician controls">
        <strong>{name} · Tactician</strong>
        <span>Right-click empty floor to move. Right-click a fighter to inspect.</span>
        <div>{['Cheer', 'Love', 'Question'].map((action, index) =>
          <button key={action} type="button" title={action} aria-label={action} onClick={() => play(action)}>{['★','♥','?'][index]}</button>)}
        </div>
        <button type="button" onClick={() => { onDock(); setOpen(false); }}>Return to sideline</button>
      </section>}
    </div>
  </>;
}
