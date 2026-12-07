import React, { useEffect } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { BASE } from '../baseUrl.js';
import App, { modeFromHash } from '../components/App.jsx';
import CharacterArtReview from '../components/CharacterArtReview.jsx';
import { UNIT_DATABASE } from '../data/units.js';

const probe = vi.hoisted(() => ({ props: null, focusUnit: vi.fn(), zoom: vi.fn(), camera: {}, mount: vi.fn(), unmount: vi.fn() }));
const factories = vi.hoisted(() => ({ painted: vi.fn(), sculpted: vi.fn(), validate: vi.fn(), registry: vi.fn() }));
vi.mock('../threeD/illustratedRoster.js', () => ({ getIllustratedRosterAsset: unitId => factories.registry(unitId) }));
vi.mock('../threeD/illustratedPiper.js', () => ({ createIllustratedPiper: (...args) => factories.sculpted(...args) }));
vi.mock('../threeD/illustratedCutout.js', () => ({
  createIllustratedCutout: (...args) => factories.painted(...args),
  validateCutoutAsset: asset => { factories.validate(asset); return asset; },
}));
vi.mock('../components/Arena3D.jsx', () => ({ default: function ArenaProbe(props) {
  probe.props = props;
  useEffect(() => {
    probe.mount(props.units[0].id);
    props.onReady({ focusUnit: probe.focusUnit, zoom: probe.zoom, camera: probe.camera });
    return () => { probe.unmount(props.units[0].id); props.onReady(null); };
  }, []);
  return <div data-testid="art-arena" />;
} }));

const sidecar = { url: 'models/illustrated/piper-v6.png', width: 1000, height: 1573, bounds: [199, 37, 572, 1510], parts: [] };
const snapshot = () => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)]));

beforeEach(() => {
  vi.clearAllMocks();
  probe.props = null; probe.camera = {};
  const assets = new Map();
  factories.registry.mockImplementation(unitId => {
    if (!assets.has(unitId)) assets.set(unitId, { ...sidecar, url: `${BASE}/models/illustrated/${unitId}-test.png` });
    return assets.get(unitId);
  });
  localStorage.clear();
  window.history.replaceState(null, '', '#art-review');
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, json: async () => sidecar }));
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('isolated character art review', () => {
  it('adds only the explicit art-review route and opens the painted pilot without changing saves', async () => {
    expect(modeFromHash('#art-review')).toBe('art-review');
    expect(modeFromHash('#campaign')).toBe('campaign');
    expect(modeFromHash('#practice=example')).toBe('practice');
    expect(modeFromHash('#benchmark=example')).toBe('benchmark');
    expect(modeFromHash('')).toBe('menu');
    expect(modeFromHash('#home')).toBe('menu');
    expect(modeFromHash('#unknown')).toBe('lab');
    localStorage.setItem('wt_battle_lab_v1', 'existing-lab-save');
    localStorage.setItem('wt_save', 'existing-campaign-save');
    const saved = snapshot();
    render(<App />);
    await screen.findByRole('heading', { name: 'Meet the Wasteland crew.' });
    await screen.findByTestId('art-arena');
    expect(screen.getByRole('button', { name: 'Painted 2.5D' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByText('39 illustrated characters')).toBeTruthy();
    expect(probe.props.selection).toBeNull();
    expect(probe.props.readOnly).toBe(false);
    expect(probe.props.live).toBe(false);
    expect(probe.props.units).toHaveLength(1);
    expect(probe.props.units[0]).toMatchObject({ uid: 'blue:piper-review', id: 'piper', side: 'blue', row: 5, col: 3, hp: 100, alive: true });
    const scene = {};
    probe.props.modelFactory(scene, probe.props.units[0]);
    expect(factories.painted).toHaveBeenCalledWith(scene, expect.objectContaining({ cameraFacing: true, asset: expect.objectContaining({ url: `${BASE}/models/illustrated/piper-v6.png` }) }));
    expect(probe.focusUnit).toHaveBeenCalledWith('blue:piper-review');
    expect(probe.zoom).toHaveBeenCalledWith(.8);
    expect(probe.camera).toMatchObject({ alpha: Math.PI / 2, beta: 1.4, upperBetaLimit: 1.5, minZ: 20 });
    expect(probe.props.units[0].showHud).toBe(false);
    expect(snapshot()).toEqual(saved);
  });

  it('switches the actual factory, pose and camera while leaving saved games untouched', async () => {
    localStorage.setItem('wt_player_stats', '{"runs":4}');
    const saved = snapshot();
    render(<CharacterArtReview />);
    await screen.findByTestId('art-arena');
    fireEvent.click(screen.getByRole('button', { name: 'Sculpted 3D' }));
    const scene = {};
    probe.props.modelFactory(scene, probe.props.units[0]);
    expect(factories.sculpted).toHaveBeenCalledWith(scene, expect.objectContaining({ uid: 'blue:piper-review', stars: 1 }));
    expect(screen.getByText(/fully sculpted body supports every camera angle/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Walk', exact: true }));
    expect(probe.props.units[0].action).toBe('move');
    fireEvent.click(screen.getByRole('button', { name: 'Attack', exact: true }));
    expect(probe.props.units[0].action).toBe('attack');
    fireEvent.click(screen.getByRole('button', { name: 'Cast', exact: true }));
    expect(probe.props.units[0]).toMatchObject({ action: 'casting', castRemaining: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Side', exact: true }));
    expect(probe.camera.alpha).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: 'Three-quarter', exact: true }));
    expect(probe.camera.alpha).toBe(Math.PI / 4);
    fireEvent.click(screen.getByRole('button', { name: 'Reset camera', exact: true }));
    expect(probe.camera.alpha).toBe(Math.PI / 2);
    fireEvent.click(screen.getByRole('button', { name: 'Idle', exact: true }));
    expect(probe.props.units[0]).toMatchObject({ action: 'idle', castRemaining: 0 });
    expect(snapshot()).toEqual(saved);
  });

  it('offers retry after painted art fails and keeps the independent sculpted option available', async () => {
    fetch.mockRejectedValueOnce(new Error('offline'));
    render(<CharacterArtReview />);
    await screen.findByRole('alert');
    expect(screen.queryByTestId('art-arena')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Sculpted 3D' }));
    expect(screen.getByTestId('art-arena')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Painted 2.5D' }));
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await waitFor(() => expect(screen.getByTestId('art-arena')).toBeTruthy());
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it('replays a defeated pose on repeated clicks and returns the same character to life', async () => {
    render(<CharacterArtReview />); await screen.findByTestId('art-arena');
    fireEvent.change(screen.getByRole('combobox', { name: 'Character' }), { target: { value: 'glory' } });
    const mounts = probe.mount.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Death', exact: true }));
    expect(probe.props.units[0]).toMatchObject({ id: 'glory', hp: 0, alive: false, action: 'death' });
    expect(probe.mount).toHaveBeenCalledTimes(mounts + 1);
    fireEvent.click(screen.getByRole('button', { name: 'Death', exact: true }));
    expect(probe.mount).toHaveBeenCalledTimes(mounts + 2);
    fireEvent.click(screen.getByRole('button', { name: 'Idle', exact: true }));
    expect(probe.props.units[0]).toMatchObject({ id: 'glory', hp: 100, alive: true, action: 'idle' });
  });

  it('selects registered roster art including Robot Dog, remounts the stage, and preserves its chosen pose', async () => {
    render(<CharacterArtReview />); await screen.findByTestId('art-arena');
    const selector = screen.getByRole('combobox', { name: 'Character' });
    expect(selector.querySelectorAll('option')).toHaveLength(Object.keys(UNIT_DATABASE).length);
    fireEvent.click(screen.getByRole('button', { name: 'Walk', exact: true }));
    const initialMounts = probe.mount.mock.calls.length;
    fireEvent.change(selector, { target: { value: 'robot-dog' } });
    expect(screen.getByRole('heading', { name: UNIT_DATABASE['robot-dog'].name })).toBeTruthy();
    expect(probe.props.units[0]).toMatchObject({ id: 'robot-dog', action: 'move', castRemaining: 0 });
    expect(probe.mount).toHaveBeenCalledTimes(initialMounts + 1); expect(probe.unmount).toHaveBeenCalledWith('piper');
    expect(screen.queryByRole('button', { name: 'Sculpted 3D' })).toBeNull();
    expect(factories.registry).toHaveBeenCalledWith('robot-dog');
    const scene = {}; probe.props.modelFactory(scene, probe.props.units[0]);
    expect(factories.painted).toHaveBeenLastCalledWith(scene, expect.objectContaining({ unitId: 'robot-dog', cameraFacing: true, asset: expect.objectContaining({ url: `${BASE}/models/illustrated/robot-dog-test.png` }) }));
    const illustration = screen.getByRole('img', { name: `${UNIT_DATABASE['robot-dog'].name} full-body painted illustration` });
    expect(illustration.querySelector('image').getAttribute('href')).toBe(`${BASE}/models/illustrated/robot-dog-test.png`);
    const rosterMounts = probe.mount.mock.calls.length;
    fireEvent.click(screen.getByRole('button', { name: 'Cast', exact: true }));
    expect(probe.props.units[0]).toMatchObject({ id: 'robot-dog', action: 'casting', castRemaining: 1 });
    expect(probe.mount).toHaveBeenCalledTimes(rosterMounts);
    fireEvent.change(selector, { target: { value: 'piper' } });
    expect(probe.props.units[0]).toMatchObject({ id: 'piper', action: 'casting' });
    expect(screen.getByRole('button', { name: 'Painted 2.5D' }).getAttribute('aria-pressed')).toBe('true');
    expect(screen.getByRole('button', { name: 'Sculpted 3D' })).toBeTruthy();
    probe.props.modelFactory(scene, probe.props.units[0]);
    expect(factories.painted).toHaveBeenLastCalledWith(scene, expect.objectContaining({ unitId: 'piper', asset: expect.objectContaining({ url: `${BASE}/models/illustrated/piper-v6.png` }) }));
    expect(fetch).toHaveBeenCalledTimes(1);
  });
});
