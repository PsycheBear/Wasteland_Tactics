import { validatePracticeState } from '../systems/practice.js';

const MAX_LENGTH = 50000;
export function encodePractice(state) {
  const valid = validatePracticeState(state);
  valid.timer.running = false;
  return `practice=${btoa(JSON.stringify(valid)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
}

export function decodePractice(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Paste a Wasteland practice link or code.');
  if (input.length > MAX_LENGTH) throw new Error('This practice code is too large.');
  let code = input.trim();
  if (code.includes('#')) code = code.slice(code.indexOf('#') + 1);
  if (code.startsWith('practice=') || code.includes('&practice=')) code = new URLSearchParams(code).get('practice') || '';
  if (!/^[A-Za-z0-9_-]+$/.test(code)) throw new Error('This is not a valid Wasteland practice code.');
  let parsed;
  try { const base64 = code.replace(/-/g, '+').replace(/_/g, '/'); parsed = JSON.parse(atob(base64 + '='.repeat((4 - base64.length % 4) % 4))); }
  catch { throw new Error('This practice code could not be read. Copy the complete link and try again.'); }
  const state = validatePracticeState(parsed);
  state.timer.running = false;
  return state;
}

export function readPracticeHash(hash) {
  if (typeof hash !== 'string' || !/(?:^#?|&)practice=/.test(hash)) return null;
  try { return decodePractice(hash); } catch { return null; }
}
