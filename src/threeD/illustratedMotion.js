// Event-relative poses for painted characters. No accumulated rotations or wall
// clock reads: replay scrubbing, pause and revive reconstruct the same result.
const finite = (value, fallback = 0) => Number.isFinite(value) ? value : fallback;
const clamp = (value, low = 0, high = 1) => Math.min(high, Math.max(low, value));
const smooth = (low, high, value) => { const t = clamp((value - low) / (high - low)); return t * t * (3 - 2 * t); };
const sign = value => value < 0 ? -1 : 1;

export function cutoutAttackProfile(input = {}, unitId = '') {
  const kind = String(input.weaponKind || '').toLowerCase();
  const category = `${kind} ${String(input.weaponType || '').toLowerCase()}`;
  const mode = String(input.attackMode || '').toLowerCase();
  // Range rules take priority over a visible prop: Tom can shoot while carrying
  // a wrench, and Cross can make an energy attack while holding a hammer.
  const melee = mode === 'melee' || mode === 'bite' || mode !== 'ranged' && (/melee|blade|knife|bat|claw|wrench|club|fist|hammer|bite|unarmed/.test(category) || ['dogmeat', 'robot-dog', 'strong', 'cait', 'deathclaw', 'sturges'].includes(unitId));
  if (melee) {
    if (/bite|maul/.test(kind) || mode === 'bite' || ['dogmeat', 'robot-dog'].includes(unitId)) return { name: 'bite', mode: 'melee', duration: .62, lunge: .27, lean: .16 };
    if (/slam|club|hammer|sledge|fist|unarmed/.test(kind) || unitId === 'strong') return { name: 'slam', mode: 'melee', duration: .7, lunge: .18, lean: .23 };
    return { name: 'swing', mode: 'melee', duration: .58, lunge: .21, lean: .16 };
  }
  if (/medical|healer|healing|medic|stimpak|support/.test(category)) return { name: 'medical', mode: 'ranged', duration: .55, recoil: .035, lean: .035 };
  if (/microphone|sonic/.test(category)) return { name: 'sonic', mode: 'ranged', duration: .6, recoil: .03, lean: .04 };
  if (/radiation/.test(category)) return { name: 'radiation', mode: 'ranged', duration: .62, recoil: .05, lean: .04 };
  if (/explosive|launcher|missile|rocket/.test(category)) return { name: 'launcher', mode: 'ranged', duration: .75, recoil: .16, lean: .14 };
  if (/minigun|gatling|flamer|automatic|burst|smg/.test(category)) return { name: 'burst', mode: 'ranged', duration: .65, recoil: .075, lean: .055 };
  if (/energy|laser|plasma/.test(category)) return { name: 'energy', mode: 'ranged', duration: .5, recoil: .065, lean: .055 };
  if (/shotgun|scatter/.test(category)) return { name: 'shotgun', mode: 'ranged', duration: .58, recoil: .15, lean: .12 };
  if (/rifle|sniper|musket/.test(category)) return { name: 'rifle', mode: 'ranged', duration: .55, recoil: .1, lean: .08 };
  return { name: 'pistol', mode: 'ranged', duration: .48, recoil: .085, lean: .075 };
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
  const action = input.action || 'idle', facing = sign(finite(input.aimSign, finite(input.aimDirection, 1)));
  const profile = cutoutAttackProfile(input, unitId);
  const duration = clamp(finite(input.attackDuration, profile.duration), .12, 2);
  const explicitPhase = Number.isFinite(input.attackProgress), eventAge = Number.isFinite(input.attackAge);
  const phase = explicitPhase ? clamp(input.attackProgress) : eventAge ? clamp(input.attackAge / duration) : (time * speed / duration + seed * .13) % 1;
  const body = { x: 0, y: 0, rotation: 0, sx: facing, sy: 1 };
  const joints = Object.create(null);
  const result = { body, joints, opacity: 1, dead: false, centerCorpse: false, profile: profile.name, attackMode: profile.mode, phase };
  if (input.alive === false || ['death', 'dead'].includes(action)) {
    const age = Number.isFinite(input.deathAge) ? Math.max(0, input.deathAge) : Number.isFinite(input.deathProgress) ? clamp(input.deathProgress) * .65 : .65;
    const kind = String(input.killerWeaponType || input.deathKind || 'ballistic').toLowerCase();
    const energy = /energy|laser|plasma|disintegrat/.test(kind), explosive = /explosive|rocket|missile/.test(kind);
    const fall = Number.isFinite(input.deathAge) ? 1 - (1 - clamp(age / (energy ? .5 : explosive ? .48 : .62))) ** 3 : clamp(finite(input.deathProgress, 1));
    const fallSign = Number.isFinite(input.deathDirection) ? sign(input.deathDirection) : -facing;
    const angle = energy ? .42 : Math.PI / 2 + (seed - .5) * .1;
    const fade = smooth(energy ? .24 : .62, energy ? 1.02 : 1.25, age);
    const scale = energy ? 1 - .32 * fade : 1 - .24 * fall;
    body.rotation = fallSign * angle * fall;
    body.sx = facing * scale; body.sy = scale;
    body.y = explosive ? Math.sin(clamp(age / .4) * Math.PI) * .09 : 0;
    result.opacity = 1 - fade; result.dead = true; result.centerCorpse = true;
    result.corpseProgress = fall;
    return result;
  }

  if (['move', 'moving', 'walk', 'run'].includes(action)) {
    const walk = Math.sin(time * 7 * speed);
    joints.legLeft = walk * .24; joints.legRight = -walk * .24;
    joints.shinLeft = Math.max(0, -walk) * .18; joints.shinRight = Math.max(0, walk) * .18;
    joints.armLeft = -walk * .14; joints.armRight = walk * .14;
    joints.head = Math.sin(time * 2.2) * .018;
    body.y = Math.abs(walk) * (paintedBody ? .038 : .025);
    body.rotation = paintedBody ? walk * .018 : 0;
  } else if (action === 'windup') {
    const ready = smooth(0, 1, phase);
    body.rotation = facing * (profile.mode === 'melee' ? -.08 : .025) * ready;
    body.x = facing * (profile.mode === 'melee' ? .055 : -.015) * ready;
    joints.armRight = (profile.mode === 'melee' ? .5 : -.98) * ready; joints.forearmRight = -.16 * ready; joints.armLeft = -.35 * ready;
    joints.head = facing * -.045 * ready;
  } else if (action === 'attack') {
    const recover = 1 - smooth(.65, 1, phase);
    if (profile.mode === 'ranged') {
      const pulse = ['medical', 'sonic', 'radiation'].includes(profile.name);
      const kick = profile.name === 'burst' ? Math.exp(-phase * 3.5) * (.45 + .55 * Math.max(0, Math.cos(phase * 34))) : pulse ? Math.exp(-phase * 5) : Math.exp(-phase * 11);
      body.x = facing * (profile.recoil * kick - .018 * recover);
      body.rotation = facing * (.025 * recover - profile.lean * kick);
      body.y = profile.name === 'launcher' ? .018 * kick : pulse ? .035 * Math.sin(phase * Math.PI) : .006 * recover;
      const aim = 1 - smooth(.86, 1, phase);
      joints.armRight = -(pulse ? .35 : 1.02) * aim + kick * .045; joints.forearmRight = -.14 * aim + kick * .055;
      joints.armLeft = -(pulse ? .12 : .42) * aim; joints.forearmLeft = -.12 * aim;
      joints.weapon = kick * .16; joints.head = facing * (-.045 * recover + kick * .075);
    } else {
      const strike = Math.exp(-phase * 4.5), follow = Math.sin(phase * Math.PI) * Math.exp(-phase * 2.5);
      body.x = -facing * (profile.lunge * strike - follow * .035);
      body.rotation = facing * (profile.lean * strike - follow * .085);
      body.y = profile.name === 'bite' ? follow * .11 : profile.name === 'slam' ? follow * .065 : follow * .025;
      body.sy = 1 - strike * (profile.name === 'bite' ? .075 : profile.name === 'slam' ? .09 : .025);
      joints.armRight = -(profile.name === 'slam' ? 1.15 : 1.02) * strike + follow * .6; joints.armLeft = -.35 * strike - follow * .2;
      joints.forearmRight = .35 * strike; joints.weapon = -.6 * strike + follow * .25;
      joints.head = facing * (profile.name === 'bite' ? .17 : -.075) * strike;
    }
  } else if (['cast', 'casting', 'ability', 'revive'].includes(action)) {
    const cast = Math.sin(time * 4);
    joints.armLeft = .65; joints.armRight = -.65; joints.forearmLeft = .25; joints.forearmRight = -.25;
    joints.head = paintedBody ? -.055 + cast * .018 : -.04;
    body.y = paintedBody ? .035 + Math.sin(time * 6) * .012 : .025 + Math.sin(time * 6) * .008;
    body.rotation = paintedBody ? cast * .025 : 0;
  } else if (['stunned', 'stun'].includes(action)) {
    joints.head = Math.sin(time * 13) * .1; body.rotation = Math.sin(time * 7) * .025;
  } else if (action === 'dodge') {
    body.rotation = -facing * .12; body.x = facing * .12;
  } else {
    joints.head = Math.sin(time * 2.2) * .018; body.y = Math.max(0, Math.sin(time * 2.2)) * .008;
  }
  if (action === 'hit' || Number.isFinite(input.hitAge) && input.hitAge >= 0 && input.hitAge < .35) {
    const age = Number.isFinite(input.hitAge) ? input.hitAge : (time * speed) % .35;
    const hit = Math.exp(-Math.max(0, age) * 14);
    body.x += facing * .08 * hit; body.rotation -= facing * .075 * hit;
    joints.head = (joints.head || 0) + facing * .12 * hit;
  }
  return result;
}
