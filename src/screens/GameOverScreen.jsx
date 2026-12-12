// Full-screen game-over overlay: run summary + restart / share actions.

import React from 'react';
import { TacticianArt, getTactician } from '../components/Tactician.jsx';
import { GameIcon } from '../components/GameIcon.jsx';
import { AUGMENT_POOL } from '../data/augments.js';

export default function GameOverScreen({ tactician, round, level, augments, itemInventory, onRestart }) {
  return (
    <div className="wt-shelter-gameover">
      <div role="alertdialog" aria-label="Game over" className="wt-shelter-gameover-card">
        {tactician && <div aria-label={getTactician(tactician).name + ' · Tactician'} role="img" style={{ width: 88, margin: '0 auto' }}>
          <TacticianArt id={tactician} />
        </div>}
        <h1>GAME OVER</h1>
        <h2>Trial Failed</h2>
        <p>Survived {round} rounds</p>
        <p style={{ fontSize: 13 }}>
          Level {level} | {augments.length} augment{augments.length !== 1 ? 's' : ''} | {itemInventory.length} item{itemInventory.length !== 1 ? 's' : ''}
        </p>
        {augments.length > 0 && (
          <div style={{ fontSize: 12, marginTop: 10, display: 'flex', alignItems: 'center', gap: 4, justifyContent: 'center', flexWrap: 'wrap' }}>
            Augments: {augments.map(id => {
              const a = AUGMENT_POOL.find(x => x.id === id);
              return a ? <GameIcon key={id} iconImg={a.iconImg} icon={a.icon} size={14} /> : null;
            })}
          </div>
        )}
        <div className="wt-shelter-gameover-actions">
          <button type="button" onClick={onRestart}>RESTART</button>
          <button
            type="button"
            onClick={() => {
              navigator.clipboard?.writeText(`Wasteland Tactics - Survived ${round} rounds! Level ${level}, ${augments.length} augments.`);
            }}
          >
            Share
          </button>
        </div>
      </div>
    </div>
  );
}
