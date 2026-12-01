---
inclusion: always
---
# Product Overview
- **Name:** the game is called **Bumbergeist** (decision D157 in `theme-foundation/requirements.md`). Older specs and notes say "chompchomp"; that is the same game under its working title. Use Bumbergeist in anything new.
- 3D web puzzle game built with React Three Fiber, based on the 1961 game Darwin (see `references.md`). The player programs their Critters with a belt of stickers (peek, bonk, clone, shell, move) and watches them play a match on an 8x8 board against an opponent (four preset levels and a sandbox).
- Audience: mainly young children (a 5-year-old is the design target), friendly but not babyish, readable in both themes (WCAG AA).
- Two themes with a toggle: **Spooky Toybox** (dark, the default; ghosts vs jack-o'-lanterns) and **Bath Time** (light; rubber ducks vs crabs). Cute and cozy, never scary.
- Synthesized sound effects and a quiet music loop per theme, with a sound menu (on/off, three volume steps, music).
- **One exception to the kids' audience:** the **Darwin 1961** mode (spec `darwin-1961`, on the home screen; map in `docs/darwin-1961.md`) is aimed at adults and curious older kids. It is a programming game close to the 1961 original rules, drawn in 2D with the same two themes and the same friendly look, but without the zero-text and 5-year-old constraints. Everything else stays kid-first.
