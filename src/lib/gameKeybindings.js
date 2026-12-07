export const DEFAULT_GAME_KEYS = { fight: 'Space', refresh: 'D', buyxp: 'F', terminal: 'T', sell: 'E', buy1: '1', buy2: '2', buy3: '3', buy4: '4', buy5: '5' };
export const normalizeGameKey = key => key === ' ' || key === 'Spacebar' ? 'SPACE' : String(key || '').toUpperCase();
export const isTypingTarget = target => ['INPUT', 'SELECT', 'TEXTAREA'].includes(target?.tagName) || !!target?.isContentEditable || !!target?.closest?.('[contenteditable="true"]');

/** Keep game shortcuts out of form fields, browser shortcuts, and native button activation. */
export function gameCommandFromEvent(event, bindings = {}) {
  if (event.defaultPrevented || event.repeat || event.ctrlKey || event.altKey || event.metaKey || isTypingTarget(event.target)) return null;
  const key = normalizeGameKey(event.key);
  if (['SPACE', 'ENTER'].includes(key) && ['BUTTON', 'A'].includes(event.target?.tagName)) return null;
  return Object.keys(DEFAULT_GAME_KEYS).find(command => normalizeGameKey(bindings[command] || DEFAULT_GAME_KEYS[command]) === key) || null;
}
