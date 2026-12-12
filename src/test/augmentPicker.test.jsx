import React, { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import AugmentPicker from '../components/AugmentPicker.jsx';
import { AUGMENT_POOL } from '../data/augments.js';
import { getAugmentArt } from '../data/augmentArt.js';

const augment = id => AUGMENT_POOL.find(option => option.id === id);
const initial = ['econ_scale', 'fast_learner', 'field_medic'].map(augment);
afterEach(() => { cleanup(); vi.restoreAllMocks(); document.body.style.overflow = ''; });

function ChoiceSession({ onPick = () => {} }) {
  const [open, setOpen] = useState(false);
  return <main><button type="button" onClick={() => setOpen(true)}>Open perks</button>
    <AugmentPicker choice={open ? { options: initial } : null} availableAugments={AUGMENT_POOL} onPick={option => { onPick(option); setOpen(false); }} />
  </main>;
}

describe('illustrated Vault perk choices', () => {
  it('navigates between the three perk cards and their own rerolls without activating anything', () => {
    const onChoose = vi.fn(), onReroll = vi.fn();
    render(<AugmentPicker choices={initial} rerolls={[3,2,0]} onChoose={onChoose} onReroll={onReroll} />);
    const cards = screen.getAllByRole('article');
    const picks = cards.map(card => within(card).getByRole('button'));
    const rolls = screen.getAllByRole('button', { name: /^Reroll option/ });
    expect(cards).toHaveLength(3);
    cards.forEach((card, index) => {
      expect(rolls[index].getAttribute('aria-controls')).toBe(card.id);
      expect(within(card).getByText(initial[index].desc)).toBeTruthy();
      expect(card.contains(rolls[index])).toBe(false);
    });
    const key = key => fireEvent.keyDown(document.activeElement, { key });
    key('ArrowRight'); expect(document.activeElement).toBe(picks[0]);
    key('ArrowRight'); expect(document.activeElement).toBe(picks[1]);
    key('ArrowDown'); expect(document.activeElement).toBe(rolls[1]);
    key('ArrowLeft'); expect(document.activeElement).toBe(rolls[0]);
    key('ArrowLeft'); expect(document.activeElement).toBe(picks[2]);
    key('ArrowDown'); expect(document.activeElement).toBe(picks[2]);
    expect(onChoose).not.toHaveBeenCalled(); expect(onReroll).not.toHaveBeenCalled();
  });

  it('portals a mandatory choice, isolates the game, traps focus, and restores the original state after choosing', () => {
    const background = document.createElement('aside');
    background.setAttribute('inert', 'inert'); background.setAttribute('aria-hidden', 'false');
    document.body.appendChild(background); document.body.style.overflow = 'auto';
    const onPick = vi.fn(), view = render(<ChoiceSession onPick={onPick} />);
    const trigger = screen.getByRole('button', { name: 'Open perks' });
    trigger.focus(); fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'Choose an augment' });
    const heading = screen.getByRole('heading', { name: 'Choose your next perk' });
    expect(view.container.contains(dialog)).toBe(false);
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(view.container.getAttribute('inert')).toBe('');
    expect(view.container.getAttribute('aria-hidden')).toBe('true');
    expect(background.getAttribute('aria-hidden')).toBe('true');
    expect(document.body.style.overflow).toBe('hidden');
    expect(document.activeElement).toBe(heading);
    const first = screen.getByRole('button', { name: 'Choose Economy of Scale' });
    const last = screen.getByRole('button', { name: /Reroll option 3:/ });
    fireEvent.keyDown(heading, { key: 'Tab' }); expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Tab', shiftKey: true }); expect(document.activeElement).toBe(last);
    fireEvent.keyDown(last, { key: 'Tab' }); expect(document.activeElement).toBe(first);
    fireEvent.keyDown(first, { key: 'Escape' });
    fireEvent.click(dialog.parentElement);
    expect(onPick).not.toHaveBeenCalled(); expect(screen.getByRole('dialog')).toBe(dialog);
    trigger.focus(); expect(document.activeElement).toBe(heading);
    expect(first.tagName).toBe('BUTTON'); expect(first.getAttribute('type')).toBe('button');
    fireEvent.click(first);
    expect(onPick).toHaveBeenCalledExactlyOnceWith(initial[0]);
    expect(screen.queryByRole('dialog')).toBeNull(); expect(document.activeElement).toBe(trigger);
    expect(view.container.hasAttribute('inert')).toBe(false); expect(view.container.hasAttribute('aria-hidden')).toBe(false);
    expect(background.getAttribute('inert')).toBe('inert'); expect(background.getAttribute('aria-hidden')).toBe('false');
    expect(document.body.style.overflow).toBe('auto'); background.remove();
  });

  it('preserves campaign rerolls per slot, excludes displayed duplicates, retains reroll focus, and resets the next offer', () => {
    vi.spyOn(Math, 'random').mockReturnValue(0);
    const onPick = vi.fn(), choice = { options: initial };
    const view = render(<AugmentPicker choice={choice} onPick={onPick} availableAugments={AUGMENT_POOL} />);
    const reroll = screen.getByRole('button', { name: /Reroll option 1:/ }); reroll.focus();
    for (let count = 2; count >= 0; count--) {
      fireEvent.click(reroll);
      expect(reroll.getAttribute('aria-label')).toContain(`(${count} remaining)`);
      expect(document.activeElement).toBe(reroll);
      const ids = [...document.querySelectorAll('.wt-perk-card')].map(card => card.getAttribute('data-augment-id'));
      expect(new Set(ids).size).toBe(3); expect(ids.slice(1)).toEqual(initial.slice(1).map(option => option.id));
      expect(onPick).not.toHaveBeenCalled();
    }
    expect(reroll.disabled).toBe(true);
    const exhausted = screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent);
    fireEvent.click(reroll); expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual(exhausted);
    expect(screen.getByRole('button', { name: /Reroll option 2:.*\(3 remaining\)/ }).disabled).toBe(false);
    view.rerender(<AugmentPicker choice={null} onPick={onPick} availableAugments={AUGMENT_POOL} />);
    view.rerender(<AugmentPicker choice={choice} onPick={onPick} availableAugments={AUGMENT_POOL} />);
    expect(screen.getByRole('button', { name: /Reroll option 1: Economy of Scale \(3 remaining\)/ }).disabled).toBe(false);
    expect(screen.getAllByRole('heading', { level: 2 }).map(heading => heading.textContent)).toEqual(initial.map(option => option.name));
    view.rerender(<AugmentPicker choice={choice} onPick={onPick} availableAugments={initial} />);
    expect(screen.getAllByRole('button', { name: /^Reroll option/ }).every(button => button.disabled)).toBe(true);
  });

  it('delegates controlled actions without changing source effects and disables every action when requested', () => {
    const onChoose = vi.fn(), onReroll = vi.fn(), companion = augment('aug_robot_dog');
    const choices = [initial[0], companion, initial[2]];
    const before = JSON.stringify(choices);
    const view = render(<AugmentPicker choices={choices} rerolls={[0,1,3]} onChoose={onChoose} onReroll={onReroll} preview />);
    expect(screen.getByText(companion.desc).textContent).toBe(companion.desc);
    expect(screen.getByRole('button', { name: /Reroll option 1:/ }).disabled).toBe(true);
    const reroll = screen.getByRole('button', { name: /Reroll option 2:/ }); reroll.focus(); fireEvent.click(reroll);
    expect(onReroll).toHaveBeenCalledExactlyOnceWith(1, companion); expect(onChoose).not.toHaveBeenCalled();
    const newChoices = [choices[0], augment('aug_cait_drug'), choices[2]];
    view.rerender(<AugmentPicker choices={newChoices} rerolls={[0,0,3]} onChoose={onChoose} onReroll={onReroll} preview />);
    expect(document.activeElement).toBe(reroll); expect(reroll.disabled).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Choose Combat Drug Habit' }));
    expect(onChoose).toHaveBeenCalledExactlyOnceWith(newChoices[1], 1);
    expect(JSON.stringify(choices)).toBe(before);
    view.rerender(<AugmentPicker choices={choices} disabled onChoose={onChoose} onReroll={onReroll} />);
    expect(screen.getAllByRole('button').every(button => button.disabled)).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Choose Robot Dog' })); expect(onChoose).toHaveBeenCalledTimes(1);
  });

  it('clips each atlas to its exact source cell with unique IDs and keeps missing artwork from blocking a choice', () => {
    const choices = [augment('aug_robot_dog'), initial[1], augment('vault_training')], onChoose = vi.fn();
    const view = render(<AugmentPicker choices={choices} onChoose={onChoose} onReroll={() => {}} />);
    const clips = [];
    for (const [index, choice] of choices.entries()) {
      const art = getAugmentArt(choice), card = document.querySelectorAll('.wt-perk-card')[index];
      const image = within(card).getByRole('img'), clip = card.querySelector('clipPath'), rect = clip.querySelector('rect');
      expect(image.getAttribute('viewBox')).toBe(art.bounds.join(' '));
      expect(['x','y','width','height'].map(name => Number(rect.getAttribute(name)))).toEqual(art.bounds);
      expect(clip.getAttribute('clipPathUnits')).toBe('userSpaceOnUse');
      expect(card.querySelector('image').getAttribute('clip-path')).toBe(`url(#${clip.id})`);
      expect(card.querySelector('image').getAttribute('href')).toBe(art.url);
      clips.push(clip.id);
      expect(card.querySelector('button button')).toBeNull();
      expect(screen.getByRole('heading', { level: 2, name: choice.name })).toBeTruthy();
    }
    expect(new Set(clips).size).toBe(3);
    fireEvent.error(document.querySelector('image'));
    expect(screen.getByRole('img', { name: 'Illustration unavailable for Robot Dog' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Choose Robot Dog' })); expect(onChoose).toHaveBeenCalledExactlyOnceWith(choices[0], 0);
    view.rerender(<AugmentPicker choices={[initial[0], choices[1], choices[2]]} onChoose={onChoose} />);
    expect(screen.queryByRole('img', { name: /Illustration unavailable/ })).toBeNull();
    expect(document.querySelectorAll('.wt-perk-illustration')).toHaveLength(3);
  });
});
