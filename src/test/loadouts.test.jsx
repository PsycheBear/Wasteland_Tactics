import React, { useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import CampaignArmory from '../components/campaign/CampaignArmory.jsx';

vi.mock('../systems/audio.js', () => ({ sound: { terminalTab: vi.fn() } }));
afterEach(cleanup);

function Loadouts() {
  const [tab, setTab] = useState('tacticians');
  const [avatar, setAvatar] = useState('rivet');
  const [settings, setSettings] = useState({});
  return <CampaignArmory armoryTab={tab} setArmoryTab={setTab} settings={settings}
    setSettings={setSettings} tactician={avatar} onTactician={setAvatar} />;
}

it('previews the selected tactician separately from the squad and keeps the choice across category changes', () => {
  render(<Loadouts />);
  const button = name => screen.getByRole('button', { name });
  const preview = screen.getByRole('complementary', { name: 'Live preview' });
  expect(button('Rivet').getAttribute('aria-pressed')).toBe('true');
  expect(preview.querySelector('[data-tactician]').dataset.tactician).toBe('rivet');
  fireEvent.click(button('Bix'));
  expect(button('Rivet').getAttribute('aria-pressed')).toBe('false');
  expect(preview.querySelector('[data-tactician]').dataset.tactician).toBe('bix');
  expect(preview.querySelector('img')).toBeNull();
  fireEvent.click(button('BOARDS'));
  fireEvent.click(button('Rubble Ring'));
  expect(preview.querySelector('[data-tactician]')).toBeNull();
  expect(preview.textContent).toContain('Rubble Ring');
  fireEvent.click(button('TACTICIANS'));
  expect(button('Bix').getAttribute('aria-pressed')).toBe('true');
  expect(preview.querySelector('.armory-stage').style.backgroundImage).toContain('arena-5.webp');
});
