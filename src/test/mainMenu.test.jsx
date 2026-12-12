import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App, { modeFromHash } from '../components/App.jsx';
import CommandHeader from '../components/CommandHeader.jsx';

vi.mock('../components/BattleLab.jsx', () => ({
  default: ({ onNavigate }) => (
    <div>
      <h1>Team Planner Probe</h1>
      <button type="button" onClick={() => onNavigate('menu')}>Back home</button>
    </div>
  ),
}));
vi.mock('../components/Game.jsx', () => ({
  default: () => <h1>Campaign Probe</h1>,
}));
vi.mock('../components/PracticeRoom.jsx', () => ({ default: () => <h1>Practice Probe</h1> }));
vi.mock('../components/UnitBenchmark.jsx', () => ({ default: () => <h1>Loadout Lab Probe</h1> }));
vi.mock('../components/CharacterArtReview.jsx', () => ({ default: () => <h1>Gallery Probe</h1> }));
vi.mock('../components/ItemGallery.jsx', () => ({ default: () => <h1>Supply locker probe</h1> }));

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', '/');
});
afterEach(cleanup);

describe('main menu routing', () => {
  it('maps an empty hash to the title screen and keeps deep links intact', () => {
    expect(modeFromHash('')).toBe('menu');
    expect(modeFromHash('#')).toBe('menu');
    expect(modeFromHash('#home')).toBe('menu');
    expect(modeFromHash('#menu')).toBe('menu');
    expect(modeFromHash('#lab')).toBe('lab');
    expect(modeFromHash('#lab=abc')).toBe('lab');
    expect(modeFromHash('#campaign')).toBe('campaign');
    expect(modeFromHash('#collection')).toBe('collection');
    expect(modeFromHash('#leaderboard')).toBe('leaderboard');
    expect(modeFromHash('#practice=abc')).toBe('practice');
    expect(modeFromHash('#benchmark=abc')).toBe('benchmark');
    expect(modeFromHash('#unknown')).toBe('lab');
  });

  it('opens the title screen on first load and routes into each mode without touching saves', async () => {
    localStorage.setItem('wt_save', 'campaign-checkpoint');
    localStorage.setItem('wt_battle_lab_v1', 'lab-checkpoint');
    const before = {
      wt_save: localStorage.getItem('wt_save'),
      wt_battle_lab_v1: localStorage.getItem('wt_battle_lab_v1'),
    };

    render(<App />);
    expect(await screen.findByRole('heading', { name: 'Wasteland Tactics' })).toBeTruthy();
    expect(screen.getByRole('status').textContent).toMatch(/checkpoint available/i);
    expect(localStorage.getItem('wt_save')).toBe(before.wt_save);
    expect(localStorage.getItem('wt_battle_lab_v1')).toBe(before.wt_battle_lab_v1);

    const nav = screen.getByRole('navigation', { name: 'Game modes and collections' });
    expect(within(nav).getAllByRole('button').map(b => b.textContent)).toEqual([
      'Collection', 'Team Planner', 'Store', 'Loadouts', 'Leaderboard',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Team Planner' }));
    expect(await screen.findByRole('heading', { name: 'Team Planner Probe' })).toBeTruthy();
    expect(window.location.hash).toBe('#lab');

    fireEvent.click(screen.getByRole('button', { name: 'Back home' }));
    expect(await screen.findByRole('heading', { name: 'Wasteland Tactics' })).toBeTruthy();
    expect(window.location.hash).toBe('#home');

    fireEvent.click(screen.getByRole('button', { name: 'PLAY' }));
    expect(await screen.findByRole('heading', { name: 'Campaign Probe' })).toBeTruthy();
    expect(window.location.hash).toBe('#campaign');
    expect(localStorage.getItem('wt_save')).toBe(before.wt_save);
    expect(localStorage.getItem('wt_battle_lab_v1')).toBe(before.wt_battle_lab_v1);
  });

  it('opens all four field guides from Collection and keeps the gallery link intact', async () => {
    render(<App />);
    fireEvent.click(screen.getByRole('button', { name: 'Collection' }));
    expect(window.location.hash).toBe('#collection');
    const guides = screen.getByRole('region', { name: 'Field guides' });
    expect(within(guides).getAllByRole('button').map(b => b.getAttribute('aria-label'))).toEqual([
      'Open Characters', 'Open Factions & roles', 'Open Items', 'Open Perks',
    ]);
    fireEvent.click(screen.getByRole('button', { name: 'Open Characters' }));
    expect(await screen.findByRole('heading', { name: 'Gallery Probe' })).toBeTruthy();
    expect(window.location.hash).toBe('#art-review');
  });

  it('links a selected field guide cover to its collection', async () => {
    render(<App />);
    const guide = screen.getByRole('button', { name: 'Show Items' });
    fireEvent.click(guide);
    expect(guide.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Open Items' }));
    expect(await screen.findByRole('heading', { name: 'Supply locker probe' })).toBeTruthy();
    expect(window.location.hash).toBe('#item-review');
  });

  it('lets command-center navigation return home', () => {
    const navigate = vi.fn();
    render(<CommandHeader mode="lab" onNavigate={navigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to title screen' }));
    expect(navigate.mock.calls).toEqual([['menu'], ['menu']]);
  });
});
