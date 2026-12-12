import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import LoadingScreen from '../components/LoadingScreen.jsx';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.clearAllTimers(); vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('starting the game without a blocked cinematic', () => {
  it('tracks actual asset completion, proceeds after optional art fails, and enters automatically', async () => {
    const enter = vi.fn(), assets = [];
    vi.stubGlobal('Image', class { constructor() { assets.push(this); } });
    render(<LoadingScreen campaign3D={false} onComplete={enter}/>);
    const meter = screen.getByRole('progressbar');
    expect(meter.getAttribute('aria-valuenow')).toBe('0');
    await act(async () => assets[0].onload());
    expect(meter.getAttribute('aria-valuenow')).toBe('50');
    await act(async () => assets[1].onerror());
    expect(meter.getAttribute('aria-valuenow')).toBe('100');
    expect(enter).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(enter).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(enter).toHaveBeenCalledOnce();
  });

  it('times out an unresponsive preload and cancels the timeout on unmount', () => {
    const enter = vi.fn();
    const first = render(<LoadingScreen campaign3D={false} onComplete={enter}/>);
    first.unmount();
    render(<LoadingScreen campaign3D={false} onComplete={enter}/>);
    act(() => vi.advanceTimersByTime(9000));
    expect(enter).toHaveBeenCalledOnce();
  });

  it('enters immediately with the visible button and completes only once', () => {
    const enter = vi.fn();
    render(<LoadingScreen onComplete={enter} />);
    fireEvent.click(screen.getByRole('button', { name: 'Enter the Wasteland' }));
    expect(enter).toHaveBeenCalledOnce();
    fireEvent.keyDown(document, { key: 'Enter' });
    act(() => vi.advanceTimersByTime(20000));
    fireEvent.click(screen.getByRole('button', { name: 'Enter the Wasteland' }));
    expect(enter).toHaveBeenCalledOnce();
  });

  it.each(['Enter', ' ', 'Escape'])('accepts %s before boot text has finished', key => {
    const enter = vi.fn();
    const view = render(<LoadingScreen onComplete={enter} />);
    fireEvent.keyDown(document, { key });
    expect(enter).toHaveBeenCalledOnce();
    view.unmount();
    act(() => vi.advanceTimersByTime(20000));
    expect(enter).toHaveBeenCalledOnce();
  });
});
