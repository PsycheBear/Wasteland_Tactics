import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import TutorialGuide from '../components/TutorialGuide.jsx';
import { BASE } from '../baseUrl.js';

const savedState = () => Object.fromEntries(Object.keys(localStorage).sort().map(key => [key, localStorage.getItem(key)]));

function GuideSession({ onClose = () => {} }) {
  const [step, setStep] = useState(0);
  const [open, setOpen] = useState(false);
  return <main>
    <button type="button" onClick={() => setOpen(true)}>Open guide</button>
    {open && <TutorialGuide step={step} onStepChange={setStep} onClose={() => { setOpen(false); onClose(); }} />}
  </main>;
}

function openGuide(onClose) {
  const view = render(<GuideSession onClose={onClose} />);
  const trigger = screen.getByRole('button', { name: 'Open guide' });
  trigger.focus(); fireEvent.click(trigger);
  return { ...view, trigger };
}

afterEach(() => { cleanup(); localStorage.clear(); document.body.style.overflow = ''; });

describe('illustrated Vault orientation', () => {
  it('presents six distinct illustrated lessons and finishes only after the final lesson', () => {
    const onClose = vi.fn();
    localStorage.setItem('wt_save', '{"round":9,"gold":17}');
    const before = savedState();
    openGuide(onClose);
    const dialog = screen.getByRole('dialog', { name: 'Vault training guide' });
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(screen.getByRole('button', { name: 'Back', exact: true }).disabled).toBe(true);
    const sources = [];
    for (let step = 0; step < 6; step++) {
      const illustration = screen.getByRole('img');
      sources.push(illustration.getAttribute('src'));
      expect(illustration.getAttribute('alt').length).toBeGreaterThan(20);
      expect(document.getElementById(dialog.getAttribute('aria-describedby'))?.textContent.length).toBeGreaterThan(40);
      const current = screen.getAllByRole('button', { name: /^Lesson \d:/ }).filter(button => button.getAttribute('aria-current') === 'step');
      expect(current).toHaveLength(1);
      expect(current[0].getAttribute('aria-label')).toMatch(new RegExp(`^Lesson ${step + 1}:`));
      expect(onClose).not.toHaveBeenCalled();
      if (step < 5) fireEvent.click(screen.getByRole('button', { name: 'Next lesson', exact: true }));
    }
    expect(new Set(sources).size).toBe(6);
    expect(sources.every(source => source.startsWith(`${BASE}/images/tutorial/`) && source.endsWith('-v8.webp'))).toBe(true);
    expect(screen.getByText('3 item slots')).toBeTruthy();
    expect(screen.getByText(/Two compatible components on the same companion/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Enter the Vault', exact: true }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(savedState()).toEqual(before);
  });

  it('supports chapter jumps and Back without dismissing the guide or mutating a campaign', () => {
    const onClose = vi.fn();
    localStorage.setItem('wt_save', 'existing-campaign');
    localStorage.setItem('wt_tutorial_seen', 'already-seen');
    const before = savedState();
    openGuide(onClose);
    fireEvent.click(screen.getByRole('button', { name: 'Lesson 5: Upgrade' }));
    expect(screen.getByRole('heading', { name: 'Three of a kind.' })).toBe(document.activeElement);
    expect(screen.getByText('Sole Survivor is unique and cannot gain stars.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Back', exact: true }));
    expect(screen.getByRole('heading', { name: 'Find your people.' })).toBe(document.activeElement);
    expect(screen.getByText('Extra copies do not add trait counts')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lesson 3: Deploy' }));
    expect(screen.getByText('Level = squad size')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Lesson 2: Recruit' }));
    expect(screen.getByText('2 Caps')).toBeTruthy();
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Skip guide', exact: true }));
    expect(onClose).toHaveBeenCalledOnce();
    expect(savedState()).toEqual(before);
  });

  it('isolates the background, traps boundary Tab navigation and restores focus and attributes on Escape', () => {
    const background = document.createElement('aside');
    background.setAttribute('inert', 'inert'); background.setAttribute('aria-hidden', 'false');
    document.body.appendChild(background);
    document.body.style.overflow = 'auto';
    const onClose = vi.fn();
    const { container, trigger } = openGuide(onClose);
    const dialog = screen.getByRole('dialog', { name: 'Vault training guide' });
    const heading = screen.getByRole('heading', { name: 'Welcome to Vault 38.' });
    expect(document.activeElement).toBe(heading);
    expect(container.contains(dialog)).toBe(false);
    expect(container.getAttribute('inert')).toBe('');
    expect(container.getAttribute('aria-hidden')).toBe('true');
    expect(background.getAttribute('aria-hidden')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    const first = screen.getByRole('button', { name: 'Skip guide', exact: true });
    const last = screen.getByRole('button', { name: 'Next lesson', exact: true });
    fireEvent.keyDown(heading, { key: 'Tab' }); expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true }); expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'Tab' }); expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledOnce();
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(document.activeElement).toBe(trigger);
    expect(container.hasAttribute('inert')).toBe(false);
    expect(container.hasAttribute('aria-hidden')).toBe(false);
    expect(background.getAttribute('inert')).toBe('inert');
    expect(background.getAttribute('aria-hidden')).toBe('false');
    expect(document.body.style.overflow).toBe('auto');
    background.remove();
  });

  it('keeps a failed illustration recoverable and resets the artwork failure for the next lesson', () => {
    openGuide();
    const source = screen.getByRole('img').getAttribute('src');
    fireEvent.error(screen.getByRole('img'));
    expect(screen.getByRole('status').textContent).toContain('Illustration unavailable');
    expect(screen.getByRole('heading', { name: 'Welcome to Vault 38.' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Next lesson', exact: true }).disabled).toBe(false);
    fireEvent.click(screen.getByRole('button', { name: 'Retry illustration', exact: true }));
    expect(screen.getByRole('img').getAttribute('src')).toBe(`${source}?retry=1`);
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.error(screen.getByRole('img'));
    fireEvent.click(screen.getByRole('button', { name: 'Next lesson', exact: true }));
    expect(screen.getByRole('heading', { name: 'Recruit your crew.' })).toBeTruthy();
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('img').getAttribute('src')).toContain('02-recruit-v8.webp');
    expect(screen.getByRole('img').getAttribute('src')).not.toContain('?retry=');
  });
});
