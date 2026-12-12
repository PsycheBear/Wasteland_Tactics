import React, { StrictMode } from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import WastelandTactics from '../components/Game.jsx';
import { runCombat } from '../systems/combat.js';
import { initPool } from '../data/constants.js';
import * as gameConstants from '../data/constants.js';
import { SAVE_VERSION } from '../hooks/useSave.js';
import { setCombatTick, setLog } from '../game/uiStores.js';
import { ITEM_COMPONENTS, ITEM_COMPONENT_KEYS } from '../data/items.js';

vi.mock('../components/LoadingScreen.jsx', () => ({
  default: ({ onComplete }) => <button onClick={onComplete}>Finish campaign loading</button>,
}));
vi.mock('../components/BossIntro.jsx', () => ({ default: ({ onDone }) => <button onClick={onDone}>Skip boss intro</button> }));
vi.mock('../components/CampaignArena.jsx', () => ({
  default: ({ onReady, benchOverlay }) => {
    React.useEffect(() => { onReady({ pickBenchAt: () => null, pickCellAt: () => ({ side: 'blue', row: 0, col: 3 }) }); }, []);
    // Keep the real reserve controls supplied by Game inside the mocked arena.
    // Only Babylon picking is replaced; pointer handlers and move authority stay real.
    return <section><canvas aria-label="Campaign drop surface" />{benchOverlay}</section>;
  },
}));
vi.mock('../systems/audio.js', () => ({
  sound: new Proxy({}, { get: () => () => {} }),
  WT_SETTINGS: {},
}));
vi.mock('../systems/combat.js', async importOriginal => ({
  ...await importOriginal(),
  // Keep real roster, shop, opponent and synergy behavior. Exercise the actual
  // external-store notification that used to happen inside the timer updater.
  runCombat: vi.fn((_players, _enemies, callbacks) => {
    callbacks.setLog(['[TEST] Combat started.']);
    callbacks.setCombatTick(1);
  }),
}));

let errors;
beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(runCombat).mockClear();
  errors = vi.spyOn(console, 'error').mockImplementation(() => {});
  localStorage.clear();
  setLog([]); setCombatTick(0);
  localStorage.setItem('wt_tutorial_seen', '1');
  localStorage.setItem('wt_campaign_view', 'flat');
  localStorage.setItem('wt_settings', JSON.stringify({ volume: 0, musicVolume: 0 }));
  const board = Array(14).fill(null);
  board[3] = { id: 'preston', uid: 'saved-preston', stars: 1, items: [] };
  localStorage.setItem('wt_save', JSON.stringify({
    version: SAVE_VERSION, round: 1, gold: 10, hp: 100, level: 3, xp: 0, xpNeeded: 4,
    streak: 0, bench: Array(9).fill(null), board, pool: initPool(), itemInventory: [], augments: [],
  }));
});
afterEach(() => {
  cleanup();
  setLog([]); setCombatTick(0);
  vi.clearAllTimers(); vi.useRealTimers();
  errors.mockRestore();
  vi.restoreAllMocks();
});

const savedUnit = id => ({ id, uid: `saved-${id}`, stars: 1, items: [] });
function patchSave(patch) {
  localStorage.setItem('wt_save', JSON.stringify({ ...JSON.parse(localStorage.getItem('wt_save')), ...patch }));
}
function continueRun() {
  const view = render(<StrictMode><WastelandTactics /></StrictMode>);
  fireEvent.click(screen.getByRole('button', { name: 'CONTINUE', exact: true }));
  fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
  return view;
}
function seedShop(patch) {
  patchSave({ shop: [savedUnit('preston'), null, null, null, null], shopLocked: false, ghostPlayers: [], ...patch });
}
function saveFromSettings() {
  fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
  fireEvent.click(screen.getByRole('button', { name: 'SAVE', exact: true }));
  return JSON.parse(localStorage.getItem('wt_save'));
}

function seedReservedShop(patch = {}) {
  const shop = ['preston', 'curie', 'nick', 'piper', 'cait'].map(id => ({ ...savedUnit(id), uid: `offer-${id}` }));
  const pool = initPool();
  pool.preston--; // The default fixture's deployed companion.
  shop.forEach(unit => { pool[unit.id]--; });
  seedShop({ shop, pool, ...patch });
}

async function useWinningCombat() {
  const actual = await vi.importActual('../systems/combat.js');
  vi.mocked(runCombat).mockImplementationOnce((players, _enemies, callbacks) => actual.runCombat(
    players.map(unit => ({ ...unit, atk: 100000, baseAtk: 100000 })),
    [{ id: 'nick', uid: `weak-target-${callbacks.round}`, name: 'Training target', stars: 1, hp: 1, maxHp: 1, currentHp: 1, atk: 0, baseAtk: 0, def: 0, baseDef: 0, attackSpeed: 1, mana: 0, manaMax: 0, apGain: 0, apOnHit: 0, position: 3, items: [] }],
    callbacks,
  ));
}

describe('campaign prep timer transition', () => {
  it('persists manual prep, waits for Fight and keeps the combat clock active', () => {
    const menu = render(<StrictMode><WastelandTactics /></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'SETTINGS' }));
    const toggle = screen.getByRole('switch', { name: 'Auto-Fight' });
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(JSON.parse(localStorage.getItem('wt_settings')).autoFight).toBe(false);
    menu.unmount();

    continueRun();
    const clock = screen.getByRole('timer', { name: /Unlimited prep/ });
    expect(clock.textContent).toBe('∞');
    expect(clock.title).toContain('Fight');
    expect(clock.classList.contains('wt-timer-urgent')).toBe(false);
    act(() => { vi.advanceTimersByTime(120000); });
    expect(screen.getByText('PREP', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT' }));
    expect(runCombat).toHaveBeenCalledOnce();
    expect(screen.getByText('COMBAT', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(screen.getByText(/^\d+s$/, { selector: '.campaign-clock .wt-stat-value' })).toBeTruthy();
  });

  it('restores the chosen prep time for a fresh campaign after re-enabling Auto-Fight', () => {
    localStorage.setItem('wt_settings', JSON.stringify({ autoFight: false, volume: 0 }));
    const menu = render(<WastelandTactics />);
    fireEvent.click(screen.getByRole('button', { name: 'SETTINGS' }));
    fireEvent.click(screen.getByRole('switch', { name: 'Auto-Fight' }));
    fireEvent.click(screen.getByRole('button', { name: '45s' }));
    menu.unmount();

    render(<WastelandTactics />);
    fireEvent.click(screen.getByRole('button', { name: 'START' }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
    expect(screen.getByText('45s', { selector: '.wt-stat-value' })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('44s', { selector: '.wt-stat-value' })).toBeTruthy();
  });

  it('commits COMBAT and launches the engine once when the loaded run countdown expires', () => {
    render(<StrictMode><WastelandTactics /></StrictMode>);
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
    expect(screen.getByText('PREP', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();

    act(() => { vi.advanceTimersByTime(29000); });
    expect(screen.getByText('PREP', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1000); });

    expect(screen.getByText('COMBAT', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(runCombat).toHaveBeenCalledOnce();
    expect(vi.mocked(runCombat).mock.calls[0][0]).toEqual([expect.objectContaining({ id: 'preston', uid: 'saved-preston' })]);
    expect(vi.mocked(runCombat).mock.calls[0][1].some(Boolean)).toBe(true);
    act(() => { vi.advanceTimersByTime(10000); });
    expect(runCombat).toHaveBeenCalledOnce();
    expect(screen.getByText('COMBAT', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(errors.mock.calls.some(args => args.join(' ').includes('Cannot update a component'))).toBe(false);
  });
});

describe('campaign deployment and session handoffs', () => {
  it('opens terminal schematics with all seven component columns and selects a Plasma Core recipe', () => {
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: /OVERSEER TERMINAL/ }));
    const terminal = document.querySelector('.wt-terminal');
    expect(terminal).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /\[1\] SCHEMATICS/ }));
    const grid = terminal.querySelector('.wt-item-combination-grid');
    expect(grid).toBeTruthy();
    expect(ITEM_COMPONENT_KEYS).toHaveLength(7);
    expect(grid.style.gridTemplateColumns).toBe('100px repeat(7, minmax(40px, 1fr))');
    const headers = Array.from(grid.children).slice(1, 8);
    expect(headers.map(header => header.textContent)).toEqual(ITEM_COMPONENT_KEYS.map(key => ITEM_COMPONENTS[key].name));
    // The corner, seven column headings, seven row headings and 49 recipes
    // must form complete eight-cell rows rather than wrapping the last column.
    expect(grid.children).toHaveLength(64);
    fireEvent.click(headers[ITEM_COMPONENT_KEYS.indexOf('plasma_core')]);
    fireEvent.click(headers[ITEM_COMPONENT_KEYS.indexOf('targeting_module')]);
    expect(screen.getByText('T-60 Power Helmet', { exact: true })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();
  });

  it('selects a hovered tactical companion without a preview intercepting its click', () => {
    continueRun();
    const companion = screen.getByRole('button', { name: 'Preston Garvey, 1 star, cost 1', exact: true });
    const cell = companion.closest('[data-slot-location="board"]');
    fireEvent.mouseEnter(cell, { clientX: 200, clientY: 180 });
    const preview = screen.getByRole('tooltip', { name: 'Preston Garvey details' });
    expect(preview.style.pointerEvents).toBe('none');
    expect(document.querySelector('[data-unit-tooltip-backdrop]')).toBeNull();
    fireEvent.click(companion);
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(screen.getByRole('button', { name: 'Return to bench', exact: true })).toBeTruthy();
  });

  it('opens an explicit guide replay from menu Settings without starting or changing the saved run', () => {
    localStorage.removeItem('wt_tutorial_seen');
    const savedRun = localStorage.getItem('wt_save');
    render(<StrictMode><WastelandTactics /></StrictMode>);
    expect(screen.queryByRole('dialog', { name: 'Vault training guide' })).toBeNull();
    expect(screen.getByRole('button', { name: 'CONTINUE', exact: true }).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'SETTINGS', exact: true }));
    const replay = screen.getByRole('button', { name: 'REPLAY TUTORIAL', exact: true });
    replay.focus(); fireEvent.click(replay);
    const heading = screen.getByRole('heading', { name: 'Welcome to Vault 38.' });
    expect(document.activeElement).toBe(heading);
    act(() => { vi.advanceTimersByTime(35000); });
    expect(screen.queryByRole('button', { name: 'Finish campaign loading' })).toBeNull();
    expect(runCombat).not.toHaveBeenCalled();
    expect(localStorage.getItem('wt_save')).toBe(savedRun);
    fireEvent.keyDown(heading, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Vault training guide' })).toBeNull();
    expect(document.activeElement).toBe(replay);
    expect(localStorage.getItem('wt_save')).toBe(savedRun);
    expect(localStorage.getItem('wt_tutorial_seen')).toBe('1');
    fireEvent.click(screen.getByRole('button', { name: 'HOME', exact: true }));
    expect(screen.getByRole('button', { name: 'CONTINUE', exact: true }).disabled).toBe(false);
    expect(screen.queryByRole('button', { name: 'Finish campaign loading' })).toBeNull();
    expect(runCombat).not.toHaveBeenCalled();
  });

  it('keeps an already-open first-run tutorial paused when loading resets the session', () => {
    localStorage.removeItem('wt_tutorial_seen');
    continueRun();
    expect(screen.getByRole('heading', { name: 'Welcome to Vault 38.' })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(35000); });
    expect(screen.getByText('30s', { selector: '.wt-stat-value' })).toBeTruthy();
    expect(screen.getByText('PREP', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Next lesson', exact: true }));
    expect(screen.getByRole('heading', { name: 'Recruit your crew.' })).toBeTruthy();
    act(() => { vi.advanceTimersByTime(35000); });
    expect(screen.getByText('30s', { selector: '.wt-stat-value' })).toBeTruthy();
    expect(localStorage.getItem('wt_tutorial_seen')).toBeNull();
    expect(runCombat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Skip guide', exact: true }));
    expect(localStorage.getItem('wt_tutorial_seen')).toBe('1');
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('29s', { selector: '.wt-stat-value' })).toBeTruthy();
  });

  it('freezes the prep countdown behind Settings and resumes from the same time', () => {
    continueRun();
    act(() => { vi.advanceTimersByTime(15000); });
    expect(screen.getByText('15s', { selector: '.wt-stat-value' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    act(() => { vi.advanceTimersByTime(60000); });
    expect(screen.getByText('15s', { selector: '.wt-stat-value' })).toBeTruthy();
    expect(screen.getByText('PREP', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'ESC', exact: true }));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('14s', { selector: '.wt-stat-value' })).toBeTruthy();
  });

  it('returns a replayed guide to Settings without resuming the campaign clock', () => {
    continueRun();
    act(() => { vi.advanceTimersByTime(12000); });
    expect(screen.getByText('18s', { selector: '.wt-stat-value' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    const settingsDialog = screen.getByRole('dialog', { name: 'Settings', exact: true });
    const replay = screen.getByRole('button', { name: 'REPLAY TUTORIAL', exact: true });
    replay.focus(); fireEvent.click(replay);
    expect(screen.getByRole('heading', { name: 'Welcome to Vault 38.' })).toBe(document.activeElement);
    fireEvent.click(screen.getByRole('button', { name: 'Next lesson', exact: true }));
    act(() => { vi.advanceTimersByTime(35000); });
    expect(screen.getByText('18s', { selector: '.wt-stat-value' })).toBeTruthy();
    fireEvent.keyDown(screen.getByRole('heading', { name: 'Recruit your crew.' }), { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Vault training guide' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Settings', exact: true })).toBe(settingsDialog);
    expect(document.activeElement).toBe(replay);
    act(() => { vi.advanceTimersByTime(30000); });
    expect(screen.getByText('18s', { selector: '.wt-stat-value' })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'ESC', exact: true }));
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('17s', { selector: '.wt-stat-value' })).toBeTruthy();
  });

  it('cancels and confirms menu exit in the paused app without a blocking browser dialog', () => {
    const nativeConfirm = vi.spyOn(window, 'confirm').mockImplementation(() => { throw new Error('Native confirmation must not block the game.'); });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Pause game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'MENU', exact: true }));
    const dialog = screen.getByRole('alertdialog', { name: 'Return to menu?' });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Keep playing' }));
    act(() => { vi.advanceTimersByTime(60000); });
    expect(screen.getByText('30s', { selector: '.wt-stat-value' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep playing' }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    const badge = screen.getByText('PAUSED', { selector: '.wt-phase-badge' });
    expect(badge.closest('[data-phase]')?.dataset.phase).toBe('prep');
    expect(screen.getByRole('button', { name: 'Resume game' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'MENU', exact: true }));
    fireEvent.keyDown(screen.getByRole('button', { name: 'Keep playing' }), { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Return to menu', exact: true }));
    fireEvent.keyDown(screen.getByRole('alertdialog'), { key: 'Escape' });
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'MENU', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'MENU', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to menu', exact: true }));
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(screen.getByRole('button', { name: 'CONTINUE', exact: true })).toBeTruthy();
    expect(localStorage.getItem('wt_save')).not.toBeNull();
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(runCombat).not.toHaveBeenCalled();
    expect(dialog.isConnected).toBe(false);
  });

  it('pauses the real combat engine behind Settings and preserves a manual pause after closing it', async () => {
    const actual = await vi.importActual('../systems/combat.js');
    vi.mocked(runCombat).mockImplementationOnce((...args) => actual.runCombat(...args));
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    const { isPaused } = vi.mocked(runCombat).mock.calls[0][2];
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('59s')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    expect(isPaused()).toBe(true);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByText('59s')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'ESC', exact: true }));
    expect(isPaused()).toBe(false);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(screen.getByText('58s')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pause game' }));
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'ESC', exact: true }));
    expect(isPaused()).toBe(true);
    act(() => { vi.advanceTimersByTime(5000); });
    expect(screen.getByText('58s')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Resume game' }));
    expect(isPaused()).toBe(false);
  });

  it('deploys a selected reserve through the explicit action and sends it to combat', () => {
    const bench = Array(9).fill(null); bench[0] = savedUnit('sturges');
    patchSave({ bench, board: Array(14).fill(null) });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Sturges, 1 star, cost 1', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Deploy to board' }));
    expect(document.querySelector('[data-slot-location="board"][data-slot-index="10"] [data-unit-uid="saved-sturges"]')).toBeTruthy();
    expect(document.querySelector('[data-slot-location="bench"][data-slot-index="0"] [data-unit-uid]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    expect(runCombat).toHaveBeenCalledOnce();
    expect(vi.mocked(runCombat).mock.calls[0][0][0]).toMatchObject({ id: 'sturges', position: 10 });
  });

  it.each(['next pointer gesture', 'next keyboard gesture', 'same-gesture click'])('resolves post-drag input correctly for %s after a reserve reaches the3Dcanvas', async gesture => {
    const bench = Array(9).fill(null); bench[0] = savedUnit('sturges');
    patchSave({ bench });
    localStorage.setItem('wt_campaign_view', '3d');
    continueRun();
    await act(async () => {});
    const canvas = screen.getByLabelText('Campaign drop surface');
    const descriptor = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    Object.defineProperty(document, 'elementFromPoint', { configurable: true, value: () => canvas });
    try {
      const reserve = screen.getByRole('button', { name: 'Sturges, 1 star, cost 1', exact: true });
      fireEvent(reserve, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 10, clientY: 10 }));
      fireEvent(document, new MouseEvent('pointermove', { bubbles: true, clientX: 300, clientY: 200 }));
      fireEvent(canvas, new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 300, clientY: 200 }));
      expect(document.querySelector('[data-slot-location="board"][data-slot-index="10"] [data-unit-uid="saved-sturges"]')).toBeTruthy();
      expect(screen.getByRole('region', { name: 'Players' })).toBeTruthy();
      expect(screen.queryByRole('region', { name: /unit information/ })).toBeNull();
      if (gesture === 'same-gesture click') {
        // A synthesized drag click stays suppressed before a new pointerdown
        // or keydown starts the player's next intentional gesture.
        fireEvent.click(screen.getByRole('button', { name: 'Sturges, 1 star, cost 1', exact: true }));
        expect(screen.getByRole('region', { name: 'Players' })).toBeTruthy();
        expect(screen.queryByRole('button', { name: 'Return to bench' })).toBeNull();
        return;
      }
      const deployed = screen.getByRole('button', { name: 'Preston Garvey, 1 star, cost 1', exact: true });
      if (gesture === 'next keyboard gesture') fireEvent.keyDown(deployed, { key: 'Enter' });
      else {
        fireEvent(deployed, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 400, clientY: 100 }));
        fireEvent(deployed, new MouseEvent('pointerup', { bubbles: true, button: 0, clientX: 400, clientY: 100 }));
        fireEvent.click(deployed);
      }
      expect(screen.getByRole('button', { name: 'Return to bench' })).toBeTruthy();
      expect(screen.queryByRole('region', { name: 'Players' })).toBeNull();
      expect(screen.getByRole('region', { name: 'Preston Garvey unit information' })).toBeTruthy();
    } finally {
      if (descriptor) Object.defineProperty(document, 'elementFromPoint', descriptor);
      else delete document.elementFromPoint;
    }
  });

  it('returns a selected deployed unit to the first free reserve slot', () => {
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Preston Garvey, 1 star, cost 1', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to bench' }));
    expect(document.querySelector('[data-slot-location="board"][data-slot-index="3"] [data-unit-uid]')).toBeNull();
    expect(document.querySelector('[data-slot-location="bench"][data-slot-index="0"] [data-unit-uid="saved-preston"]')).toBeTruthy();
  });

  it('explains why returning to a full reserve is blocked without removing either unit', () => {
    patchSave({ bench: Array.from({ length: 9 }, (_, index) => ({ ...savedUnit('sturges'), uid: `reserve-${index}` })) });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Preston Garvey, 1 star, cost 1', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to bench' }));
    expect(screen.getByText(/Bench full.*before returning this unit/)).toBeTruthy();
    expect(document.querySelector('[data-slot-location="board"][data-slot-index="3"] [data-unit-uid="saved-preston"]')).toBeTruthy();
    expect(document.querySelectorAll('[data-slot-location="bench"] [data-unit-uid]')).toHaveLength(9);
  });

  it('explains a full deployment and allows the reserve after buying a higher unit cap', () => {
    const board = Array(14).fill(null);
    board[0] = savedUnit('preston'); board[1] = savedUnit('curie'); board[2] = savedUnit('cade');
    const bench = Array(9).fill(null); bench[0] = savedUnit('sturges');
    patchSave({ board, bench, level: 3, gold: 10, xp: 0, xpNeeded: 4 });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Sturges, 1 star, cost 1', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Deploy to board' }));
    expect(screen.getByText(/Deployment full: level 3/)).toBeTruthy();
    expect(document.querySelector('[data-slot-location="bench"][data-slot-index="0"] [data-unit-uid]')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /BUY XP/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Deploy to board' }));
    expect(document.querySelector('[data-slot-location="board"][data-slot-index="10"] [data-unit-uid="saved-sturges"]')).toBeTruthy();
    expect(errors.mock.calls.some(args => args.join(' ').includes('Cannot update a component'))).toBe(false);
  });

  it('rolls the shared shop once per reroll even under StrictMode updater checks', () => {
    const costs = vi.spyOn(gameConstants, 'getRandomCost');
    continueRun();
    costs.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /REROLL/ }));
    expect(costs).toHaveBeenCalledTimes(5);
  });

  it('completes an equipped component when all three item slots are occupied', () => {
    const board = Array(14).fill(null);
    board[3] = { ...savedUnit('preston'), items: ['fusion_cell', 'power_armor', 'super_stimpak'] };
    patchSave({ board, itemInventory: ['fusion_cell'] });
    continueRun();
    fireEvent.click(screen.getByTitle(/^Fusion Core .*Combines into:/));
    fireEvent.click(screen.getByRole('button', { name: 'Preston Garvey, 1 star, cost 1', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    expect(vi.mocked(runCombat).mock.calls[0][0][0].items).toEqual(['power_armor', 'super_stimpak', 'gauss_rifle']);
  });

  it('shows and equips recovered completed items from the inventory', () => {
    patchSave({ itemInventory: ['gauss_rifle'] });
    continueRun();
    fireEvent.click(screen.getByTitle(/^Gauss Rifle \(/));
    fireEvent.click(screen.getByRole('button', { name: 'Preston Garvey, 1 star, cost 1', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    expect(vi.mocked(runCombat).mock.calls[0][0][0].items).toEqual(['gauss_rifle']);
  });

  it('preserves destination gear through a chained3-star upgrade and returns every overflow item', () => {
    const board = Array(14).fill(null);
    board[3] = { ...savedUnit('preston'), uid: 'board-veteran', stars: 2, items: ['gauss_rifle', 'power_armor', 'super_stimpak'] };
    const bench = Array(9).fill(null);
    bench[0] = { ...savedUnit('preston'), uid: 'reserve-veteran', stars: 2, items: ['combat_rifle'] };
    bench[1] = { ...savedUnit('preston'), uid: 'reserve-one', items: ['stimpak'] };
    bench[2] = { ...savedUnit('preston'), uid: 'reserve-two', items: ['fusion_cell'] };
    seedShop({ board, bench });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Buy Preston Garvey from shop slot 1 for 1 caps' }));
    expect(screen.getByRole('button', { name: 'Preston Garvey, 3 star, cost 1' })).toBeTruthy();
    const saved = saveFromSettings();
    expect(saved.board[3]).toMatchObject({ stars: 3, items: ['gauss_rifle', 'power_armor', 'super_stimpak'] });
    expect(saved.bench.every(unit => !unit)).toBe(true);
    expect(saved.itemInventory.sort()).toEqual(['combat_rifle', 'fusion_cell', 'stimpak']);
    expect(saved.gold).toBe(9);
  });

  it('buys a board upgrade with a full reserve without requiring an unused reserve slot', () => {
    const board = Array(14).fill(null);
    board[3] = { ...savedUnit('preston'), uid: 'board-one' }; board[4] = { ...savedUnit('preston'), uid: 'board-two' };
    const bench = Array.from({ length: 9 }, (_, index) => ({ ...savedUnit('sturges'), uid: `reserve-${index}` }));
    seedShop({ board, bench });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Buy Preston Garvey from shop slot 1 for 1 caps' }));
    const saved = saveFromSettings();
    expect(saved.board[3]).toMatchObject({ id: 'preston', stars: 2 });
    expect(saved.board[4]).toBeNull();
    expect(saved.bench.filter(Boolean)).toHaveLength(9);
    expect(saved.shop[0]).toBeNull();
    expect(saved.gold).toBe(9);
  });

  it('does not count deployed copies toward a reserve-only purchase upgrade during combat', () => {
    const bench = Array.from({ length: 9 }, (_, index) => ({ ...savedUnit(index === 0 ? 'preston' : 'sturges'), uid: `reserve-${index}` }));
    seedShop({ bench });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Buy Preston Garvey from shop slot 1 for 1 caps' }));
    expect(screen.getByText(/Bench full.*deployed units stay in combat/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Preston Garvey, 2 star, cost 1' })).toBeNull();
    const saved = saveFromSettings();
    expect(saved.board[3]).toMatchObject({ id: 'preston', stars: 1 });
    expect(saved.bench[0]).toMatchObject({ id: 'preston', stars: 1 });
    expect(saved.shop[0]).toMatchObject({ id: 'preston', stars: 1 });
    expect(saved.gold).toBe(10);
  });

  it('keeps a saved checkpoint, opponent holdings, shop reservations and permanent scaling across MENU and CONTINUE', () => {
    const board = Array(14).fill(null);
    board[3] = { ...savedUnit('sole-survivor'), scalingBonus: { atk: 25, hp: 250, def: 5 } };
    const ghosts = [{ id: 3, name: 'Railroad Agent', preferredTraits: ['Railroad', 'Sniper'], board: [{ id: 'deacon', stars: 2, boughtRound: 2, items: [] }], hp: 70, level: 4, alive: true }];
    const pool = initPool(); pool.preston = 0;
    seedShop({ board, ghostPlayers: ghosts, pool });
    continueRun();
    const checkpoint = saveFromSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'MENU', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to menu', exact: true }));
    expect(JSON.parse(localStorage.getItem('wt_save'))).toEqual(checkpoint);
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
    const reloaded = saveFromSettings();
    expect(reloaded.board).toEqual(checkpoint.board);
    expect(reloaded.pool).toEqual(checkpoint.pool);
    expect(reloaded.shop).toEqual(checkpoint.shop);
    expect(reloaded.ghostPlayers).toEqual(checkpoint.ghostPlayers);
  });

  it('does not draft an opponent army twice when continuing a checkpoint saved during combat', () => {
    const ghosts = [{ id: 3, name: 'Railroad Agent', preferredTraits: ['Railroad', 'Sniper'], board: [], hp: 100, level: 3, alive: true }];
    seedShop({ ghostPlayers: ghosts });
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    const checkpoint = saveFromSettings();
    expect(checkpoint.ghostPlayers[0].board).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
    fireEvent.click(screen.getByRole('button', { name: 'MENU', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Return to menu', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    const reloaded = saveFromSettings();
    expect(reloaded.ghostPlayers).toEqual(checkpoint.ghostPlayers);
    expect(reloaded.pool).toEqual(checkpoint.pool);
  });

  it('preserves a legitimate zero-caps save and aborts combat when the campaign unmounts', () => {
    patchSave({ gold: 0 });
    const view = continueRun();
    expect(screen.getByRole('button', { name: /BUY XP/ }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /REROLL/ }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    const { signal } = vi.mocked(runCombat).mock.calls[0][2];
    expect(signal.aborted).toBe(false);
    view.unmount();
    expect(signal.aborted).toBe(true);
  });

  it('cancels a pending boss launch when the campaign unmounts', async () => {
    patchSave({ round: 7 });
    const view = continueRun();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true })); });
    expect(screen.getByRole('button', { name: 'Skip boss intro' })).toBeTruthy();
    expect(runCombat).not.toHaveBeenCalled();
    view.unmount();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(runCombat).not.toHaveBeenCalled();
  });

  it('starts a skipped boss introduction once and cancels its former countdown', async () => {
    patchSave({ round: 7 });
    continueRun();
    await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true })); });
    fireEvent.click(screen.getByRole('button', { name: 'Skip boss intro' }));
    expect(runCombat).toHaveBeenCalledOnce();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(runCombat).toHaveBeenCalledOnce();
  });
});

describe('complete recruitment shop lock', () => {
  it('holds all offers and purchased null slots through repeated real combat round transitions without pool drift', async () => {
    seedReservedShop();
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Buy Curie from shop slot 2 for 1 caps' }));
    const held = saveFromSettings();
    expect(held.shop[1]).toBeNull();
    const costs = vi.spyOn(gameConstants, 'getRandomCost');
    for (let completed = 1; completed <= 2; completed++) {
      await useWinningCombat();
      fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
      // Locking during combat must reach the already-running engine callback.
      if (completed === 1) fireEvent.click(screen.getByRole('button', { name: 'Lock shop', exact: true }));
      costs.mockClear();
      act(() => { vi.advanceTimersByTime(2500); });
      expect(screen.getByText('PREP', { selector: '.wt-phase-badge' })).toBeTruthy();
      expect(costs).not.toHaveBeenCalled();
      const next = saveFromSettings();
      expect(next.round).toBe(held.round + completed);
      expect(next.shopLocked).toBe(true);
      expect(next.shop).toEqual(held.shop);
      expect(next.pool).toEqual(held.pool);
    }
  });

  it('unlocks the next automatic round roll and returns the held offers exactly once', async () => {
    seedReservedShop({ shopLocked: true });
    continueRun();
    const before = saveFromSettings();
    fireEvent.click(screen.getByRole('button', { name: 'Unlock shop', exact: true }));
    await useWinningCombat();
    fireEvent.click(screen.getByRole('button', { name: 'FIGHT', exact: true }));
    const costs = vi.spyOn(gameConstants, 'getRandomCost');
    act(() => { vi.advanceTimersByTime(2500); });
    const next = saveFromSettings();
    expect(costs).toHaveBeenCalledTimes(5);
    expect(next.shopLocked).toBe(false);
    expect(next.shop.every(unit => unit && !before.shop.some(previous => previous?.uid === unit.uid))).toBe(true);
    const expected = { ...before.pool };
    before.shop.forEach(unit => { if (unit) expected[unit.id]++; });
    next.shop.forEach(unit => { if (unit) expected[unit.id]--; });
    expect(next.pool).toEqual(expected);
  });

  it('charges two caps for one complete paid refresh, clears the lock and never returns a purchased copy to the pool', () => {
    seedReservedShop();
    continueRun();
    fireEvent.click(screen.getByRole('button', { name: 'Buy Curie from shop slot 2 for 1 caps' }));
    fireEvent.click(screen.getByRole('button', { name: 'Lock shop', exact: true }));
    const before = saveFromSettings();
    const costs = vi.spyOn(gameConstants, 'getRandomCost');
    fireEvent.click(screen.getByRole('button', { name: 'REROLL shop for 2 caps' }));
    const after = saveFromSettings();
    expect(costs).toHaveBeenCalledTimes(5);
    expect(after.gold).toBe(before.gold - 2);
    expect(after.shopLocked).toBe(false);
    expect(after.shop).toHaveLength(5);
    expect(after.shop.every(unit => unit && !before.shop.some(previous => previous?.uid === unit.uid))).toBe(true);
    expect(after.bench).toEqual(before.bench);
    const expected = { ...before.pool };
    before.shop.forEach(unit => { if (unit) expected[unit.id]++; });
    after.shop.forEach(unit => { if (unit) expected[unit.id]--; });
    expect(after.pool).toEqual(expected);
  });

  it('keeps a locked shop unchanged when a refresh shortcut cannot afford its cost', () => {
    seedReservedShop({ gold: 1, shopLocked: true });
    continueRun();
    const before = saveFromSettings();
    fireEvent.keyDown(document.body, { key: 'D' });
    const after = saveFromSettings();
    expect(after.shopLocked).toBe(true);
    expect(after.gold).toBe(1);
    expect(after.shop).toEqual(before.shop);
    expect(after.pool).toEqual(before.pool);
  });

  it('loads legacy card locks as one lock, saves and reloads the boolean, and starts a new run unlocked', () => {
    seedReservedShop({ version: 2, shopLocked: [false, true, false, false, false] });
    continueRun();
    expect(screen.getByRole('button', { name: 'Unlock shop', exact: true }).getAttribute('aria-pressed')).toBe('true');
    const checkpoint = saveFromSettings();
    expect(checkpoint.version).toBe(3); expect(checkpoint.shopLocked).toBe(true);
    const menu = () => {
      fireEvent.click(screen.getByRole('button', { name: 'Open settings' }));
      fireEvent.click(screen.getByRole('button', { name: 'MENU', exact: true }));
      fireEvent.click(screen.getByRole('button', { name: 'Return to menu', exact: true }));
    };
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'CONTINUE', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
    const restored = saveFromSettings();
    expect(restored.shopLocked).toBe(true);
    expect(restored.shop).toEqual(checkpoint.shop);
    expect(restored.pool).toEqual(checkpoint.pool);
    menu();
    fireEvent.click(screen.getByRole('button', { name: 'START', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Finish campaign loading' }));
    expect(screen.getByRole('button', { name: 'Lock shop', exact: true }).getAttribute('aria-pressed')).toBe('false');
    expect(saveFromSettings().shopLocked).toBe(false);
  });
});
