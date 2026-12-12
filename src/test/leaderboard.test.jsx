import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import Leaderboard from '../components/Leaderboard.jsx';
import { campaignStandings, loadPlayerStats, recordCampaign, savePlayerStats } from '../hooks/useSave.js';
import { runCombat } from '../systems/combat.js';

vi.mock('../systems/audio.js', () => ({ sound: new Proxy({}, { get: () => () => {} }), WT_SETTINGS: {} }));

beforeEach(() => localStorage.clear());
afterEach(cleanup);

describe('local campaign leaderboard', () => {
  it('offers Home and Play without ranking unfinished campaigns or writing to storage', () => {
    localStorage.setItem('wt_save', '{"round":15}');
    const navigate = vi.fn();
    render(<Leaderboard onNavigate={navigate} />);
    expect(screen.getByText('No rounds on file')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    expect(navigate).toHaveBeenCalledWith('menu');
    fireEvent.click(screen.getByRole('button', { name: 'PLAY' }));
    expect(navigate).toHaveBeenCalledWith('campaign');
    expect(localStorage.getItem('wt_save')).toBe('{"round":15}');
    expect(localStorage.getItem('wt_player_stats')).toBeNull();
  });

  it('keeps legacy results and profile fields without duplicating the previous best', () => {
    savePlayerStats({ gamesPlayed: 8, bestRound: 15, lastRound: 15, favoriteTrait: 'Railroad' });
    expect(campaignStandings().records).toEqual([{ round: 15 }]);
    recordCampaign({ round: 11, level: 5, difficultyId: 'hard' });
    recordCampaign({ round: 19, level: 8, difficultyId: 'survival' });
    expect(loadPlayerStats()).toMatchObject({
      gamesPlayed: 10, runs: 10, bestRound: 19, lastRound: 19, favoriteTrait: 'Railroad',
    });
    render(<Leaderboard />);
    const rows = screen.getAllByRole('row').slice(1);
    expect(rows.map(row => row.cells[1].textContent)).toEqual(['19', '15', '11']);
    expect(rows.map(row => row.cells[2].textContent)).toEqual(['Survival', '—', 'Hard']);
    expect(rows[1].cells[4].textContent).toBe('Legacy');
  });

  it('retains the ten highest rounds and updates lifetime totals after a lower score', () => {
    savePlayerStats({ runs: 3, bestRound: 20, lastRound: 14 });
    for (let round = 11; round > 0; round--) recordCampaign({ round, level: 3, difficultyId: 'normal' });
    expect(loadPlayerStats().campaignRecords.map(entry => entry.round)).toEqual([20, 14, 11, 10, 9, 8, 7, 6, 5, 4]);
    expect(loadPlayerStats()).toMatchObject({ runs: 14, gamesPlayed: 14, bestRound: 20, lastRound: 1 });
  });

  it('records the final loss once and retires the completed checkpoint', () => {
    vi.useFakeTimers();
    const controller = new AbortController();
    try {
      localStorage.setItem('wt_save', '{"round":10}');
      const callbacks = Object.fromEntries(['setAnimations', 'setFloatingNumbers', 'setLog', 'setCombatUnits',
        'setCombatEnemies', 'setBonusGold', 'setCombatTick', 'setStreak', 'setHp', 'setPhase', 'setPlayerStats']
        .map(name => [name, vi.fn()]));
      const enemy = { id: 'nick', uid: 'enemy', position: 3, stars: 1, maxHp: 100, currentHp: 100, items: [] };
      runCombat([], [enemy], {
        ...callbacks, signal: controller.signal, combatRef: { current: null }, board: [], augments: [],
        round: 10, difficultyId: 'hard', xpMetaRef: { current: { level: 5 } }, hpRef: { current: 1 },
      });
      vi.advanceTimersByTime(5000);
      expect(callbacks.setPhase).toHaveBeenCalledWith('gameover');
      expect(callbacks.setPlayerStats).toHaveBeenCalledTimes(1);
      expect(loadPlayerStats()).toMatchObject({
        runs: 1, campaignRecords: [{ round: 10, level: 5, difficultyId: 'hard' }],
      });
      expect(localStorage.getItem('wt_save')).toBeNull();
    } finally {
      controller.abort();
      vi.useRealTimers();
    }
  });
});
