import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import App from '../components/App.jsx';
import WastelandTactics from '../components/Game.jsx';
import { encodeLabConfig } from '../lib/battleLabCodec.js';
import { initPool } from '../data/constants.js';
import { SAVE_VERSION } from '../hooks/useSave.js';

const arena = vi.hoisted(() => ({ props: null }));
vi.mock('../components/Arena3D.jsx', () => ({ default: props => {
  arena.props = props;
  return <div data-testid="integrated-campaign-arena">{props.benchOverlay}</div>;
} }));
vi.mock('../components/LoadingScreen.jsx', () => ({ default: ({ onComplete }) => <button onClick={onComplete}>Finish campaign loading</button> }));
vi.mock('../systems/audio.js', () => ({ sound: new Proxy({}, { get: () => () => {} }), WT_SETTINGS: {} }));

beforeEach(() => {
  localStorage.clear();
  arena.props = null;
  window.history.replaceState(null, '', '#lab');
});
afterEach(cleanup);

describe('command-center mode handoffs', () => {
  it('transfers a selected lab unit once and preserves benchmark edits across mode navigation', async () => {
    localStorage.setItem('wt_battle_lab_v1', encodeLabConfig({
      blue: [{ id: 'test-blue-cait', unitId: 'cait', stars: 3, row: 0, col: 3, items: ['power_armor'] }],
      red: [{ id: 'test-red-danse', unitId: 'danse', stars: 2, row: 0, col: 3, items: [] }], seed: 42,
    }));
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: /^blue row 1 column 4: Cait/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze this loadout' }));
    expect((await screen.findByLabelText('Benchmark unit')).value).toBe('cait');
    expect(screen.getByLabelText('Loadout A slot 1').value).toBe('power_armor');
    fireEvent.change(screen.getByLabelText('Benchmark unit'), { target: { value: 'preston' } });
    fireEvent.change(screen.getByLabelText('Loadout A slot 1'), { target: { value: 'gauss_rifle' } });
    fireEvent.click(screen.getByRole('button', { name: 'Team Planner', exact: true }));
    await screen.findByRole('button', { name: /^blue row 1 column 4: Cait/ });
    fireEvent.click(screen.getByRole('button', { name: 'Loadout Lab', exact: true }));
    expect((await screen.findByLabelText('Benchmark unit')).value).toBe('preston');
    expect(screen.getByLabelText('Loadout A slot 1').value).toBe('gauss_rifle');
  });

  it('retains the upgraded reserve selection after a shop merge and deploys and recalls that same real unit', async () => {
    localStorage.setItem('wt_tutorial_seen', '1');
    localStorage.setItem('wt_campaign_view', '3d');
    localStorage.setItem('wt_settings', JSON.stringify({ volume: 0, musicVolume: 0 }));
    const nick = uid => ({ id: 'nick', uid, stars: 1, items: [] });
    localStorage.setItem('wt_save', JSON.stringify({
      version: SAVE_VERSION, round: 1, gold: 20, hp: 100, level: 3, xp: 0, xpNeeded: 4, streak: 0,
      bench: [nick('selected-copy'), nick('second-copy'), ...Array(7).fill(null)], board: Array(14).fill(null),
      pool: initPool(), shop: [nick('shop-copy'), null, null, null, null], shopLocked: Array(5).fill(false),
      ghostPlayers: [], itemInventory: [], augments: [],
    }));
    render(<WastelandTactics />);
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
    await screen.findByTestId('integrated-campaign-arena');
    fireEvent.click(document.querySelector('[data-slot-location="bench"][data-slot-index="0"] button'));
    expect(arena.props.selection).toEqual({ side: 'blue', id: 'selected-copy' });
    fireEvent.click(screen.getByRole('button', { name: 'Buy Nick Valentine from shop slot 1 for 2 caps' }));
    const reserve = arena.props.units.find(unit => unit.zone === 'bench');
    expect(arena.props.units.filter(unit => unit.zone === 'bench')).toHaveLength(1);
    expect(reserve.stars).toBe(2); expect(reserve.uid).not.toBe('selected-copy');
    expect(arena.props.selection).toEqual({ side: 'blue', id: reserve.uid });
    expect(arena.props.pendingPlacement.id).toBe(reserve.uid);
    expect(screen.getByRole('button', { name: 'Nick Valentine, 2 star, cost 2', exact: true }).getAttribute('aria-pressed')).toBe('true');

    fireEvent.click(screen.getByRole('button', { name: 'Deploy to board', exact: true }));
    expect(arena.props.units.find(unit => unit.uid === reserve.uid)).toMatchObject({ zone: 'board', stars: 2, localIndex: 3 });
    expect(arena.props.units.filter(unit => unit.zone === 'bench')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Nick Valentine, 2 star, cost 2', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to bench', exact: true }));
    expect(arena.props.units.find(unit => unit.uid === reserve.uid)).toMatchObject({ zone: 'bench', stars: 2, benchIndex: 0 });
    expect(arena.props.units.filter(unit => unit.zone === 'board')).toHaveLength(0);
  });
});
