import { Matrix, Vector3 } from '@babylonjs/core/Maths/math.vector.js';

const identity = Matrix.Identity();
const clamp = (n, low, high) => Math.min(high, Math.max(low, n));
const ink = { physical: '#ffdf94', magic: '#86eaff', true: '#fffbee', heal: '#8effaa', dodge: '#fff3c3', critical: '#ffae42' };
const damage = new Set(['physical', 'magic', 'true']);
const painted = new WeakSet();

// Lab records a shot and its result separately. Campaign coalesces them into a
// single physical/magic event. Keep a dodge distinct from any healing it grants.
function recentHits(events, time) {
  const results = new Map();
  for (const event of events) {
    if (!Number.isFinite(event?.time) || event.time < 0 || time < event.time || time - event.time >= .88) continue;
    const { type, targetUid, sourceUid, amount } = event;
    const heal = type === 'heal' || type === 'revive';
    if (!targetUid || !heal && !damage.has(type) && type !== 'dodge' && type !== 'attack') continue;
    if (type !== 'dodge' && (!Number.isFinite(amount) || amount <= 0)) continue;
    const key = JSON.stringify([targetUid, sourceUid, event.time, heal]);
    const old = results.get(key);
    if (old?.kind === 'dodge' || old && type === 'attack') continue;
    const kind = heal ? 'heal' : type === 'dodge' ? 'dodge' : event.isCrit || old?.kind === 'critical' ? 'critical'
      : type === 'attack' ? 'physical' : type;
    results.set(key, { targetUid, kind, amount, time: event.time });
  }
  // Group simultaneous hits of the same kind on one target into one number.
  // Short time buckets keep rapid damage-over-time ticks from filling the room.
  const groups = new Map();
  for (const result of results.values()) {
    const key = JSON.stringify([result.targetUid, result.kind, Math.floor(result.time * 5)]);
    const group = groups.get(key);
    if (group) { group.amount += result.amount; group.time = Math.max(group.time, result.time); }
    else groups.set(key, result);
  }
  return [...groups.values()].sort((a, b) => b.time - a.time);
}

function anchor(actor, view, viewport) {
  if (!actor?.position || actor.unit?.zone === 'bench') return null;
  const { x, y, z } = actor.position;
  const head = Math.max(y + (actor.standingHeight || 2.4) + .44, (actor.hud?.position?.y || 0) + .18);
  const point = Vector3.Project(new Vector3(x, head, z), identity, view, viewport);
  return point.z >= 0 && point.z <= 1 && point.x >= 0 && point.x <= viewport.width
    && point.y >= -30 && point.y < viewport.height ? point : null;
}

// Place recent numbers closest to the health bar. If nearby volleys collide,
// push the older ones up a lane, with a hard limit to protect the board.
function place(occupied, point, width, textWidth, size, lift) {
  const half = textWidth / 2 + 3, pad = size * .55 + 2;
  const x = clamp(point.x, half, width - half);
  let y = Math.max(pad, point.y - pad - lift);
  for (let i = 0; i < 3; i++) {
    const overlap = occupied.find(other => Math.abs(x - other.x) < half + other.half && Math.abs(y - other.y) < pad + other.pad);
    if (!overlap) return { x, y, half, pad };
    y = overlap.y - overlap.pad - pad - 1;
    if (y < pad) break;
  }
  return null;
}

/** Event time alone controls the pose. A paused frame still follows zoom and orbit. */
export function drawCombatReadouts(canvas, camera, actors, events, time, reducedAnimations = false) {
  if (!canvas?.getContext) return;
  const hits = camera && actors?.size && Number.isFinite(time) && Array.isArray(events) ? recentHits(events, time) : [];
  if (!hits.length && !painted.has(canvas)) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const width = canvas.clientWidth, height = canvas.clientHeight;
  if (!hits.length || !width || !height) {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    painted.delete(canvas);
    return;
  }
  const ratio = clamp(globalThis.devicePixelRatio || 1, 1, 1.5);
  if (canvas.width !== Math.round(width * ratio)) canvas.width = Math.round(width * ratio);
  if (canvas.height !== Math.round(height * ratio)) canvas.height = Math.round(height * ratio);
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  painted.add(canvas);
  const viewport = camera.viewport.toGlobal(width, height), view = camera.getTransformationMatrix();
  const base = clamp(Math.min(width * .036, height * .037), 13, 21);
  const occupied = [], counts = new Map();
  ctx.save();
  ctx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
  ctx.textBaseline = 'middle'; ctx.textAlign = 'center'; ctx.lineJoin = 'round';
  for (const hit of hits) {
    const count = counts.get(hit.targetUid) || 0;
    if (count >= 3) continue;
    const point = anchor(actors.get(hit.targetUid), view, viewport);
    if (!point) continue;
    const crit = hit.kind === 'critical', miss = hit.kind === 'dodge';
    const progress = (time - hit.time) / .88;
    const kick = reducedAnimations ? 0 : Math.sin(clamp(progress * 4, 0, 1) * Math.PI);
    const size = Math.round(base * (crit ? 1.27 : miss ? .91 : 1) * (1 + kick * .15));
    const label = miss ? 'MISS' : (hit.kind === 'heal' ? '+' : '') + Math.max(1, Math.round(hit.amount)) + (crit ? '!' : '');
    ctx.font = `${crit || miss ? 'italic ' : ''}900 ${size}px "Arial Black", "Trebuchet MS", sans-serif`;
    const lift = reducedAnimations ? 3 : base * (1 - (1 - progress) ** 2) * 1.95;
    const box = place(occupied, point, width, ctx.measureText(label).width, size, lift);
    if (!box) continue;
    occupied.push(box); counts.set(hit.targetUid, count + 1);
    ctx.globalAlpha = clamp((1 - progress) * 3.5, 0, 1);
    ctx.lineWidth = Math.max(3, size * .21);
    ctx.strokeStyle = crit ? '#602722' : '#27242a';
    ctx.fillStyle = ink[hit.kind];
    ctx.strokeText(label, box.x, box.y);
    ctx.fillText(label, box.x, box.y);
    if (occupied.length >= (width < 600 ? 8 : 15)) break;
  }
  ctx.restore();
}
