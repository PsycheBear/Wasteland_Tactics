// Event-relative poses for painted characters. No accumulated rotations or wall
// clock reads: replay scrubbing, pause and revive reconstruct the same result.
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (low, high, value) => { const t = clamp((value - low) / (high - low)); return t * t * (3 - 2 * t); };
const sign = value => value < 0 ? -1 : 1;

const ROLE_HINTS = Object.freeze({
  sniper: { duration: .72, recoil: .12, lean: .11, windup: .9 },
  caster: { duration: .68, recoil: .04, lean: .05, castLift: .055 },
  vanguard: { duration: .62, lunge: .28, lean: .2, hitKick: 1.35 },
  medic: { duration: .55, recoil: .03, lean: .03, castLift: .04 },
});

/** Class/weapon attack envelopes used by painted and procedural presenters. */
export function cutoutAttackProfile(input = {}, unitId = '') {
  const kind = String(input.weaponKind || '').toLowerCase();
  const category = `${kind} ${String(input.weaponType || '').toLowerCase()}`;
  const mode = String(input.attackMode || '').toLowerCase();
  const role = String(input.role || '').toLowerCase();
  const boss = !!input.isBoss || /deathclaw|radscorpion|swan|courser|lorenzo|boss/.test(`${unitId} ${input.modelId || ''}`);
  // Range rules take priority over a visible prop: Tom can shoot while carrying
  // a wrench, and Cross can make an energy attack while holding a hammer.
  const melee = mode === 'melee' || mode === 'bite' || mode !== 'ranged' && (/melee|blade|knife|bat|claw|wrench|club|fist|hammer|bite|unarmed/.test(category) || ['dogmeat', 'robot-dog', 'strong', 'cait', 'deathclaw', 'sturges'].includes(unitId));
  if (melee) {
    if (boss && (/claw|deathclaw/.test(kind) || unitId === 'deathclaw' || /deathclaw/.test(String(input.modelId || '')))) {
      return { name: 'maul', mode: 'melee', duration: .78, lunge: .34, lean: .22, role: role || 'boss' };
    }
    if (/bite|maul/.test(kind) || mode === 'bite' || ['dogmeat', 'robot-dog'].includes(unitId)) {
      return { name: 'bite', mode: 'melee', duration: .62, lunge: .27 + (role === 'vanguard' ? .04 : 0), lean: .16, role };
    }
    if (/slam|club|hammer|sledge|fist|unarmed/.test(kind) || unitId === 'strong' || role === 'vanguard' && /club|bat|fist/.test(kind)) {
      const hint = ROLE_HINTS.vanguard;
      return { name: 'slam', mode: 'melee', duration: role === 'vanguard' ? hint.duration + .08 : .7, lunge: role === 'vanguard' ? hint.lunge : .18, lean: role === 'vanguard' ? hint.lean : .23, role };
    }
    const swing = { name: 'swing', mode: 'melee', duration: .58, lunge: .21, lean: .16, role };
    if (role === 'vanguard') { swing.duration = .64; swing.lunge = .26; swing.lean = .19; }
    return swing;
  }
  if ((!kind && role === 'sniper') || /rifle|sniper|musket/.test(kind || category)) {
    const hint = ROLE_HINTS.sniper;
    return {
      name: role === 'sniper' ? 'sniper' : 'rifle',
      mode: 'ranged',
      duration: role === 'sniper' ? hint.duration : .55,
      recoil: role === 'sniper' ? hint.recoil : .1,
      lean: role === 'sniper' ? hint.lean : .08,
      hold: role === 'sniper' ? .22 : .08,
      role: role || 'sniper',
    };
  }
  if (/medical|healer|healing|medic|stimpak|support/.test(kind || category) || (!kind && role === 'medic')) {
    return { name: 'medical', mode: 'ranged', duration: ROLE_HINTS.medic.duration, recoil: ROLE_HINTS.medic.recoil, lean: ROLE_HINTS.medic.lean, role: role || 'medic' };
  }
  if (/microphone|sonic/.test(category)) return { name: 'sonic', mode: 'ranged', duration: .6, recoil: .03, lean: .04, role };
  if (/radiation/.test(category) || role === 'caster' && /radiation|atom/.test(category)) {
    return { name: 'radiation', mode: 'ranged', duration: role === 'caster' ? .7 : .62, recoil: .05, lean: .04, role: role || 'caster' };
  }
  if (/explosive|launcher|missile|rocket/.test(category)) return { name: 'launcher', mode: 'ranged', duration: .75, recoil: .16, lean: .14, role };
  if (/minigun|gatling|flamer|automatic|burst|smg/.test(category)) {
    return { name: 'burst', mode: 'ranged', duration: role === 'vanguard' ? .72 : .65, recoil: role === 'vanguard' ? .09 : .075, lean: .055, role };
  }
  if (/stealth|silencer/.test(category) || input.weaponType === 'stealth') {
    return { name: 'stealth', mode: 'ranged', duration: .5, recoil: .05, lean: .04, role };
  }
  if (/energy|laser|plasma/.test(category) || (!kind && role === 'caster')) {
    return {
      name: role === 'caster' ? 'arcane' : 'energy',
      mode: 'ranged',
      duration: role === 'caster' ? ROLE_HINTS.caster.duration : .5,
      recoil: role === 'caster' ? ROLE_HINTS.caster.recoil : .065,
      lean: role === 'caster' ? ROLE_HINTS.caster.lean : .055,
      role: role || 'caster',
    };
  }
  if (/shotgun|scatter/.test(category)) return { name: 'shotgun', mode: 'ranged', duration: .58, recoil: .15, lean: .12, role };
  return { name: 'pistol', mode: 'ranged', duration: .48, recoil: .085, lean: .075, role };
}

export function cutoutMotionSeed(value) {
  let hash = 2166136261;
  for (const char of String(value)) { hash ^= char.charCodeAt(0); hash = Math.imul(hash, 16777619); }
  return (hash >>> 0) / 4294967295;
}

/** The hull preserves floor contact without scanning every triangle each frame. */
export function cutoutSilhouetteHull(source, pixelScale) {
  const [ox, oy] = source.origin;
  const points = source.parts.flatMap(part => part.contours.flatMap(ring => ring.map(([x, y]) => [(ox - x) * pixelScale, (oy - y) * pixelScale])))
    .sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const unique = points.filter((point, index) => !index || point[0] !== points[index - 1][0] || point[1] !== points[index - 1][1]);
  if (unique.length < 3) return unique;
  const cross = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
  const half = values => { const hull = []; for (const point of values) { while (hull.length > 1 && cross(hull.at(-2), hull.at(-1), point) <= 0) hull.pop(); hull.push(point); } return hull; };
  const lower = half(unique), upper = half([...unique].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

export function transformedCutoutBounds(hull, angle = 0, sx = 1, sy = 1) {
  const cosine = Math.cos(angle), sine = Math.sin(angle);
  let left = Infinity, right = -Infinity, bottom = Infinity, top = -Infinity;
  for (const [x, y] of hull) {
    const px = x * sx * cosine - y * sy * sine, py = x * sx * sine + y * sy * cosine;
    left = Math.min(left, px); right = Math.max(right, px); bottom = Math.min(bottom, py); top = Math.max(top, py);
  }
  return { left, right, bottom, top };
}

export function cutoutMotionPose(input = {}, { unitId = '', seed = 0, paintedBody = false } = {}) {
  const time = Math.max(0, finite(input.time)), speed = clamp(finite(input.speed, 1), .1, 4);
  const present = clamp(finite(input.presentationSpeed, 1), .25, 4);
  const action = input.action || 'idle', facing = sign(finite(input.aimSign, finite(input.aimDirection, 1)));
  const role = String(input.role || '').toLowerCase();
  const profile = cutoutAttackProfile(input, unitId);
  const duration = clamp(finite(input.attackDuration, profile.duration), .12, 2);
  const explicitPhase = Number.isFinite(input.attackProgress), eventAge = Number.isFinite(input.attackAge);
  // Presentation speed only resamples the pose envelope; combat ages stay authoritative.
  const phase = explicitPhase ? clamp(input.attackProgress) : eventAge ? clamp(input.attackAge * present / duration) : (time * speed * present / duration + seed * .13) % 1;
  const beat = time * present + (input.jointMotion ? seed * 5 : 0);
  const beast = ['dogmeat', 'robot-dog'].includes(unitId);
  const body = { x: 0, y: 0, rotation: 0, sx: facing, sy: 1 };
  const joints = Object.create(null);
  const result = { body, joints, opacity: 1, dead: false, centerCorpse: false, profile: profile.name, attackMode: profile.mode, phase, role: profile.role || role || null };
  if (input.alive === false || ['death', 'dead'].includes(action)) {
    const age = Number.isFinite(input.deathAge) ? Math.max(0, input.deathAge) : Number.isFinite(input.deathProgress) ? clamp(input.deathProgress) * .65 : .65;
    const kind = String(input.killerWeaponType || input.deathKind || 'ballistic').toLowerCase();
    const energy = /energy|laser|plasma|disintegrat/.test(kind), explosive = /explosive|rocket|missile/.test(kind);
    const impact = energy ? .46 : explosive ? .33 : .4 + seed * .055;
    const fall = Number.isFinite(input.deathAge) ? smooth(.03, impact, age) : clamp(finite(input.deathProgress, 1));
    const settle = energy ? 0 : Math.sin(Math.PI * clamp((age - impact) / .13));
    const stagger = Math.sin(Math.PI * clamp(age / .15));
    const fallSign = Number.isFinite(input.deathDirection) ? sign(input.deathDirection) : -facing;
    const angle = energy ? .42 : Math.PI / 2 + (seed - .5) * .1;
    const fade = smooth(energy ? .24 : .62, energy ? 1.02 : 1.25, age);
    const scale = energy ? 1 - .32 * fade : 1 - .24 * fall;
    body.rotation = fallSign * (angle * fall + .11 * stagger - .055 * settle);
    body.x = -fallSign * stagger * .10;
    joints.head = stagger * .18;
    joints.armRight = -.46 * stagger;
    joints.armLeft = .35 * stagger;
    body.sx = facing * scale; body.sy = scale;
    body.y = .045 * settle + (explosive ? Math.sin(clamp(age / impact) * Math.PI) * .14 : 0);
    result.opacity = 1 - fade; result.dead = true; result.centerCorpse = true;
    result.corpseProgress = fall;
    return result;
  }

  if (['victory', 'win', 'celebrate'].includes(action)) {
    const cheer = Math.sin(beat * 5.2);
    if (beast) joints.tail = cheer * .48;
    // A single raised fist keeps the other shoulder relaxed through the salute.
    const pump = (cheer + 1) / 2;
    joints.armLeft = .10 + pump * .10;
    joints.armRight = -.95 - pump * .9;
    joints.forearmRight = -.47 - pump * .32;
    joints.head = .04 + cheer * .04;
    body.y = Math.pow(pump, 3) * (beast ? .16 : .09);
    body.rotation = facing * (.018 + cheer * .048);
    joints.weapon = .15;
    return result;
  }

  if (['move', 'moving', 'walk', 'run'].includes(action)) {
    const walk = Math.sin(beat * (beast ? 23 : role === 'vanguard' ? 15 : 19));
    if (beast) joints.tail = walk * .44;
    const stride = role === 'vanguard' ? .28 : role === 'sniper' ? .2 : .24;
    joints.legLeft = walk * stride; joints.legRight = -walk * stride;
    joints.shinLeft = Math.max(0, -walk) * .18; joints.shinRight = Math.max(0, walk) * .18;
    joints.armLeft = -walk * .14; joints.armRight = walk * .14;
    joints.head = Math.sin(beat * 2.2) * .038;
    body.y = Math.abs(walk) * (paintedBody ? .038 : .025);
    body.rotation = paintedBody ? facing * .043 + walk * .023 : 0;
  } else if (action === 'windup') {
    const ready = smooth(0, 1, phase);
    const sniperHold = profile.name === 'sniper' || role === 'sniper';
    body.rotation = facing * (profile.mode === 'melee' ? -.08 : sniperHold ? .04 : .025) * ready;
    body.x = facing * (profile.mode === 'melee' ? .055 : sniperHold ? -.03 : -.015) * ready;
    joints.armRight = (profile.mode === 'melee' ? .5 : sniperHold ? -1.12 : -.98) * ready;
    joints.forearmRight = (sniperHold ? -.22 : -.16) * ready;
    joints.armLeft = (sniperHold ? -.55 : -.35) * ready;
    joints.head = facing * (sniperHold ? -.07 : -.045) * ready;
    if (sniperHold) body.y = .01 * ready;
  } else if (action === 'attack') {
    const recover = 1 - smooth(.65, 1, phase);
    if (profile.mode === 'ranged') {
      const pulse = ['medical', 'sonic', 'radiation', 'arcane'].includes(profile.name);
      const sniper = profile.name === 'sniper';
      const kick = profile.name === 'burst' ? Math.exp(-phase * 3.5) * (.45 + .55 * Math.max(0, Math.cos(phase * 34)))
        : pulse ? Math.exp(-phase * 5)
          : sniper ? Math.exp(-Math.max(0, phase - (profile.hold || .18)) * 9)
            : Math.exp(-phase * 11);
      const hold = sniper ? smooth(0, profile.hold || .18, phase) : 1;
      body.x = facing * (profile.recoil * kick - .018 * recover);
      body.rotation = facing * (.025 * recover - profile.lean * kick * hold);
      body.y = profile.name === 'launcher' ? .018 * kick : pulse ? .035 * Math.sin(phase * Math.PI) : sniper ? .012 * hold : .006 * recover;
      const aim = 1 - smooth(sniper ? .67 : .51, 1, phase);
      joints.armRight = -(pulse ? .35 : sniper ? 1.15 : 1.02) * aim - kick * (pulse ? .025 : .115);
      joints.forearmRight = -(sniper ? .22 : .14) * aim + kick * .055;
      joints.armLeft = -(pulse ? .12 : sniper ? .55 : .42) * aim;
      joints.forearmLeft = -.12 * aim;
      joints.weapon = kick * .16; joints.head = facing * (-.045 * recover + kick * .075);
      if (profile.name === 'stealth') { body.x *= .65; body.rotation *= .7; joints.weapon = kick * .08; }
    } else {
      const strike = 1 - smooth(.04, profile.name === 'slam' ? .66 : .54, phase);
      const follow = Math.sin(phase * Math.PI) * (1 - smooth(.3, .97, phase));
      const maul = profile.name === 'maul';
      body.x = -facing * (profile.lunge * strike - follow * .035);
      body.rotation = facing * (profile.lean * strike - follow * .085);
      body.y = profile.name === 'bite' || maul ? follow * .11 : profile.name === 'slam' ? follow * .065 : follow * .025;
      body.sy = 1 - strike * (profile.name === 'bite' || maul ? .075 : profile.name === 'slam' ? .09 : .025);
      joints.armRight = -(profile.name === 'slam' || maul ? 1.15 : 1.02) * strike + follow * .6;
      joints.armLeft = -.35 * strike - follow * .2;
      joints.forearmRight = .35 * strike; joints.weapon = -.6 * strike + follow * .25;
      joints.head = facing * (profile.name === 'bite' || maul ? .17 : -.075) * strike;
    }
  } else if (['cast', 'casting', 'ability', 'revive'].includes(action)) {
    const cast = Math.sin(beat * 4);
    const caster = role === 'caster' || profile.name === 'arcane' || profile.name === 'radiation';
    const medic = role === 'medic' || profile.name === 'medical';
    const lift = caster ? ROLE_HINTS.caster.castLift : medic ? ROLE_HINTS.medic.castLift : .035;
    joints.armLeft = caster ? .85 : .65; joints.armRight = caster ? -.85 : -.65;
    joints.forearmLeft = caster ? .32 : .25; joints.forearmRight = caster ? -.32 : -.25;
    joints.head = paintedBody ? -.055 + cast * .018 : -.04;
    body.y = (paintedBody ? lift : lift * .7) + Math.sin(time * 6 * present) * (caster ? .018 : .008);
    body.rotation = paintedBody ? cast * (caster ? .04 : .025) : 0;
    if (action === 'revive') { joints.armLeft = .7; joints.armRight = -.7; body.y += .02; }
  } else if (['stunned', 'stun'].includes(action)) {
    joints.head = Math.sin(time * 13 * present) * .1; body.rotation = Math.sin(time * 7 * present) * .025;
  } else if (action === 'dodge') {
    const slip = Math.sin(Math.PI * clamp(finite(input.dodgeAge, time % .3) / .30));
    body.rotation = -facing * .14 * slip;
    body.x = facing * (role === 'vanguard' ? .14 : .24) * slip;
    body.sy -= .07 * slip;
    joints.head = .09 * slip;
  } else {
    joints.head = Math.sin(beat * 2.2) * .038;
    body.sy += Math.sin(beat * 2.2) * (role === 'sniper' ? .005 : .009);
    if (beast) joints.tail = Math.sin(beat * 8) * .33;
    if (role === 'sniper') { joints.armRight = -.35; joints.forearmRight = -.1; joints.armLeft = -.2; }
    if (role === 'vanguard') { body.rotation = facing * .015; joints.armRight = .12; }
  }
  if (action === 'hit' || Number.isFinite(input.hitAge) && input.hitAge >= 0 && input.hitAge < .35) {
    const age = Number.isFinite(input.hitAge) ? input.hitAge : (time * speed) % .35;
    const kick = role === 'vanguard' ? ROLE_HINTS.vanguard.hitKick : role === 'caster' ? .85 : 1;
    const hit = Math.exp(-Math.max(0, age) * 14) * kick;
    body.x += facing * .08 * hit; body.rotation -= facing * .075 * hit;
    joints.head = (joints.head || 0) + facing * .12 * hit;
    if (role === 'vanguard') { body.sy = 1 - hit * .04; joints.armLeft = (joints.armLeft || 0) + .2 * hit; }
  }
  return result;
}
