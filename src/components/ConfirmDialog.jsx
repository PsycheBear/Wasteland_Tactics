import React, { useLayoutEffect, useRef } from 'react';

/** Accessible confirm/alert replacement matching the campaign menu-exit pattern. */
export default function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  cancelLabel = 'Cancel',
  danger = false,
  onConfirm,
  onCancel,
}) {
  const panelRef = useRef(null);
  const previouslyFocused = useRef(null);

  useLayoutEffect(() => {
    if (!open) return undefined;
    previouslyFocused.current = document.activeElement;
    const buttons = panelRef.current?.querySelectorAll('button');
    (buttons?.[0] || panelRef.current)?.focus({ preventScroll: true });
    return () => {
      const prev = previouslyFocused.current;
      if (prev && typeof prev.focus === 'function') {
        try { prev.focus({ preventScroll: true }); } catch { /* element may be gone */ }
      }
    };
  }, [open]);

  if (!open) return null;

  const onKeyDown = (event) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel?.();
      return;
    }
    if (event.key !== 'Tab') return;
    const buttons = [...event.currentTarget.querySelectorAll('button')];
    if (!buttons.length) return;
    const first = buttons[0];
    const last = buttons[buttons.length - 1];
    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 3300, background: 'rgba(0,0,0,0.88)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div
        ref={panelRef}
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="wt-confirm-title"
        aria-describedby="wt-confirm-message"
        onKeyDown={onKeyDown}
        style={{ maxWidth: 420, width: '100%', padding: 24, border: '2px solid var(--ui-border)', borderRadius: 8, background: 'var(--ui-panel, #102018)', boxShadow: '0 12px 48px #000', color: 'var(--ui-text)' }}
      >
        <h2 id="wt-confirm-title" style={{ fontSize: 20, margin: '0 0 12px', color: danger ? '#ff8866' : 'var(--ui-primary)' }}>{title}</h2>
        <p id="wt-confirm-message" style={{ fontSize: 14, lineHeight: 1.5, margin: '0 0 20px' }}>{message}</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={onCancel}
            style={{ flex: 1, padding: '10px 14px', minHeight: 42, borderRadius: 4, border: '1px solid var(--ui-border)', background: 'var(--ui-hover)', color: 'var(--ui-primary)', font: 'inherit', cursor: 'pointer' }}
          >
            {cancelLabel}
          </button>
          {onConfirm && <button
            type="button"
            onClick={onConfirm}
            style={{ flex: 1, padding: '10px 14px', minHeight: 42, borderRadius: 4, border: `1px solid ${danger ? '#c59464' : 'var(--ui-border)'}`, background: danger ? '#633f26' : 'var(--ui-bg-solid, #1a1208)', color: danger ? '#fff1d1' : 'var(--ui-text)', font: 'inherit', cursor: 'pointer' }}
          >
            {confirmLabel}
          </button>}
        </div>
      </div>
    </div>
  );
}
