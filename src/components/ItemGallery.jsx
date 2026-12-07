import React, { useId, useRef, useState } from 'react';
import { ITEM_COMPONENTS, COMPLETED_ITEMS } from '../data/items.js';
import CommandHeader from './CommandHeader.jsx';
import './TraitGallery.css';
import './ItemGallery.css';

const components = Object.entries(ITEM_COMPONENTS);
const crafted = Object.entries(COMPLETED_ITEMS);
const items = { ...ITEM_COMPONENTS, ...COMPLETED_ITEMS };
const groups = [
  { id: 'components', name: 'Components', description: 'Equip them now, or combine two to craft something better.', entries: components },
  { id: 'crafted', name: 'Crafted gear', description: 'A little wasteland ingenuity goes a long way.', entries: crafted },
];
const filters = [{ id: 'all', name: 'All gear' }, { id: 'components', name: 'Components' }, { id: 'crafted', name: 'Crafted gear' }];

/** A read-only catalog using the same item definitions and recipes as the game. */
export default function ItemGallery({ onNavigate }) {
  const [selected, setSelected] = useState('stimpak');
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const searchId = useId();
  const inspector = useRef(null);
  const inspect = id => {
    setSelected(id);
    inspector.current?.focus({ preventScroll: true });
    inspector.current?.scrollIntoView({ block: 'nearest' });
  };
  const item = items[selected];
  const query = search.trim().toLocaleLowerCase();
  const visibleGroups = groups.map(group => ({ ...group, entries: group.entries.filter(([, entry]) => {
    const terms = [entry.name, entry.desc, ...(entry.recipe || []).map(id => ITEM_COMPONENTS[id].name)].join(' ').toLocaleLowerCase();
    return (!query || terms.includes(query)) && (filter === 'all' || filter === group.id);
  }) })).filter(group => group.entries.length);
  const visibleCount = visibleGroups.reduce((total, group) => total + group.entries.length, 0);
  const component = Object.hasOwn(ITEM_COMPONENTS, selected);
  const navigate = (event, mode) => { if (onNavigate) { event.preventDefault(); onNavigate(mode); } };

  return <main className="command-page trait-gallery item-gallery">
    <CommandHeader mode="item-review" onNavigate={onNavigate} actions={<><a className="command-btn quiet" href="#trait-review" onClick={event => navigate(event, 'trait-review')}>Trait collection</a><a className="command-btn primary" href="#campaign" onClick={event => navigate(event, 'campaign')}>Return to Campaign</a></>} />
    <section className="trait-gallery-intro item-gallery-intro"><div><p>VAULT 38 · QUARTERMASTER'S FIELD GUIDE</p><h1>The supply locker.</h1></div><span>{components.length} COMPONENTS · {crafted.length} CRAFTED ITEMS</span></section>

    <section ref={inspector} tabIndex={-1} className="item-gallery-inspector" aria-label="Item details">
      <div className="item-gallery-selected">
        <img className="item-gallery-selected-image" src={item.iconImg} alt={`${item.name} illustration`} width="96" height="96" />
        <div className="item-gallery-selected-copy"><p className="item-gallery-kicker">{component ? 'COMPONENT' : 'CRAFTED GEAR'}</p><h2>{item.name}</h2><p className="item-gallery-effect-label">Equipment effect</p><p className="item-gallery-effect">{item.desc}</p></div>
      </div>
      <div className="item-gallery-recipe">
        <h3>{component ? 'Ready for the workbench' : 'Crafting recipe'}</h3>
        {item.recipe ? <ol aria-label={`${item.name} ingredients`}>{item.recipe.map((id, index) => {
          const ingredient = ITEM_COMPONENTS[id];
          return <li key={`${id}-${index}`}>{index > 0 && <span className="item-gallery-recipe-plus" aria-hidden="true">+</span>}<button type="button" aria-label={`View component ${ingredient.name}`} onClick={() => setSelected(id)}><img src={ingredient.iconImg} alt="" width="40" height="40" /><span>{ingredient.name}</span></button></li>;
        })}</ol> : <p className="item-gallery-component-note">Equip this component on a companion, or combine it with another component to craft gear.</p>}
      </div>
    </section>

    <div className="item-gallery-controls">
      <label className="item-gallery-search" htmlFor={searchId}><span>FIND EQUIPMENT</span><input id={searchId} type="search" aria-label="Search items" placeholder="Search names, effects or ingredients…" value={search} onChange={event => setSearch(event.target.value)} /></label>
      <div className="item-gallery-filters" role="group" aria-label="Filter items">{filters.map(option => <button key={option.id} type="button" aria-pressed={filter === option.id} onClick={() => setFilter(option.id)}>{option.name}</button>)}</div>
      <p className="item-gallery-result-count" role="status">{visibleCount} {visibleCount === 1 ? 'item' : 'items'}</p>
    </div>

    <div className="trait-gallery-groups item-gallery-groups">{visibleGroups.map(group => <section key={group.id} className="trait-gallery-group item-gallery-group" aria-label={group.name}>
      <header><h2>{group.name}<span>{group.entries.length}</span></h2><p>{group.description}</p></header>
      <div className="item-gallery-grid">{group.entries.map(([id, entry]) => <button type="button" className="item-gallery-card" key={id} aria-label={`Inspect ${entry.name}`} aria-pressed={selected === id} onClick={() => inspect(id)}>
        <img src={entry.iconImg} alt={`${entry.name} equipment`} width="80" height="80" loading="lazy" />
        <span className="item-gallery-name">{entry.name}</span><span className="item-gallery-card-kind">{group.id === 'components' ? 'COMPONENT' : 'CRAFTED GEAR'}</span>
      </button>)}</div>
    </section>)}</div>
    {visibleCount === 0 && <div className="item-gallery-empty"><p>No equipment matches your search.</p><button type="button" className="command-btn" onClick={() => { setSearch(''); setFilter('all'); }}>Show all gear</button></div>}
    <footer className="trait-gallery-footer item-gallery-footer"><span>Two components. One useful piece of gear.</span><div><a className="command-btn quiet" href="#trait-review" onClick={event => navigate(event, 'trait-review')}>Trait collection</a><a className="command-btn primary" href="#campaign" onClick={event => navigate(event, 'campaign')}>Return to Campaign →</a></div></footer>
  </main>;
}
