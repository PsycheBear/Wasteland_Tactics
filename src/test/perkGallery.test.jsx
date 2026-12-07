import React from 'react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App, { modeFromHash } from '../components/App.jsx';
import PerkGallery, { PERK_PREVIEW_SETS } from '../components/PerkGallery.jsx';
import { AUGMENT_POOL } from '../data/augments.js';
import { encodeLabConfig } from '../lib/battleLabCodec.js';

const savedStorage = () => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)]));
const dialog = () => screen.getByRole('dialog', { name: 'Choose an augment' });
const choiceNames = () => within(dialog()).getAllByRole('button', { name: /^Choose / }).map(button => button.getAttribute('aria-label').replace(/^Choose /, ''));
const reroll = slot => within(dialog()).getByRole('button', { name: new RegExp(`^Reroll option ${slot + 1}:`) });

beforeEach(() => { localStorage.clear(); window.history.replaceState(null, '', '#perk-review'); });
afterEach(cleanup);

describe('isolated perk gallery with the real perk picker', () => {
  it('opens the requested three perks at its own route and leaves campaign and lab saves unchanged through preview actions', async () => {
    expect(modeFromHash('#perk-review')).toBe('perk-review');
    expect(modeFromHash('#art-review')).toBe('art-review');
    expect(modeFromHash('#campaign')).toBe('campaign');
    localStorage.setItem('wt_save', JSON.stringify({ round: 7, gold: 42, augments: ['fortified'], board: [{ id: 'cait', uid: 'saved-cait', stars: 2 }] }));
    localStorage.setItem('wt_battle_lab_v1', encodeLabConfig({ blue: [{ id: 'saved-cait', unitId: 'cait', stars: 2, row: 0, col: 3, items: [] }], red: [{ id: 'saved-danse', unitId: 'danse', stars: 1, row: 0, col: 3, items: [] }], seed: 42 }));
    localStorage.setItem('wt_player_stats', JSON.stringify({ runs: 12, victories: 3 }));
    const saved = savedStorage();
    render(<App />);
    await screen.findByRole('dialog', { name: 'Choose an augment' });
    expect(choiceNames()).toEqual(['Economy of Scale', 'Fast Learner', 'Field Medic']);
    expect(within(dialog()).getAllByRole('img')).toHaveLength(3);
    expect(savedStorage()).toEqual(saved);

    fireEvent.click(reroll(0));
    const replacement = choiceNames()[0];
    expect(replacement).not.toBe('Economy of Scale');
    expect(choiceNames().slice(1)).toEqual(['Fast Learner', 'Field Medic']);
    expect(savedStorage()).toEqual(saved);
    fireEvent.click(screen.getByRole('button', { name: `Choose ${replacement}` }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.getByRole('status').textContent).toContain(replacement);
    expect(savedStorage()).toEqual(saved);
    fireEvent.click(screen.getByRole('button', { name: 'Choose again' }));
    expect(choiceNames()).toEqual([replacement, 'Fast Learner', 'Field Medic']);
    expect(reroll(0).getAttribute('aria-label')).toContain('(2 remaining)');
    expect(savedStorage()).toEqual(saved);
  });

  it('rerolls only the requested slot without duplicates or sharing its allowance, and exposes all 23 perks through the sample sets', () => {
    render(<PerkGallery />);
    const unchanged = choiceNames().slice(1);
    for (let remaining = 2; remaining >= 0; remaining--) {
      const previous = choiceNames()[0];
      fireEvent.click(reroll(0));
      const names = choiceNames();
      expect(names[0]).not.toBe(previous);
      expect(names.slice(1)).toEqual(unchanged);
      expect(new Set(names).size).toBe(3);
      expect(reroll(0).getAttribute('aria-label')).toContain(`(${remaining} remaining)`);
      expect(reroll(1).getAttribute('aria-label')).toContain('(3 remaining)');
      expect(reroll(2).getAttribute('aria-label')).toContain('(3 remaining)');
    }
    expect(reroll(0).disabled).toBe(true);
    const exhausted = choiceNames();
    fireEvent.click(reroll(0));
    expect(choiceNames()).toEqual(exhausted);
    fireEvent.click(screen.getByRole('button', { name: `Choose ${exhausted[0]}` }));

    const seen = new Set();
    for (const set of PERK_PREVIEW_SETS) {
      fireEvent.click(screen.getByRole('button', { name: set.name, exact: true }));
      const names = choiceNames();
      expect(names).toEqual(set.ids.map(id => AUGMENT_POOL.find(augment => augment.id === id).name));
      names.forEach(name => seen.add(name));
      expect(reroll(0).getAttribute('aria-label')).toContain('(3 remaining)');
      fireEvent.click(screen.getByRole('button', { name: `Choose ${names[0]}` }));
    }
    expect(seen.size).toBe(23);
    expect([...seen].sort()).toEqual(AUGMENT_POOL.map(augment => augment.name).sort());
  });
});
