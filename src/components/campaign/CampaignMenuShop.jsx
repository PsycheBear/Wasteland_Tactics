import React from 'react';
import { sound } from '../../systems/audio.js';
import { BASE } from '../../baseUrl.js';
import { META_SHOP_ITEMS, META_SHOP_RARITY_COLORS } from './metaShopCatalog.js';

/** Campaign main-menu cosmetics shop tab (local caps/crystals only). */
export default function CampaignMenuShop({
  tabKey,
  shopTab,
  setShopTab,
  playerCaps,
  playerCrystals,
  ownedItems,
  capsImg,
  onBuy,
  onOpenCurrency,
}) {
  const filteredItems = shopTab === 'featured'
    ? META_SHOP_ITEMS.filter(i => i.rarity === 'Legendary' || i.rarity === 'Epic')
    : META_SHOP_ITEMS.filter(i => i.category === shopTab);

  return (
    <div key={tabKey} className="wt-menu-scroll wt-tab-content" style={{ flex: 1, padding: '24px 5vw', overflowY: 'auto', position: 'relative' }}>
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(10,6,2,0.9) 0px, rgba(10,6,2,0.8) 400px, rgba(10,6,2,0.5) 700px, transparent 1000px)', pointerEvents: 'none' }} />
      <div style={{ maxWidth: 900, position: 'relative', zIndex: 1 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 16 }}>
          <div>
            <div style={{ fontSize: 22, fontWeight: 'bold', color: 'var(--ui-text)', letterSpacing: 3, textShadow: '0 0 10px var(--ui-glow)' }}>SHOP</div>
            <div style={{ fontSize: 11, color: '#7a6030', marginTop: 4 }}>Exclusive cosmetics and upgrades</div>
          </div>
          <div style={{ display: 'flex', gap: 12 }}>
            <div style={{ padding: '8px 16px', background: 'rgba(10,6,2,0.7)', border: '1px solid rgba(200,148,42,0.3)', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              {capsImg ? <img src={capsImg} alt="" style={{ width: 18, height: 18 }} /> : <span style={{ fontSize: 16, color: '#e8c060' }}>C</span>}
              <div style={{ fontSize: 16, fontWeight: 'bold', color: '#e8c060' }}>{playerCaps}</div>
              <button onClick={onOpenCurrency} style={{ marginLeft: 4, width: 20, height: 20, borderRadius: '50%', background: 'rgba(200,148,42,0.2)', border: '1px solid rgba(200,148,42,0.4)', color: '#c8942a', fontSize: 14, fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit', padding: 0, lineHeight: 1 }}>+</button>
            </div>
            <div style={{ padding: '8px 16px', background: 'rgba(10,6,2,0.7)', border: '1px solid rgba(68,204,255,0.3)', borderRadius: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
              <img src={`${BASE}/nuka-cola.webp`} alt="Nuka-Cola" style={{ width: 20, height: 20, objectFit: 'contain' }} />
              <div style={{ fontSize: 16, fontWeight: 'bold', color: '#44ccff' }}>{playerCrystals}</div>
              <button onClick={onOpenCurrency} style={{ marginLeft: 4, width: 20, height: 20, borderRadius: '50%', background: 'rgba(255,60,30,0.2)', border: '1px solid rgba(68,204,255,0.4)', color: '#44ccff', fontSize: 14, fontWeight: 'bold', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'inherit', padding: 0, lineHeight: 1 }}>+</button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 4, marginBottom: 20, borderBottom: '1px solid rgba(200,148,42,0.15)', paddingBottom: 0 }}>
          {[
            { id: 'featured', label: 'FEATURED' },
            { id: 'boards', label: 'BOARDS' },
            { id: 'borders', label: 'BORDERS' },
          ].map(t => (
            <button key={t.id} onClick={() => { sound.terminalTab(); setShopTab(t.id); }} style={{
              padding: '8px 16px', fontSize: 11, fontWeight: 'bold', letterSpacing: 1,
              background: shopTab === t.id ? 'var(--ui-hover)' : 'transparent',
              border: 'none', borderBottom: shopTab === t.id ? '2px solid var(--ui-primary)' : '2px solid transparent',
              color: shopTab === t.id ? 'var(--ui-text)' : 'var(--ui-text-dim)', cursor: 'pointer', fontFamily: 'inherit',
              transition: 'all 0.15s',
            }}>{t.label}</button>
          ))}
        </div>

        {filteredItems.length > 0 && (
          <div style={{ display: 'grid', gridTemplateColumns: shopTab === 'featured' ? 'repeat(auto-fill, minmax(220px, 1fr))' : 'repeat(auto-fill, minmax(180px, 1fr))', gap: 12 }}>
            {filteredItems.map(item => {
              const owned = ownedItems.includes(item.id);
              const canAfford = item.currency === 'crystals' ? playerCrystals >= item.price : playerCaps >= item.price;
              const rarityColor = META_SHOP_RARITY_COLORS[item.rarity];
              return (
                <div key={item.id} style={{ padding: 14, background: 'rgba(10,6,2,0.6)', border: `1px solid ${rarityColor}22`, borderRadius: 6, textAlign: 'center', position: 'relative', opacity: owned ? 0.6 : 1 }}>
                  <div style={{ position: 'absolute', top: 6, right: 6, fontSize: 7, padding: '1px 5px', borderRadius: 2, background: `${rarityColor}22`, border: `1px solid ${rarityColor}33`, color: rarityColor, fontWeight: 'bold', letterSpacing: 1 }}>{item.rarity.toUpperCase()}</div>
                  {item.category === 'boards' ? (
                    <div style={{ width: '100%', height: 60, background: `radial-gradient(ellipse at 50% 60%, ${item.colors[0]} 0%, ${item.colors[1]} 40%, ${item.colors[2]} 100%)`, borderRadius: 4, marginBottom: 8, border: `1px solid ${item.color}22`, position: 'relative', overflow: 'hidden' }}>
                      <div style={{ position: 'absolute', inset: 0, background: `repeating-linear-gradient(0deg, transparent, transparent 9px, ${item.color}08 9px, ${item.color}08 10px), repeating-linear-gradient(90deg, transparent, transparent 9px, ${item.color}08 9px, ${item.color}08 10px)` }} />
                    </div>
                  ) : (
                    <div style={{ width: 44, height: 56, margin: '0 auto 8px', border: `2px solid ${item.color}`, borderRadius: 4, background: 'rgba(0,0,0,0.3)', boxShadow: `0 0 8px ${item.color}33, inset 0 0 6px ${item.color}11` }} />
                  )}
                  <div style={{ fontSize: 11, fontWeight: 'bold', color: 'var(--ui-text)', marginBottom: 2 }}>{item.name}</div>
                  <div style={{ fontSize: 9, color: 'var(--ui-text-dim)', marginBottom: 8, lineHeight: 1.3 }}>{item.desc}</div>
                  {owned ? (
                    <div style={{ fontSize: 10, fontWeight: 'bold', color: '#44aa44', padding: '4px 0' }}>OWNED</div>
                  ) : (
                    <button onClick={() => { sound.terminalTab(); onBuy(item); }} style={{ padding: '4px 14px', fontSize: 10, background: canAfford ? 'rgba(40,25,5,0.7)' : 'rgba(20,10,5,0.4)', border: `1px solid ${canAfford ? (item.currency === 'crystals' ? '#44ccff' : '#c8942a') : '#333'}`, borderRadius: 3, color: canAfford ? (item.currency === 'crystals' ? '#44ccff' : '#e8c060') : '#555', cursor: canAfford ? 'pointer' : 'not-allowed', fontFamily: 'inherit', transition: 'all 0.15s' }}>{item.price} {item.currency === 'crystals' ? 'NC' : 'C'}</button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
