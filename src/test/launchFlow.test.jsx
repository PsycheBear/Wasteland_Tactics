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
  it('keeps the selected avatar, finish, board, effects and audio settings when reopening Loadouts', async () => {
    const saved = {
      volume: 0, uiSoundVolume: 14, ambientVolume: 26, reducedAnimations: true,
      language: 'en', dmgStyle: 'pip', particleFx: false, abilityVfx: false, screenShake: false,
    };
    localStorage.setItem('wt_settings', JSON.stringify(saved));
    render(<App />);
    fireEvent.click(button('Loadouts'));
    fireEvent.click(await screen.findByRole('button', { name: 'Bix' }, { timeout: 4000 }));
    expect(localStorage.getItem('wt_tactician')).toBe('bix');
    fireEvent.click(button('THEMES'));
    const nuka = await screen.findByRole('button', { name: /Nuka-Cola Red/ }, { timeout: 4000 });
    fireEvent.click(nuka);
    fireEvent.click(button('BOARDS'));
    fireEvent.click(button(/Rubble Ring/));
    fireEvent.click(button('SETTINGS'));
    expect(button('SETTINGS').getAttribute('aria-current')).toBe('page');
    fireEvent.change(screen.getByRole('slider', { name: 'SFX Volume' }), { target: { value: '41' } });
    fireEvent.click(button('Large'));
    fireEvent.click(button('HOME'));
    expect(screen.getByRole('main').dataset.theme).toBe('nuka');
    fireEvent.click(button('Loadouts'));
    expect(button('Bix').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('THEMES'));
    expect(button(/Nuka-Cola Red/).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('BOARDS'));
    expect(button(/Rubble Ring/).getAttribute('aria-pressed')).toBe('true');
    expect(JSON.parse(localStorage.getItem('wt_settings'))).toMatchObject({
      ...saved, sfxVolume: 41, uiTheme: 'nuka', boardSkin: 'arena5', fontSize: 'large',
    });
    expect(localStorage.getItem('wt_save')).toBeNull();
  });

  it('links the wallet to the store and confirms the correct bottlecap cost before purchasing', async () => {
    localStorage.setItem('wt_caps', '325');
    render(<App/>);
    fireEvent.click(button('325 bottlecaps, open store'));
    const wallet = await screen.findByRole('button', { name: '325 bottlecaps, get currency' }, { timeout: 4000 });
    wallet.focus();
    fireEvent.click(wallet);
    fireEvent.keyDown(button('CLOSE'), { key: 'Escape' });
    expect(document.activeElement).toBe(wallet);
    fireEvent.click(button('300 C'));
    expect(screen.getByRole('alertdialog').textContent).toContain('300 bottlecaps');
    fireEvent.click(button('CANCEL'));
    expect(localStorage.getItem('wt_caps')).toBe('325');
    fireEvent.click(button('300 C'));
    fireEvent.click(button('BUY NOW'));
    expect(button('25 bottlecaps, get currency')).toBeTruthy();
    expect(screen.getByText('OWNED')).toBeTruthy();
    expect(localStorage.getItem('wt_caps')).toBe('25');
    expect(JSON.parse(localStorage.getItem('wt_owned'))).toEqual(['border_pa']);
  });

  it('shows the actual difficulty modifiers before starting the campaign', async () => {
    render(<App/>);
    fireEvent.click(button('PLAY'));
    fireEvent.click(await screen.findByRole('button', { name: 'Hard' }));
    expect(screen.getByText('Enemy health').nextElementSibling.textContent).toBe('130%');
    expect(screen.getByText('Enemy attack').nextElementSibling.textContent).toBe('120%');
    expect(screen.getByText('Cap income').nextElementSibling.textContent).toBe('90%');
  });

  it('opens Practice from Play without overwriting a campaign or changing its Tactician', async () => {
    const save = JSON.stringify({ version: 3, round: 9 });
    localStorage.setItem('wt_save', save);
    render(<App />);
    fireEvent.click(button('Loadouts'));
    fireEvent.click(await screen.findByRole('button', { name: 'Rivet' }));
    fireEvent.click(button('HOME'));
    expect(screen.queryByRole('button', { name: 'Practice' })).toBeNull();
    fireEvent.click(button('PLAY'));
    expect(button('Rivet').getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(button('Practice'));
    expect(window.location.hash).toBe('#practice');
    expect(await screen.findByRole('button', { name: 'Finish & review' })).toBeTruthy();
    expect(localStorage.getItem('wt_save')).toBe(save);
  });

  it('opens the Store and Leaderboard directly from Home', async () => {
    render(<App />);
    fireEvent.click(button('Store'));
    expect(await screen.findByRole('region', { name: 'Cosmetics store' })).toBeTruthy();
    fireEvent.click(button('HOME'));
    fireEvent.click(button('Leaderboard'));
    expect(await screen.findByRole('heading', { name: 'Leaderboard' })).toBeTruthy();
    expect(window.location.hash).toBe('#leaderboard');
    fireEvent.click(button('Home'));
    expect(window.location.hash).toBe('#home');
  });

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
    localStorage.setItem('wt_player_stats', JSON.stringify({ bestRound: 12 }));
    render(<App />);
    fireEvent.click(button('SETTINGS'));
    const profile = await screen.findByRole('button', { name: 'Open profile and stats' });
    expect(profile.querySelector('svg[data-tactician="bix"]')).toBeTruthy();
    fireEvent.click(button('RESET ALL DATA'));
    fireEvent.click(button('Delete everything'));
    expect(localStorage.getItem('wt_tactician')).toBeNull();
    expect(localStorage.getItem('wt_player_stats')).toBeNull();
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
