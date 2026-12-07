import React, { useEffect, useRef, useState } from 'react';

/** In-app replacement for window.prompt when pasting exported save JSON. */
export default function ImportSaveDialog({ open, onCancel, onImport }) {
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const areaRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setText('');
    setError('');
    const timer = requestAnimationFrame(() => areaRef.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(timer);
  }, [open]);

  if (!open) return null;

  const submit = () => {
    try {
      onImport(text);
      setError('');
    } catch (err) {
      setError(err?.message || 'Invalid save data');
    }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 3300, background: 'rgba(0,0,0,0.88)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }} onClick={onCancel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="wt-import-save-title"
        aria-describedby="wt-import-save-help"
        onClick={event => event.stopPropagation()}
        onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); onCancel?.(); } }}
        style={{ maxWidth: 520, width: '100%', padding: 24, border: '2px solid var(--ui-border)', borderRadius: 8, background: 'var(--ui-panel, #102018)', boxShadow: '0 12px 48px #000', color: 'var(--ui-text)' }}
      >
        <h2 id="wt-import-save-title" style={{ fontSize: 20, margin: '0 0 8px', color: 'var(--ui-primary)' }}>Import save</h2>
        <p id="wt-import-save-help" style={{ fontSize: 13, lineHeight: 1.5, margin: '0 0 12px', color: 'var(--ui-text-dim)' }}>
          Paste an exported save JSON blob. Invalid data stays in this dialog — nothing is written until import succeeds.
        </p>
        <label className="command-field" style={{ display: 'block', marginBottom: 12 }}>
          <span style={{ display: 'block', fontSize: 11, marginBottom: 6, color: '#a08040' }}>Exported save data</span>
          <textarea
            ref={areaRef}
            aria-label="Exported save data"
            rows={8}
            value={text}
            onChange={event => { setText(event.target.value); setError(''); }}
            style={{ width: '100%', boxSizing: 'border-box', padding: 10, borderRadius: 4, border: '1px solid var(--ui-border-dim)', background: 'rgba(0,0,0,0.35)', color: 'var(--ui-text)', font: 'inherit', resize: 'vertical' }}
          />
        </label>
        {error ? <p role="alert" style={{ color: '#ff8866', fontSize: 12, margin: '0 0 12px' }}>{error}</p> : null}
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <button type="button" onClick={onCancel} style={{ flex: 1, padding: '10px 14px', minHeight: 42, borderRadius: 4, border: '1px solid var(--ui-border)', background: 'var(--ui-hover)', color: 'var(--ui-primary)', font: 'inherit', cursor: 'pointer' }}>Cancel</button>
          <button type="button" onClick={submit} style={{ flex: 1, padding: '10px 14px', minHeight: 42, borderRadius: 4, border: '1px solid var(--ui-border)', background: 'var(--ui-bg-solid, #1a1208)', color: 'var(--ui-text)', font: 'inherit', cursor: 'pointer' }}>Import</button>
        </div>
      </div>
    </div>
  );
}
