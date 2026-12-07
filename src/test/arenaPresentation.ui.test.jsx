import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const probe = vi.hoisted(() => ({ entries: [], engines: 0 }));
vi.mock('@babylonjs/core/Engines/engine.js', () => ({ Engine: class {
  constructor() { probe.engines++; }
  setHardwareScalingLevel() {} resize() {} runRenderLoop() {} stopRenderLoop() {} dispose() {}
  getDeltaTime() { return 16; }
} }));
vi.mock('../threeD/createArenaScene.js', () => ({ createArenaScene: () => {
  const entry = { update: vi.fn(), resize: vi.fn(), render: vi.fn(), dispose: vi.fn(), resetCamera: vi.fn(),
    scene: { executeWhenReady: callback => callback() } };
  probe.entries.push(entry); return entry;
} }));
const { default: Arena3D, CAMPAIGN_BORDERLESS_KEY } = await vi.importActual('../components/Arena3D.jsx');
beforeEach(() => {
  localStorage.clear(); probe.entries = []; probe.engines = 0;
  vi.stubGlobal('WebGLRenderingContext', class {});
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); localStorage.clear(); });

describe('campaign presentation preferences', () => {
  it('defaults to borderless and persists the frame choice without changing campaign saves', () => {
    localStorage.setItem('wt_save', 'existing-checkpoint');
    const view = render(<Arena3D boardMode="campaign" />);
    const toggle = screen.getByRole('button', { name: 'Borderless arena view' });
    expect(toggle.getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('region', { name: '3D Wasteland battlefield' }).classList.contains('is-borderless')).toBe(true);
    expect(probe.entries[0].update).toHaveBeenLastCalledWith(expect.objectContaining({ borderless: true }));
    fireEvent.click(toggle);
    expect(toggle.getAttribute('aria-pressed')).toBe('false');
    expect(localStorage.getItem(CAMPAIGN_BORDERLESS_KEY)).toBe('0');
    expect(probe.entries[0].update).toHaveBeenLastCalledWith(expect.objectContaining({ borderless: false }));
    view.unmount();
    render(<Arena3D boardMode="campaign" />);
    expect(screen.getByRole('button', { name: 'Borderless arena view' }).getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('button', { name: 'Borderless arena view' }));
    expect(localStorage.getItem(CAMPAIGN_BORDERLESS_KEY)).toBe('1');
    expect(localStorage.getItem('wt_save')).toBe('existing-checkpoint');
  });

  it('leaves other arenas framed and forwards pause updates without rebuilding the scene', () => {
    localStorage.setItem(CAMPAIGN_BORDERLESS_KEY, '1');
    const view = render(<Arena3D boardMode="full" />);
    expect(screen.queryByRole('button', { name: 'Borderless arena view' })).toBeNull();
    expect(screen.getByRole('region', { name: '3D Wasteland battlefield' }).classList.contains('is-borderless')).toBe(false);
    const entry = probe.entries[0];
    expect(entry.update).toHaveBeenLastCalledWith(expect.objectContaining({ borderless: false, paused: false }));
    view.rerender(<Arena3D boardMode="full" paused />);
    expect(entry.update).toHaveBeenLastCalledWith(expect.objectContaining({ borderless: false, paused: true }));
    expect(probe.engines).toBe(1); expect(localStorage.getItem(CAMPAIGN_BORDERLESS_KEY)).toBe('1');
  });
});
