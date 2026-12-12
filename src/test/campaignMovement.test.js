import { afterEach, describe, expect, it, vi } from 'vitest';
import { NullEngine } from '@babylonjs/core/Engines/nullEngine.js';
import { generateEnemies, getActiveSynergies, getTraitProgress } from '../systems/combat.js';
import { campaignSceneUnits } from '../threeD/adapters.js';
import { campaignDestinations } from '../threeD/campaignMovement.js';
import { createArenaScene } from '../threeD/createArenaScene.js';
import { HEX_RADIUS, hexToWorld } from '../threeD/hex3D.js';

const fighter = (uid, row, col, opponentUid, extra = {}) => Object.freeze({
  uid, row, col, opponentUid, attackMode: 'melee', alive: true, hp: 100, ...extra,
});
const distance = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pitch = Math.sqrt(3) * HEX_RADIUS;

describe('campaign movement destinations', () => {
  it('meets halfway, places flankers next to their targets and keeps positions stable on later ticks', () => {
    const units = [
      fighter('ally', 7, 0, 'rival'),
      fighter('rival', 0, 6, 'ally'),
      fighter('flanker', 7, 6, 'rival'),
      fighter('guard', 0, 0, 'flanker'),
    ];
    const placed = campaignDestinations(units);
    expect(new Set([...placed.values()].map(p => p.row * 7 + p.col)).size).toBe(4);
    for (const actor of units) {
      expect(distance(placed.get(actor.uid), placed.get(actor.opponentUid))).toBeCloseTo(pitch);
    }
    for (const uid of ['ally', 'rival']) {
      expect(Math.abs(placed.get(uid).row - 3.5)).toBeLessThanOrEqual(1);
    }
    let previous = placed;
    for (let i = 0; i < 12; i++) {
      previous = campaignDestinations(units, previous);
      expect(previous).toEqual(placed);
    }
    expect(units[0]).toMatchObject({ row: 7, col: 0 });
  });

  it('holds ranged units at home, skips the bench and preserves last locations on stun, cast or death', () => {
    const group = [
      fighter('ranged', 0, 4, 'a', { attackMode: 'ranged' }),
      fighter('a', 7, 1, 'ranged'),
      fighter('b', 7, 4, 'ranged'),
      fighter('c', 7, 6, 'ranged'),
      fighter('reserve', -1, 5, 'ranged', { zone: 'bench' }),
    ];
    const placed = campaignDestinations(group);
    expect(placed.has('reserve')).toBe(false);
    expect(placed.get('ranged')).toMatchObject(hexToWorld(0, 4));
    for (const uid of ['a', 'b', 'c']) expect(distance(placed.get(uid), placed.get('ranged'))).toBeCloseTo(pitch);
    const retargeted = [
      fighter('next', 7, 0, 'a', { attackMode: 'ranged' }),
      { ...group[1], opponentUid: 'next', action: 'stunned' },
      { ...group[2], opponentUid: 'next', action: 'casting' },
      { ...group[3], opponentUid: 'next', hp: 0, alive: false },
    ];
    const held = campaignDestinations(retargeted, placed);
    for (const uid of ['a', 'b', 'c']) expect(held.get(uid)).toEqual(placed.get(uid));
    const resumed = campaignDestinations(retargeted.map(actor => ({ ...actor, action: 'ready' })), held);
    for (const uid of ['a', 'b']) expect(distance(resumed.get(uid), resumed.get('next'))).toBeCloseTo(pitch);
    expect(resumed.get('c')).toEqual(placed.get('c'));
    expect(campaignDestinations([{ ...group[1], opponentUid: 'missing' }], held).get('a')).toEqual(placed.get('a'));
  });

  it('resolves circular pursuit without stacking actors or mutating their slots', () => {
    const group = [fighter('a', 7, 0, 'b'), fighter('b', 0, 6, 'c'), fighter('c', 7, 6, 'd'), fighter('d', 0, 0, 'a')];
    const destinations = campaignDestinations(group);
    expect(destinations.size).toBe(group.length);
    expect(new Set([...destinations.values()].map(p => p.row * 7 + p.col)).size).toBe(group.length);
  });
});

describe('campaign planning and combat adapters', () => {
  it('previews both raiders without changing the scripted slots and replaces the preview on Fight', () => {
    const previewEnemies = generateEnemies(1);
    const prep = campaignSceneUnits({ phase: 'prep', previewEnemies });
    expect(prep.map(u => u.illustration)).toEqual(['raider-1', 'raider-2']);
    expect(prep.map(u => u.col)).toEqual([2, 4]);
    expect(prep.map(u => u.localIndex)).toEqual([7, 8]);
    for (const actor of prep) {
      expect(actor).toMatchObject({ side: 'red', zone: 'enemy', action: 'ready', weaponHand: 'right', alive: true });
      expect(actor.opponentUid).toBeUndefined();
      expect(previewEnemies[actor.localIndex].uid).toBe(actor.uid);
    }
    const combat = campaignSceneUnits({ phase: 'combat', previewEnemies,
      combatUnits: [{ uid: 'ally', id: 'sturges', position: 7, currentHp: 450 }],
      combatEnemies: [previewEnemies[8]],
    });
    expect(combat).toHaveLength(2);
    expect(combat[0].opponentUid).toBe(prep[1].uid);
    expect(combat[1]).toMatchObject({ uid: prep[1].uid, opponentUid: 'ally', attackMode: 'melee' });
    expect(campaignSceneUnits({ phase: 'gameover', previewEnemies })).toEqual([]);
  });

  it('displays progress below the threshold without activating bonuses or counting duplicates', () => {
    const board = [null, { id: 'preston' }, { id: 'preston' }];
    expect(getTraitProgress(board)).toContainEqual(expect.objectContaining({ trait: 'minutemen', count: 1 }));
    expect(getActiveSynergies(board)).toEqual([]);
    const deployed = [...board, { id: 'sturges' }];
    expect(getActiveSynergies(deployed).map(t => t.trait)).toEqual(['minutemen']);
    expect(getTraitProgress(deployed)).toContainEqual(expect.objectContaining({ trait: 'medic', count: 1 }));
  });
});

describe('campaign scene timing', () => {
  let engine, arena;
  afterEach(() => {
    arena?.dispose();
    engine?.dispose();
    vi.restoreAllMocks();
  });
  const squad = {
    phase: 'combat',
    combatUnits: [{ id: 'sturges', uid: 'ally', position: 0, currentHp: 650 }],
    combatEnemies: [{ id: 'preston', uid: 'enemy', position: 6, currentHp: 500 }],
    bench: [{ id: 'cade', uid: 'reserve' }],
  };
  function start() {
    engine = new NullEngine({ renderWidth: 880, renderHeight: 500 });
    arena = createArenaScene(engine);
    arena.update({ boardMode: 'campaign', readOnly: true, live: true, units: campaignSceneUnits(squad) });
    arena.render(0);
  }

  it('pauses a step in progress and finishes it despite repeated 100 ms combat snapshots', () => {
    start();
    const actor = arena.getActor('ally');
    const from = actor.position.clone();
    const endpoint = actor.target.clone();
    const reserve = arena.getActor('reserve').position.clone();
    const enemy = arena.getActor('enemy').position.clone();
    arena.render(.1);
    const midway = actor.position.clone();
    expect(distance(midway, from)).toBeGreaterThan(0);
    expect(distance(midway, endpoint)).toBeGreaterThan(0);
    arena.update({ time: .1, paused: true, units: campaignSceneUnits(squad) });
    for (let i = 0; i < 8; i++) arena.render(.1);
    expect(actor.position.asArray()).toEqual(midway.asArray());
    for (const time of [.2, .3]) {
      arena.update({ time, paused: false, units: campaignSceneUnits(squad) });
      arena.render(.1);
    }
    expect(distance(actor.position, endpoint)).toBeCloseTo(0);
    expect(distance(actor.position, enemy)).toBeCloseTo(pitch);
    expect(arena.getActor('reserve').position.asArray()).toEqual(reserve.asArray());
    expect(arena.getActor('enemy').position.asArray()).toEqual(enemy.asArray());
  });

  it.each([['ally', 'enemy'], ['enemy', 'ally']])('lets %s finish the killing blow before victory after 650 ms of unpaused time', (winner, loser) => {
    start();
    const [survivor, defeated, reserve] = [winner, loser, 'reserve'].map(uid => vi.spyOn(arena.getActor(uid).model, 'animate'));
    const last = spy => spy.mock.calls.at(-1)[0];
    const events = ['attack', 'death'].map(type => ({ time: 2, sourceUid: winner, targetUid: loser, type }));
    const fallenSide = loser === 'enemy' ? 'combatEnemies' : 'combatUnits';
    const units = campaignSceneUnits({ ...squad, time: 2, events, [fallenSide]: [{ ...squad[fallenSide][0], currentHp: 0 }] });
    arena.update({ time: 2, units, events });
    arena.render(0);
    expect(last(survivor).action).toBe('attack');
    expect(last(defeated).action).toBe('death');
    arena.render(.1);
    const falling = last(defeated).deathProgress;
    expect(falling).toBeGreaterThan(0);
    arena.update({ paused: true });
    for (let i = 0; i < 10; i++) arena.render(.1);
    expect(last(defeated).deathProgress).toBeCloseTo(falling);
    expect(last(survivor).action).not.toBe('victory');
    arena.update({ paused: false });
    for (let i = 0; i < 5; i++) arena.render(.1);
    arena.render(.049);
    expect(last(survivor).action).not.toBe('victory');
    arena.render(.002);
    expect(last(survivor).action).toBe('victory');
    expect(last(defeated).action).toBe('death');
    expect(last(reserve).action).toBe('idle');
  });
});
