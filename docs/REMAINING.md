# Remaining work

Status after the Dec 2026 Shelter rebuild and audit cleanup. The redesign is functionally advanced: Campaign, Battle Lab, Practice, Loadout Lab, and art galleries ship with a large automated suite. CI builds and deploys `Main` to GitHub Pages.

## Automated checks

| Check | Status |
|-------|--------|
| `npm run test:run` | Pass (Vitest; hundreds of tests across campaign, lab, practice, 3D, and galleries) |
| `npm run build` | Pass → `dist/` (Vite warns on large Babylon / Game chunks) |
| `npm run lint` | **Not configured** — no lint script in `package.json` |

## Still open (by design or backlog)

| Item | Notes |
|------|--------|
| **Art restyling / attack animations** | Owned by separate workers; not part of the audit-code cleanup. |
| **Dedicated boss / creep sculpts** | Campaign creeps and bosses still reuse roster silhouettes. See `docs/3D_ASSETS.md` and `docs/OVERHAUL_REFERENCES.md`. |
| **Authored GLB characters** | Local GLB override pipeline exists; no production `.glb` files ship yet. |
| **Campaign ↔ Battle Lab ability parity** | Shared rules live in `combatRules.js`; ability handlers, movement, augments, and bosses remain mode-specific. Matrix in `docs/COMBAT_ENGINE_PARITY.md`. |
| **Real payments / Discord invites** | Fake Stripe-style currency packs and generic Discord placeholders were removed from Campaign UI. Wire real checkout or community URLs only when product-ready. |
| **Production weight** | Prefer WebP over duplicate source PNGs where runtime already uses WebP. Babylon `Arena3D` chunk and large audio remain the main download costs. |
| **Tauri desktop smoke** | Config present (`tauri:dev` / `tauri:build`); full Windows WebView + WebGL verification still recommended before advertising desktop builds. |
| **Optional custom portraits** | Drop PNGs under `public/images/units/` per `docs/IMAGE_DROP_FOLDER.md`. |

## Shipped (no action required)

- Shelter art direction through V15 docs under `docs/`
- Painted 2.5D roster (39 illustrated identities) with procedural fallback behind `characterStyle: 'procedural'`
- Battle Lab / Practice / Loadout Lab with workers, share links, and separate save keys
- Campaign shop lock migration (`wt_save` v3), accessible menu-exit dialog, tutorial WebP art
- Deploy on push to `Main` via `.github/workflows/deploy-pages.yml`
