import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCombat, getVisibleUnitElement } from '../systems/combat.js';
import { CAMPAIGN_COMBAT_SECONDS } from '../systems/combatRules.js';

vi.mock('../systems/audio.js', () => ({ sound: new Proxy({}, { get: () => () => {} }), WT_SETTINGS: {} }));
let sessions;
beforeEach(() => { vi.useFakeTimers(); sessions = []; vi.spyOn(Math, 'random').mockReturnValue(0.5); });
afterEach(() => { sessions.forEach(session => session.abort()); vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); document.body.innerHTML = ''; });

function fight({ lethal = false, paused = false } = {}) {
  const signal = new AbortController(); sessions.push(signal);
  const fighter = (id, uid, atk) => ({ id, uid, name: id, stars: 1, hp: 10000, maxHp: 10000, currentHp: 10000, atk, baseAtk: atk, def: 0, baseDef: 0, attackSpeed: 1, mana: 0, manaMax: 0, apGain: 0, apOnHit: 0, stunDuration: 0, buffDuration: 0, buffAtkMult: 1, position: 3, items: [] });
  const player = fighter('nick', 'player', lethal ? 100000 : 10);
  const enemy = fighter('piper', 'enemy', 0);
  const state = { round: 1, gold: 10, xp: 0, hp: 100, level: 3, streak: 0, phase: 'combat' };
  const callbacks = Object.fromEntries(['setAnimations', 'setFloatingNumbers', 'setLog', 'setCombatUnits', 'setCombatEnemies', 'setXpNeeded', 'setShop', 'setTimer', 'setBonusGold', 'setItemSelection', 'setItemInventory', 'setAugmentChoice', 'setCombatTick', 'setIncomeBreakdown', 'setDamageStats', 'addMatchHistory', 'generateShop', 'saveGame'].map(name => [name, vi.fn()]));
  for (const key of Object.keys(state)) callbacks[`set${key[0].toUpperCase()}${key.slice(1)}`] = vi.fn(next => { state[key] = typeof next === 'function' ? next(state[key]) : next; });
  let isPaused = paused;
  const combatRef = { current: null };
  runCombat([player], [enemy], { ...callbacks, board: [player], combatRef, round: 1, hpRef: { current: 100 }, augments: [], xpMetaRef: { current: { level: 3, xpNeeded: 4 } }, signal: signal.signal, isPaused: () => isPaused });
  return { state, player, enemy, callbacks, combatRef, abort: () => signal.abort(), pause: value => { isPaused = value; } };
}

describe('campaign combat lifecycle', () => {
  it('freezes combat ticks and damage while paused without banking elapsed attacks', () => {
    const session = fight({ paused: true });
    vi.advanceTimersByTime(5000);
    expect(session.callbacks.setCombatTick).not.toHaveBeenCalled();
    expect(session.enemy.currentHp).toBe(10000);
    session.pause(false); vi.advanceTimersByTime(400);
    expect(session.enemy.currentHp).toBe(9990);
    expect(session.callbacks.setCombatTick).toHaveBeenLastCalledWith(4);
    session.pause(true); vi.advanceTimersByTime(3000);
    expect(session.enemy.currentHp).toBe(9990);
    session.pause(false); vi.advanceTimersByTime(1000);
    expect(session.enemy.currentHp).toBe(9980);
    expect(session.callbacks.setCombatTick).toHaveBeenLastCalledWith(14);
  });

  it('cancels active combat and all later round progression on session abort', () => {
    const session = fight();
    vi.advanceTimersByTime(1000);
    const ticks = session.callbacks.setCombatTick.mock.calls.length;
    session.abort(); vi.advanceTimersByTime(100000);
    expect(session.combatRef.current).toBeNull();
    expect(session.callbacks.setCombatTick).toHaveBeenCalledTimes(ticks);
    expect(session.state.round).toBe(1);
    expect(session.state.gold).toBe(10);
    expect(session.callbacks.saveGame).not.toHaveBeenCalled();
  });

  it('cancels queued post-round rewards when a completed fight is abandoned', () => {
    const session = fight({ lethal: true });
    vi.advanceTimersByTime(400);
    expect(session.combatRef.current).toBeNull();
    session.abort(); vi.advanceTimersByTime(5000);
    expect(session.state.phase).toBe('combat');
    expect(session.state.round).toBe(1);
    expect(session.state.gold).toBe(10);
    expect(session.callbacks.saveGame).not.toHaveBeenCalled();
  });

  it('records the actual victory and ordered combat log for a completed replay', () => {
    const session = fight({ lethal: true });
    vi.advanceTimersByTime(400);
    expect(session.callbacks.addMatchHistory).toHaveBeenCalledWith(expect.objectContaining({
      won: true, result: 'win', round: 1, log: expect.arrayContaining(['[VICTORY] You stand victorious!']),
    }));
  });

  it('pauses the post-round transition and cancels its later autosave on abort', () => {
    const session = fight({ lethal: true });
    vi.advanceTimersByTime(400);
    session.pause(true); vi.advanceTimersByTime(5000);
    expect(session.state.round).toBe(1);
    session.pause(false); vi.advanceTimersByTime(1500);
    expect(session.state.phase).toBe('prep');
    expect(session.state.round).toBe(2);
    session.abort(); vi.advanceTimersByTime(1000);
    expect(session.callbacks.saveGame).not.toHaveBeenCalled();
  });

  it('allows unresolved fights beyond the old15-second cutoff and ends at the declared limit', () => {
    const session = fight();
    session.player.atk = 0;
    vi.advanceTimersByTime(16000);
    expect(session.combatRef.current).not.toBeNull();
    expect(session.state.phase).toBe('combat');
    vi.advanceTimersByTime((CAMPAIGN_COMBAT_SECONDS - 16) * 1000);
    expect(session.combatRef.current).toBeNull();
    expect(session.callbacks.setCombatTick).toHaveBeenLastCalledWith(600);
    vi.advanceTimersByTime(1500);
    expect(session.state.phase).toBe('prep');
  });

  it('never targets the hidden accessible copy of a unit for legacy combat effects', () => {
    const hidden = document.createElement('div'); hidden.className = 'arena-accessible-grid';
    const hiddenUnit = document.createElement('div'); hiddenUnit.dataset.unitUid = 'player';
    hiddenUnit.getBoundingClientRect = () => ({ left: 0, top: 0, width: 100, height: 100 }); hidden.appendChild(hiddenUnit);
    const visible = document.createElement('div'); visible.dataset.unitUid = 'player';
    visible.getBoundingClientRect = () => ({ left: 300, top: 200, width: 50, height: 60 });
    document.body.append(hidden, visible);
    expect(getVisibleUnitElement('player')).toBe(visible);
    visible.remove();
    expect(getVisibleUnitElement('player')).toBeNull();
  });
});
