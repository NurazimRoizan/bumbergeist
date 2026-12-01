# Required Art & Audio Assets (Chomp & Clone)

Everything below is currently a placeholder (an emoji, a plain colored box, or nothing). Replace each with your own asset. Items marked **P1** are needed for the first playable look (board + controls), **P2** for the full toybox feel, **P3** for polish.

## 0. Global specs

- **Format:** SVG preferred (crisp on iPad at any size). If raster, PNG with transparency at **@2x minimum (128×128 for a 64×64 slot)**; @3x is better for large pieces.
- **Style:** playful tactile neobrutalism: `3px` near-black outlines (`#111111`), flat fills, hard offset shadows. Chunky, rounded, readable at 64 px.
- **Palette:** Warm Cream `#FFFDF7` (or dark slate `#121316`), empty tile `#E8ECEF`, Blue Blobs `#00E5FF` head / `#00B8D4` body, Orange Spikes `#FF5252` head / `#FF1744` body, radar yellow `#FFEA00`, target-lock magenta `#FF0055`, Play green `#3DDC84`.
- **Touch targets:** any tappable icon sits in a slot of at least `64×64 px`.
- **No text baked into art** (zero-text for a 5-year-old); the only exceptions are the cartoon words `BONK!`, `BOO!` (the dark-mode Bonk label, decision D15), `Zzz`, `?`, `!`, which may be drawn.
- **Suggested folder:** `public/assets/` with the sub-folders and file names below. File names match the code IDs so wiring is mechanical.

## 1. Stickers (8) - P1

Used in the Sticker Toybox palette and on the Sticker Belt slots (next spec). Currently each is an emoji stored in `src/core/stickers.ts`. Deliver one icon per sticker, optionally with a pressed state. Square, 64×64 design grid.

> **Theming note.** The game now has two themes, Spooky Toybox (dark) and Bath Time (light). Final sticker art is supplied by the owner and MAY come as two variants, one for the dark theme and one for the light theme (same file names with a -dark / -light suffix, for example stickers/peek_hop-dark.svg). The emoji in src/core/stickers.ts are still the placeholders; the UI draws them directly on the slot or card with no backing plate. The two Peeks are shown as "Peek" and "Far Peek" (D72, `src/ui/stickerCopy.ts`); the other names and all tooltips are unchanged in both themes.

| File name | Sticker | Placeholder | What it should communicate |
|---|---|---|---|
| `stickers/peek_hop.svg` | Frog Peek | 👀 | Short peek, 2 tiles ahead |
| `stickers/peek_far.svg` | Far Scope | 🔭 | Long-range peek, 5 tiles ahead |
| `stickers/peek_spin.svg` | Dizzy Peek | 🌀 | Checks the 4 touching tiles |
| `stickers/bonk_hammer.svg` | Mega Bonk | 🔨 | Smashes a spotted bad guy, if it is within 3 tiles |
| `stickers/clone_egg.svg` | Clone Egg | 🥚 | Hatches a baby copy |
| `stickers/shell_hide.svg` | Hidey Shell | 🛡️ | Hides and wipes the `!` mark |
| `stickers/boot_slide.svg` | Rocket Hop | 🚀 | Walks 1 tile in the direction picked on the belt |
| `stickers/boot_chase.svg` | Chase Hop | 🦘 | Hops 1 tile closer to the spotted bad guy (no direction to pick) |

Optional extras: an "empty belt slot" outline, a "belt slot active" glow frame, and a "searching" state for a Peek slot that keeps missing (today a pulsing outline plus a small yellow pill with the miss count, for example `2/8`). The direction arrow in the slot's bottom-left corner must stay visible next to it.

## 2. Critters - built in code (no files needed)

The creatures are now **procedural Three.js models built in code** (themed-critters spec, decision D5); no model or texture files are required. Each Critter is a big **mother** (the head) leading **little ones** (the body segments), in two themes:

| | PLAYER | ENEMY |
|---|---|---|
| Spooky Toybox (dark) | Mother ghost (bow, lashes) + little ghosts; wisp joints | Mother jack-o'-lantern (leaf crown, curled vine) + little pumpkins; vine joints |
| Bath Time (light) | Mama rubber duck (flower bonnet) + ducklings; ripple joints | Mama crab (big claws, shell flower) + baby crabs; sea-stone joints (D21) |

Faces show awake, sleeping (closed eyes, the little ones sleep with their mother) and spotted (wide eyes). The shielded mother wears a themed shield (bedsheet cap, leaf, seashell). Each creature has an idle loop and shrinks/grows when the theme changes.

**Where the code lives:** `src/scene/critters/geometry/` holds one factory per character (`ghost.ts`, `pumpkin.ts`, `duck.ts`, `crab.ts`, plus `joints.ts` and `shields.ts`). Sizes come from `critterSpec.ts`; colors from the theme palette via `critterLook.ts`.

**Replacing a model later (optional):** the factories are the seam. `critterAssets.ts` turns a factory's parts into cached geometry and materials, keyed by theme, species and role in `assetCache.ts`. A hand-made model (for example a GLB) can replace one character by returning the same `ModelAssets` shape for that key; nothing else in the scene changes. Keep the footprint (mother 0.92, little one 0.60 of a cell), the height limits in `critterSpec.ts`, and the triangle budgets (mother 4,000, little one 1,500) that `geometryBudget.test.ts` checks.

The old placeholder (rounded boxes, box joints, sphere eyes) and the `critters/*.svg` file list that went with it are retired.

## 3. Status badges and callouts - P1

**Placeholder today:** three pills drawn with the 2D canvas API in `src/scene/badgeTextures.ts` (`!` on magenta, a shield on yellow, `Zzz` on white). They float above the head as camera-facing sprites; the `!` pulse is done in code. The other callouts below do not exist yet and arrive with the effect animations (group 5).

| File name | Where | Notes |
|---|---|---|
| `badges/target_lock.svg` | Spotted Critter's head, header lock chip | Magenta `!`, pulsing scale is done in code |
| `badges/sleeping_zzz.svg` | Head of sleeping Critter, end of every turn | `Zzz` bubble |
| `badges/shielded.svg` | Head of shielded Critter | Shell/shield |
| `badges/miss_question.svg` | Peek miss | `?` |
| `badges/bonk_text.svg` | Hammer hit | Cartoon `BONK!` burst |
| `badges/fizzle.svg` | Bonk with no target | Squeaky-toy puff (optional) |
| `badges/too_far.svg` | Bonk whiffs because the target is more than 3 tiles away | Short "TOO FAR" tag over the attacker; today a white pill with the words (the words may be drawn) |
| `badges/search_count.svg` | Peek slot on the belt while it keeps missing | Small pill with a magnifier and the miss count |
| `badges/cramped.svg` | Clone with no room | Sweat drop/"squeeze" (optional) |

## 4. Board and arena - P1

**Built in code today (themed-scene-fx spec, no files needed).** The 3D scene is procedural and follows the lagging `sceneThemeId`, so everything below changes together with the creatures. Each part can be replaced by art later without moving anything; the notes say where.

| Part | What it is today | Where it lives | Replace it with |
|---|---|---|---|
| Tiles | 64 rounded boxes in two alternating deep-blue colors (dark: indigo planks, light: pool blue, bath-tile bevel) over a grout slab, with a small procedural texture per theme | `TileGrid.tsx`, `stage/tileTextures.ts`, `stage/tileColors.ts` | `board/tile_*.png` (a tile texture per theme), or `.glb` tiles |
| Frame | Dark: a low old toy fence (rail, 112 pointed pickets, corner posts). Light: a white tub rim with four corner knobs | `stage/BoardFrame.tsx`, `stage/frameGeometry.ts` | `board/arena_frame_dark` and `board/arena_frame_light` models; keep the outer edge inside 4.2 (the camera margin) |
| Props | Dark: three candle jack-o'-lanterns, a gravestone, a bat bunting, a trick-or-treat candy pail. Light: shampoo bottle, sponge, bubble cluster, soap bar, two towels on a rail, swim ring. Both themes share six slots, so a light prop stands where its dark partner stands | `stage/propBuilders.ts` (one builder per prop), `stage/propsLayout.ts` (slots and footprints) | One model per prop, kept inside its footprint; only the builder changes |
| Particles | Dark: soft fireflies and wisps. Light: shimmering soap bubbles and twinkling sparkles. Soft sprites drawn on a canvas, at most 40 | `stage/AmbientParticles.tsx`, `stage/particleTextures.ts` | `fx/particle_glow`, `fx/particle_bubble`, `fx/particle_sparkle` (white on transparent, tinted in code) |
| Lights, fog | Per-theme ambient, hemisphere, key and rim lights and fog; the canvas is transparent and the CSS backdrop is the sky | `stage/sceneConfig.ts`, `stage/ThemedStage.tsx` | No art needed |
| Backdrop | CSS gradient sky with a moon and stars (dark) or sun (light), and floating wisps or bubbles in front of the canvas | `src/ui/backdrop/` | `board/background_*.svg` |

Old placeholder files this replaces: `board/tile_empty.svg`, `board/arena_frame.svg`, `board/background.svg`. The yellow radar ring for a Peeked tile is now the themed effect ring (section 5).
## 5. Effect sprites - P2

Short, cartoony; the code animates scale/position, so these can be static. **Today these are drawn in code per theme** (`labelTextures.ts`, `stage/cueStyle.ts`): a lantern ring (dark) or sonar bubble ring (light) for the Peek ping, a candy mallet (dark) or squeaky toy hammer (light) for the flying hammer, themed label pills (`BOO!` / `BONK!`, `?`, `Zzz`, `!`, `TOO FAR`), and grey-violet smoke puffs (dark) or glossy bubbles (light) where a defeated Critter pops away. Art may replace any of them one by one.

| File name | Effect |
|---|---|
| `fx/peek_ping.svg` | Radar pulse (the yellow ring may be reused) |
| `fx/hammer_smash.svg` | Impact star + debris for popped tiles |
| `fx/hammer_fly.svg` | The hammer thrown from the attacker's head to the target (spins as it flies; falls short when the target is too far). Today the hammer emoji drawn on a canvas |
| `fx/egg_hatch.svg` | Egg cracking / sparkle |
| `fx/shell_pop.svg` | Shell appearing over the head |
| `fx/slide_dust.svg` | Dust puff for Rocket Hop and Chase Hop |
| `fx/stolen_lock.svg` | `!` getting crossed out (enemy lock revoked) |
| `fx/confetti_*.svg` | Victory burst pieces (P3). Today drawn in CSS and inline SVG per theme (`ui/confettiKinds.ts`): stars, candy corn, bats and dots (dark); soap bubbles, rubber ducks, flowers and dots (light) |

## 6. UI icons - P1

Replace the Phosphor placeholder icons currently used on buttons and the end-of-match banner. Phosphor (`@phosphor-icons/react` 2.1.10, MIT) is the library in use for now; custom drawings should follow section 0.

| File name | Used for | Placeholder (Phosphor Icons, bold weight, MIT) |
|---|---|---|
| `ui/play.svg` | Play (button is large and green) | `Play` |
| `ui/pause.svg` | Pause | `Pause` |
| `ui/step.svg` | Step 1 action | `SkipForward` |
| `ui/speed.svg` | Speed (plus 1x / 2x / 4x indicators) | `Lightning` |
| `ui/reset.svg` | Reset | `ArrowCounterClockwise` |
| `ui/trophy.svg` | Winner banner | `Trophy` |
| `ui/handshake.svg` | Draw banner | `Handshake` |
| `ui/knockout.svg` | "Knockout" reason | `BoxingGlove` |
| `ui/time_up.svg` | "Time's up" reason | `Alarm` |

## 7. Opponent portraits - P2

Currently the dropdown shows text only. For the future visual opponent picker:

| File name | Opponent |
|---|---|
| `opponents/sleepy_blob.svg` | Level 1 - Sleepy Blob (tutorial dummy) |
| `opponents/bunny_swarm.svg` | Level 2 - Bunny Swarm |
| `opponents/lil_bonker.svg` | Level 3 - Lil' Bonker ("tiny and tricky") |
| `opponents/sneaky_fox.svg` | Level 4 - Sneaky Fox |
| `opponents/custom_sandbox.svg` | Custom Sandbox |

## 8. Audio - not needed (the sounds are synthesized)

No audio files are required. Every sound and both music loops are synthesized in code with the Web Audio API (themed-audio spec, `src/audio/`), in a Spooky and a Bath Time version, so there is nothing to record, license or download.

- **Sound effects:** 21 named cues (`uiTap`, `stickerAdd`, `bonkHit`, `peekMiss`, `win`, `lose`, `themeSwitch`, ...). Each one is a small data recipe per theme in `src/audio/catalog.ts` (`CUE_NAMES` lists them all).
- **Music:** one quiet loop per theme in `src/audio/melody.ts`. It is on by default (it starts with the first tap); the player can turn it off with the Music switch in the sound menu.
- **Tuning:** the owner tunes by ear. Change the numbers in `catalog.ts` / `melody.ts`. The tests (`catalog.test.ts`, `melody.test.ts`) keep the rules: pitch 80 Hz to 6 kHz, the loudest cue at most 6 dB above the quietest, durations under 1.5 s (2 s for `win`, `lose`, `themeSwitch`), and music at least 12 dB under the cues.

### If a recorded sound is wanted later (optional)

Recorded files are only added when the owner asks (themed-audio open question 4). A recorded file replaces one cue by name, and every call site stays the same:

1. Supply the file as `.ogg` (with an `.mp3` copy for older Safari): mono, 44.1 or 48 kHz, peak-normalized to about -6 dBFS with a soft start (no click). Keep it under 1.5 s, or 2 s for `win`, `lose` and `themeSwitch`. Supply one per theme if it should differ, for example `audio/bonkHit.spooky.ogg` and `audio/bonkHit.bath.ogg`.
2. Add a `sample` kind of catalog entry (a URL plus a level) next to the synthesized recipe, and make the engine decode it once (`decodeAudioData`) and play it through the same sfx bus, limiter and rate limit. This is a new task in the themed-audio spec; it is not built yet.
3. Set its level so the 6 dB loudness rule still passes, then listen in both themes.

## 9. Typography - P3

One chunky, rounded, kid-friendly display font (for the cartoon words, the round counter and numbers), plus a readable fallback. Provide `.woff2`; the code currently uses the system font.

## 10. Hand-off checklist

- [ ] Section 0 specs followed (size, outline, palette)
- [ ] File names match this document
- [ ] Each asset has a transparent background
- [ ] Source files (Figma/AI/PSD) kept separately for later edits
- [ ] Credit/licence noted for anything not drawn by you (required for Game-icons.net CC BY 3.0)

## 11. Code that will change when assets arrive

- `src/core/stickers.ts`: the `emoji` field on each sticker becomes an icon reference.
- `src/ui/Controls.tsx`, `WinnerBanner.tsx`: Phosphor icon components become your images/SVG components.
- `src/scene/` (next tasks): Critter segments, eyes, badges and effects will load the files above instead of drawing emoji.

## 12. Home screen, loading and credits (home-and-settings)

All of these are drawn in code today; replace any of them when you have art. The home screen and the loading screen draw the same mascot, the player's mother (decision D54).

| File name | Where | Placeholder today | Notes |
|---|---|---|---|
| `brand/logo.svg` | Top of the home screen, over the mascot | The word "Bumbergeist" in the display font (decision D51) | Wide, about 3:1; needs a light-theme and a dark-theme variant (or one that reads on both skies). The page title stays text. |
| `home/mascot-ghost.svg` | Home screen, dark theme | The cheering mother ghost with two little ones, drawn by `src/ui/banner/winnerFigures.tsx` | One SVG, about 290 x 160, or three separate figures |
| `home/mascot-duck.svg` | Home screen, light theme | The mama duck with two ducklings, same file | Same size as the ghost |
| `home/backdrop-dark.svg`, `home/backdrop-light.svg` | Behind the home screen | The game's CSS sky (`ArenaBackdrop`) with its stars, moon, sun, wisps and bubbles | Optional; a painted sky would replace the CSS one on the home screen only |
| `loading/mascot-ghost.svg`, `loading/mascot-duck.svg` | The splash (`index.html`) and the loading screen | The single mother figure, drawn twice: inline in `index.html` and by `FigureSolo` in `src/ui/banner/WinnerArt.tsx` | If replaced, change both so the splash and the loading screen stay identical; the colors in `index.html` are checked against the palettes by `src/ui/loading/Splash.test.ts` |
| `home/icons/*.svg` | Play, Levels, Sandbox, Settings, Home | Phosphor icons | Optional |

**Credits.** The settings sheet lists the bundled fonts and libraries from `src/ui/settings/credits.ts`; a test (`credits.test.ts`) fails when a runtime dependency is missing there. When you supply art or music with its own licence, add a line to that file.

## 13. Tutorial (the tutorial spec)

The five lessons work with the placeholders below; nothing here blocks them. The guide has no name (D75).

| File | Used by | Placeholder now | Notes |
| --- | --- | --- | --- |
| `tutorial/guide-ghost.svg`, `tutorial/guide-duck.svg` | The guide in every coach bubble (`src/tutorial/Guide.tsx`) | The single mother figure from the winner banner (`FigureSolo` in `src/ui/banner/WinnerArt.tsx`), 52 x 66 px | A friendlier "talking" pose (a waving hand, an open mouth) would help; about 3:4, readable at 52 px wide, both themes |
| `tutorial/hand.svg` | The pointing hand on the spotlighted control (`CoachOverlay.tsx`) | Phosphor `HandPointing` (fill), 56 px, palette surface color with a dark outline | The fingertip should be near 40% of the width and the top (the code aims that point at the control); it bobs 5 px, nothing else |
| `tutorial/pictures/*.svg` | The round picture in each bubble (`StepPicture.tsx`) | The sticker emoji for sticker steps (the sticker art in section 1 replaces those at once); Phosphor icons for Play, spotted (crosshair), win (trophy), plus, down arrow and "runs in order" (arrows); a tiny two-color bar for the tiles | 44 px circles; optional |

**Words.** Sticker names in the tutorial are the player names (D72): Peek, Far Peek, Dizzy Peek, Mega Bonk, Clone Egg, Hidey Shell, Rocket Hop, Chase Hop. New sticker art for the Peek should show eyes, not a frog.

## Adventure map (campaign spec) - P3

All of these are drawn in code today (CSS and inline SVG in `src/ui/adventure/`, decision D93) and work as they are; art would replace them one by one. Both themes.

| File name | What | Placeholder today |
|---|---|---|
| `map/node.svg`, `map/node-current.svg`, `map/node-locked.svg` | A level stop on the path: open, next up (larger, 84 px), locked | Round button (64 px) in the surface color with the level number; the next one yellow with a ring; locked ones dashed with a lock icon |
| `map/learn.svg` | The Learn stop at the start of the path (the lessons) | Round button with a book icon and "Learn" |
| `map/path-dot.svg` | One step of the dotted path between stops | A dashed SVG stroke in the border color |
| `map/chapter-1.svg` to `map/chapter-5.svg` | A banner for each chapter (First steps, Hide and hop, Look far, All together, Tricky toolbox; names are placeholders, D83) | A rounded pill with the chapter number and name in text |
| `map/star-on.svg`, `map/star-off.svg` | The 0 to 3 stars under a stop and on the winner banner | Phosphor star icons (filled in the lock color, outlined) |
| `enemies/<level-id>.svg` (optional, 27) | An enemy figure per level on the level card | The theme's enemy family (pumpkins in dark, crabs in light) from `src/ui/banner/winnerFigures.tsx`, the same for every level |
| `stickers/locked.svg` (optional) | The lock badge on a sticker that cannot be used in a level | A Phosphor lock icon in a small circle; not-yet-found stickers show their emoji as a silhouette with "???" (D91) |

## Daily puzzle (daily-puzzle spec) - P3

Everything is drawn in code today (`src/ui/daily/`, the CSS block "Daily screen" in `src/index.css`) and works as it is. There is no reward art: no badges (D108). Both themes.

| File name | What | Placeholder today |
|---|---|---|
| `daily/card-enemy.svg` (optional) | The figure on the Daily card | The theme's enemy family (pumpkins in dark, crabs in light) from `src/ui/banner/winnerFigures.tsx`, 96 px wide |
| `daily/streak.svg` | The streak symbol next to the number | Phosphor `Fire` (fill), 28 px, ink color |
| `daily/mark-won.svg`, `daily/mark-missed.svg`, `daily/mark-today.svg` | The seven week marks (28 px circles) | Won: green circle with a Phosphor check; missed: a cross; before the first win: a dashed circle; today: a thicker ring. Each mark also has a text label for screen readers |
| `daily/slot-locked.svg` | A belt slot past the puzzle's belt limit, on the card (28 x 36 px) and on the game belt | A dashed, dimmed slot with a Phosphor lock |
| `daily/home-button.svg` (optional) | A picture for the home button "Today's puzzle" | Text only, with a status line under it ("Not played yet", "Won today! ★★★", "3 day streak") |

## Darwin 1961 (darwin-1961 spec): the four species heads, optional - P3

The Darwin 1961 mode (`.kiro/specs/darwin-1961`) draws the arena in 2D on a canvas. Each individual's first cell carries a small flat head of its species, drawn from simple shapes in code: `src/ui/darwin/arena/glyphs.ts` (approved by the owner). No file is needed. If you want your own art instead, deliver one icon per head, square, readable at 14 px (below that the game draws a plain dot):

| File name | Head | Theme | Drawn on |
|---|---|---|---|
| `darwin/ghost.svg` | Ghost, species 1 | Spooky Toybox | the light blue strip `#9ED8F5` |
| `darwin/pumpkin.svg` | Jack-o'-lantern, species 2 | Spooky Toybox | the orange strip `#FF8A1F` |
| `darwin/duck.svg` | Rubber duck, species 1 | Bath Time | the yellow strip `#FFC107` |
| `darwin/crab.svg` | Crab, species 2 | Bath Time | the coral strip `#FF6B57` |

Outlines in the theme's darkest color (`#120E28` dark, `#1F2A44` light) keep a 3:1 contrast with the strip. Species 3 and 4 (not shown yet) use a dot. The preview with the current heads: `docs/darwin-arena-preview.png` (`node scripts/darwin-preview.mjs`).
