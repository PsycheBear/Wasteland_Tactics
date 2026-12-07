import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PracticeRoom from '../components/PracticeRoom.jsx';
import { createPracticeState } from '../systems/practice.js';
import { encodePractice, decodePractice } from '../lib/practiceCodec.js';

const STORE = 'wt_practice_v1';
const current = () => decodePractice(JSON.parse(localStorage.getItem(STORE)).current);
const cell = (row, col) => screen.getByRole('button', { name: new RegExp(`^Deployment row ${row + 1} column ${col + 1}:`) });
const bench = index => screen.getByRole('button', { name: new RegExp(`^Bench slot ${index + 1}:`) });
const fresh = options => createPracticeState({ seed: 33, gold: 100, level: 6, timerLimit: 60, board: [{ unitId: 'preston', row: 2, col: 3 }], bench: ['curie'], inventory: ['fusion_cell', 'fusion_cell'], ...options });
const renderScenario = (state = fresh(), props = {}) => {
  localStorage.setItem(STORE, JSON.stringify({ current: encodePractice(state), baseline: encodePractice(state) }));
  return render(<PracticeRoom onNavigate={vi.fn()} onSendToLab={vi.fn()} {...props} />);
};

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', window.location.pathname); });
afterEach(() => { cleanup(); vi.useRealTimers(); });

describe('Practice Room integration', () => {
  it('buys with a hotkey, deploys a reserve, and combines equipped inventory components', () => {
    renderScenario();
    const before = current();
    fireEvent.keyDown(window, { key: '1' });
    expect(current().stats.bought).toBe(1);
    expect(current().gold).toBeLessThan(before.gold);
    fireEvent.click(bench(0));
    fireEvent.click(cell(0, 0));
    expect(current().board[0].unitId).toBe('curie');
    fireEvent.click(cell(0, 0));
    fireEvent.click(screen.getByRole('button', { name: 'Equip Fusion Core from inventory slot 1' }));
    fireEvent.click(screen.getByRole('button', { name: 'Equip Fusion Core from inventory slot 1' }));
    expect(current().board[0].items).toEqual(['gauss_rifle']);
    expect(screen.getByRole('button', { name: 'Unequip Gauss Rifle' })).toBeTruthy();
  });

  it('drags a shop offer directly onto the board and buys exactly one copy', () => {
    renderScenario();
    const before = current();
    const expected = before.shop[0];
    const transfer = { data: {}, setData(type, data) { this.data[type] = data; }, getData(type) { return this.data[type] || ''; } };
    const offer = screen.getByRole('button', { name: /^Buy .+ from shop slot 1 for/ });
    fireEvent.dragStart(offer, { dataTransfer: transfer });
    fireEvent.drop(cell(0, 2), { dataTransfer: transfer });
    expect(current().board[2].unitId).toBe(expected);
    expect(current().shop[0]).toBeNull();
    expect(current().stats.bought).toBe(1);
  });

  it('expires a timed drill, locks gameplay, and restores the exact shop when restarting', () => {
    vi.useFakeTimers();
    renderScenario(fresh({ timerLimit: 1 }));
    const baseline = current();
    fireEvent.click(screen.getByRole('button', { name: 'Start drill' }));
    expect(screen.getByRole('spinbutton', { name: 'Practice caps' }).disabled).toBe(true);
    act(() => vi.advanceTimersByTime(1000));
    expect(screen.getByRole('button', { name: 'Drill complete' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: /Reroll · 2 caps/ }).disabled).toBe(true);
    fireEvent.keyDown(window, { key: 'd' });
    expect(screen.getByRole('alert').textContent).toContain('drill is complete');
    expect(current().gold).toBe(baseline.gold);
    fireEvent.click(screen.getByRole('button', { name: 'Restart scenario' }));
    expect(current()).toEqual(baseline);
    expect(screen.getByRole('button', { name: 'Start drill' }).disabled).toBe(false);
  });

  it('saves custom keys separately and ignores gameplay keys while editing a field', () => {
    renderScenario();
    fireEvent.change(screen.getByRole('textbox', { name: 'Buy slot 1 key' }), { target: { value: 'q' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save keybindings' }));
    expect(JSON.parse(localStorage.getItem('wt_practice_keys_v1')).buy1).toBe('q');
    fireEvent.keyDown(screen.getByRole('spinbutton', { name: 'Practice caps' }), { key: 'q' });
    expect(current().stats.bought).toBe(0);
    fireEvent.keyDown(window, { key: '1' });
    expect(current().stats.bought).toBe(0);
    fireEvent.keyDown(window, { key: 'q' });
    expect(current().stats.bought).toBe(1);
  });

  it('shares complete state, rejects invalid imports, and imports a different scenario paused', () => {
    renderScenario();
    fireEvent.click(screen.getByRole('button', { name: 'Share scenario' }));
    const link = screen.getByRole('textbox', { name: 'Practice link or code' }).value;
    expect(decodePractice(link)).toEqual(current());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close' }));
    fireEvent.click(screen.getByRole('button', { name: 'Import scenario' }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Practice link or code' }), { target: { value: 'bad code' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load scenario' }));
    expect(within(screen.getByRole('dialog')).getByRole('alert')).toBeTruthy();
    const replacement = fresh({ seed: 998, gold: 31, board: [{ unitId: 'cait', row: 0, col: 5 }] });
    replacement.timer.running = true;
    fireEvent.change(screen.getByRole('textbox', { name: 'Practice link or code' }), { target: { value: encodePractice(replacement) } });
    fireEvent.click(screen.getByRole('button', { name: 'Load scenario' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(current()).toMatchObject({ seed: 998, gold: 31, timer: { running: false } });
    expect(cell(0, 5).getAttribute('aria-label')).toContain('Cait');
  });

  it('hands the strongest deployed copy of each unit to the Battle Lab', () => {
    const send = vi.fn();
    renderScenario(fresh({ board: [{ unitId: 'preston', row: 1, col: 1 }, { unitId: 'preston', row: 3, col: 5, stars: 2 }, { unitId: 'sturges', row: 0, col: 3 }] }), { onSendToLab: send });
    fireEvent.click(screen.getByRole('button', { name: 'Test squad in Battle Lab' }));
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0][0]).toHaveLength(2);
    expect(send.mock.calls[0][0].find(unit => unit.unitId === 'preston')).toMatchObject({ stars: 2, row: 3, col: 5 });
  });
});
