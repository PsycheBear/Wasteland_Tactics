# Campaign vs Battle Lab combat engines

Wasteland Tactics keeps **two combat simulators** on purpose:

| Engine | Entry | Step | Used by |
|--------|-------|------|---------|
| Campaign | `src/systems/combat.js` | `CAMPAIGN_STEP_SECONDS` (0.1 s) | Campaign runs, ghost PvP, bosses, PvE creeps |
| Battle Lab | `src/systems/battleLab.js` | `COMBAT_STEP_SECONDS` (0.05 s) | Battle Lab batches/replays, Loadout Lab via lab engine |

Shared helpers live in `src/systems/combatRules.js` (`COMBAT_RULES_VERSION`). Both engines import mitigation, star multipliers, mana gain policy, attack windup, cast timing, mana lock, and recovery from that module.

## Feature matrix

| Concern | Shared (`combatRules.js`) | Campaign (`combat.js`) | Battle Lab (`battleLab.js`) |
|---------|---------------------------|------------------------|-----------------------------|
| Physical / energy / true mitigation | Yes | Uses shared | Uses shared |
| Star multipliers | Yes | Uses shared | Uses shared |
| Mana gain + lock / windup / cast / recovery clocks | Yes | Uses shared | Uses shared |
| Roster stats + item flat bonuses | Data modules | Full campaign item attach | Lab loadout items |
| Trait thresholds / effects | Data modules | Full campaign application | Lab trait effects (subset of combat path) |
| Unit ability handlers | — | Full imperative abilities | Approximate ability model |
| Movement / positioning | — | Campaign board + proximity | Hex board pathing |
| Augments | — | Yes | **Excluded** |
| Bosses / PvE creeps | — | Yes | **Excluded** |
| Permanent round growth / economy | — | Yes | **Excluded** |
| Reported win rates | — | N/A | Experimental only — not calibrated forecasts |

`LAB_ENGINE_LIMITS` in `battleLab.js` is the in-product copy of these gates.

## Closing gaps safely

Do **not** merge the engines in one pass. Prefer:

1. Keep moving pure math into `combatRules.js` with unit tests.
2. Add parity tests that assert identical outputs for shared helpers under both step sizes where applicable.
3. Document remaining ability/movement differences here when handlers change.
4. Only port a campaign ability into the lab when the lab UI needs it and the behavior can be deterministic under a seed.

Automated coverage: `src/test/combatRules.test.js`, `src/test/combatEngineParity.test.js`, plus existing campaign / lab suites.
