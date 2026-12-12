import React, { useEffect, useId, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { getAugmentArt } from '../data/augmentArt.js';
import './AugmentPicker.css';

const focusable = 'button:not(:disabled), a[href], [tabindex="0"]';
const remainingFor = (rerolls, index) => Math.max(0, Number(rerolls?.[index]) || 0);
const offerKey = options => options?.length ? options.map(augment => augment.id).join('|') : null;
const freshChoices = (pool, displayed) => pool.filter(augment => !displayed.some(option => option.id === augment.id));

function PerkArtwork({ augment, art }) {
  const clipId = `perk-art-${useId().replace(/:/g, '')}`;
  const [failed, setFailed] = useState(false);
  if (!art?.url || !art.bounds || failed) return <div className="wt-perk-art-unavailable" role="img" aria-label={`Illustration unavailable for ${augment.name}`}>
    <span aria-hidden="true">VAULT 38</span><strong>{art?.category || 'Special training'}</strong><small>Illustration unavailable</small>
  </div>;
  const [x, y, width, height] = art.bounds;
  return <svg className="wt-perk-illustration" viewBox={`${x} ${y} ${width} ${height}`} preserveAspectRatio="xMidYMid meet" role="img" aria-label={art.alt || `${augment.name} perk illustration`}>
    <defs><clipPath id={clipId} clipPathUnits="userSpaceOnUse"><rect x={x} y={y} width={width} height={height} /></clipPath></defs>
    <image href={art.url} width={art.width} height={art.height} clipPath={`url(#${clipId})`} onError={() => setFailed(true)} />
  </svg>;
}

function PerkOffer({ choices, onChoose, onReroll, rerolls, canReroll, disabled, preview }) {
  const dialog = useRef(null), heading = useRef(null);
  const prefix = `perk-offer-${useId().replace(/:/g, '')}`;
  useEffect(() => {
    const previousFocus = document.activeElement, previousOverflow = document.body.style.overflow;
    // A body portal keeps these cards out of the campaign's legacy modal skin.
    const background = [...document.body.children].filter(element => !element.contains(dialog.current) && !['SCRIPT', 'STYLE'].includes(element.tagName));
    const attributes = background.map(element => [element, element.getAttribute('inert'), element.getAttribute('aria-hidden')]);
    for (const element of background) { element.setAttribute('inert', ''); element.setAttribute('aria-hidden', 'true'); }
    document.body.style.overflow = 'hidden';
    heading.current?.focus({ preventScroll: true });
    const keepFocus = event => { if (dialog.current && !dialog.current.contains(event.target)) heading.current?.focus({ preventScroll: true }); };
    document.addEventListener('focusin', keepFocus);
    return () => {
      document.removeEventListener('focusin', keepFocus);
      document.body.style.overflow = previousOverflow;
      for (const [element, inert, hidden] of attributes) {
        if (inert === null) element.removeAttribute('inert'); else element.setAttribute('inert', inert);
        if (hidden === null) element.removeAttribute('aria-hidden'); else element.setAttribute('aria-hidden', hidden);
      }
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);
  const onKeyDown = event => {
    // This reward is mandatory. Escape cannot skip it or reach a game menu.
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); return; }
    if (event.key.startsWith('Arrow') && !event.altKey && !event.ctrlKey && !event.metaKey) {
      const slots = [...dialog.current.querySelectorAll('[data-perk-slot]')];
      const focused = document.activeElement, index = slots.findIndex(slot => slot.contains(focused));
      const step = event.key === 'ArrowLeft' ? -1 : 1;
      const across = event.key === 'ArrowLeft' || event.key === 'ArrowRight';
      const next = index < 0 ? 0 : across ? (index + step + slots.length) % slots.length : index;
      const reroll = across ? focused?.classList.contains('wt-perk-reroll') : event.key === 'ArrowDown';
      const slot = slots[next];
      const control = reroll && slot?.querySelector('.wt-perk-reroll:enabled') || slot?.querySelector('.wt-perk-select:enabled');
      if (control) { event.preventDefault(); event.stopPropagation(); control.focus(); }
      return;
    }
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll(focusable)];
    const first = controls[0], last = controls.at(-1), focused = document.activeElement;
    if (!controls.length) { event.preventDefault(); heading.current?.focus(); return; }
    if (event.shiftKey && (focused === first || !controls.includes(focused))) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (focused === last || !controls.includes(focused))) { event.preventDefault(); first.focus(); }
  };
  return createPortal(<div className="wt-perk-overlay" data-preview={preview || undefined}>
    <section ref={dialog} className="wt-perk-picker" role="dialog" aria-modal="true" aria-label="Choose an augment" aria-describedby={`${prefix}-instruction`} onKeyDown={onKeyDown}>
      <header className="wt-perk-masthead">
        {preview && <p className="wt-perk-preview">Perk preview</p>}
        <h1 ref={heading} tabIndex={-1}>Choose your next perk</h1>
        <p id={`${prefix}-instruction`} className="wt-perk-instruction">Select one card for your crew. Each reroll replaces just that card.</p>
      </header>
      <div className="wt-perk-options">
        {choices.map((augment, index) => {
          const art = getAugmentArt(augment), remaining = remainingFor(rerolls, index);
          const titleId = `${prefix}-${index}-title`, effectId = `${prefix}-${index}-effect`;
          return <div className="wt-perk-option" key={index} data-perk-slot={index}>
            <article className="wt-perk-card" key={augment.id} id={`${prefix}-card-${index}`} aria-labelledby={titleId} data-augment-id={augment.id}>
              <span className="wt-perk-corner wt-perk-corner-tl" aria-hidden="true" /><span className="wt-perk-corner wt-perk-corner-tr" aria-hidden="true" /><span className="wt-perk-corner wt-perk-corner-bl" aria-hidden="true" /><span className="wt-perk-corner wt-perk-corner-br" aria-hidden="true" />
              <div className="wt-perk-art"><PerkArtwork augment={augment} art={art} /></div>
              <div className="wt-perk-info">
                <p className="wt-perk-category">{art?.category || 'Special training'}</p>
                <h2 id={titleId}>{augment.name}</h2>
                <p className="wt-perk-effect" id={effectId}>{augment.desc || augment.description}</p>
                <svg className="wt-perk-seal" viewBox="0 0 84 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" aria-hidden="true">
                  <circle cx="42" cy="12" r="9.5" /><circle cx="42" cy="12" r="3" fill="currentColor" stroke="none" />
                  <path d="M9 7h24M4 12h28M14 17h19M51 7h24M52 12h28M51 17h19" />
                </svg>
              </div>
              <button className="wt-perk-select" type="button" aria-label={`Choose ${augment.name}`} aria-describedby={effectId} disabled={disabled} onClick={() => onChoose?.(augment, index)} />
            </article>
            <button className="wt-perk-reroll" type="button" aria-controls={`${prefix}-card-${index}`} disabled={disabled || remaining === 0 || !canReroll(index)} aria-label={`Reroll option ${index + 1}: ${augment.name} (${remaining} remaining)`} onClick={() => onReroll?.(index, augment)}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 8a8 8 0 1 0 .2 7M20 3v5h-5" /></svg>
              <span>Reroll</span><span className="wt-perk-rerolls-left">{remaining}<span aria-hidden="true"> / 3</span></span>
            </button>
          </div>;
        })}
      </div>
    </section>
  </div>, document.body);
}

/** Campaign keeps its original offer/pick contract; controlled props support previews. */
export default function AugmentPicker({ choice, onPick, availableAugments = [], choices, onChoose, onReroll, rerolls = [3,3,3], disabled = false, preview = false }) {
  const controlled = Array.isArray(choices), options = controlled ? choices : choice?.options;
  const key = offerKey(options);
  const [session, setSession] = useState(() => ({ key, displayed: options || [], remaining: [3,3,3] }));
  useEffect(() => {
    if (!controlled) setSession(current => current.key === key ? current : { key, displayed: options || [], remaining: [3,3,3] });
  }, [key, controlled]);
  const current = session.key === key ? session : { key, displayed: options || [], remaining: [3,3,3] };
  const displayed = controlled ? options : current.displayed;
  if (!key || !displayed?.length) return null;
  const reroll = index => {
    if (disabled) return;
    if (controlled) { if (remainingFor(rerolls, index)) onReroll?.(index, displayed[index]); return; }
    setSession(previous => {
      const state = previous.key === key ? previous : current;
      if (!remainingFor(state.remaining, index)) return state;
      const candidates = freshChoices(availableAugments, state.displayed);
      if (!candidates.length) return state;
      const next = [...state.displayed], counts = [...state.remaining];
      next[index] = candidates[Math.floor(Math.random() * candidates.length)];
      counts[index] = Math.max(0, counts[index] - 1);
      return { ...state, displayed: next, remaining: counts };
    });
  };
  return <PerkOffer choices={displayed} onChoose={controlled ? onChoose : onPick} onReroll={reroll} rerolls={controlled ? rerolls : current.remaining}
    canReroll={() => controlled ? !!onReroll : freshChoices(availableAugments, displayed).length > 0} disabled={disabled} preview={preview} />;
}
