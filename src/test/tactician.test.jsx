import React from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';
import { UNIT_DATABASE } from '../data/units.js';
import { TACTICIANS, getTactician } from '../components/Tactician.jsx';
import ArenaTactician from '../components/ArenaTactician.jsx';
import { campaignSceneUnits } from '../threeD/adapters.js';
import { createArenaScene } from '../threeD/createArenaScene.js';
import { hexToWorld } from '../threeD/hex3D.js';

afterEach(cleanup);

it('keeps player identities disjoint from every shop and combat ID', () => {
  for (const { id } of TACTICIANS) expect(UNIT_DATABASE).not.toHaveProperty(id);
  for (const id of Object.keys(UNIT_DATABASE)) expect(getTactician(id)).toEqual(TACTICIANS[0]);
});

it('shows player HP and emotes without offering equipment, sale, or deployment', () => {
  const dock = vi.fn();
  render(<ArenaTactician player={{ id: 'bix', hp: 73, level: 5 }} onDock={dock} />);
  const avatar = screen.getByRole('img', { name: /Bix.*Level 5.*73 player HP/ });
  const actions = screen.getByRole('button', { name: 'Tactician actions' });
  for (const [name, glyph] of [['Cheer','★'], ['Love','♥'], ['Question','?']]) {
    fireEvent.click(actions);
    fireEvent.click(screen.getByRole('button', { name }));
    const bubble = avatar.querySelector('.tactician-emote');
    expect(bubble.textContent).toBe(glyph);
    fireEvent.animationEnd(bubble);
    expect(avatar.querySelector('.tactician-emote')).toBeNull();
  }
  fireEvent.click(actions);
  expect(screen.queryByRole('button', { name: /Sell|Deploy|Equip/ })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Return to sideline' }));
  expect(dock).toHaveBeenCalledOnce();
});

it('moves the mascot independently of the projected floor, pauses and docks without changing the squad', () => {
  const engine = new NullEngine({ renderWidth: 1024, renderHeight: 560 });
  const canvas = document.createElement('canvas');
  Object.defineProperties(canvas, { clientWidth: { value: 1024 }, clientHeight: { value: 560 } });
  canvas.getBoundingClientRect = () => ({ left: 0, top: 0, width: 1024, height: 560 });
  const anchor = document.createElement('div');
  const arena = createArenaScene(engine, canvas, { tacticianAnchor: anchor });
  try {
    const units = campaignSceneUnits({ phase: 'prep', board: [{ id: 'piper', uid: 'recruit' }] });
    arena.update({ boardMode: 'campaign', borderless: true, units, allowedRows: { blue: [0, 3], red: [] } });
    arena.render(.01);
    const { camera } = arena;
    const project = ({ x,y,z }) => Vector3.Project(new Vector3(x,y,z), Matrix.Identity(), camera.getTransformationMatrix(), camera.viewport.toGlobal(1024,560));
    const sideline = anchor.style.transform;
    expect(sideline).toContain('translate3d');
    const floor = project(hexToWorld(5, 4));
    expect(arena.pickUnitAt(floor.x, floor.y)).toBeFalsy();
    arena.moveTacticianAt(floor.x, floor.y);
    arena.update({ paused: true });
    arena.render(.1);
    expect(anchor.style.transform).toBe(sideline);
    arena.update({ paused: false });
    arena.render(.1);
    expect(anchor.style.transform).not.toBe(sideline);
    arena.dockTactician();
    arena.update({ reducedAnimations: true });
    arena.render(.1);
    expect(anchor.style.transform).toBe(sideline);
    expect(arena.actorCount).toBe(1);
    expect(arena.getActor('recruit').unit).toMatchObject({ id: 'piper', row: 7, col: 0 });
    const piper = arena.getActor('recruit');
    const torso = project(piper.position.add(new Vector3(0, piper.standingHeight * .55, 0)));
    expect(arena.pickUnitAt(torso.x, torso.y)?.uid).toBe('recruit');
  } finally {
    arena.dispose();
    engine.dispose();
  }
});
