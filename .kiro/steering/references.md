# Reference material

- **Original Darwin (1961) rules:** the source paper is saved at `docs/references/darwin_1971.pdf` (a 1971 letter that includes the 1961 rules; the game dates from August 1961). Agents cannot read the PDF, so use the summary at `docs/references/darwin-1971-notes.md` for facts such as the umpire calls (`probe`, `kill`, `claim`), protected cells, the arena being 1D memory, and the famous programs. Do not claim Darwin's arena wrapped around; the paper does not say so.
- **Required art and audio:** `docs/assets-required.md`.
- **Specs:** `.kiro/specs/<name>/{requirements,design,tasks}.md`. The engine is `core-simulation-engine`, the playable board is `game-board-playback`, the belt UI is `sticker-belt-ui`, reorder/sandbox/confetti is `reorder-sandbox-confetti`, and the directions rewrite is `core-v2-directions`.

## TEMPORARY: theming work in progress (delete this whole section when finished)

The game is being re-themed: **Spooky Toybox** (dark, default) and **Bath Time** (light), with a toggle. It is split into five specs under `.kiro/specs/`. Build order:

1. `theme-foundation` (theme registry, store, CSS variables, toggle, names). Do this first; everything else depends on it.
2. `themed-ui-restyle` and `themed-critters` (independent of each other, either order).
3. `themed-scene-fx` (needs `themed-critters`).
4. `themed-audio` (code goes in `src/audio/`).

**Before working on any of them, read `.kiro/specs/theme-foundation/requirements.md` from the top: its "Series context and decision log" records every decision made with the owner (D1-D18).** If a spec and the log disagree, the log wins. Each spec's `tasks.md` shows progress with `[x]`; each `requirements.md` ends with "Open questions (ask the owner; do not assume)". If you meet a decision that no spec or log entry covers, stop and ask the owner instead of guessing. When the owner says "start task N", ask which spec if it is not obvious; the next unticked task in the build order above is usually what they mean.

**Cleanup duty:** when every task in all five specs is ticked and the owner has accepted the result, delete this entire "TEMPORARY" section from this file. Then (a) add one permanent line to the "Specs" bullet above naming the theme specs as the source of truth for the look of the game, and (b) update `.kiro/steering/product.md` if the product description is still out of date. Do NOT delete the spec folders themselves: keep them as history, as the older specs are.
