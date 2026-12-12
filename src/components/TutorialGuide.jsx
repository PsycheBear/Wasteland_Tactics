import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { BASE } from '../baseUrl.js';
import './TutorialGuide.css';

export const TUTORIAL_LESSONS = [
  {
    id: 'welcome', tab: 'Briefing', category: 'WELCOME, OVERSEER', title: 'Welcome to Vault 38.',
    text: 'Build a crew from the Commonwealth. Recruit companions, position your squad, then let them fight. Keep your crew standing for as long as you can.',
    rule: 'Recruit. Deploy. Survive.', ruleLabel: 'Your job starts here',
    tip: 'Your Tactician watches the fight. In Vault view, right-click empty floor to move it or a fighter to inspect them.',
    image: '01-welcome-v8.webp', alt: 'An Overseer welcomes Piper, Preston and Dogmeat into the Vault training room.',
  },
  {
    id: 'recruit', tab: 'Recruit', category: 'PERSONNEL DEPARTMENT', title: 'Recruit your crew.',
    text: 'Spend Caps in the shop to recruit companions. New recruits wait in your reserves until you deploy them to the board.',
    rule: '2 Caps', ruleLabel: 'Standard shop refresh',
    tip: 'Refresh the shop when you need a different recruit.',
    image: '02-recruit-v8.webp', alt: 'A Vault dweller recruits Piper at a trading counter using bottle caps.',
  },
  {
    id: 'deploy', tab: 'Deploy', category: 'TACTICAL PLANNING', title: 'Take your positions.',
    text: 'Select a reserve, then choose a highlighted hex or use Deploy to board. Put your toughest companions up front and ranged fighters behind them.',
    rule: 'Level = squad size', ruleLabel: 'Your deployment limit',
    tip: 'Raise your level to make room for another companion.',
    image: '03-deploy-v8.webp', alt: 'An Overseer places a companion figure on a hex training table with frontline and backline formations.',
  },
  {
    id: 'synergies', tab: 'Traits', category: 'BETTER TOGETHER', title: 'Find your people.',
    text: 'Matching factions and roles unlock squad bonuses. Check the trait panel to see what your deployed companions activate and what you need next.',
    rule: 'Unique companions count', ruleLabel: 'Extra copies do not add trait counts',
    tip: 'A shared faction or role can turn a few recruits into a team.',
    image: '04-synergies-v8.webp', alt: 'Glory, Deacon and Tinker Tom cooperate around a Vault planning board as a Railroad team.',
  },
  {
    id: 'upgrade', tab: 'Upgrade', category: 'QUALITY OVER QUANTITY', title: 'Three of a kind.',
    text: 'Three matching 1-star copies merge into a 2-star companion. Three matching 2-star copies merge again into a 3-star companion.',
    rule: '3 copies → 1 upgrade', ruleLabel: 'Match the companion and star level',
    tip: 'Sole Survivor is unique and cannot gain stars.',
    image: '05-upgrade-v8.webp', alt: 'Three identical Vault dwellers combine into one stronger dweller with two gold stars.',
  },
  {
    id: 'equipment', tab: 'Equip', category: 'WASTELAND INGENUITY', title: 'Make the most of scrap.',
    text: 'Equip components from PvE rewards. Two compatible components on the same companion combine into a completed item. Choose an augment when offered.',
    rule: '3 item slots', ruleLabel: 'Per companion',
    tip: 'Give your best equipment to the companions who can use it well.',
    image: '06-equipment-v8.webp', alt: 'Curie demonstrates salvaged components and completed equipment at a Vault workbench.',
  },
];

function LessonArtwork({ lesson }) {
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  return <div className="wt-guide-artwork">
    {failed ? <div className="wt-guide-art-unavailable" role="status"><strong>Illustration unavailable</strong><p>You can keep reading this lesson.</p><button type="button" onClick={() => { setFailed(false); setAttempt(value => value + 1); }}>Retry illustration</button></div>
      : <img key={attempt} src={`${BASE}/images/tutorial/${lesson.image}${attempt ? `?retry=${attempt}` : ''}`} alt={lesson.alt} width="1200" height="900" onError={() => setFailed(true)} />}
    <span className="wt-guide-art-caption" aria-hidden="true">VAULT 38 · OVERSEER FIELD GUIDE</span>
  </div>;
}

/** A controlled guide. Campaign owns completion, saves and the paused timer. */
export default function TutorialGuide({ step = 0, onStepChange, onClose }) {
  const current = Math.min(TUTORIAL_LESSONS.length - 1, Math.max(0, step));
  const lesson = TUTORIAL_LESSONS[current];
  const dialog = useRef(null);
  const heading = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    const previousFocus = document.activeElement;
    const previousOverflow = document.body.style.overflow;
    // Portal placement keeps the field guide independent of legacy dialog skins.
    const background = [...document.body.children].filter(element => !element.contains(dialog.current) && !['SCRIPT', 'STYLE'].includes(element.tagName));
    const attributes = background.map(element => [element, element.getAttribute('inert'), element.getAttribute('aria-hidden')]);
    for (const element of background) { element.setAttribute('inert', ''); element.setAttribute('aria-hidden', 'true'); }
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      for (const [element, inert, hidden] of attributes) {
        if (inert === null) element.removeAttribute('inert'); else element.setAttribute('inert', inert);
        if (hidden === null) element.removeAttribute('aria-hidden'); else element.setAttribute('aria-hidden', hidden);
      }
      if (previousFocus instanceof HTMLElement && previousFocus.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);

  useEffect(() => { heading.current?.focus({ preventScroll: true }); }, [current]);

  const onKeyDown = event => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close.current?.(); return; }
    if (event.key !== 'Tab') return;
    const controls = [...dialog.current.querySelectorAll('button:not(:disabled), a[href], [tabindex="0"]')];
    const first = controls[0], last = controls.at(-1), focused = document.activeElement;
    if (event.shiftKey && (focused === first || !controls.includes(focused))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (focused === last || !controls.includes(focused))) { event.preventDefault(); first?.focus(); }
  };

  return createPortal(<div className="wt-guide-overlay">
    <section ref={dialog} className="wt-tutorial-guide" role="dialog" aria-modal="true" aria-label="Vault training guide" aria-describedby="wt-guide-description" onKeyDown={onKeyDown}>
      <header className="wt-guide-masthead">
        <div className="wt-guide-brand"><span className="wt-guide-vault-number" aria-hidden="true">38</span><div><strong>VAULT 38</strong><span>OVERSEER ORIENTATION</span></div></div>
        <button type="button" className="wt-guide-skip" onClick={onClose}>Skip guide <span aria-hidden="true">×</span></button>
      </header>
      <nav className="wt-guide-chapters" aria-label="Training lessons"><ol>{TUTORIAL_LESSONS.map((item, index) => <li key={item.id}><button type="button" aria-label={`Lesson ${index + 1}: ${item.tab}`} aria-current={index === current ? 'step' : undefined} className={index === current ? 'is-current' : index < current ? 'is-complete' : ''} onClick={() => onStepChange?.(index)}><span aria-hidden="true">{String(index + 1).padStart(2, '0')}</span><b>{item.tab}</b></button></li>)}</ol></nav>
      <div className="wt-guide-body">
        <LessonArtwork key={lesson.id} lesson={lesson} />
        <article className="wt-guide-lesson">
          <p className="wt-guide-category">{lesson.category}</p>
          <h2 ref={heading} tabIndex={-1}>{lesson.title}</h2>
          <p id="wt-guide-description" className="wt-guide-description">{lesson.text}</p>
          <div className="wt-guide-rule"><span>{lesson.ruleLabel}</span><strong>{lesson.rule}</strong></div>
          <p className="wt-guide-tip">{lesson.tip}</p>
        </article>
      </div>
      <footer className="wt-guide-footer">
        <button type="button" className="wt-guide-back" disabled={current === 0} onClick={() => onStepChange?.(current - 1)}><span aria-hidden="true">←</span> Back</button>
        <span className="wt-guide-page" aria-live="polite">{String(current + 1).padStart(2, '0')} <span>/</span> {String(TUTORIAL_LESSONS.length).padStart(2, '0')}</span>
        <button type="button" className="wt-guide-next" onClick={() => current < TUTORIAL_LESSONS.length - 1 ? onStepChange?.(current + 1) : onClose?.()}>{current < TUTORIAL_LESSONS.length - 1 ? <>Next lesson <span aria-hidden="true">→</span></> : <>Enter the Vault <span aria-hidden="true">→</span></>}</button>
      </footer>
    </section>
  </div>, document.body);
}
