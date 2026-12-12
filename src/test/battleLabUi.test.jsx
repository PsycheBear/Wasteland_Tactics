import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BattleLab from '../components/BattleLab.jsx';
import { createLabUnit } from '../data/battleLabPresets.js';
import { decodeLabConfig, encodeLabConfig } from '../lib/battleLabCodec.js';

const STORE_KEY = 'wt_battle_lab_v1';
const unit = (unitId, row, col, side = 'blue') => createLabUnit(unitId, row, col, { id: `${side}-${unitId}`, stars: 2 });
const config = () => ({ blue: [unit('cait', 0, 3)], red: [unit('danse', 0, 3, 'red')], seed: 42 });
const savedConfig = () => decodeLabConfig(localStorage.getItem(STORE_KEY));
const cell = (side, row, col) => screen.getByRole('button', { name: new RegExp(`^${side} row ${row + 1} column ${col + 1}:`) });
const deployed = (side, unitId) => savedConfig()[side].find(entry => entry.unitId === unitId);

class LabWorker {
  static instances = [];
  constructor() { this.postMessage = vi.fn(); this.terminate = vi.fn(); LabWorker.instances.push(this); }
  complete(result) { this.onmessage({ data: { result } }); }
}

function report() {
  const blue = { uid: 'blue-cait', id: 'cait', side: 'blue', stars: 2, damage: 1000, physical: 700, magic: 200, true: 100, healing: 50, tanking: 800, kills: 1 };
  const red = { uid: 'red-danse', id: 'danse', side: 'red', stars: 2, damage: 800, physical: 500, magic: 300, true: 0, healing: 0, tanking: 1000, kills: 0 };
  return {
    iterations: 100, wins: { blue: 65, red: 30, draw: 5 }, winRate: { blue: 0.65, red: 0.3, draw: 0.05 }, meanDuration: 1,
    units: [blue, red],
    representative: {
      duration: 1, winner: 'blue', units: [blue, red], events: [{ time: 1, text: 'Cait defeats Paladin Danse.' }],
      frames: [
        { time: 0, units: [{ ...blue, row: 4, col: 3, hp: 1000, maxHp: 1000, ap: 0, alive: true }, { ...red, row: 3, col: 3, hp: 1000, maxHp: 1000, ap: 0, alive: true }] },
        { time: 1, units: [{ ...blue, row: 3, col: 3, hp: 200, maxHp: 1000, ap: 30, alive: true }, { ...red, row: 3, col: 2, hp: 0, maxHp: 1000, ap: 0, alive: false }] },
      ],
    },
  };
}

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, '', window.location.pathname);
  LabWorker.instances = [];
  vi.stubGlobal('Worker', LabWorker);
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

function renderSaved(value = config()) {
  localStorage.setItem(STORE_KEY, encodeLabConfig(value));
  return render(<BattleLab onCampaign={vi.fn()} />);
}

describe('Team Planner squad editing', () => {
  it('offers a starter lineup and opens Loadout Lab with or without a unit', () => {
    const onBenchmark = vi.fn();
    render(<BattleLab onBenchmark={onBenchmark} />);
    expect(screen.getByRole('heading', { name: 'Team Planner' })).toBeTruthy();
    expect(screen.getByLabelText('Matchup preset').value).toBe('first-contact');
    expect(screen.queryByLabelText('Random seed')).toBeNull();
    const details = within(screen.getByRole('complementary', { name: 'Squad details' }));
    fireEvent.click(details.getByRole('button', { name: 'Loadout Lab' }));
    expect(onBenchmark).toHaveBeenCalledWith();
    fireEvent.click(screen.getByRole('button', { name: 'Inspect Curie' }));
    fireEvent.click(screen.getByRole('button', { name: 'Analyze this loadout' }));
    expect(onBenchmark).toHaveBeenCalledWith(expect.objectContaining({ unitId: 'curie', stars: 2, items: ['stimpak'] }));
    fireEvent.click(screen.getByRole('button', { name: 'Lineup' }));
    expect(screen.getByRole('heading', { name: 'Blue lineup' })).toBeTruthy();
  });

  it('builds a matchup from empty boards and switches the inspector with the squad', () => {
    renderSaved();
    fireEvent.change(screen.getByLabelText('Matchup preset'), { target: { value: 'empty' } });
    expect(savedConfig()).toEqual({ seed: 42, blue: [], red: [] });
    fireEvent.click(screen.getByRole('button', { name: 'Add Cait to blue' }));
    fireEvent.click(screen.getByRole('button', { name: 'Red · 0/8' }));
    expect(screen.getByRole('heading', { name: 'Red lineup' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Simulate 100 battles' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Add Dogmeat to red' }));
    expect(screen.getByRole('button', { name: 'Simulate 100 battles' }).disabled).toBe(false);
    expect(deployed('blue', 'cait')).toBeTruthy();
    expect(deployed('red', 'dogmeat')).toBeTruthy();
  });

  it('moves a selected unit, edits stars and gear, and persists a valid shareable loadout', () => {
    renderSaved();
    fireEvent.click(cell('blue', 0, 3));
    expect(screen.getByRole('heading', { name: 'Cait' })).toBeTruthy();
    fireEvent.click(cell('blue', 1, 2));
    expect(deployed('blue', 'cait')).toMatchObject({ row: 1, col: 2 });
    expect(cell('blue', 0, 3).getAttribute('aria-label')).toContain('empty');

    fireEvent.click(cell('blue', 1, 2));
    fireEvent.click(screen.getByRole('button', { name: 'Set Cait to 3 stars' }));
    fireEvent.click(screen.getByRole('button', { name: 'Equip item slot 1' }));
    fireEvent.click(screen.getByRole('button', { name: /Power Armor Frame/ }));
    expect(deployed('blue', 'cait')).toMatchObject({ stars: 3, items: ['power_armor'] });
    expect(screen.getByRole('button', { name: 'Set Cait to 3 stars' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Remove Power Armor Frame from Cait' }));
    expect(deployed('blue', 'cait').items).toEqual([]);
  });

  it('switches the inspected unit on occupied clicks and swaps positions only when dragging', () => {
    const value = config();
    value.blue.push(unit('strong', 0, 4));
    renderSaved(value);
    fireEvent.click(cell('blue', 0, 3));
    fireEvent.click(cell('blue', 0, 4));
    expect(screen.getByRole('heading', { name: 'Strong' })).toBeTruthy();
    expect(deployed('blue', 'cait')).toMatchObject({ row: 0, col: 3 });
    expect(deployed('blue', 'strong')).toMatchObject({ row: 0, col: 4 });
    fireEvent.click(cell('blue', 0, 4));
    expect(screen.queryByRole('heading', { name: 'Strong' })).toBeNull();

    const transfer = { data: {}, setData(type, data) { this.data[type] = data; }, getData(type) { return this.data[type]; } };
    fireEvent.dragStart(cell('blue', 0, 3), { dataTransfer: transfer });
    fireEvent.drop(cell('blue', 0, 4), { dataTransfer: transfer });
    expect(deployed('blue', 'cait')).toMatchObject({ row: 0, col: 4 });
    expect(deployed('blue', 'strong')).toMatchObject({ row: 0, col: 3 });
    expect(savedConfig().blue.length).toBe(2);
    fireEvent.click(cell('blue', 0, 3));
    expect(screen.getByRole('heading', { name: 'Strong' })).toBeTruthy();
    expect(deployed('blue', 'strong')).toMatchObject({ row: 0, col: 3 });
  });

  it('selects an already deployed roster member and enforces the eight-unit squad cap', () => {
    const value = config();
    value.blue = ['cait', 'strong', 'dogmeat', 'maccready', 'kellogg', 'preston', 'ronnie', 'sturges']
      .map((id, index) => unit(id, Math.floor(index / 7), index % 7));
    renderSaved(value);
    fireEvent.click(screen.getByRole('button', { name: 'Add Cait to blue' }));
    expect(screen.getByRole('heading', { name: 'Cait' })).toBeTruthy();
    expect(savedConfig().blue.length).toBe(8);
    fireEvent.click(screen.getByRole('button', { name: 'Add Moira Brown to blue' }));
    expect(screen.getByRole('alert').textContent).toContain('up to 8 unique units');
    expect(savedConfig().blue.length).toBe(8);
  });

  it('rejects a cross-squad move or swap that would duplicate a roster member', () => {
    const value = config();
    value.red.push(unit('cait', 0, 4, 'red'));
    renderSaved(value);
    const transfer = { data: {}, setData(type, data) { this.data[type] = data; }, getData(type) { return this.data[type]; } };
    fireEvent.dragStart(cell('blue', 0, 3), { dataTransfer: transfer });
    fireEvent.drop(cell('red', 0, 3), { dataTransfer: transfer });
    expect(screen.getByRole('alert').textContent).toContain('only one of each unit');
    expect(deployed('blue', 'cait')).toMatchObject({ row: 0, col: 3 });
    expect(deployed('red', 'danse')).toMatchObject({ row: 0, col: 3 });
    expect(savedConfig().red.length).toBe(2);
  });

  it('rejects a cross-squad swap if the returning unit already exists in the source squad', () => {
    const value = config();
    value.blue.push(unit('strong', 0, 4));
    value.red.push(unit('strong', 0, 4, 'red'));
    renderSaved(value);
    const transfer = { data: {}, setData(type, data) { this.data[type] = data; }, getData(type) { return this.data[type]; } };
    fireEvent.dragStart(cell('blue', 0, 3), { dataTransfer: transfer });
    fireEvent.drop(cell('red', 0, 4), { dataTransfer: transfer });
    expect(screen.getByRole('alert').textContent).toContain('swap would duplicate');
    expect(savedConfig().blue.map(entry => entry.unitId).sort()).toEqual(['cait', 'strong']);
    expect(savedConfig().red.map(entry => entry.unitId).sort()).toEqual(['danse', 'strong']);
  });

  it('keeps the Sole Survivor at its supported star level so saving and sharing remain valid', () => {
    const value = config();
    value.blue = [unit('sole-survivor', 0, 3)];
    renderSaved(value);
    fireEvent.click(cell('blue', 0, 3));
    expect(screen.getByRole('button', { name: 'Set Sole Survivor to 2 stars' }).disabled).toBe(true);
    expect(screen.getByRole('button', { name: 'Set Sole Survivor to 3 stars' }).disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Set Sole Survivor to 3 stars' }));
    expect(deployed('blue', 'sole-survivor').stars).toBe(1);
    fireEvent.click(screen.getByRole('button', { name: 'Share matchup' }));
    expect(decodeLabConfig(screen.getByRole('textbox', { name: 'Matchup link or code' }).value).blue[0].stars).toBe(1);
  });
});

describe('Team Planner import and sharing', () => {
  it('round-trips edited squads and seed through a shared link', () => {
    renderSaved();
    fireEvent.click(screen.getByRole('button', { name: 'Battle settings' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Random seed' }), { target: { value: '987' } });
    fireEvent.click(screen.getByRole('button', { name: 'Share matchup' }));
    const code = screen.getByRole('textbox', { name: 'Matchup link or code' }).value;
    expect(decodeLabConfig(code)).toEqual(savedConfig());
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Close', exact: true }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear blue' }));
    expect(savedConfig().blue).toEqual([]);
    fireEvent.click(screen.getByRole('button', { name: 'Import', exact: true }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Matchup link or code' }), { target: { value: code } });
    fireEvent.click(screen.getByRole('button', { name: 'Load matchup' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(savedConfig()).toEqual(decodeLabConfig(code));
  });

  it('leaves the current boards intact when an import is invalid, then accepts a valid replacement', () => {
    renderSaved();
    const before = savedConfig();
    fireEvent.click(screen.getByRole('button', { name: 'Import', exact: true }));
    fireEvent.change(screen.getByRole('textbox', { name: 'Matchup link or code' }), { target: { value: '#lab=not-a-valid-code' } });
    fireEvent.click(screen.getByRole('button', { name: 'Load matchup' }));
    expect(within(screen.getByRole('dialog')).getByRole('alert').textContent).toContain('could not be read');
    expect(savedConfig()).toEqual(before);
    const replacement = { blue: [unit('curie', 3, 0)], red: [unit('dogmeat', 0, 6, 'red')], seed: 7 };
    fireEvent.change(screen.getByRole('textbox', { name: 'Matchup link or code' }), { target: { value: encodeLabConfig(replacement) } });
    fireEvent.click(screen.getByRole('button', { name: 'Load matchup' }));
    expect(savedConfig().seed).toBe(7);
    expect(deployed('blue', 'curie')).toMatchObject({ row: 3, col: 0 });
  });

  it('prefers a shared URL over the local lab save and recovers from damaged local data', () => {
    localStorage.setItem(STORE_KEY, 'corrupted save');
    const shared = { blue: [unit('curie', 3, 0)], red: [unit('dogmeat', 0, 6, 'red')], seed: 7 };
    window.history.replaceState(null, '', `#${encodeLabConfig(shared)}`);
    render(<BattleLab onCampaign={vi.fn()} />);
    expect(savedConfig().seed).toBe(7);
    expect(deployed('blue', 'curie')).toBeTruthy();
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('retains edits after reloading a matchup opened from a shared link', () => {
    window.history.replaceState(null, '', `#${encodeLabConfig(config())}`);
    const first = render(<BattleLab onCampaign={vi.fn()} />);
    fireEvent.click(cell('blue', 0, 3));
    fireEvent.click(cell('blue', 1, 5));
    expect(window.location.hash.startsWith('#lab=')).toBe(false);
    expect(deployed('blue', 'cait')).toMatchObject({ row: 1, col: 5 });
    first.unmount();
    render(<BattleLab onCampaign={vi.fn()} />);
    expect(cell('blue', 1, 5).getAttribute('aria-label')).toContain('Cait');
    expect(cell('blue', 0, 3).getAttribute('aria-label')).toContain('empty');
  });
});

describe('Team Planner simulation and replay', () => {
  it('submits the current squads to a worker, renders the report, and scrubs a representative battle', () => {
    renderSaved();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate 100 battles' }));
    const worker = LabWorker.instances[0];
    expect(worker.postMessage).toHaveBeenCalledWith({ blue: savedConfig().blue, red: savedConfig().red, options: { seed: 42, iterations: 100 } });
    expect(screen.getByRole('button', { name: 'Cancel simulation' })).toBeTruthy();
    act(() => worker.complete(report()));
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(screen.getByRole('heading', { name: 'Combat report' })).toBeTruthy();
    expect(screen.getByText('65%')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Play replay' })).toBeTruthy();
    expect(cell('blue', 0, 3).disabled).toBe(true);
    fireEvent.change(screen.getByRole('slider', { name: 'Replay timeline' }), { target: { value: '1' } });
    expect(screen.getByText('1.0s / 1.0s')).toBeTruthy();
    expect(cell('red', 0, 3).getAttribute('aria-label')).toContain('Cait');
    fireEvent.click(screen.getByRole('button', { name: 'Edit boards' }));
    expect(cell('blue', 0, 3).disabled).toBe(false);
    expect(cell('blue', 0, 3).getAttribute('aria-label')).toContain('Cait');
  });

  it('cancels an in-flight batch and returns to editable boards', () => {
    renderSaved();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate 100 battles' }));
    const worker = LabWorker.instances[0];
    fireEvent.click(screen.getByRole('button', { name: 'Cancel simulation' }));
    expect(worker.terminate).toHaveBeenCalledOnce();
    expect(screen.getByRole('button', { name: 'Simulate 100 battles' }).disabled).toBe(false);
    expect(cell('blue', 0, 3).disabled).toBe(false);
    expect(screen.queryByRole('heading', { name: 'Combat report' })).toBeNull();
    act(() => worker.complete(report()));
    expect(screen.queryByRole('heading', { name: 'Combat report' })).toBeNull();
    expect(screen.queryByRole('slider', { name: 'Replay timeline' })).toBeNull();
    expect(cell('blue', 0, 3).disabled).toBe(false);
  });

  it('compares an edited second run with the preceding report', () => {
    renderSaved();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate 100 battles' }));
    act(() => LabWorker.instances[0].complete(report()));
    fireEvent.click(screen.getByRole('button', { name: 'Edit boards' }));
    fireEvent.click(screen.getByRole('button', { name: 'Battle settings' }));
    fireEvent.change(screen.getByRole('spinbutton', { name: 'Random seed' }), { target: { value: '43' } });
    expect(screen.queryByRole('heading', { name: 'Combat report' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate 100 battles' }));
    const second = report();
    second.winRate = { blue: 0.75, red: 0.2, draw: 0.05 };
    second.wins = { blue: 75, red: 20, draw: 5 };
    act(() => LabWorker.instances[1].complete(second));
    expect(screen.getByText('Blue: +10 percentage points vs. previous run.')).toBeTruthy();
  });
});
