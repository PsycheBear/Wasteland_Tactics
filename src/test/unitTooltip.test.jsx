import React from 'react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { UnitTooltip } from '../components/UiComponents.jsx';
import { UNIT_DATABASE } from '../data/units.js';
import { UNIT_LORE } from '../data/lore.js';

afterEach(() => { cleanup(); vi.clearAllTimers(); vi.useRealTimers(); });
const unit = { id: 'preston', uid: 'tooltip-preston', name: UNIT_DATABASE.preston.name, stars: 1, cost: 1, items: [] };

describe('unit preview pointer ownership', () => {
  it('lets hover previews pass clicks through and retains keyboard lore without a dismissal overlay', () => {
    const onClose = vi.fn();
    render(<UnitTooltip unitTooltip={{ unit, x: 40, y: 50 }} onClose={onClose} />);
    const preview = screen.getByRole('tooltip', { name: 'Preston Garvey details' });
    expect(preview.style.pointerEvents).toBe('none');
    expect(document.querySelector('[data-unit-tooltip-backdrop]')).toBeNull();
    expect(preview.getAttribute('data-unit-tooltip')).toBe('hover');
    fireEvent.keyDown(window, { key: 'Shift' });
    expect(screen.getByText(UNIT_LORE.preston)).toBeTruthy();
    fireEvent.keyUp(window, { key: 'Shift' });
    expect(screen.queryByText(UNIT_LORE.preston)).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('keeps deliberate sticky inspection interactive, preserves touch lore and dismisses only on outside click', () => {
    vi.useFakeTimers();
    const onClose = vi.fn();
    const view = render(<UnitTooltip unitTooltip={{ unit, x: 40, y: 50, sticky: true }} onClose={onClose} />);
    const inspector = screen.getByRole('tooltip', { name: 'Preston Garvey details' });
    const backdrop = document.querySelector('[data-unit-tooltip-backdrop]');
    expect(inspector.style.pointerEvents).toBe('auto');
    expect(backdrop).toBeTruthy();
    fireEvent.click(inspector);
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.touchStart(inspector);
    act(() => { vi.advanceTimersByTime(500); });
    expect(screen.getByText(UNIT_LORE.preston)).toBeTruthy();
    fireEvent.touchEnd(inspector);
    expect(screen.queryByText(UNIT_LORE.preston)).toBeNull();
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledOnce();
    view.rerender(<UnitTooltip unitTooltip={{ unit, x: 90, y: 100 }} onClose={onClose} />);
    expect(screen.getByRole('tooltip', { name: 'Preston Garvey details' }).style.pointerEvents).toBe('none');
    expect(document.querySelector('[data-unit-tooltip-backdrop]')).toBeNull();
  });
});
