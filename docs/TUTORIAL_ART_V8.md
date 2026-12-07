# Vault 38 illustrated orientation

All six campaign tutorial screens now use dedicated ImageGen illustrations in the approved Fallout Shelter art direction. The guide combines clean ink characters, a blue-and-gold Vault interior and cream manual pages with native readable text, chapter navigation, Back/Next and an explicit final action. It replaces the small generic SVG-and-text cards.

| Lesson | Source illustration | Runtime artwork |
|---|---|---|
| Welcome | `public/images/tutorial/01-welcome-v8.png` | `01-welcome-v8.webp` |
| Recruit | `public/images/tutorial/02-recruit-v8.png` | `02-recruit-v8.webp` |
| Deploy | `public/images/tutorial/03-deploy-v8.png` | `03-deploy-v8.webp` |
| Traits | `public/images/tutorial/04-synergies-v8.png` | `04-synergies-v8.webp` |
| Upgrade | `public/images/tutorial/05-upgrade-v8.png` | `05-upgrade-v8.webp` |
| Equip | `public/images/tutorial/06-equipment-v8.png` | `06-equipment-v8.webp` |

All runtime images are in `public/images/tutorial/`. Built-in `image_gen.imagegen` created six separate 1448×1086 opaque illustrations using the approved Piper, existing roster portraits and Vault environment as references. [Prompts and original files for lessons1–3](art/imagegen-tutorial-a-v8.json), [lessons4–6](art/imagegen-tutorial-b-v8.json). Original generated PNGs are retained unchanged. `scripts/prepare-tutorial-art.py` only resizes and encodes WebP copies at1200×900; the six runtime files total996,646bytes. [Asset dimensions and hashes](art/tutorial-assets-v8.json).

`TutorialGuide.jsx` is controlled by Campaign: only dismissal/completion records `wt_tutorial_seen`; existing preparation/combat pause logic still owns the clock. The guide can also be replayed from in-game Settings. A portal isolates it from legacy global dialog skins. Keyboard focus is trapped and restored, background content is inert while open, and a failed illustration offers retry while keeping its lesson readable. At narrow widths the illustration stacks above the copy and the footer stays accessible. Images use containment so diagram counts and equipment edges remain intact.

Teaching copy preserves the rules: reserves versus deployment, level as squad capacity, unique-unit trait counts, matching-star merges with the Sole Survivor exception, compatible components on the same companion and three item slots. Illustrations contain no baked interface text or controls.

Browser review verified all six lessons load their distinct1200px artwork, including the three-to-one upgrade diagram, and checked a390×844 layout without horizontal overflow and with the final action visible. Automated checks cover lesson navigation/completion, focus and keyboard behavior, image retry, save ownership and timer pause/resume across multiple pages and Settings replay. Main-menu replay also works without starting a run or altering a saved checkpoint; first-run onboarding still waits until the run opens. Final validation: **770 tests pass across30files**; production build passes. The existing large Babylon chunk warning remains.
