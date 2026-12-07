import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runCombat } from '../systems/combat.js';
import { appendCampaignVisualEvent } from '../threeD/campaignEvents.js';

const audio = vi.hoisted(() => Object.fromEntries(['gunshot', 'laserZap', 'meleeHit', 'hit', 'criticalHit', 'crit', 'death', 'killConfirm'].map(name => [name, vi.fn()])));
vi.mock('../systems/audio.js', () => ({ sound: new Proxy(audio, { get: (target, key) => target[key] || (() => {}) }), WT_SETTINGS: {} }));
let controller;
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); vi.spyOn(Math, 'random').mockReturnValue(.5); controller = new AbortController(); });
afterEach(() => { controller.abort(); vi.clearAllTimers(); vi.useRealTimers(); vi.restoreAllMocks(); });

function duel(position, lethal = false) {
  const fighter = (id, uid, atk) => ({ id, uid, name: id, stars: 1, hp: 10000, maxHp: 10000, currentHp: 10000, atk, baseAtk: atk, def: 0, baseDef: 0, attackSpeed: 1, mana: 0, manaMax: 0, apGain: 0, apOnHit: 0, stunDuration: 0, buffDuration: 0, buffAtkMult: 1, position: 3, items: [] });
  const player = { ...fighter('sarah-lyon', 'player', lethal ? 100000 : 10), position, range: 'dual', attackRange: 2 };
  const enemy = fighter('piper', 'enemy', 0);
  const onVisualEvent = vi.fn();
  const callbacks = Object.fromEntries(['setAnimations', 'setFloatingNumbers', 'setLog', 'setCombatUnits', 'setCombatEnemies', 'setXpNeeded', 'setShop', 'setTimer', 'setBonusGold', 'setItemSelection', 'setItemInventory', 'setAugmentChoice', 'setCombatTick', 'setIncomeBreakdown', 'setDamageStats', 'addMatchHistory', 'generateShop', 'saveGame', 'setRound', 'setGold', 'setXp', 'setHp', 'setLevel', 'setStreak', 'setPhase'].map(name => [name, vi.fn()]));
  runCombat([player], [enemy], { ...callbacks, onVisualEvent, is3D: () => true, board: [player], combatRef: { current: null }, round: 1, hpRef: { current: 100 }, augments: [], xpMetaRef: { current: { level: 3, xpNeeded: 4 } }, signal: controller.signal });
  return { player, enemy, onVisualEvent };
}

describe('campaign sound and 3D visual metadata', () => {
  it.each([{ position: 8, attackMode: 'melee', attackRange: 1, weaponType: 'melee', sound: 'meleeHit' }, { position: 1, attackMode: 'ranged', attackRange: 2, weaponType: 'energy', sound: 'laserZap' }])('uses the actual $attackMode lock for sound and emitted effects', ({ position, attackMode, attackRange, weaponType, sound }) => {
    const frame = vi.spyOn(window, 'requestAnimationFrame');
    const session = duel(position);
    vi.advanceTimersByTime(400);
    expect(session.player._effectiveRange).toBe(attackMode);
    const events = session.onVisualEvent.mock.calls.map(([event]) => event).filter(event => event.attackerUid === 'player' || event.fromUid === 'player');
    expect(events).toEqual(expect.arrayContaining([expect.objectContaining({ type: 'lunge', attackMode, attackRange, weaponType, attackerUid: 'player', targetUid: 'enemy', time: expect.any(Number) }), expect.objectContaining({ type: 'impact', attackMode, attackRange, weaponType, attackerUid: 'player', targetUid: 'enemy' })]));
    expect(events[0].time).toBeGreaterThan(0); expect(events[0].time).toBeLessThanOrEqual(.4);
    expect(audio[sound]).toHaveBeenCalledTimes(1);
    expect(audio[sound === 'meleeHit' ? 'laserZap' : 'meleeHit']).not.toHaveBeenCalled();
    expect(session.enemy.currentHp).toBe(9990);
    // Shared floating damage schedules one frame per hit. The 3D callback
    // returns before either side schedules any additional legacy VFX frames.
    expect(frame).toHaveBeenCalledTimes(2);
    const canonical = events.reduce((buffer, event) => appendCampaignVisualEvent(buffer, event), []);
    expect(canonical).toHaveLength(1);
    expect(canonical[0]).toMatchObject({ cause: 'attack', sourceUid: 'player', targetUid: 'enemy', attackMode, attackRange, weaponType, projectile: attackMode === 'ranged' });
  });

  it('attributes a lethal melee strike with its real attacker and weapon family', () => {
    const session = duel(8, true);
    vi.advanceTimersByTime(400);
    const death = session.onVisualEvent.mock.calls.map(([event]) => event).find(event => event.type === 'death');
    expect(death).toMatchObject({ attackerUid: 'player', targetUid: 'enemy', killerWeaponType: 'melee', attackMode: 'melee', attackRange: 1 });
    expect(session.enemy.currentHp).toBeLessThanOrEqual(0);
  });
});
