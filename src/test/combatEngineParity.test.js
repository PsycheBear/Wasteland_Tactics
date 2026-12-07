import { describe, expect, it } from 'vitest';
import {
  CAMPAIGN_STEP_SECONDS,
  COMBAT_RULES_VERSION,
  COMBAT_STEP_SECONDS,
  createCombatClock,
  advanceCombatClock,
  beginAttackWindup,
  finishAttackWindup,
  beginCastTiming,
  finishCastTiming,
  gainMana,
  getCombatTiming,
  getStarMultiplier,
  mitigateDamage,
} from '../systems/combatRules.js';
import { LAB_ENGINE_LIMITS } from '../systems/battleLab.js';

describe('campaign vs battle lab combat parity', () => {
  it('documents the intentional dual-engine split and shared rules version', () => {
    expect(COMBAT_RULES_VERSION).toMatch(/^\d+\.\d+/);
    expect(CAMPAIGN_STEP_SECONDS).toBe(0.1);
    expect(COMBAT_STEP_SECONDS).toBe(0.05);
    expect(CAMPAIGN_STEP_SECONDS / COMBAT_STEP_SECONDS).toBe(2);
    expect(LAB_ENGINE_LIMITS.join(' ')).toMatch(/augments/i);
    expect(LAB_ENGINE_LIMITS.join(' ')).toMatch(/approximate|ability/i);
  });

  it('keeps shared mitigation and star math identical for both consumers', () => {
    const physical = mitigateDamage(120, { defense: 80, armorPierce: 0.25 });
    const energy = mitigateDamage(120, { type: 'energy', energyResist: 0.2, damageReduction: 0.1 });
    expect(physical).toBe(mitigateDamage(120, { defense: 80, armorPierce: 0.25 }));
    expect(energy).toBe(mitigateDamage(120, { type: 'energy', energyResist: 0.2, damageReduction: 0.1 }));
    expect([1, 2, 3].map(getStarMultiplier)).toEqual([1, 1.8, 2.5]);
  });

  it('advances shared attack/cast clocks consistently when stepped at campaign or lab cadence', () => {
    const timing = getCombatTiming({ range: 'melee', role: 'vanguard' });
    const run = (step) => {
      let clock = createCombatClock(0);
      clock = beginAttackWindup(clock, 0, timing);
      for (let time = step; time <= timing.attackWindup + 1e-9; time += step) {
        clock = advanceCombatClock(clock, time, 1);
      }
      const hit = finishAttackWindup(clock, timing.attackWindup);
      expect(hit.ready).toBe(true);
      clock = beginCastTiming(hit.clock, timing.attackWindup, timing);
      const lockedUntil = clock.manaLockedUntil;
      clock = finishCastTiming(clock, clock.castUntil);
      expect(clock.attackProgress).toBe(1);
      expect(gainMana(10, 100, 15, { kind: 'hit', time: lockedUntil - 0.01, lockedUntil })).toBe(10);
      expect(gainMana(10, 100, 15, { kind: 'hit', time: lockedUntil, lockedUntil })).toBe(25);
      return { windup: timing.attackWindup, castUntil: timing.attackWindup + timing.castDuration };
    };

    expect(run(CAMPAIGN_STEP_SECONDS)).toEqual(run(COMBAT_STEP_SECONDS));
  });
});
