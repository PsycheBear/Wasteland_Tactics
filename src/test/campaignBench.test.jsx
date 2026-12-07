import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import CampaignBench from '../components/CampaignBench.jsx';
import { UNIT_DATABASE } from '../data/units.js';
import illustratedRoster from '../data/illustratedRoster.json';
import { BASE } from '../baseUrl.js';

afterEach(cleanup);
const recruit = (id, overrides = {}) => ({ id, uid: `bench-${id}`, name: UNIT_DATABASE[id].name, cost: UNIT_DATABASE[id].cost, stars: 1, items: [], ...overrides });
const callbacks = () => ({ onUnitClick: vi.fn(), onUnitPointerDown: vi.fn(), onUnitContextMenu: vi.fn() });

describe('painted campaign reserve bench', () => {
  it('shows full-body art from distinct atlas cells while preserving occupied-seat identity', () => {
    const bench = [recruit('cade'), recruit('curie'), ...Array(7).fill(null)];
    render(<CampaignBench bench={bench} />);
    expect(screen.getByLabelText('2 of 9 reserve slots occupied')).toBeTruthy();
    const figures = screen.getAllByRole('img', { name: /reserve figure$/ });
    expect(figures).toHaveLength(2);
    for (const [index, id] of ['cade', 'curie'].entries()) {
      expect(figures[index].tagName.toLowerCase()).toBe('svg');
      expect(figures[index].getAttribute('viewBox')).toBe(illustratedRoster[id].bounds.join(' '));
      expect(figures[index].getAttribute('preserveAspectRatio')).toBe('xMidYMax meet');
      expect(figures[index].querySelector('image').getAttribute('href')).toBe(`${BASE}/${illustratedRoster[id].url}`);
      // viewBox+MEET leaves gutters: clip source pixels themselves so another
      // atlas cell cannot appear in those gutters on a wide reserve seat.
      const clip = figures[index].querySelector('clipPath'), rect = clip.querySelector('rect');
      expect(clip.getAttribute('clipPathUnits')).toBe('userSpaceOnUse');
      expect(['x', 'y', 'width', 'height'].map(attribute => Number(rect.getAttribute(attribute)))).toEqual(illustratedRoster[id].bounds);
      expect(figures[index].querySelector('image').getAttribute('clip-path')).toBe(`url(#${clip.id})`);
      expect(document.querySelector(`[data-slot-location="bench"][data-slot-index="${index}"] [data-unit-uid="bench-${id}"]`)).toBeTruthy();
    }
    // Shared textures must never display the neighboring character's quarter.
    expect(figures[0].querySelector('image').getAttribute('href')).toBe(figures[1].querySelector('image').getAttribute('href'));
    expect(figures[0].getAttribute('viewBox')).not.toBe(figures[1].getAttribute('viewBox'));
    expect(figures[0].querySelector('clipPath').id).not.toBe(figures[1].querySelector('clipPath').id);
    expect(screen.getAllByRole('button', { name: /^Bench slot .*: empty$/ })).toHaveLength(7);
    expect(document.querySelectorAll('.wt-unit-card')).toHaveLength(0);
  });

  it.each([false, true])('forwards select, empty recall, primary drag and context inspection once (integrated: %s)', integrated => {
    const outerClick = vi.fn(), handlers = callbacks(), unit = recruit('piper', { stars: 2 });
    render(<div onClick={outerClick}><CampaignBench bench={[unit, ...Array(8).fill(null)]} integrated={integrated} projectedSlots={[{index:0,x:10,y:300,width:60,height:90},{index:1,x:70,y:300,width:60,height:90}]} {...handlers} /></div>);
    const reserve = screen.getByRole('button', { name: 'Piper Wright, 2 star, cost 2', exact: true });
    fireEvent.click(reserve, { shiftKey: true });
    expect(handlers.onUnitClick).toHaveBeenCalledOnce();
    expect(handlers.onUnitClick.mock.calls[0].slice(1)).toEqual([unit, 'bench', 0]);
    expect(handlers.onUnitClick.mock.calls[0][0].shiftKey).toBe(true);
    expect(outerClick).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Bench slot 2: empty', exact: true }));
    expect(handlers.onUnitClick).toHaveBeenCalledTimes(2);
    expect(handlers.onUnitClick.mock.calls[1].slice(1)).toEqual([null, 'bench', 1]);
    fireEvent(reserve, new MouseEvent('pointerdown', { bubbles: true, button: 0, clientX: 81, clientY: 42 }));
    expect(handlers.onUnitPointerDown).toHaveBeenCalledOnce();
    expect(handlers.onUnitPointerDown.mock.calls[0].slice(1)).toEqual(['bench', 0, unit]);
    fireEvent(reserve, new MouseEvent('pointerdown', { bubbles: true, button: 2 }));
    expect(handlers.onUnitPointerDown).toHaveBeenCalledOnce();
    const context = new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 19, clientY: 23 });
    fireEvent(reserve, context);
    expect(context.defaultPrevented).toBe(true);
    expect(handlers.onUnitContextMenu).toHaveBeenCalledWith(expect.objectContaining({ clientX: 19, clientY: 23 }), unit);
  });

  it('keeps selection, source, item target and equipment states readable without allowing combat drags', () => {
    const handlers = callbacks(), bench = [recruit('cade', { items: ['fusion_cell', 'scrap_metal'] }), recruit('curie')];
    const view = render(<CampaignBench bench={bench} selected={{ location: 'bench', index: 0 }} draggedFrom={{ location: 'bench', index: 0 }} dragOverTarget={{ location: 'bench', index: 1 }} itemDrag={{ itemKey: 'stimpak' }} selectedItem="stimpak" {...handlers} />);
    const cade = screen.getByRole('button', { name: 'Cade, 1 star, cost 1', exact: true });
    expect(cade.getAttribute('aria-pressed')).toBe('true');
    expect(cade.parentElement.classList.contains('is-drag-source')).toBe(true);
    expect(screen.getByRole('button', { name: 'Curie, 1 star, cost 1', exact: true }).parentElement.classList.contains('is-item-target')).toBe(true);
    expect(within(screen.getByRole('group', { name: 'Cade equipment' })).getAllByRole('img')).toHaveLength(2);
    view.rerender(<CampaignBench bench={[bench[0], null]} phase="combat" {...handlers} />);
    const fightingReserve = screen.getByRole('button', { name: 'Cade, 1 star, cost 1', exact: true });
    fireEvent(fightingReserve, new MouseEvent('pointerdown', { bubbles: true, button: 0 }));
    expect(handlers.onUnitPointerDown).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: 'Bench slot 2: empty', exact: true }).disabled).toBe(true);
    fireEvent.click(fightingReserve);
    fireEvent.contextMenu(fightingReserve);
    expect(handlers.onUnitClick).toHaveBeenCalledOnce();
    expect(handlers.onUnitContextMenu).toHaveBeenCalledOnce();
  });

  it('retains every augment-expanded slot and recovers gracefully if illustration files fail', () => {
    const handlers = callbacks(), unit = recruit('piper');
    render(<CampaignBench bench={[unit, ...Array(11).fill(null)]} {...handlers} />);
    expect(screen.getByLabelText('1 of 12 reserve slots occupied')).toBeTruthy();
    expect(document.querySelectorAll('[data-slot-location="bench"]')).toHaveLength(12);
    expect(parseFloat(document.querySelector('.reserve-bench-track').style.width)).toBeGreaterThan(100);
    const figure = screen.getByRole('img', { name: 'Piper Wright reserve figure' });
    fireEvent.error(figure.querySelector('image'));
    const portrait = screen.getByRole('img', { name: 'Piper Wright reserve figure' });
    expect(portrait.tagName.toLowerCase()).toBe('img');
    fireEvent.error(portrait);
    expect(screen.getByRole('img', { name: 'Piper Wright illustration unavailable' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Piper Wright, 1 star, cost 2', exact: true }));
    expect(handlers.onUnitClick).toHaveBeenCalledOnce();
  });

  it('aligns transparent native targets to scene projections without duplicating painted models', () => {
    const bench = [recruit('cade', { stars: 2, items: ['fusion_cell'] }), recruit('curie'), ...Array(7).fill(null)];
    const projectedSlots = [{index:0,x:34.5,y:212.25,width:63.75,height:108.5},{index:1,x:99,y:213,width:64,height:107}];
    const view = render(<CampaignBench bench={bench} integrated projectedSlots={projectedSlots} selected={{location:'bench',index:0}} dragOverTarget={{location:'bench',index:1}} itemDrag={{itemKey:'stimpak'}} />);
    expect(screen.getByRole('region', { name: 'Reserve bench' }).classList.contains('is-integrated')).toBe(true);
    const heading = screen.getByRole('heading', { name: 'RESERVES' }).parentElement;
    expect(heading.style.getPropertyValue('--reserve-label-left')).toBe('34.5px');
    expect(heading.style.getPropertyValue('--reserve-label-top')).toBe('324.75px');
    expect(screen.queryByRole('img', { name: /reserve figure$/ })).toBeNull();
    expect(document.querySelectorAll('.reserve-bench-figure')).toHaveLength(0);
    const cade = screen.getByRole('button', { name: 'Cade, 2 star, cost 1', exact: true });
    const slot = cade.closest('[data-slot-location="bench"]');
    expect(slot.getAttribute('data-slot-index')).toBe('0'); expect(cade.getAttribute('data-unit-uid')).toBe('bench-cade');
    expect([slot.style.left,slot.style.top,slot.style.width,slot.style.height]).toEqual(['34.5px','212.25px','63.75px','108.5px']);
    expect(slot.classList.contains('is-projected')).toBe(true); expect(cade.getAttribute('aria-pressed')).toBe('true');
    expect(within(screen.getByRole('group', { name: 'Cade equipment' })).getByRole('img', { name: 'Fusion Core' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Curie, 1 star, cost 1', exact: true }).parentElement.classList.contains('is-item-target')).toBe(true);
    // Camera/resize projections update rectangles without replacing a focused
    // native unit button or its selection/drag metadata.
    cade.focus();
    view.rerender(<CampaignBench bench={bench} integrated projectedSlots={[{index:0,x:100,y:240,width:70,height:115}]} />);
    expect(screen.getByRole('button', { name: 'Cade, 2 star, cost 1', exact: true })).toBe(cade);
    expect(document.activeElement).toBe(cade);
    expect([slot.style.left,slot.style.top,slot.style.width,slot.style.height]).toEqual(['100px','240px','70px','115px']);
    expect(heading.style.getPropertyValue('--reserve-label-left')).toBe('100px');
    expect(heading.style.getPropertyValue('--reserve-label-top')).toBe('359px');
    expect(screen.getByRole('button', { name: 'Curie, 1 star, cost 1', exact: true }).parentElement.classList.contains('is-unprojected')).toBe(true);
  });

  it('keeps loading and expanded bench slots accessible until each projection arrives, then restores the flat fallback', () => {
    const bench = [...Array(11).fill(null), recruit('piper')], handlers = callbacks();
    const view = render(<CampaignBench bench={bench} integrated projectedSlots={[{index:11,x:NaN,y:10,width:60,height:90},{index:0,x:0,y:0,width:0,height:20}]} {...handlers} />);
    expect(screen.getByLabelText('1 of 12 reserve slots occupied')).toBeTruthy();
    expect(screen.getAllByRole('button')).toHaveLength(12);
    expect(document.querySelectorAll('.reserve-bench-position.is-unprojected')).toHaveLength(12);
    expect(document.querySelectorAll('.reserve-bench-position.is-projected')).toHaveLength(0);
    expect(screen.getByRole('heading', { name: 'RESERVES' }).parentElement.classList.contains('is-unanchored')).toBe(true);
    expect(screen.queryByRole('img', { name: /reserve figure$/ })).toBeNull();
    const piper = screen.getByRole('button', { name: 'Piper Wright, 1 star, cost 2', exact: true });
    piper.focus(); expect(document.activeElement).toBe(piper);
    fireEvent.click(piper); expect(handlers.onUnitClick.mock.calls[0].slice(1)).toEqual([bench[11],'bench',11]);
    view.rerender(<CampaignBench bench={bench} integrated projectedSlots={[{index:11,x:720,y:300,width:55,height:100}]} {...handlers} />);
    expect(piper.parentElement.classList.contains('is-projected')).toBe(true);
    expect(piper.parentElement.style.left).toBe('720px');
    expect(screen.getByRole('heading', { name: 'RESERVES' }).parentElement.classList.contains('is-unanchored')).toBe(false);
    view.rerender(<CampaignBench bench={bench} {...handlers} />);
    expect(screen.getByRole('img', { name: 'Piper Wright reserve figure' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Reserve bench' }).classList.contains('is-integrated')).toBe(false);
    expect(piper.parentElement.style.left).toBe('');
    expect(parseFloat(document.querySelector('.reserve-bench-track').style.width)).toBeGreaterThan(100);
    expect(document.querySelectorAll('[data-slot-location="bench"]')).toHaveLength(12);
  });
});
