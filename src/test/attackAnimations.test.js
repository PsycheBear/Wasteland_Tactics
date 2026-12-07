import { describe, expect, it } from 'vitest';
import { cutoutAttackProfile, cutoutMotionPose } from '../threeD/illustratedMotion.js';
import { actorCombatPresentation, actorWeaponProfile, ACTOR_POSE_SECONDS } from '../threeD/hex3D.js';
import { combatEffectKind, shouldRenderCombatEffect } from '../threeD/combatEffects.js';
import { campaignModelId, campaignPresentationScale, campaignSceneUnits } from '../threeD/adapters.js';
import { campaignVisualEvent } from '../threeD/campaignEvents.js';

describe('class attack animation polish', () => {
  it('selects distinct envelopes for melee, gun, sniper, caster, vanguard and bosses', () => {
    expect(cutoutAttackProfile({ attackMode: 'melee', weaponKind: 'bat', role: 'vanguard' })).toMatchObject({ name: 'slam', mode: 'melee', lunge: expect.any(Number) });
    expect(cutoutAttackProfile({ attackMode: 'melee', weaponKind: 'knife' }).name).toBe('swing');
    expect(cutoutAttackProfile({ attackMode: 'melee', weaponKind: 'club', role: 'vanguard' }).lunge).toBeGreaterThan(cutoutAttackProfile({ attackMode: 'melee', weaponKind: 'knife' }).lunge);
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'pistol' }).name).toBe('pistol');
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'rifle', role: 'sniper' })).toMatchObject({ name: 'sniper', duration: expect.any(Number), hold: expect.any(Number) });
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'energy', role: 'caster' }).name).toBe('arcane');
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponKind: 'minigun', role: 'vanguard' }).name).toBe('burst');
    expect(cutoutAttackProfile({ attackMode: 'melee', weaponKind: 'claws', isBoss: true, modelId: 'deathclaw' }, 'deathclaw').name).toBe('maul');
    expect(cutoutAttackProfile({ attackMode: 'ranged', weaponType: 'stealth', weaponKind: 'pistol' }).name).toBe('stealth');
  });

  it('keeps pose reconstruction seekable and accelerates only presentation envelopes', () => {
    const base = { action: 'attack', attackAge: .12, attackMode: 'ranged', weaponKind: 'rifle', role: 'sniper', aimSign: 1 };
    const slow = cutoutMotionPose({ ...base, presentationSpeed: 1 }, { unitId: 'maccready' });
    const fast = cutoutMotionPose({ ...base, presentationSpeed: 2 }, { unitId: 'maccready' });
    expect(fast.phase).toBeGreaterThan(slow.phase);
    expect(fast.profile).toBe('sniper');
    const again = cutoutMotionPose({ ...base, presentationSpeed: 2, time: 99 }, { unitId: 'maccready' });
    expect(again.phase).toBeCloseTo(fast.phase);
    expect(again.body.x).toBeCloseTo(fast.body.x);
  });

  it('provides idle, move, cast, hit, death and victory poses for every combat role', () => {
    for (const role of ['medic', 'sniper', 'caster', 'vanguard']) {
      const idle = cutoutMotionPose({ action: 'idle', role, time: 1 }, { unitId: 'piper' });
      const move = cutoutMotionPose({ action: 'move', role, time: 1, speed: 1 }, { unitId: 'piper' });
      const cast = cutoutMotionPose({ action: 'ability', role, time: 1 }, { unitId: 'piper' });
      const hit = cutoutMotionPose({ action: 'hit', role, hitAge: 0.02 }, { unitId: 'piper' });
      const victory = cutoutMotionPose({ action: 'victory', role, time: 1 }, { unitId: 'piper' });
      const death = cutoutMotionPose({ action: 'death', alive: false, deathAge: 0.5, role }, { unitId: 'piper' });
      expect(idle.dead).toBe(false);
      expect(Math.abs(move.joints.legLeft || 0)).toBeGreaterThan(0);
      expect(Math.abs(cast.joints.armLeft || 0)).toBeGreaterThan(.5);
      expect(Math.abs(hit.body.x)).toBeGreaterThan(0);
      expect(Math.abs(victory.joints.armRight || 0)).toBeGreaterThan(.8);
      expect(death.dead).toBe(true);
    }
  });

  it('derives roles for presentation without changing combat-facing weapon mode rules', () => {
    expect(actorWeaponProfile({ id: 'maccready', attackMode: 'ranged' })).toMatchObject({ role: 'sniper', attackMode: 'ranged', weaponKind: 'rifle' });
    expect(actorWeaponProfile({ id: 'dima', attackMode: 'ranged' })).toMatchObject({ role: 'caster', weaponKind: 'energy' });
    expect(actorWeaponProfile({ id: 'cait', attackMode: 'melee' })).toMatchObject({ role: 'vanguard', attackMode: 'melee' });
    expect(actorWeaponProfile({ id: 'deathclaw', modelId: 'deathclaw', attackMode: 'melee' }).weaponKind).toBe('claws');
    expect(ACTOR_POSE_SECONDS.victory).toBeGreaterThan(1);
    expect(actorCombatPresentation({ id: 'piper', uid: 'a', hp: 10, victory: true }, 1, []).action).toBe('victory');
  });

  it('gates FX by settings and tags stealth shots separately', () => {
    expect(combatEffectKind({ type: 'attack', weaponType: 'stealth' }, { id: 'deacon', attackMode: 'ranged', weaponType: 'stealth' })).toBe('stealth');
    expect(shouldRenderCombatEffect({ type: 'physical', cause: 'attack', sourceUid: 'a', targetUid: 'b', time: 1 }, [], { particleFx: false })).toBe(false);
    expect(shouldRenderCombatEffect({ type: 'ability', sourceUid: 'a', targetUid: 'a', time: 1 }, [], { abilityVfx: false })).toBe(false);
    expect(shouldRenderCombatEffect({ type: 'ability', sourceUid: 'a', targetUid: 'a', time: 1 }, [], { particleFx: false, abilityVfx: true })).toBe(true);
    expect(campaignVisualEvent({ type: 'revive', targetUid: 'ally', fromUid: 'dima', unitId: 'dima', time: 1 })).toMatchObject({ type: 'revive', renderOnly: true, targetUid: 'ally' });
  });

  it('remaps bosses/creeps with presentation scale and carries role into campaign actors', () => {
    expect(campaignModelId({ id: 'boss_deathclaw', name: 'Deathclaw Alpha', isBoss: true })).toBe('deathclaw');
    expect(campaignPresentationScale({ id: 'boss_deathclaw', name: 'Deathclaw', isBoss: true }, 'deathclaw')).toBeGreaterThan(1);
    const units = campaignSceneUnits({
      phase: 'combat',
      combatUnits: [{ id: 'maccready', uid: 'blue:mac', currentHp: 100, maxHp: 100, position: 0 }],
      combatEnemies: [{ id: 'creep_1', uid: 'red:creep', name: 'Wasteland Marksman', currentHp: 40, maxHp: 40, position: 0, isBoss: false }],
      animations: {}, events: [], time: 0,
    });
    const sniper = units.find(unit => unit.uid === 'blue:mac');
    expect(sniper.role).toBe('sniper');
    expect(units.find(unit => unit.uid === 'red:creep').modelId).toBe('maccready');
  });
});
