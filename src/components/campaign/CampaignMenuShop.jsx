import React from 'react';
import { sound } from '../../systems/audio.js';
import { BASE } from '../../baseUrl.js';
import { META_SHOP_ITEMS, META_SHOP_RARITY_COLORS } from './metaShopCatalog.js';
import './VaultPanel.css';
import './CampaignMenuShop.css';

const CATEGORIES = ['featured', 'boards', 'borders'];
const PORTRAITS = {
  border_pa: 'danse', border_holo: 'curie', border_nuka: 'piper',
  border_quantum: 'dogmeat', border_vault: 'moira',
};

function BoardPreview({ item }) {
  const pattern = React.useId();
  return (
    <svg viewBox="0 0 260 174" className="depot-board">
      <defs>
        <pattern id={pattern} width="30" height="32" patternUnits="userSpaceOnUse">
          <path d="M15 0v5L0 11v10l15 6v5M15 5l15 6m0 10-15 6" fill="none" stroke={item.color} opacity=".6" />
        </pattern>
      </defs>
      <g stroke="#081d28" strokeWidth="3" strokeLinejoin="round">
        <path fill="#365368" d="M49 27h162l42 105v11l-12 9H19l-12-9v-11Z" />
        <path fill={item.color} d="M49 27h162l42 105-12 9H19l-12-9Z" />
        <path fill={item.colors[0]} d="M58 36h144l34 91H24Z" />
        <path fill={`url(#${pattern})`} d="M58 36h144l34 91H24Z" />
        <path fill="#203345" d="M42 35V20l12-9h152l12 9v15l-9 8H51Z" />
        <path stroke={item.color} strokeWidth="6" strokeDasharray="18 6" d="M60 27h142M33 137h194" />
        <path fill="#ffce54" d="M49 42h-9l-9 23h9Zm162 0h9l9 23h-9ZM21 90h9l-9 24h-9Zm218 0h-9l9 24h9Z" />
      </g>
      {item.id === 'board_glowing' ? (
        <g fill={item.color} transform="translate(130 81)">
          <circle r="6" />
          {[0,120,240].map(angle => <path key={angle} transform={`rotate(${angle})`} d="M-16-28a32 32 0 0 1 32 0L5-9a10 10 0 0 0-10 0Z" />)}
        </g>
      ) : item.id === 'board_diamond' ? (
        <path d="m130 49 37 32-37 32-37-32Z" fill="none" stroke="#ffcc72" strokeWidth="6" strokeDasharray="30 5 6 5"/>
      ) : (
        <image href={`${BASE}/images/traits/v15/${item.id.slice(6)}.webp`} x="93" y="44" width="74" height="74" />
      )}
    </svg>
  );
}

function ShopPreview({ item }) {
  return (
    <div className="depot-art" data-product={item.id} aria-hidden="true">
      {item.category === 'boards' ? <BoardPreview item={item} /> : (
        <div className="depot-frame">
          <img alt="" src={`${BASE}/images/units/${PORTRAITS[item.id]}/1.png`} />
        </div>
      )}
    </div>
  );
}

/** Campaign cosmetics are collected with locally stored balances. */
export default function CampaignMenuShop({
  tabKey, shopTab, setShopTab, playerCaps, playerCrystals,
  ownedItems, capsImg, onBuy, onOpenCurrency,
}) {
  const filteredItems = shopTab === 'featured'
    ? META_SHOP_ITEMS.filter(i => i.rarity === 'Legendary' || i.rarity === 'Epic')
    : META_SHOP_ITEMS.filter(i => i.category === shopTab);
  const cap = capsImg || `${BASE}/images/legacy/caps.webp`;
  const cola = `${BASE}/nuka-cola.webp`;

  return (
    <section key={tabKey} className="vault-panel-scroll vault-depot" aria-label="Cosmetics store">
      <div className="vault-panel">
        <header className="depot-heading">
          <h1>STORE</h1>
          <div className="depot-funds">
            <button type="button" onClick={onOpenCurrency} aria-label={`${playerCaps} bottlecaps, get currency`}>
              <img src={cap} alt="" />{playerCaps.toLocaleString()} <span>+</span>
            </button>
            <button type="button" onClick={onOpenCurrency} aria-label={`${playerCrystals} Nuka-Cola, get currency`}>
              <img src={cola} alt="Nuka-Cola" />{playerCrystals.toLocaleString()} <span>+</span>
            </button>
          </div>
        </header>
        <div className="vault-panel-tabs" role="group" aria-label="Store categories">
          {CATEGORIES.map(id => (
            <button type="button" key={id} aria-pressed={shopTab === id}
              onClick={() => { sound.terminalTab(); setShopTab(id); }}>
              {id.toUpperCase()}
            </button>
          ))}
        </div>
        <div className="depot-stock" style={{ '--columns': filteredItems.length }}>
          {filteredItems.map(item => {
            const owned = ownedItems.includes(item.id);
            const nuka = item.currency === 'crystals';
            const balance = nuka ? playerCrystals : playerCaps;
            const price = `${item.price} ${nuka ? 'NC' : 'C'}`;
            return (
              <article key={item.id} aria-label={item.name}
                style={{ '--rarity': META_SHOP_RARITY_COLORS[item.rarity], '--accent': item.color }}>
                <div className="depot-grade">
                  <strong>{item.rarity.toUpperCase()}</strong>
                  <span>{item.category === 'boards' ? 'BOARD' : 'BORDER'}</span>
                </div>
                <ShopPreview item={item} />
                <div className="depot-tag">
                  <h2>{item.name}</h2>
                  <p>{item.desc}</p>
                  {owned ? (
                    <strong className="depot-owned" role="status">
                      <svg aria-hidden="true" viewBox="0 0 24 24"><path d="m3 12 6 6L21 5" fill="none" stroke="currentColor" strokeWidth="4" /></svg>
                      OWNED
                    </strong>
                  ) : (
                    <button className="depot-price" type="button" disabled={balance < item.price}
                      title={balance < item.price ? `Need ${item.price - balance} more ${nuka ? 'NC' : 'bottlecaps'}` : `Buy ${item.name}`}
                      onClick={() => { sound.terminalTab(); onBuy(item); }}>
                      <img src={nuka ? cola : cap} alt="" />{price}
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
