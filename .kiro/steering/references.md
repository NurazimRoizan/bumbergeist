# Reference material

- **Original Darwin (1961) rules:** the source paper is saved at `docs/references/darwin_1971.pdf` (a 1971 letter that includes the 1961 rules; the game dates from August 1961). Agents cannot read the PDF, so use the summary at `docs/references/darwin-1971-notes.md` for facts such as the umpire calls (`probe`, `kill`, `claim`), protected cells, the arena being 1D memory, and the famous programs. Do not claim Darwin's arena wrapped around; the paper does not say so.
- **Required art and audio:** `docs/assets-required.md`.
- **Specs:** `.kiro/specs/<name>/{requirements,design,tasks}.md`. The engine is `core-simulation-engine`, the playable board is `game-board-playback`, the belt UI is `sticker-belt-ui`, reorder/sandbox/confetti is `reorder-sandbox-confetti`, and the directions rewrite is `core-v2-directions`.
