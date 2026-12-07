import { describe, expect, it } from 'vitest';
import { campaignModelId, campaignSceneUnits, labSceneUnits, practiceSceneUnits } from '../threeD/adapters.js';
import { UNIT_DATABASE } from '../data/units.js';
import { PVE_WAVES } from '../data/pveWaves.js';
import { BOSS_DATABASE } from '../data/bosses.js';
import { actorAnimation, actorCombatPresentation, actorWeaponProfile, ACTOR_POSE_SECONDS } from '../threeD/hex3D.js';
import { appendCampaignVisualEvent } from '../threeD/campaignEvents.js';
import { getWeaponType, WEAPON_TYPES, WEAPON_COLORS } from '../data/unitTypes.js';
import { simulateBattle } from '../systems/battleLab.js';

describe('authoritative game state to 3D actors', () => {
  it('preserves lab instance identity and converts both half-board coordinates', () => {
    const units = labSceneUnits({ blue: [{ id: 'first', unitId: 'danse', row: 0, col: 2, stars: 2 }], red: [{ id: 'other', unitId: 'danse', row: 3, col: 1, stars: 1 }] });
    expect(units.map(({ uid, instanceId, id, row }) => ({ uid, instanceId, id, row }))).toEqual([
      { uid: 'blue:first', instanceId: 'first', id: 'danse', row: 4 }, { uid: 'red:other', instanceId: 'other', id: 'danse', row: 0 },
    ]);
  });
  it('maps practice slots to the matching scene cell and source slot', () => {
    const board = Array(28).fill(null); board[27] = { id: 'p42', unitId: 'curie', stars: 1 };
    expect(practiceSceneUnits({ board })[0]).toMatchObject({ row: 7, col: 6, localIndex: 27, instanceId: 'p42' });
  });
  it('shows upgraded campaign preparation units at full health', () => {
    const [unit] = campaignSceneUnits({ board: [{ ...UNIT_DATABASE.danse, id: 'danse', uid: 'p1', stars: 3 }], phase: 'prep' });
    expect(unit.hp).toBe(unit.maxHp); expect(unit.hp).toBeGreaterThan(UNIT_DATABASE.danse.hp);
  });
  it('retains live zero mana and derives pending casts, targets, and front-row indices', () => {
    const [unit] = campaignSceneUnits({ board: [], phase: 'combat', time: 2, combatUnits: [{ id: 'danse', uid: 'p1', position: 8, stars: 1, currentHp: 50, maxHp: 100, mana: 0, ap: 90, manaMax: 0, _pendingCast: { resolveAt: 2.4 }, _combatClock: { attackProgress: 0.6 } }], events: [{ time: 1.8, sourceUid: 'p1', targetUid: 'e1' }] });
    expect(unit).toMatchObject({ row: 4, col: 1, localIndex: 8, hp: 50, maxHp: 100, ap: 0, apMax: 0, action: 'casting', targetUid: 'e1', attackProgress: 0.6 });
    expect(unit.castRemaining).toBeCloseTo(0.4);
  });
  it('provides a valid model alias for every campaign wave and boss', () => {
    const enemies = [...Object.values(PVE_WAVES).flatMap(wave => wave.creeps.map(creepArt => ({ id: `creep_${creepArt}_0`, creepArt }))), ...Object.values(BOSS_DATABASE).map(boss => ({ id: 'boss_7', name: boss.name }))];
    for (const unit of enemies) expect(UNIT_DATABASE[campaignModelId(unit)], unit.name || unit.creepArt).toBeTruthy();
  });

  it.each(['prep', 'combat'])('keeps duplicate reserve identities and slots alive and idle during %s without changing their stored state', phase => {
    const bench = [null,
      { ...UNIT_DATABASE.nick, id: 'nick', uid: 'reserve-nick-1', stars: 1, items: ['gauss_rifle'], maxHp: 1200, currentHp: 0, mana: 100, position: 8, targetUid: 'foe', action: 'death', _pendingCast: { resolveAt: 10 }, _combatClock: { attackProgress: 1, windupUntil: 10 } },
      null,
      { ...UNIT_DATABASE.nick, id: 'nick', uid: 'reserve-nick-3', stars: 3, items: ['power_armor'] },
    ];
    const before = structuredClone(bench);
    const events = [
      { type: 'attack', sourceUid: 'reserve-nick-1', targetUid: 'foe', time: 1 },
      { type: 'death', sourceUid: 'foe', targetUid: 'reserve-nick-1', time: 1 },
    ];
    const reserves = campaignSceneUnits({ bench, phase, time: 1.1, events, animations: { attacking: ['reserve-nick-1'], ability: ['reserve-nick-3'] } });
    expect(reserves).toHaveLength(2);
    expect(reserves.map(unit => ({ uid: unit.uid, instanceId: unit.instanceId, id: unit.id, row: unit.row, col: unit.col, localIndex: unit.localIndex, benchIndex: unit.benchIndex, stars: unit.stars, items: unit.items }))).toEqual([
      { uid: 'reserve-nick-1', instanceId: 'reserve-nick-1', id: 'nick', row: -1, col: 1, localIndex: 1, benchIndex: 1, stars: 1, items: ['gauss_rifle'] },
      { uid: 'reserve-nick-3', instanceId: 'reserve-nick-3', id: 'nick', row: -1, col: 3, localIndex: 3, benchIndex: 3, stars: 3, items: ['power_armor'] },
    ]);
    for (const unit of reserves) {
      expect(unit).toMatchObject({ zone: 'bench', worldBench: true, side: 'blue', alive: true, action: 'idle', showHud: false, ap: 0 });
      expect(unit.hp).toBe(unit.maxHp);
      expect(unit.attackMode).toBe('ranged');
      expect(unit.targetUid).toBeUndefined(); expect(unit.attackStartedAt).toBeUndefined(); expect(unit.deathStartedAt).toBeUndefined();
    }
    expect(reserves[1].maxHp).toBeGreaterThan(UNIT_DATABASE.nick.hp);
    expect(bench).toEqual(before);
  });

  it('retains a full deployment board and combat actors while reserves are recruited or moved independently', () => {
    const board = Array.from({ length: 14 }, (_, index) => ({ ...UNIT_DATABASE.piper, id: 'piper', uid: `deployed-${index}`, stars: 1 }));
    const recruit = { ...UNIT_DATABASE.piper, id: 'piper', uid: 'new-recruit', stars: 2, items: [] };
    const prep = campaignSceneUnits({ board, bench: [recruit], phase: 'prep' });
    expect(prep.filter(unit => unit.zone === 'board')).toHaveLength(14);
    expect(prep.slice(0, 14).map(unit => [unit.uid, unit.localIndex, unit.row, unit.col])).toEqual(board.map((unit, index) => [unit.uid, index, index < 7 ? 7 : 4, index % 7]));
    const combatUnits = [{ ...board[0], position: 0, currentHp: 20 }];
    const combatEnemies = [{ ...UNIT_DATABASE.cait, id: 'cait', uid: 'enemy', position: 7, currentHp: 0 }];
    const base = { board, combatUnits, combatEnemies, phase: 'combat', time: 1 };
    const beforeRecruit = campaignSceneUnits(base);
    const afterRecruit = campaignSceneUnits({ ...base, bench: [null, recruit] });
    expect(afterRecruit.filter(unit => unit.zone !== 'bench')).toEqual(beforeRecruit);
    expect(afterRecruit.at(-1)).toMatchObject({ uid: 'new-recruit', zone: 'bench', benchIndex: 1, localIndex: 1, action: 'idle', alive: true });
    expect(afterRecruit.find(unit => unit.uid === 'deployed-0').hp).toBe(20);
    expect(afterRecruit.find(unit => unit.uid === 'enemy')).toMatchObject({ zone: 'enemy', hp: 0, alive: false, action: 'death' });
    expect(campaignSceneUnits({ ...base, bench: [] })).toEqual(beforeRecruit);
  });
});

describe('combat presentation clocks and weapon families', () => {
  it('carries a complete cosmetic weapon profile and real attack speed for every roster identity', () => {
    for (const [id, definition] of Object.entries(UNIT_DATABASE)) {
      expect(Object.hasOwn(WEAPON_TYPES, id), id).toBe(true);
      expect(Object.hasOwn(WEAPON_COLORS, getWeaponType(id)), id).toBe(true);
      const [actor] = campaignSceneUnits({ board: [{ id, uid: `roster-${id}`, ...definition }], phase: 'prep' });
      expect(actor.weaponKind, id).toBeTruthy();
      expect(actor.weaponType, id).toBe(getWeaponType(id, actor.attackMode));
      expect(actor.attackSpeed, id).toBe(definition.attackSpeed);
      expect(['melee', 'ranged']).toContain(actor.attackMode);
    }
    expect(getWeaponType('glory')).toBe('ballistic'); expect(getWeaponType('fahrenheit')).toBe('ballistic');
    expect(getWeaponType('preston')).toBe('energy'); expect(getWeaponType('ronnie')).toBe('energy');
    expect(getWeaponType('liberty')).toBe('explosive'); expect(getWeaponType('codsworth')).toBe('energy');
    expect(getWeaponType('constructor')).toBe('ballistic');
    expect(getWeaponType('sarah-lyon', 'melee')).toBe('melee'); expect(getWeaponType('sarah-lyon', 'ranged')).toBe('energy');
    // Props do not decide range: the same wrench can be carried by a ranged custom actor.
    expect(actorWeaponProfile({ id: 'tom', range: 'ranged', attackRange: 3 })).toMatchObject({ weaponKind: 'wrench', attackMode: 'ranged' });
    expect(actorWeaponProfile({ id: 'hancock', position: 8, _effectiveRange: 'ranged', _effectiveAttackRange: 4 })).toMatchObject({ attackMode: 'ranged', attackRange: 4 });
  });

  it('animates canonical campaign attack events from their shot time rather than cooldown charge', () => {
    const events = appendCampaignVisualEvent([], { type: 'lunge', attackerUid: 'gunner', targetUid: 'foe', unitId: 'danse', time: 1 });
    const source = { id: 'danse', uid: 'gunner', position: 7, currentHp: 100, maxHp: 100, attackSpeed: 1.7, _combatClock: { attackProgress: .93 } };
    const [actor] = campaignSceneUnits({ board: [], combatUnits: [source], phase: 'combat', time: 1.09, events });
    expect(actor).toMatchObject({ action: 'attack', weaponType: 'energy', weaponKind: 'energy', attackMode: 'ranged', attackSpeed: 1.7, targetUid: 'foe', attackStartedAt: 1, attackCharge: .93 });
    expect(actor.attackAge).toBeCloseTo(.09); expect(actor.attackProgress).toBeCloseTo(.09 / ACTOR_POSE_SECONDS.attack);
    expect(actorAnimation(actor, 1.09, events)).toBe('attack');
    const early = actorCombatPresentation({ ...actor, action: 'ready', attackStartedAt: null }, .9, events);
    expect(early.action).toBe('idle'); expect(early.attackStartedAt).toBeNull();
    const later = actorCombatPresentation({ ...actor, action: 'ready' }, 1.09, events);
    expect(later.attackProgress).toBeCloseTo(actor.attackProgress);
    const windup = actorCombatPresentation({ ...actor, action: 'windup', windupRemaining: .15, windupProgress: .5 }, 1.2, events);
    expect(windup.action).toBe('windup'); expect(windup.attackProgress).toBe(.5);
    const nextWindup = actorCombatPresentation({ ...actor, action: 'windup', windupRemaining: .225, windupProgress: .25 }, 2.3, events);
    expect(nextWindup.action).toBe('windup'); expect(nextWindup.attackAge).toBeCloseTo(1.3); expect(nextWindup.attackProgress).toBe(.25);
    expect(source._combatClock.attackProgress).toBe(.93);
  });

  it('returns finite event-relative hit/death ages, leaves unknown deaths uncached and ignores future events', () => {
    const events = [
      { type: 'physical', cause: 'attack', time: 2, sourceUid: 'killer', targetUid: 'victim' },
      { type: 'death', time: 2, sourceUid: 'killer', targetUid: 'victim', killerWeaponType: 'energy' },
      { type: 'death', time: 8, sourceUid: 'future-killer', targetUid: 'victim', killerWeaponType: 'explosive' },
    ];
    const dead = { id: 'cait', uid: 'victim', hp: 0, alive: false };
    const pose = actorCombatPresentation(dead, 2.2, events);
    expect(pose).toMatchObject({ action: 'death', deathStartedAt: 2, killerUid: 'killer', killerWeaponType: 'energy' });
    expect(pose.deathAge).toBeCloseTo(.2); expect(pose.deathProgress).toBeCloseTo(.25); expect(pose.hitAge).toBeCloseTo(.2);
    expect(actorCombatPresentation(dead, 2.8, events).deathProgress).toBeCloseTo(1);
    expect(actorCombatPresentation(dead, 9, [])).toMatchObject({ deathStartedAt: null, deathAge: null, deathProgress: null });
    expect(actorCombatPresentation({ id: 'cait', uid: 'victim', hp: 10 }, 1.9, events)).toMatchObject({ action: 'idle', deathAge: null, hitAge: null });
    expect(actorCombatPresentation({}, 2, [{ type: 'death', time: 1 }]).killerUid).toBeNull();
  });

  it('resets old-life attack/hit/death poses on revival and orders same-tick re-kills correctly', () => {
    const events = [
      { type: 'attack', time: 1, sourceUid: 'kellogg', targetUid: 'foe' },
      { type: 'physical', time: 1.1, sourceUid: 'foe', targetUid: 'kellogg' },
      { type: 'death', time: 1.1, sourceUid: 'foe', targetUid: 'kellogg' },
      { type: 'revive', time: 1.1, sourceUid: 'medic', targetUid: 'kellogg' },
    ];
    const live = { id: 'kellogg', uid: 'kellogg', hp: 30, alive: true, attackStartedAt: 1, deathStartedAt: 1.1 };
    expect(actorCombatPresentation(live, 1.2, events)).toMatchObject({ action: 'revive', attackAge: null, hitAge: null, deathAge: null, killerUid: null });
    const killedAgain = [...events, { type: 'death', time: 1.1, sourceUid: 'other-foe', targetUid: 'kellogg', killerWeaponType: 'melee' }];
    expect(actorCombatPresentation({ ...live, hp: 0, alive: false }, 1.2, killedAgain)).toMatchObject({ action: 'death', deathStartedAt: 1.1, killerUid: 'other-foe', killerWeaponType: 'melee' });
    const afterNewAttack = [...events, { type: 'attack', time: 1.1, sourceUid: 'kellogg', targetUid: 'foe-2' }];
    expect(actorCombatPresentation(live, 1.2, afterNewAttack)).toMatchObject({ action: 'attack', attackStartedAt: 1.1, targetUid: 'foe-2' });
    const beforeRevival = actorCombatPresentation({ ...live, hp: 0, alive: false, attackStartedAt: null, deathStartedAt: null }, 1.05, events);
    expect(beforeRevival.deathAge).toBeNull();
  });

  it('keeps target selection tied to outgoing actions and suppresses hit flashes for dodged shots', () => {
    const events = [
      { type: 'attack', time: 1, sourceUid: 'a', targetUid: 'b' },
      { type: 'heal', time: 1.1, sourceUid: 'a', targetUid: 'a' },
      { type: 'death', time: 1.1, sourceUid: 'a', targetUid: 'c' },
      { type: 'dodge', time: 1.1, sourceUid: 'enemy', targetUid: 'a' },
      { type: 'attack', time: 1.1, sourceUid: 'enemy', targetUid: 'a' },
    ];
    const pose = actorCombatPresentation({ id: 'deacon', uid: 'a', hp: 100 }, 1.2, events);
    expect(pose.targetUid).toBe('b'); expect(pose.hitAge).toBeNull();
  });

  it('records the lab dual-range lock in every replay frame without deriving it from later movement', () => {
    const battle = simulateBattle([{ unitId: 'hancock', id: 'dual', row: 3, col: 3, stars: 1 }], [{ unitId: 'cait', id: 'target', row: 0, col: 3, stars: 1 }], { seed: 41, maxTime: 8 });
    const frames = battle.frames.map(frame => frame.units.find(unit => unit.uid === 'blue:dual')).filter(Boolean);
    expect(frames.length).toBeGreaterThan(1);
    expect(frames.every(unit => unit.attackMode === 'ranged' && unit.attackRange > 1)).toBe(true);
    const late = frames.at(-1);
    expect(actorWeaponProfile({ ...late, row: 4 }).attackMode).toBe('ranged');
    const meleeBattle = simulateBattle([{ unitId: 'hancock', id: 'dual', row: 0, col: 3 }], [{ unitId: 'cait', id: 'target', row: 0, col: 3 }], { seed: 41, maxTime: 1 });
    expect(meleeBattle.frames[0].units.find(unit => unit.uid === 'blue:dual')).toMatchObject({ attackMode: 'melee', attackRange: 1 });
  });
});
