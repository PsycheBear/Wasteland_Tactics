import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import CampaignClock from '../components/panels/CampaignClock.jsx';
import { setCombatTick } from '../game/uiStores.js';

afterEach(() => { cleanup(); setCombatTick(0); });
describe('campaign phase clock', () => {
  it('uses preparation seconds outside combat and the authoritative combat clock during battle', () => {
    const view = render(<CampaignClock phase="prep" timer={23} paused={false} />);
    expect(screen.getByText('23s')).toBeTruthy();
    act(() => setCombatTick(145));
    expect(screen.getByText('23s')).toBeTruthy();
    view.rerender(<CampaignClock phase="combat" timer={23} paused={false} />);
    expect(screen.getByText('46s')).toBeTruthy();
    expect(screen.getByText('COMBAT')).toBeTruthy();
    act(() => setCombatTick(610));
    expect(screen.getByText('0s')).toBeTruthy();
    view.rerender(<CampaignClock phase="prep" timer={30} paused />);
    expect(screen.getByText('PAUSED')).toBeTruthy();
    expect(screen.getByText('30s')).toBeTruthy();
  });
});
