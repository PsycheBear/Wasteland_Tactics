import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CampaignUnitInspector from '../components/CampaignUnitInspector.jsx';
import { UNIT_DATABASE } from '../data/units.js';

afterEach(cleanup);

const button = name => screen.getByRole('button', { name });
const meter = name => screen.getByRole('meter', { name });
const stat = name => screen.getByTitle(name).querySelector('dd').textContent;
const unit = { id: 'cade', uid: 'cade-1', stars: 2, items: [] };
const selected = { unit, location: 'bench', index: 1 };

describe('campaign unit inspection', () => {
  it('uses the latest gear from the selected slot and preserves bench controls', () => {
    const onSell = vi.fn(), onDeploy = vi.fn(), onClose = vi.fn();
    const bench = [null, { ...unit, items: ['stimpak', 'fusion_cell'] }];
    render(<CampaignUnitInspector selected={selected} bench={bench} phase="prep"
      onDeploy={onDeploy} onSell={onSell} onClose={onClose} />);
    expect(screen.getByRole('heading', { name: 'Cade' })).toBeTruthy();
    expect(screen.getByLabelText('2 stars')).toBeTruthy();
    expect(screen.getByLabelText('Recruitment cost 1 caps')).toBeTruthy();
    expect(meter('Health').getAttribute('aria-valuenow')).toBe('1100');
    expect(stat('Attack')).toBe('87');
    expect(stat('Defense')).toBe('30');
    expect(screen.getByText('Bench')).toBeTruthy();
    expect(screen.getByText('2 Hex')).toBeTruthy();
    fireEvent.mouseEnter(button('Stimpak'));
    const tip = screen.getByRole('tooltip', { name: 'Stimpak' });
    expect(within(tip).getByText('+200 HP')).toBeTruthy();
    expect(within(tip).getByText(/Super Stimpak/)).toBeTruthy();
    fireEvent.mouseLeave(button('Stimpak'));
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(button('Deploy to board'));
    expect(onDeploy).toHaveBeenCalledOnce();
    fireEvent.click(button('Sell for 3 caps'));
    expect(onSell).toHaveBeenCalledWith('bench', 1);
    fireEvent.click(button('Close unit information'));
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('opens ability details on hover, keyboard focus and tap, then dismisses the flyout before the panel', () => {
    const onClose = vi.fn();
    render(<CampaignUnitInspector selected={selected} onClose={onClose} />);
    const ability = button('Ability · Field Triage');
    fireEvent.mouseEnter(ability);
    expect(screen.getByRole('tooltip', { name: 'Field Triage' }).textContent).toContain(UNIT_DATABASE.cade.abilityDesc);
    fireEvent.mouseLeave(ability);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.focus(ability);
    expect(screen.getByRole('tooltip').id).toBe(ability.getAttribute('aria-describedby'));
    expect(screen.getByText('3-star passive')).toBeTruthy();
    fireEvent.blur(ability);
    expect(screen.queryByRole('tooltip')).toBeNull();
    fireEvent.click(ability);
    expect(screen.getByRole('tooltip')).toBeTruthy();
    fireEvent.keyDown(ability, { key: 'Escape' });
    expect(screen.queryByRole('tooltip')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(ability, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
  });

  it('follows live combat by UID and never enables board changes in combat', () => {
    const actor = { id: 'hancock', uid: 'hancock-a', stars: 1 };
    const board = Array(14).fill(null);
    board[7] = actor;
    const props = { selected: { unit: actor, location: 'board', index: 7 }, board, onRecall: vi.fn(), onSell: vi.fn() };
    const view = render(<CampaignUnitInspector {...props} phase="prep" />);
    expect(screen.getByText('Front')).toBeTruthy();
    expect(screen.getByText('1 Hex')).toBeTruthy();
    fireEvent.click(button('Return to bench'));
    expect(props.onRecall).toHaveBeenCalledOnce();
    const live = { ...actor, currentHp: 560, maxHp: 1300, mana: 72, manaMax: 100, atk: 95, def: 80,
      _effectiveRange: 'melee', _effectiveAttackRange: 1 };
    view.rerender(<CampaignUnitInspector {...props} phase="combat" combatUnits={[{ uid: 'hancock-b', currentHp: 10 }, live]} />);
    expect(screen.queryByRole('button', { name: /Sell|Return/ })).toBeNull();
    expect(meter('Health').getAttribute('aria-valuenow')).toBe('560');
    expect(meter('Health').getAttribute('aria-valuemax')).toBe('1300');
    expect(meter('Ability charge').getAttribute('aria-valuenow')).toBe('72');
    expect(stat('Attack')).toBe('95');
    expect(stat('Defense')).toBe('80');
    view.rerender(<CampaignUnitInspector {...props} phase="combat" combatUnits={[{ ...live, currentHp: -55 }]} />);
    expect(meter('Health').getAttribute('aria-valuenow')).toBe('0');
  });

  it('shows a discounted opening cast with charge granted by equipment', () => {
    const actor = { id: 'deacon', stars: 3, items: ['vats_module'] };
    render(<CampaignUnitInspector selected={{ unit: actor }} />);
    expect(meter('Ability charge').getAttribute('aria-valuemax')).toBe('50');
    expect(meter('Ability charge').getAttribute('aria-valuenow')).toBe('50');
    fireEvent.focus(button('Ability · Recall Code'));
    expect(screen.getByText('Passive')).toBeTruthy();
  });

  it('cannot sell an unrelated replacement after a slot changes', () => {
    render(<CampaignUnitInspector selected={selected} bench={[null, { ...unit, uid: 'replacement' }]} onSell={vi.fn()} />);
    expect(screen.queryByRole('button')).toBeNull();
  });
});
