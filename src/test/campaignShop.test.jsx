import React from 'react';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CampaignShop from '../components/CampaignShop.jsx';
import { BASE } from '../baseUrl.js';
import { UNIT_DATABASE } from '../data/units.js';
import { IMAGES } from '../data/images.js';
import illustratedRoster from '../data/illustratedRoster.json';

afterEach(cleanup);
const unit = (id, uid = id) => ({ id, uid, name: UNIT_DATABASE[id].name, cost: UNIT_DATABASE[id].cost, stars: 1, items: [] });
const setup = (overrides = {}) => ({
  shop: [unit('preston'), unit('piper'), unit('maxson'), null, null],
  shopLocked: false, gold: 2, level: 3, xp: 2, xpNeeded: 4,
  phase: 'prep', onBuy: vi.fn(), onToggleLock: vi.fn(), onRefresh: vi.fn(), onBuyXp: vi.fn(), onInspect: vi.fn(),
  ...overrides,
});

describe('campaign recruitment dock', () => {
  it('shows the actual streak, tier and bottlecap costs while keeping sold slots quiet', () => {
    const props = setup({ gold: 13, streak: -3 });
    const { container, rerender } = render(<CampaignShop {...props} />);
    expect(screen.getByLabelText('Loss streak of 3').textContent).toBe('3');
    expect(screen.getByLabelText('13 caps available').textContent).toBe('13');
    const caps = Array.from(container.querySelectorAll('.ct-shop-cap'));
    expect(caps).toHaveLength(6);
    expect(caps.every(cap => cap.getAttribute('src') === IMAGES.caps)).toBe(true);
    const offers = screen.getAllByRole('article');
    expect(offers[0].dataset.faction).toBe('minutemen');
    expect(offers[2].dataset.cost).toBe('5');
    expect(offers[3].textContent).toBe('');
    expect(offers[3].querySelector('.ct-shop-shutter svg')).toBeTruthy();
    rerender(<CampaignShop {...props} streak={2} />);
    expect(screen.getByLabelText('Win streak of 2').textContent).toBe('2');
  });

  it('keeps fight and the live sell drop target outside the five-card purchase area', () => {
    const fight = vi.fn(), sell = vi.fn();
    const actions = <><button onClick={fight}>Fight</button><button data-sell-zone onClick={sell}>Sell</button></>;
    const { container } = render(<CampaignShop {...setup()} actions={actions} />);
    const controls = container.querySelector('.campaign-shop > .ct-shop-actions');
    expect(controls.querySelector('[data-sell-zone]')).toBeTruthy();
    expect(container.querySelector('.ct-shop-body [data-sell-zone]')).toBeNull();
    fireEvent.click(within(controls).getByText('Fight')); fireEvent.click(within(controls).getByText('Sell'));
    expect(fight).toHaveBeenCalledTimes(1); expect(sell).toHaveBeenCalledTimes(1);
  });

  it('keeps five purchase slots and one whole-shop lock without card-level locks', () => {
    const props = setup(); const { rerender } = render(<CampaignShop {...props} actions={<button>Fight</button>} />);
    expect(screen.getAllByRole('article')).toHaveLength(5);
    fireEvent.click(screen.getByRole('button', { name: 'Buy Preston Garvey from shop slot 1 for 1 caps' }));
    expect(props.onBuy).toHaveBeenCalledWith(0);
    const expensive = screen.getByRole('button', { name: 'Buy Elder Maxson from shop slot 3 for 5 caps' });
    expect(expensive.disabled).toBe(true); fireEvent.click(expensive);
    const sold = screen.getByRole('button', { name: 'Shop slot 4: sold' });
    expect(sold.disabled).toBe(true); fireEvent.click(sold);
    expect(props.onBuy).toHaveBeenCalledTimes(1);
    const lock = screen.getByRole('button', { name: 'Lock shop', exact: true });
    expect(lock.getAttribute('aria-pressed')).toBe('false'); fireEvent.click(lock);
    expect(props.onToggleLock).toHaveBeenCalledWith(); expect(props.onBuy).toHaveBeenCalledTimes(1);
    expect(screen.queryByRole('button', { name: /^(Lock|Unlock) slot$/ })).toBeNull();
    screen.getAllByRole('article').forEach(slot => expect(within(slot).getAllByRole('button')).toHaveLength(1));
    rerender(<CampaignShop {...props} shopLocked actions={<button>Fight</button>} />);
    const unlock = screen.getByRole('button', { name: 'Unlock shop', exact: true });
    expect(unlock.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('region', { name: 'Companion recruitment shop' }).getAttribute('data-shop-locked')).toBe('true');
    fireEvent.click(unlock); expect(props.onToggleLock).toHaveBeenCalledTimes(2);
    const piperSlot = screen.getByRole('article', { name: 'Shop slot 2: Piper Wright' });
    const piperPurchase = within(piperSlot).getByRole('button', { name: 'Buy Piper Wright from shop slot 2 for 2 caps' });
    expect(piperPurchase.querySelector('button')).toBeNull();
    fireEvent.contextMenu(piperPurchase, { clientX: 14, clientY: 30 });
    expect(props.onInspect).toHaveBeenCalledWith(expect.objectContaining({ clientX: 14, clientY: 30 }), props.shop[1]);
  });

  it('keeps its single lock usable during combat and with an empty shop', () => {
    const props = setup({ shop: Array(5).fill(null), shopLocked: true, phase: 'combat' });
    render(<CampaignShop {...props} />);
    const unlock = screen.getByRole('button', { name: 'Unlock shop', exact: true });
    expect(unlock.disabled).toBe(false);
    fireEvent.click(unlock); expect(props.onToggleLock).toHaveBeenCalledWith();
    expect(screen.getByRole('button', { name: 'REROLL shop for 2 caps' }).disabled).toBe(true);
    expect(screen.getAllByRole('article')).toHaveLength(5);
  });

  it('shows level-based odds and caps while preserving prep-only economy controls and combat purchases', () => {
    const props = setup({ gold: 1 });
    const { rerender } = render(<CampaignShop {...props} />);
    const buyXp = screen.getByRole('button', { name: 'BUY XP for 4 caps' });
    const refresh = screen.getByRole('button', { name: 'REROLL shop for 2 caps' });
    expect(buyXp.disabled).toBe(true); expect(refresh.disabled).toBe(true);
    expect(screen.getByLabelText('Recruitment odds at level 3')).toBeTruthy();
    expect(screen.getByLabelText('1-cost: 75%')).toBeTruthy();
    expect(screen.getByLabelText('2-cost: 25%')).toBeTruthy();
    expect(screen.getByRole('progressbar', { name: 'Experience progress' }).getAttribute('aria-valuenow')).toBe('2');
    rerender(<CampaignShop {...props} gold={4} />);
    fireEvent.click(refresh); fireEvent.click(buyXp);
    expect(props.onRefresh).toHaveBeenCalledTimes(1); expect(props.onBuyXp).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText('4 caps available')).toBeTruthy();
    rerender(<CampaignShop {...props} gold={10} level={9} />);
    expect(buyXp.disabled).toBe(true); expect(screen.getByText('MAX')).toBeTruthy();
    rerender(<CampaignShop {...props} gold={10} phase="combat" />);
    expect(buyXp.disabled).toBe(true); expect(refresh.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Buy Piper Wright from shop slot 2 for 2 caps' }));
    expect(props.onBuy).toHaveBeenCalledWith(1);
  });

  it('uses source-bounded painted artwork, readable trait overlays and a working portrait fallback', () => {
    const { rerender } = render(<CampaignShop {...setup()} />);
    const art = screen.getByRole('img', { name: 'Piper Wright recruitment artwork' });
    const source = illustratedRoster.piper;
    expect(art.getAttribute('viewBox')).toBe([source.bounds[0], source.bounds[1], source.bounds[2], source.bounds[3] * .59].join(' '));
    expect(art.querySelector('image').getAttribute('href')).toBe(`${BASE}/${source.url}`);
    const clip = art.querySelector('clipPath');
    expect(clip.getAttribute('clipPathUnits')).toBe('userSpaceOnUse');
    expect(['x', 'y', 'width', 'height'].map(attribute => Number(clip.querySelector('rect').getAttribute(attribute)))).toEqual([source.bounds[0], source.bounds[1], source.bounds[2], source.bounds[3] * .59]);
    expect(art.querySelector('image').getAttribute('clip-path')).toBe(`url(#${clip.id})`);
    const piperSlot = screen.getByRole('article', { name: 'Shop slot 2: Piper Wright' });
    expect(within(piperSlot).getByText('Vault Dweller')).toBeTruthy();
    expect(within(piperSlot).getByText('Medic')).toBeTruthy();
    fireEvent.error(art.querySelector('image'));
    const header = screen.getByRole('img', { name: 'Piper Wright recruitment artwork' });
    expect(header.getAttribute('src')).toBe(`${BASE}/images/units/piper/header.png`);
    fireEvent.error(header);
    expect(screen.getByRole('img', { name: 'Piper Wright recruitment artwork' }).getAttribute('src')).toBe(`${BASE}/images/units/piper/1.png`);
    expect(within(piperSlot).getByRole('button', { name: 'Buy Piper Wright from shop slot 2 for 2 caps' }).disabled).toBe(false);
    // Two shop copies of one companion need independent source-space clips.
    rerender(<CampaignShop {...setup({ shop: [unit('piper', 'copy-a'), unit('piper', 'copy-b')] })} />);
    const copies = screen.getAllByRole('img', { name: 'Piper Wright recruitment artwork' });
    const ids = copies.map(copy => copy.querySelector('clipPath').id);
    expect(new Set(ids).size).toBe(2);
    copies.forEach((copy, index) => expect(copy.querySelector('image').getAttribute('clip-path')).toBe(`url(#${ids[index]})`));
  });
});
