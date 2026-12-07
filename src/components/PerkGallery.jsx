import React, { useState } from 'react';
import { AUGMENT_POOL } from '../data/augments.js';
import { BASE } from '../baseUrl.js';
import AugmentPicker from './AugmentPicker.jsx';
import CommandHeader from './CommandHeader.jsx';
import './PerkGallery.css';

export const PERK_PREVIEW_SETS = [
  { name: 'Your first perks', ids: ['econ_scale', 'fast_learner', 'field_medic'] },
  { name: 'Vault essentials', ids: ['vault_training', 'rad_resist', 'scavenger'] },
  { name: 'Wasteland ready', ids: ['overclocked', 'wasteland_hard', 'trigger_disc'] },
  { name: 'Well supplied', ids: ['pack_rat', 'arms_dealer', 'lucky_find'] },
  { name: 'Field operations', ids: ['guerrilla', 'fortified', 'nuka_addict'] },
  { name: 'A little luck', ids: ['high_roller', 'mysterious_stranger', 'hardened'] },
  { name: 'Better together', ids: ['trigger_disc_2', 'vault_resilience', 'field_medic'] },
  { name: 'Companion perks', ids: ['aug_cait_drug', 'aug_robot_dog', 'aug_virgil_fev'] },
];
const offered = ids => ids.map(id => AUGMENT_POOL.find(augment => augment.id === id));

export default function PerkGallery({ onNavigate }) {
  const [choices, setChoices] = useState(() => offered(PERK_PREVIEW_SETS[0].ids));
  const [rerolls, setRerolls] = useState([3, 3, 3]);
  const [open, setOpen] = useState(true);
  const [selected, setSelected] = useState(null);
  const showSet = set => { setChoices(offered(set.ids)); setRerolls([3, 3, 3]); setSelected(null); setOpen(true); };
  const reroll = index => {
    if (rerolls[index] <= 0) return;
    const current = AUGMENT_POOL.findIndex(augment => augment.id === choices[index].id);
    const next = [...AUGMENT_POOL.slice(current + 1), ...AUGMENT_POOL.slice(0, current + 1)]
      .find(augment => !choices.some(choice => choice.id === augment.id));
    if (!next) return;
    setChoices(previous => previous.map((augment, slot) => slot === index ? next : augment));
    setRerolls(previous => previous.map((remaining, slot) => slot === index ? remaining - 1 : remaining));
  };
  return <main className="command-page perk-gallery" style={{ '--perk-vault-backdrop': `url("${BASE}/images/environments/vault-training-wall-v4.png")` }}>
    <CommandHeader mode="art-review" onNavigate={onNavigate} actions={<a className="command-btn quiet" href="#art-review" onClick={event => { if (onNavigate) { event.preventDefault(); onNavigate('art-review'); } }}>Character Gallery</a>} />
    <section className="command-intro"><div><div className="command-kicker">VAULT 38 · PERSONNEL DEPARTMENT</div><h1>The perk <span>collection.</span></h1><p>Explore the Vault's training, survival and companion perks.</p></div><span className="perk-gallery-stamp">23 ILLUSTRATED PERKS</span></section>
    <section className="command-panel perk-gallery-collection" aria-label="Perk preview sets">
      <header><h2>Pick a set to preview</h2><p>Browse the cards and try their individual rerolls.</p></header>
      <div className="perk-gallery-sets">{PERK_PREVIEW_SETS.map(set => <button type="button" key={set.name} className="command-btn" onClick={() => showSet(set)}>{set.name}</button>)}</div>
      {selected && <p role="status" className="perk-gallery-selected"><strong>{selected.name}</strong><span>{selected.desc}</span><button type="button" className="command-btn" onClick={() => setOpen(true)}>Choose again</button></p>}
      <p className="command-note">Perk card preview</p>
    </section>
    {open && <AugmentPicker choices={choices} rerolls={rerolls} onReroll={reroll} onChoose={augment => { setSelected(augment); setOpen(false); }} preview />}
  </main>;
}
