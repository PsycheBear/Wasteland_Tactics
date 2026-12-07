export const PRACTICE_SCENARIOS = [
  { id: 'sanctuary-start', name: 'Sanctuary Supply Run', description: 'Build an early Minutemen squad. Buy copies, upgrade your frontline, and keep caps for the next move.', options: {
    level: 4, gold: 60, seed: 1701, timerLimit: 60, goals: ['preston', 'ronnie', 'sturges', 'curie'],
    board: [{ unitId: 'sturges', row: 0, col: 3 }, { unitId: 'preston', row: 2, col: 3 }], bench: ['sturges', 'preston'], inventory: ['scrap_metal', 'fusion_cell', 'stimpak'],
  } },
  { id: 'railroad-transition', name: 'Railroad Transition', description: 'Turn a mixed level-six board into a Railroad formation. Make room on your bench while finding the right replacements.', options: {
    level: 6, gold: 80, seed: 2287, timerLimit: 75, goals: ['glory', 'tom', 'deacon', 'desdemona', 'maccready', 'cait'],
    board: [{ unitId: 'cait', row: 0, col: 2 }, { unitId: 'glory', row: 0, col: 4 }, { unitId: 'preston', row: 2, col: 2 }, { unitId: 'curie', row: 2, col: 4 }],
    bench: ['glory', 'tom', 'deacon', 'maccready'], inventory: ['fusion_cell', 'fusion_cell', 'stealth_boy', 'scrap_metal'],
  } },
  { id: 'brotherhood-rolldown', name: 'Brotherhood Mobilization', description: 'Spend a level-eight budget on power armor and a protected carry. Use pool controls to rehearse a contested shop.', options: {
    level: 8, gold: 100, seed: 101, timerLimit: 90, goals: ['danse', 'sarah-lyon', 'cross', 'maxson', 'cade', 'ingram', 'madison-li'],
    board: [{ unitId: 'strong', row: 0, col: 2 }, { unitId: 'cait', row: 0, col: 4 }, { unitId: 'cade', row: 2, col: 2 }, { unitId: 'ingram', row: 2, col: 4 }, { unitId: 'maccready', row: 3, col: 3 }],
    bench: ['danse', 'sarah-lyon'], inventory: ['scrap_metal', 'scrap_metal', 'fusion_cell', 'targeting_module', 'nuka_quantum'],
  } },
];
