import React from 'react';
import { TRAITS } from '../data/traits.js';
import CommandHeader from './CommandHeader.jsx';
import './TraitGallery.css';

const entries = Object.entries(TRAITS);
const groups = [
  { name: 'Factions', description: 'Where your companions belong.', entries: entries.slice(0, 9) },
  { name: 'Combat roles', description: 'How your companions fight.', entries: entries.slice(9) },
];

export default function TraitGallery({ onNavigate }) {
  return <main className="command-page trait-gallery">
    <CommandHeader mode="trait-review" onNavigate={onNavigate} actions={<><a className="command-btn quiet" href="#item-review">Item collection</a><a className="command-btn quiet" href="#perk-review">Perk collection</a></>} />
    <section className="trait-gallery-intro"><div><p>VAULT 38 · COMPANION FIELD GUIDE</p><h1>Know your crew.</h1></div><span>9 FACTIONS · 4 ROLES</span></section>
    <div className="trait-gallery-groups">{groups.map(group => <section key={group.name} className="trait-gallery-group" aria-label={group.name}>
      <header><h2>{group.name}</h2><p>{group.description}</p></header>
      <div className="trait-gallery-grid">{group.entries.map(([id, trait]) => <article className="trait-gallery-card" key={id} data-trait={id}>
        <img className="trait-gallery-emblem" src={trait.iconImg} alt={`${trait.name} badge`} />
        <h3>{trait.name}</h3>
        <div className="trait-gallery-details"><span className="trait-gallery-levels" aria-label={`${trait.name} thresholds`}>{Object.keys(trait.bonuses).join(' / ')}</span><span className="trait-gallery-small" aria-hidden="true"><img src={trait.iconImg} alt="" width="24" height="24" /><img src={trait.iconImg} alt="" width="18" height="18" /></span></div>
      </article>)}</div>
    </section>)}</div>
    <footer className="trait-gallery-footer"><span>Build your squad around shared factions and roles.</span><div className="trait-gallery-footer-actions"><a className="command-btn quiet" href="#item-review">Browse equipment</a><a className="command-btn primary" href="#campaign">Return to the Vault →</a></div></footer>
  </main>;
}
