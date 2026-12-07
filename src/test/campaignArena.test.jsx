import React from 'react';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CampaignArena from '../components/CampaignArena.jsx';

const probe = vi.hoisted(() => ({ props: null, tick: 0 }));
vi.mock('../game/uiStores.js', () => ({ useCombatTick: () => probe.tick }));
vi.mock('../components/Arena3D.jsx', () => ({ default: props => {
  probe.props = props;
  return <div data-testid="campaign-arena-probe" />;
} }));
afterEach(() => { cleanup(); probe.props = null; probe.tick = 0; });

describe('campaign arena presentation boundary', () => {
  it('keeps the same full campaign presentation through preparation and combat while preserving deployment legality', async () => {
    const board = Array(14).fill(null);
    board[3] = { id: 'piper', uid: 'blue-piper', stars: 1, items: [] };
    const eventsRef = { current: [{ sourceUid: 'blue-piper', time: .2, type: 'attack' }] };
    const bench = Array(9).fill(null);
    bench[2] = { id: 'piper', uid: 'reserve-piper', stars: 2, items: [] };
    const base = { board, bench, combatUnits: [], combatEnemies: [], animations: {}, eventsRef };
    const view = render(<CampaignArena {...base} phase="prep" />);
    await screen.findByTestId('campaign-arena-probe');
    expect(probe.props).toMatchObject({ boardMode: 'campaign', benchCount: 9, paused: false, readOnly: false, live: false, time: 0, allowedRows: { blue: [0, 3], red: [] } });
    expect(probe.props.units[0]).toMatchObject({ uid: 'blue-piper', side: 'blue', row: 7, col: 3, localIndex: 3 });
    expect(probe.props.units[1]).toMatchObject({ uid: 'reserve-piper', zone: 'bench', benchIndex: 2, action: 'idle', showHud: false });
    probe.tick = 12;
    view.rerender(<CampaignArena {...base} phase="combat" paused combatUnits={[{ ...board[3], position: 3 }]} />);
    expect(probe.props).toMatchObject({ boardMode: 'campaign', paused: true, readOnly: true, live: true, allowedRows: null });
    expect(probe.props.time).toBeCloseTo(1.2);
    expect(probe.props.events).toBe(eventsRef.current);
    expect(probe.props.units[1]).toMatchObject({ uid: 'reserve-piper', zone: 'bench', benchIndex: 2, action: 'idle', alive: true });
  });

  it('passes expanded reserve capacity and current recruits through combat while retaining native overlay and projection callbacks', async () => {
    const onBenchLayout = vi.fn(), onUnitClick = vi.fn();
    const benchOverlay = <div data-testid="native-reserve-controls" />;
    const base = { board: [], phase: 'combat', combatUnits: [], combatEnemies: [], animations: {}, eventsRef: { current: [] }, benchOverlay, onBenchLayout, onUnitClick };
    const view = render(<CampaignArena {...base} bench={Array(9).fill(null)} />);
    await screen.findByTestId('campaign-arena-probe');
    expect(probe.props.benchCount).toBe(9);
    expect(probe.props.units).toHaveLength(0);
    const recruit = { id: 'cait', uid: 'bought-during-combat', stars: 1, items: [] };
    const expanded = [...Array(10).fill(null), recruit];
    probe.tick = 23;
    view.rerender(<CampaignArena {...base} bench={expanded} selection={{ side: 'blue', id: recruit.uid }} benchHoverIndex={10} draggedBenchIndex={10} />);
    expect(probe.props).toMatchObject({ benchCount: 11, benchHoverIndex: 10, draggedBenchIndex: 10, live: true, readOnly: true, selection: { side: 'blue', id: recruit.uid } });
    expect(probe.props.units).toHaveLength(1);
    expect(probe.props.units[0]).toMatchObject({ uid: recruit.uid, zone: 'bench', benchIndex: 10, localIndex: 10, row: -1, col: 10, action: 'idle', alive: true });
    expect(probe.props.benchOverlay).toBe(benchOverlay);
    expect(probe.props.onUnitClick).toBe(onUnitClick);
    const layout = [{ index: 10, x: 32, y: 240, width: 70, height: 96 }];
    probe.props.onBenchLayout(layout);
    expect(onBenchLayout).toHaveBeenCalledExactlyOnceWith(layout);
    view.rerender(<CampaignArena {...base} bench={Array(11).fill(null)} />);
    expect(probe.props.units).toHaveLength(0);
    expect(probe.props.benchCount).toBe(11);
  });
});
