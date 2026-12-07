import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import LoadingScreen from '../components/LoadingScreen.jsx';

beforeEach(() => vi.useFakeTimers());
afterEach(() => { cleanup(); vi.clearAllTimers(); vi.useRealTimers(); });

describe('starting the game without a blocked cinematic', () => {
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
