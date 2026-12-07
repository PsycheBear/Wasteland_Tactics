import { describe, expect, it, vi } from 'vitest';
import { mitigateDamage, gainMana, getStarMultiplier, getCombatTiming, createCombatClock, advanceCombatClock, beginAttackWindup, finishAttackWindup, beginCastTiming, finishCastTiming } from '../systems/combatRules.js';
import { advanceCampaignAttack, lockCampaignCast, runCombat, triggerAbility } from '../systems/combat.js';

describe('shared combat rules', () => {
  it('mitigates physical, energy, and true damage with explicit independent defenses', () => {
    expect(mitigateDamage(100, { defense: 100 })).toBe(50);
    expect(mitigateDamage(100, { defense: 100, armorPierce: 0.5 })).toBeCloseTo(100 / 1.5);
    expect(mitigateDamage(100, { type: 'energy', defense: 999, energyResist: 0.25, damageReduction: 0.2 })).toBe(60);
    expect(mitigateDamage(100, { type: 'true', defense: 999, energyResist: 0.9, damageReduction: 0.9 })).toBe(100);
    expect(mitigateDamage(NaN)).toBe(0);
    expect(mitigateDamage(100, { defense: -100 })).toBe(100);
  });

  it('caps mana, excludes damage-over-time/reflection, and respects cast lockout', () => {
    expect(gainMana(95, 100, 12)).toBe(100);
    expect(gainMana(20, 100, 12, { kind: 'dot' })).toBe(20);
    expect(gainMana(20, 100, 12, { kind: 'reflection' })).toBe(20);
    expect(gainMana(20, 100, 12, { kind: 'hit', time: 1, lockedUntil: 1.5 })).toBe(20);
    expect(gainMana(20, 100, 12, { kind: 'hit', time: 1.5, lockedUntil: 1.5 })).toBe(32);
    expect(gainMana(NaN, NaN, Infinity)).toBe(0);
  });

  it('shares established campaign star multipliers', () => {
    expect([1, 2, 3].map(getStarMultiplier)).toEqual([1, 1.8, 2.5]);
    expect(getStarMultiplier(99)).toBe(2.5);
    expect(getStarMultiplier(NaN)).toBe(1);
  });

  it('requires a real windup before every attack and carries progress into the next swing', () => {
    const timing = getCombatTiming({ range: 'melee' });
    let clock = beginAttackWindup(createCombatClock(), 0, timing);
    expect(finishAttackWindup(clock, 0.1).ready).toBe(false);
    clock = advanceCombatClock(clock, 0.2, 1);
    const hit = finishAttackWindup(clock, 0.2);
    expect(hit.ready).toBe(true);
    expect(hit.clock.attackProgress).toBeCloseTo(0.2);
    clock = advanceCombatClock(hit.clock, 1, 1);
    clock = beginAttackWindup(clock, 1, timing);
    expect(finishAttackWindup(clock, 1.19).ready).toBe(false);
    expect(finishAttackWindup(clock, 1.2).ready).toBe(true);
  });

  it('handles attack speed changes continuously without a cooldown backlog', () => {
    let clock = { ...createCombatClock(), attackProgress: 0 };
    clock = advanceCombatClock(clock, 0.5, 1);
    expect(clock.attackProgress).toBe(0.5);
    clock = advanceCombatClock(clock, 0.75, 2);
    expect(clock.attackProgress).toBe(1);
    clock = advanceCombatClock(clock, 2, 2, true);
    expect(clock.attackProgress).toBe(1);
  });

  it('separates cast duration, mana lock, recovery, and the subsequent fresh windup', () => {
    const timing = getCombatTiming({ role: 'caster', range: 'ranged' });
    let clock = beginCastTiming(createCombatClock(), 1, timing);
    expect(clock.castUntil).toBe(1.6);
    expect(clock.manaLockedUntil).toBe(1.6);
    expect(clock.recoveryUntil).toBe(1.75);
    clock = finishCastTiming(clock, 1.6);
    expect(beginAttackWindup(clock, 1.7, timing).windupUntil).toBeNull();
    clock = beginAttackWindup(clock, 1.75, timing);
    expect(finishAttackWindup(clock, 2.04).ready).toBe(false);
    expect(finishAttackWindup(clock, 2.05).ready).toBe(true);
  });
});

describe('campaign uses the shared timing clock', () => {
  const soldier = speed => ({ id: 'nick', attackSpeed: speed, stunDuration: 0 });
  const attacks = (unit, end) => {
    const times = [];
    for (let tick = 0; tick <= end * 10; tick++) if (advanceCampaignAttack(unit, tick / 10)) times.push(tick / 10);
    return times;
  };

  it('applies a real first windup and makes a higher attacks/sec stat faster', () => {
    expect(attacks(soldier(1), 2)).toEqual([0.3, 1.3]);
    expect(attacks(soldier(2), 2)).toEqual([0.3, 0.8, 1.3, 1.8]);
  });

  it('blocks attacks throughout cast/recovery and starts a fresh windup afterwards', () => {
    const unit = soldier(1);
    lockCampaignCast(unit, 0);
    const times = attacks(unit, 2);
    expect(times[0]).toBeGreaterThanOrEqual(0.5 + 0.15 + 0.3);
    expect(unit._combatRecovering).toBe(false);
    expect(unit._combatClock.manaLockedUntil).toBe(0.5);
  });

  it('runs actual campaign attacks through windup and the same armor formula', () => {
    vi.useFakeTimers();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const fighter = (id, uid, atk) => ({
      id, uid, name: id, stars: 1, hp: 10000, maxHp: 10000, currentHp: 10000,
      atk, baseAtk: atk, def: 100, baseDef: 100, attackSpeed: 1,
      mana: 0, manaMax: 0, apGain: 0, apOnHit: 0,
      stunDuration: 0, buffDuration: 0, buffAtkMult: 1, position: 3, items: [],
    });
    const player = fighter('nick', 'player', 100);
    const target = fighter('piper', 'target', 0);
    const combatRef = { current: null };
    const setters = Object.fromEntries(['setAnimations', 'setFloatingNumbers', 'setLog', 'setCombatUnits', 'setCombatEnemies', 'setStreak', 'setHp', 'setPhase', 'setGold', 'setXp', 'setLevel', 'setXpNeeded', 'setRound', 'setShop', 'setTimer', 'setBonusGold', 'setItemSelection', 'setItemInventory', 'setAugmentChoice', 'setCombatTick', 'setIncomeBreakdown', 'setDamageStats', 'addMatchHistory'].map(name => [name, vi.fn()]));
    try {
      runCombat([player], [target], { ...setters, board: [player], combatRef, round: 4, hpRef: { current: 100 }, augments: [], xpMetaRef: { current: { level: 3, xpNeeded: 4 } } });
      vi.advanceTimersByTime(399);
      expect(target.currentHp).toBe(10000);
      vi.advanceTimersByTime(1);
      expect(target.currentHp).toBe(9950);
      expect(player.currentHp).toBe(10000);
      expect(setters.setCombatTick).toHaveBeenCalledWith(4);
    } finally {
      clearInterval(combatRef.current);
      vi.clearAllTimers();
      random.mockRestore();
      vi.useRealTimers();
    }
  });

  it('routes representative energy, physical and true campaign abilities through shared mitigation', () => {
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const caster = id => ({ id, uid: id, name: id, atk: 100, stars: 1, items: [] });
    const target = () => ({ uid: 'target', name: 'Target', currentHp: 1000, maxHp: 1000, atk: 1, def: 100, abilityResist: 0.5, damageResist: 0.2 });
    try {
      const energy = target();
      const laser = caster('danse');
      triggerAbility(laser, [laser], [energy], [], 1, []);
      expect(energy.currentHp).toBe(940); //150×50% energy resist×80% general reduction
      const physical = target();
      const sniper = caster('maccready');
      triggerAbility(sniper, [sniper], [physical], [], 1, []);
      expect(physical.currentHp).toBe(840); //400÷(1+100/100)×80%
      const trueTarget = target();
      const claw = caster('deathclaw');
      triggerAbility(claw, [claw], [trueTarget], [], 1, []);
      expect(trueTarget.currentHp).toBe(700);
    } finally { random.mockRestore(); }
  });
});

describe('campaign delayed repeatable casts', () => {
  function scenario(check, playerOverrides = {}, enemyOverrides = {}) {
    vi.useFakeTimers();
    const random = vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const fighter = (id, uid) => ({
      id, uid, name: id, stars: 1, hp: 10000, maxHp: 10000, currentHp: 10000,
      atk: 0, baseAtk: 0, def: 0, baseDef: 0, attackSpeed: 1,
      mana: 0, manaMax: 0, apGain: 0, apOnHit: 0,
      stunDuration: 0, buffDuration: 0, buffAtkMult: 1, position: 3, items: [],
    });
    const player = { ...fighter('danse', 'player'), mana: 100, manaMax: 100, apGain: 100, ...playerOverrides };
    const enemy = { ...fighter('piper', 'enemy'), ...enemyOverrides };
    const combatRef = { current: null };
    const setters = Object.fromEntries(['setAnimations', 'setFloatingNumbers', 'setLog', 'setCombatUnits', 'setCombatEnemies', 'setStreak', 'setHp', 'setPhase', 'setGold', 'setXp', 'setLevel', 'setXpNeeded', 'setRound', 'setShop', 'setTimer', 'setBonusGold', 'setItemSelection', 'setItemInventory', 'setAugmentChoice', 'setCombatTick', 'setIncomeBreakdown', 'setDamageStats', 'addMatchHistory', 'generateShop', 'saveGame'].map(name => [name, vi.fn()]));
    try {
      runCombat([player], [enemy], { ...setters, board: [player], combatRef, round: 4, hpRef: { current: 100 }, augments: [], xpMetaRef: { current: { level: 3, xpNeeded: 4 } } });
      check({ player, enemy, setters });
    } finally {
      clearInterval(combatRef.current);
      vi.clearAllTimers();
      random.mockRestore();
      vi.useRealTimers();
    }
  }

  it('resolves damage and item hooks after cast duration, then casts again when attacks refill mana', () => {
    scenario(({ player, enemy }) => {
      vi.advanceTimersByTime(100);
      expect(player._pendingCast.startedAt).toBe(0.1);
      expect(player.mana).toBe(0);
      vi.advanceTimersByTime(399);
      expect(enemy.currentHp).toBe(10000);
      expect(player.currentHp).toBe(5000);
      expect(player._castCount).toBe(0);
      vi.advanceTimersByTime(1);
      expect(enemy.currentHp).toBe(9850);
      expect(player.currentHp).toBe(6000);
      expect(player._castCount).toBe(1);
      vi.advanceTimersByTime(1000);
      expect(enemy.currentHp).toBe(9700);
      expect(player.currentHp).toBe(7000);
      expect(player._castCount).toBe(2);
    }, { currentHp: 5000, itemAbilityHeal: 0.1, abilityUsed: true });
  });

  it('does not grant mana on cast start or resolution, or double-grant the next attack', () => {
    scenario(({ player }) => {
      vi.advanceTimersByTime(500);
      expect(player.mana).toBe(0);
      vi.advanceTimersByTime(500);
      expect(player.mana).toBe(25);
      vi.advanceTimersByTime(900);
      expect(player.mana).toBe(25);
      expect(player._castCount).toBe(1);
    }, { apGain: 25 });
  });

  it('cancels a pending cast when its caster is stunned before resolution', () => {
    scenario(({ player, enemy }) => {
      vi.advanceTimersByTime(200);
      player.stunDuration = 20;
      vi.advanceTimersByTime(800);
      expect(player._pendingCast).toBeNull();
      expect(player._castCount).toBe(0);
      expect(player.mana).toBe(0);
      expect(enemy.currentHp).toBe(10000);
    });
  });

  it('cancels a pending cast when its caster dies before resolution', () => {
    scenario(({ player, enemy }) => {
      vi.advanceTimersByTime(200);
      player.currentHp = 0;
      vi.advanceTimersByTime(400);
      expect(player._pendingCast).toBeNull();
      expect(player._castCount).toBe(0);
      expect(enemy.currentHp).toBe(10000);
    });
  });

  it('keeps no-ability creeps inert even with stale legacy ability flags or mana', () => {
    scenario(({ player, enemy }) => {
      vi.advanceTimersByTime(2000);
      expect(enemy._pendingCast).toBeNull();
      expect(enemy._castCount).toBe(0);
      expect(player.currentHp).toBe(10000);
    }, { manaMax: 0, mana: 0, apGain: 0 }, { id: 'boss_add', manaMax: 0, mana: 100, abilityUsed: true });
  });

  it('uses the same delayed repeatable casting for enemy squads', () => {
    scenario(({ player, enemy }) => {
      vi.advanceTimersByTime(499);
      expect(player.currentHp).toBe(10000);
      vi.advanceTimersByTime(1);
      expect(player.currentHp).toBe(9850);
      expect(enemy._castCount).toBe(1);
      vi.advanceTimersByTime(1000);
      expect(player.currentHp).toBe(9700);
      expect(enemy._castCount).toBe(2);
    }, { mana: 0, manaMax: 0, apGain: 0 }, { id: 'danse', mana: 100, manaMax: 100, apGain: 100 });
  });

  it('discards an old pending cast when DiMA revives its defeated caster', () => {
    const caster = { id: 'dima', uid: 'dima', name: 'DiMA', stars: 1, currentHp: 1000 };
    const fallen = { id: 'danse', uid: 'fallen', name: 'Danse', currentHp: 0, maxHp: 1000, position: 1, _pendingCast: { resolveAt: 5 }, _combatClock: createCombatClock(1) };
    expect(triggerAbility(caster, [caster, fallen], [], [], 1, [])).toBe(true);
    expect(fallen.currentHp).toBeGreaterThan(0);
    expect(fallen._pendingCast).toBeNull();
    expect(fallen._combatRecovering).toBe(false);
    expect(fallen._combatClock.windupUntil).toBeNull();
  });

  it('preserves the once-per-combat Kellogg revive guard', () => {
    scenario(({ player }) => {
      vi.advanceTimersByTime(400);
      expect(player.kelloggRevived).toBe(true);
      expect(player.currentHp).toBe(3000);
      vi.advanceTimersByTime(1000);
      expect(player.currentHp).toBeLessThanOrEqual(0);
      expect(player.kelloggRevived).toBe(true);
    }, { id: 'kellogg', stars: 3, mana: 0, manaMax: 0, apGain: 0 }, { atk: 20000, baseAtk: 20000 });
  });
});
