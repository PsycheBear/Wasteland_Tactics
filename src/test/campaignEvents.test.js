import { describe, expect, it } from 'vitest';
import { appendCampaignVisualEvent, campaignVisualEvent } from '../threeD/campaignEvents.js';

describe('render-only campaign event bridge', () => {
  it('converts attack callbacks into canonical actor and target identities', () => {
    expect(campaignVisualEvent({ type: 'lunge', attackerUid: 'player-1', targetUid: 'enemy-1', unitId: 'danse', time: 0.5 }))
      .toMatchObject({ type: 'magic', sourceUid: 'player-1', targetUid: 'enemy-1', time: 0.5, projectile: true, amount: 0, renderOnly: true });
    expect(campaignVisualEvent({ type: 'lunge', attackerUid: 'player-2', targetUid: 'enemy-1', unitId: 'cait', time: 0.5 })).toMatchObject({ type: 'physical', projectile: false });
  });

  it('coalesces lunge, projectile and impact into one effect without mutating input', () => {
    const raw = { type: 'lunge', attackerUid: 'a', targetUid: 'b', unitId: 'preston', time: 1 };
    const first = appendCampaignVisualEvent([], raw);
    const before = structuredClone(first);
    let events = appendCampaignVisualEvent(first, { type: 'projectile', fromUid: 'a', toUid: 'b', unitId: 'preston', time: 1 });
    events = appendCampaignVisualEvent(events, { type: 'impact', targetUid: 'b', unitId: 'preston', time: 1, isCrit: true });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ sourceUid: 'a', targetUid: 'b', cause: 'attack', projectile: true, isCrit: true });
    expect(first).toEqual(before);
    expect(raw).not.toHaveProperty('sourceUid');
  });

  it('retains simultaneous independent attackers against the same target', () => {
    let events = [];
    for (const attackerUid of ['a', 'b']) events = appendCampaignVisualEvent(events, { type: 'lunge', attackerUid, targetUid: 'victim', unitId: 'preston', time: 1 });
    events = appendCampaignVisualEvent(events, { type: 'impact', attackerUid: 'a', targetUid: 'victim', unitId: 'preston', time: 1, isCrit: true });
    expect(events.map(event => event.sourceUid)).toEqual(['a', 'b']);
    expect(events).toHaveLength(2);
    expect(events.map(event => event.isCrit)).toEqual([true, false]);
  });

  it('supports untargeted abilities, healing, standalone boss impacts and attributed deaths', () => {
    expect(campaignVisualEvent({ type: 'ability', fromUid: 'curie', unitId: 'curie', time: 1 }))
      .toMatchObject({ type: 'ability', sourceUid: 'curie', targetUid: 'curie', label: 'Emergency Protocol', projectile: false });
    expect(campaignVisualEvent({ type: 'heal', targetUid: 'ally', amount: 120, time: 1 })).toMatchObject({ type: 'heal', targetUid: 'ally', amount: 120 });
    expect(campaignVisualEvent({ type: 'impact', unitId: 'boss', targetUid: 'ally', time: 1 })).toMatchObject({ cause: 'impact', projectile: false });
    const attack = appendCampaignVisualEvent([], { type: 'lunge', attackerUid: 'killer', targetUid: 'victim', unitId: 'cait', time: 1 });
    const events = appendCampaignVisualEvent(attack, { type: 'death', targetUid: 'victim', time: 1 });
    expect(events.at(-1)).toMatchObject({ type: 'death', sourceUid: 'killer', targetUid: 'victim' });
  });

  it('bounds recent events and clears old or future events after a new combat clock', () => {
    let events = [];
    for (let index = 0; index < 100; index++) events = appendCampaignVisualEvent(events, { type: 'heal', targetUid: `ally-${index}`, time: index / 100 });
    expect(events).toHaveLength(64);
    events = appendCampaignVisualEvent(events, { type: 'heal', targetUid: 'later', time: 10 });
    expect(events).toHaveLength(1);
    events = appendCampaignVisualEvent(events, { type: 'heal', targetUid: 'new-fight', time: 0.1 });
    expect(events.map(event => event.targetUid)).toEqual(['new-fight']);
  });

  it('ignores malformed or unsupported callbacks and never invents damage amounts', () => {
    const prior = [{ type: 'heal', time: 1, targetUid: 'a' }];
    for (const raw of [null, {}, { type: 'heal', time: NaN, targetUid: 'a' }, { type: 'lunge', time: 1 }, { type: 'unknown', time: 1 }]) {
      expect(campaignVisualEvent(raw)).toBeNull();
      expect(appendCampaignVisualEvent(prior, raw)).toBe(prior);
    }
    expect(campaignVisualEvent({ type: 'heal', targetUid: 'a', time: 1 }).amount).toBe(0);
  });

  it('carries effective attack mode and cosmetic weapon families without changing callback identity or damage', () => {
    const melee = campaignVisualEvent({ type: 'projectile', unitId: 'sarah-lyon', fromUid: 'sarah', toUid: 'target', time: 1, _effectiveRange: 'melee', _effectiveAttackRange: 1 });
    expect(melee).toMatchObject({ unitId: 'sarah-lyon', type: 'physical', attackMode: 'melee', attackRange: 1, weaponType: 'melee', weaponKind: 'energy', projectile: false, amount: 0, renderOnly: true });
    expect(campaignVisualEvent({ type: 'lunge', attackerUid: 'tom', targetUid: 'target', unitId: 'tom', time: 1 })).toMatchObject({ attackMode: 'melee', weaponKind: 'wrench', projectile: false });
    expect(campaignVisualEvent({ type: 'lunge', attackerUid: 'heavy', targetUid: 'target', unitId: 'fahrenheit', time: 1 })).toMatchObject({ attackMode: 'ranged', weaponType: 'ballistic', weaponKind: 'minigun', projectile: true });
    const rawEnemy = campaignVisualEvent({ type: 'lunge', attackerUid: 'boss', targetUid: 'target', unitId: 'boss_7', time: 1 });
    expect(rawEnemy.unitId).toBe('boss_7'); expect(rawEnemy.weaponType).toBeUndefined();
    const events = appendCampaignVisualEvent([], { type: 'lunge', attackerUid: 'laser', targetUid: 'target', unitId: 'danse', time: 1 });
    const death = appendCampaignVisualEvent(events, { type: 'death', targetUid: 'target', killerWeaponType: 'energy', time: 1 }).at(-1);
    expect(death).toMatchObject({ sourceUid: 'laser', killerWeaponType: 'energy', type: 'death' });
  });
});
