import React from 'react';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BattleLab from '../components/BattleLab.jsx';
import { sampleLabReplay, useLabPlayback } from '../components/useLabPlayback.js';

const arena = vi.hoisted(() => ({ props: null }));
vi.mock('../components/Arena3D.jsx', () => ({ default: props => {
  arena.props = props;
  return <div data-testid="lab-3d" />;
} }));

function replayData() {
  const blue = { uid: 'b', id: 'cait', side: 'blue', row: 4, col: 3, attackMode: 'melee', attackRange: 1, hp: 10, maxHp: 10, alive: true };
  const red = { uid: 'r', id: 'preston', side: 'red', row: 3, col: 2, hp: 8, maxHp: 8, alive: true };
  return {
    duration: .5, winner: 'blue',
    frames: [
      { time: 0, units: [blue, red] },
      { time: .25, units: [{ ...blue, action: 'windup', windupRemaining: .05 }, red] },
      { time: .5, units: [{ ...blue, action: 'attack' }, { ...red, hp: 0, alive: false, action: 'death' }] },
    ],
    events: [
      { time: .1, type: 'windup', sourceUid: 'b', targetUid: 'r' },
      { time: .3, type: 'attack', sourceUid: 'b', targetUid: 'r' },
      { time: .3, type: 'physical', sourceUid: 'b', targetUid: 'r', amount: 3 },
      { time: .5, type: 'attack', sourceUid: 'b', targetUid: 'r' },
      { time: .5, type: 'death', sourceUid: 'b', targetUid: 'r' },
    ],
  };
}

function animationClock() {
  let now = 0, handle = 0;
  const queue = new Map();
  vi.spyOn(performance, 'now').mockImplementation(() => now);
  vi.stubGlobal('requestAnimationFrame', callback => { queue.set(++handle, callback); return handle; });
  vi.stubGlobal('cancelAnimationFrame', id => queue.delete(id));
  return milliseconds => act(() => {
    now += milliseconds;
    const callbacks = [...queue.values()];
    queue.clear();
    callbacks.forEach(callback => callback(now));
  });
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
  arena.props = null;
});

describe('Battle Lab playback', () => {
  it('starts and releases a windup between recorded frames without mutating the simulation', () => {
    const replay = replayData();
    const before = structuredClone(replay);
    const aim = sampleLabReplay(replay, 0, .15);
    expect(aim.units[0]).toMatchObject({ action: 'windup', targetUid: 'r' });
    expect(aim.units[0].windupRemaining).toBeCloseTo(.15);
    const shot = sampleLabReplay(replay, 1, .3);
    expect(shot.units[0]).toMatchObject({ action: 'attack', windupRemaining: 0 });
    expect(shot.units[1].alive).toBe(true);
    expect(replay).toEqual(before);
  });

  it('samples cast starts, defeat and revival in event order even within one snapshot', () => {
    const replay = replayData();
    replay.events = [
      { time: .05, type: 'cast-start', sourceUid: 'r' },
      { time: .10, type: 'death', targetUid: 'r' },
      { time: .20, type: 'revive', targetUid: 'r', amount: 3 },
    ];
    expect(sampleLabReplay(replay, 0, .06).units[1].action).toBe('casting');
    expect(sampleLabReplay(replay, 0, .11).units[1]).toMatchObject({ action: 'death', alive: false, castRemaining: 0 });
    expect(sampleLabReplay(replay, 0, .20).units[1]).toMatchObject({ action: 'revive', alive: true, hp: 3 });
  });

  it('preserves fractional time across pauses and speed changes and cancels playback on seek', () => {
    const advance = animationClock();
    const replay = replayData();
    const { result } = renderHook(() => useLabPlayback(replay));
    act(() => result.current.toggle());
    advance(110);
    advance(30);
    act(() => result.current.pause());
    advance(800);
    expect(result.current.frame.time).toBeCloseTo(.14);
    act(() => result.current.toggle());
    advance(50);
    act(() => result.current.changeSpeed(2));
    advance(55);
    expect(result.current.frame.time).toBeCloseTo(.30);
    expect(result.current.frame.units[0].action).toBe('attack');
    act(() => result.current.seek(1));
    advance(800);
    expect(result.current.playing).toBe(false);
    expect(result.current.frame).toEqual(replay.frames[1]);
  });

  it('delivers short effects at their own times and lets the last hit finish in both renderers', async () => {
    vi.stubGlobal('Worker', class {
      terminate() {}
      postMessage() {
        this.onmessage({ data: { result: {
          iterations: 1, wins: { draw: 0 }, winRate: { blue: 1, red: 0, draw: 0 }, units: [], meanDuration: .5,
          representative: replayData(),
        } } });
      }
    });
    render(<BattleLab />);
    await screen.findByTestId('lab-3d');
    const advance = animationClock();
    fireEvent.click(screen.getByRole('button', { name: 'Simulate 100 battles' }));
    fireEvent.click(screen.getByRole('button', { name: 'Play replay' }));
    advance(300);
    expect(arena.props).toMatchObject({ playing: true, time: .3, paused: false });
    expect(arena.props.units[0]).toMatchObject({ action: 'attack', windupRemaining: 0 });
    advance(200);
    expect(arena.props).toMatchObject({ playing: true, time: .5 });
    expect(screen.getByRole('button', { name: 'Pause replay' })).toBeTruthy();
    advance(1000);
    expect(arena.props.time).toBeCloseTo(1.5);
    expect(arena.props.units[0].action).toBe('victory');
    advance(400);
    expect(arena.props.paused).toBe(true);
    expect(arena.props.time).toBeGreaterThan(1.75);
    expect(screen.getByText('0.5s / 0.5s')).toBeTruthy();
    fireEvent.change(screen.getByLabelText('Arena view'), { target: { value: 'flat' } });
    expect(document.querySelector('.arena-unit.is-defeated').style.opacity).toBe('0');
    expect(document.querySelectorAll('.arena-replay-effects g')).toHaveLength(0);
    fireEvent.click(screen.getByRole('button', { name: 'Play replay' }));
    expect(screen.getByText('0.0s / 0.5s')).toBeTruthy();
    expect(document.querySelector('.arena-unit.is-defeated')).toBeNull();
  });
});
