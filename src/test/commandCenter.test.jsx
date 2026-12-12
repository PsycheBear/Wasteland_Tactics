import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { prepareLabSquad } from '../lib/labHandoff.js';
import { decodeLabConfig, encodeLabConfig } from '../lib/battleLabCodec.js';
import { gameCommandFromEvent } from '../lib/gameKeybindings.js';
import CommandHeader from '../components/CommandHeader.jsx';

afterEach(cleanup);

describe('Squad handoff between game modes', () => {
  it('copies the strongest unique units and places collisions without altering the source squad', () => {
    const source = [{ id: 'cait', stars: 1, uid: 'a', items: [], position: 9 }, { id: 'cait', stars: 2, uid: 'b', items: ['power_armor'], position: 10 }, { id: 'preston', stars: 2, uid: 'c', position: 2 }];
    const before = JSON.stringify(source);
    const { squad, skipped } = prepareLabSquad(source);
    expect(skipped).toBe(1);
    expect(squad).toHaveLength(2);
    expect(squad.find(u => u.unitId === 'cait')).toMatchObject({ stars: 2, row: 0, col: 3, items: ['power_armor'] });
    expect(squad.find(u => u.unitId === 'preston')).toMatchObject({ row: 3, col: 2 });
    expect(decodeLabConfig(encodeLabConfig({ blue: squad, red: [], seed: 42 })).blue).toHaveLength(2);
    expect(JSON.stringify(source)).toBe(before);
  });

  it('resolves occupied and invalid hexes and respects non-upgradable units', () => {
    const { squad } = prepareLabSquad([{ unitId: 'sole-survivor', stars: 3, row: 0, col: 3 }, { unitId: 'cait', row: 0, col: 3 }, { unitId: 'preston', row: 99, col: -3 }]);
    expect(new Set(squad.map(u => `${u.row}:${u.col}`)).size).toBe(3);
    expect(squad.find(u => u.unitId === 'sole-survivor').stars).toBe(1);
    expect(squad.every(u => u.row >= 0 && u.row < 4 && u.col >= 0 && u.col < 7)).toBe(true);
  });

  it('rejects an empty or unknown squad', () => {
    expect(() => prepareLabSquad([])).toThrow(/Deploy/);
    expect(() => prepareLabSquad([{ id: 'unknown' }])).toThrow(/Deploy/);
  });
});

describe('Campaign keyboard controls', () => {
  it('maps buy slots, economy, fight and selection keys', () => {
    for (const [key, command] of [['1', 'buy1'], ['5', 'buy5'], ['d', 'refresh'], ['F', 'buyxp'], [' ', 'fight'], ['e', 'sell'], ['t', 'terminal']]) expect(gameCommandFromEvent({ key })).toBe(command);
    expect(gameCommandFromEvent({ key: 'Tab' })).toBeNull();
    expect(gameCommandFromEvent({ key: 'q' }, { buy1: 'Q' })).toBe('buy1');
  });

  it('preserves typing, browser shortcuts and native focused-button activation', () => {
    expect(gameCommandFromEvent({ key: 'd', target: { tagName: 'INPUT' } })).toBeNull();
    expect(gameCommandFromEvent({ key: 'd', target: { isContentEditable: true } })).toBeNull();
    expect(gameCommandFromEvent({ key: 'd', ctrlKey: true })).toBeNull();
    expect(gameCommandFromEvent({ key: 'd', repeat: true })).toBeNull();
    expect(gameCommandFromEvent({ key: ' ', target: { tagName: 'BUTTON' } })).toBeNull();
    expect(gameCommandFromEvent({ key: 'd', defaultPrevented: true })).toBeNull();
  });
});

describe('Command center navigation', () => {
  it('offers the main destinations and leaves the current route in place', () => {
    const navigate = vi.fn();
    render(<CommandHeader mode="lab" onNavigate={navigate} />);
    fireEvent.click(screen.getByRole('button', { name: 'Team Planner' }));
    expect(navigate).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Home' }));
    fireEvent.click(screen.getByRole('button', { name: 'Collection' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play' }));
    expect(navigate.mock.calls).toEqual([['menu'], ['collection'], ['campaign']]);
  });
});
