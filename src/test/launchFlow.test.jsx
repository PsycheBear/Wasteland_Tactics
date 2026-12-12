import React, { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import App from '../components/App.jsx';

vi.mock('../systems/audio.js', () => ({ sound: new Proxy({}, { get: () => () => {} }), WT_SETTINGS: {} }));

const button = name => screen.getByRole('button', { name });
beforeEach(() => {
  window.history.replaceState(null, '', '#home');
  localStorage.clear();
  localStorage.setItem('wt_tutorial_seen', '1');
  localStorage.setItem('wt_campaign_view', 'flat');
  localStorage.setItem('wt_settings', JSON.stringify({ volume: 0, reducedAnimations: true }));
});
afterEach(cleanup);

describe('Vault 38 launch sequence', () => {
  it('exposes the profile and replay viewer before starting a run', async () => {
    render(<App />);
    fireEvent.click(button('Open profile and stats'));
    const profile = await screen.findByRole('dialog', { name: 'Vault-Tec profile' }, { timeout: 4000 });
    expect(within(profile).getByRole('button', { name: 'View Replays' })).toBeTruthy();
    fireEvent.click(button('Close'));
    expect(window.location.hash).toBe('#home');
    fireEvent.click(button('PLAY'));
    fireEvent.click(button('Profile & replays'));
    fireEvent.click(button('Close'));
    expect(button('START')).toBeTruthy();
    expect(localStorage.getItem('wt_save')).toBeNull();
  });

  it('returns from the existing settings panel to whichever screen opened it', async () => {
    render(<App />);
    fireEvent.click(button('SETTINGS'));
    expect(await screen.findByRole('button', { name: 'REPLAY TUTORIAL' }, { timeout: 4000 })).toBeTruthy();
    fireEvent.click(button('HOME'));
    expect(window.location.hash).toBe('#home');
    fireEvent.click(button('PLAY'));
    fireEvent.click(button('SETTINGS'));
    fireEvent.click(button('HOME'));
    expect(button('START')).toBeTruthy();
    expect(window.location.hash).toBe('#campaign');
    expect(localStorage.getItem('wt_save')).toBeNull();
  });

  it('uses the selected Tactician for the profile, briefing and standings without changing a run', async () => {
    render(<StrictMode><App/></StrictMode>);
    fireEvent.click(button('PLAY'));
    await screen.findByRole('button', { name: 'START' }, { timeout: 4000 });
    expect(window.location.hash).toBe('#campaign');
    expect(screen.queryByRole('button', { name: 'CONTINUE' })).toBeNull();
    const choices = screen.getByRole('group', { name: 'Choose a Tactician' });
    expect(within(choices).getAllByRole('button').map(el => el.getAttribute('aria-label'))).toEqual(['Sparky', 'Rivet', 'Bix']);
    expect(screen.getByText(/stays out of combat/)).toBeTruthy();
    fireEvent.click(button('Rivet'));
    expect(localStorage.getItem('wt_tactician')).toBe('rivet');
    fireEvent.click(button('Hard'));
    fireEvent.click(button('Back to home'));
    expect(localStorage.getItem('wt_save')).toBeNull();
    expect(window.location.hash).toBe('#home');
    expect(button('Open profile and stats').querySelector('svg[data-tactician="rivet"]')).toBeTruthy();
    fireEvent.click(button('PLAY'));
    expect(button('Hard').getAttribute('aria-pressed')).toBe('true');
    expect(button('Rivet').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('START'));
    const pass = screen.getByRole('dialog', { name: 'Entering the Wasteland' });
    expect(within(pass).getByRole('heading', { name: 'Rivet' })).toBeTruthy();
    expect(within(pass).getByText('Tactician')).toBeTruthy();
    expect(pass.querySelector('svg[data-tactician="rivet"]')).toBeTruthy();
    expect(pass.dataset.reduced).toBe('true');
    expect(within(pass).getByRole('progressbar')).toBeTruthy();
    fireEvent.click(button('Enter the Wasteland'));
    expect(screen.getByText('PREP', { selector: '.wt-phase-badge' })).toBeTruthy();
    expect(button(/^You · Lv/).querySelector('svg[data-tactician="rivet"]')).toBeTruthy();
  });

  it('clears the Tactician preference and restores the default portrait on a full reset', async () => {
    localStorage.setItem('wt_tactician', 'bix');
    render(<App />);
    fireEvent.click(button('SETTINGS'));
    const profile = await screen.findByRole('button', { name: 'Open profile and stats' });
    expect(profile.querySelector('svg[data-tactician="bix"]')).toBeTruthy();
    fireEvent.click(button('RESET ALL DATA'));
    fireEvent.click(button('Delete everything'));
    expect(localStorage.getItem('wt_tactician')).toBeNull();
    expect(profile.querySelector('svg[data-tactician="sparky"]')).toBeTruthy();
  });

  it('continues through the same loading screen and retains the saved run', async () => {
    const save = JSON.stringify({ version: 3, hp: 61, level: 5, round: 5 });
    localStorage.setItem('wt_save', save);
    localStorage.setItem('wt_tactician', 'not-a-roster-id');
    window.history.replaceState(null, '', '#campaign');
    render(<App />);
    fireEvent.click(await screen.findByRole('button', { name: 'CONTINUE' }, { timeout: 4000 }));
    expect(screen.getByRole('heading', { name: 'Sparky' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Enter' });
    expect(button('You · Lv. 5 · 61 HP')).toBeTruthy();
    expect(localStorage.getItem('wt_save')).toBe(save);
  });
});
