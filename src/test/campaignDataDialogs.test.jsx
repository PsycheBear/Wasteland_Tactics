import React from 'react';
import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within, waitFor } from '@testing-library/react';
import WastelandTactics from '../components/Game.jsx';

describe('campaign settings data dialogs', () => {
  beforeEach(() => {
    localStorage.clear();
    localStorage.setItem('wt_tutorial_seen', '1');
  });
  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('imports and resets data through in-app dialogs without native prompt/confirm/alert', async () => {
    const nativePrompt = vi.spyOn(window, 'prompt').mockImplementation(() => { throw new Error('Native prompt must not block.'); });
    const nativeConfirm = vi.spyOn(window, 'confirm').mockImplementation(() => { throw new Error('Native confirm must not block.'); });
    const nativeAlert = vi.spyOn(window, 'alert').mockImplementation(() => { throw new Error('Native alert must not block.'); });

    render(<WastelandTactics />);
    fireEvent.click(screen.getByRole('button', { name: 'SETTINGS', exact: true }));
    expect(screen.getByRole('button', { name: 'IMPORT SAVE', exact: true })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'IMPORT SAVE', exact: true }));
    const importTitle = await screen.findByText('Import save', { selector: 'h2' });
    const importDialog = importTitle.closest('[role="dialog"]');
    expect(importDialog).toBeTruthy();
    fireEvent.click(within(importDialog).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByText('Import save', { selector: 'h2' })).toBeNull());

    fireEvent.click(screen.getByRole('button', { name: 'RESET SHOP ONLY', exact: true }));
    expect(await screen.findByRole('alertdialog', { name: 'Reset shop purchases?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep purchases' }));

    fireEvent.click(screen.getByRole('button', { name: 'RESET ALL DATA', exact: true }));
    expect(await screen.findByRole('alertdialog', { name: 'Delete all saved data?' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Keep data' }));

    expect(nativePrompt).not.toHaveBeenCalled();
    expect(nativeConfirm).not.toHaveBeenCalled();
    expect(nativeAlert).not.toHaveBeenCalled();
  });
});
