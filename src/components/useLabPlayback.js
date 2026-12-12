import { useEffect, useMemo, useRef, useState } from 'react';
import { UNIT_DATABASE } from '../data/units.js';
import { getCombatTiming } from '../systems/combatRules.js';

// The simulation ends at impact. Give the last blow, fall and victory pose
// time to finish, without adding fictitious seconds to the combat report.
const SETTLE_SECONDS = 1.35;
const EPSILON = 1e-7;

function cueTimes({ frames, events }) {
  const cues = new Set(frames.map(frame => frame.time));
  const last = frames.at(-1).time;
  for (const event of events) if (event.time > 0 && event.time < last) cues.add(event.time);
  // Between updates Babylon interpolates up to one regular snapshot (250 ms).
  for (let t = .25; t < SETTLE_SECONDS; t += .25) cues.add(last + t);
  cues.add(last + SETTLE_SECONDS);
  return [...cues].sort((a, b) => a - b);
}

/** Retain the most recent recorded board. Resolve animation cues between
 * snapshots at their own timestamps, without leaking the next frame's state. */
export function sampleLabReplay(replay, index, time) {
  const frame = replay?.frames[index];
  if (!frame || time <= frame.time) return frame;
  const elapsed = time - frame.time;
  const units = frame.units.map(unit => ({
    ...unit,
    windupRemaining: Math.max(0, (unit.windupRemaining || 0) - elapsed),
    castRemaining: Math.max(0, (unit.castRemaining || 0) - elapsed),
  }));
  const byId = new Map(units.map(unit => [unit.uid, unit]));
  for (const event of replay.events) {
    if (event.time <= frame.time || event.time > time + EPSILON) continue;
    const source = byId.get(event.sourceUid), target = byId.get(event.targetUid);
    if (source && (event.type === 'windup' || event.type === 'cast-start')) {
      const timing = getCombatTiming({ ...UNIT_DATABASE[source.id], attackRange: source.attackRange });
      if (event.type === 'windup') {
        source.targetUid = event.targetUid;
        source.windupRemaining = Math.max(0, event.time + timing.attackWindup - time);
        source.action = 'windup';
      } else {
        source.castRemaining = Math.max(0, event.time + timing.castDuration - time);
        source.action = 'casting';
      }
    }
    if (source && (event.type === 'attack' || event.type === 'ability')) {
      source.action = event.type;
      source.targetUid = event.targetUid;
      source.windupRemaining = source.castRemaining = 0;
    }
    if (target && (event.type === 'death' || event.type === 'revive')) {
      target.alive = event.type === 'revive';
      target.hp = target.alive ? event.amount : 0;
      target.action = event.type;
      target.windupRemaining = target.castRemaining = 0;
    }
  }
  if (index === replay.frames.length - 1) {
    for (const unit of units) {
      unit.windupRemaining = unit.castRemaining = 0;
      if (unit.alive) unit.action = elapsed >= .65 && unit.side === replay.winner ? 'victory' : 'ready';
    }
  }
  return { ...frame, time, units };
}

/** Keep the playhead between cues so pause, resume and speed changes don't
 * round back to the previous snapshot. Only cue changes need a React render. */
export function useLabPlayback(replay) {
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [time, setTime] = useState(0);
  const playhead = useRef(0);
  const cues = useMemo(() => replay?.frames.length ? cueTimes(replay) : [], [replay]);
  const frameIndex = Math.max(0, replay?.frames.findLastIndex(frame => frame.time <= time + EPSILON) ?? 0);
  const frame = useMemo(() => sampleLabReplay(replay, frameIndex, time), [replay, frameIndex, time]);

  useEffect(() => {
    if (!playing || !cues.length) return;
    const start = performance.now(), offset = playhead.current, end = cues.at(-1);
    let next = cues.findLastIndex(cue => cue <= offset + EPSILON) + 1;
    let request;
    const advance = now => {
      const current = Math.min(end, offset + Math.max(0, now - start) * speed / 1000);
      playhead.current = current;
      if (current >= end) { setTime(end); setPlaying(false); return; }
      if (next < cues.length && current + EPSILON >= cues[next]) {
        while (next < cues.length && current + EPSILON >= cues[next]) next++;
        setTime(current);
      }
      request = requestAnimationFrame(advance);
    };
    request = requestAnimationFrame(advance);
    return () => cancelAnimationFrame(request);
  }, [playing, cues, speed]);

  const pause = () => { setPlaying(false); setTime(playhead.current); };
  const seek = index => { playhead.current = replay?.frames[index]?.time || 0; pause(); };
  const toggle = () => {
    if (playing) { pause(); return; }
    if (playhead.current >= cues.at(-1)) seek(0);
    setPlaying(true);
  };
  const changeSpeed = value => { setTime(playhead.current); setSpeed(value); };
  return { playing, speed, frame, frameIndex, toggle, pause, seek, changeSpeed };
}
