# Bumbergeist

**A 1961 game where your program plays, not you.**

Write a small program, drop it into shared memory, and watch it fight a rival until one species is left standing. There is also a 3D puzzle campaign for kids ages 5 and up.

**Play it:** https://bumbergeist.jimiroi.com

**Watch the demo:** https://youtu.be/R7XU67d3wPA

Built with [Kiro](https://kiro.dev) for the Kiroween hackathon (Resurrection category).

![A live match between two programs](docs/images/live-match.png)

## What it is

In 1961, three Bell Labs engineers (Vyssotsky, McIlroy and Morris) made *Darwin*. Players wrote tiny programs, loaded them into one shared strip of memory, and let them fight. It is widely cited as the first programming game, and it later inspired Core War. Bumbergeist brings it back in two forms.

### Darwin 1961 mode, for grown-ups and curious older kids

A 2D programming game that stays close to the original rules.

- The arena is plain linear memory.
- Three umpire calls decide every fight: **probe** (look at a cell), **kill** (wipe out a rival) and **claim** (copy yourself into free space).
- Protected cells hand control to whoever probes them.
- Build a program from **blocks**, then read the assembly it produces.
- Learn it in eight missions, each worth up to three stars.
- Try our reconstructions of the famous programs: McIlroy's 15-cell killer, Morris's 44-cell adaptive hunter, and a replicator.

| Spooky Toybox | Bath Time |
| --- | --- |
| ![Darwin mode in the dark theme](docs/darwin-game-1400-spooky-dark.png) | ![Darwin mode in the light theme](docs/darwin-game-1400-bath-light.png) |

### The kids' campaign

A 3D puzzle game designed for a 5-year-old. You program your critters with a belt of stickers (peek, bonk, clone, shell, move) and watch them play a match on an 8x8 board against an opponent. There are levels in chapters, stars, new stickers to unlock, a daily puzzle and a sandbox.

| Build a belt | Press play and win |
| --- | --- |
| ![Choosing which way a Peek looks](docs/images/campaign-build.png) | ![The win screen with three stars](docs/images/campaign-win.png) |

### Two themes and sound

**Spooky Toybox** (dark, ghosts vs jack-o'-lanterns) and **Bath Time** (light, rubber ducks vs crabs). Both are designed for WCAG AA contrast. All sound effects and the music loops are synthesized in code with the Web Audio API, so there are no audio files.

## Built with Kiro

Kiro wrote almost all of the code, working from specs and rules kept in the [`.kiro`](.kiro) directory:

- **Specs** ([`.kiro/specs`](.kiro/specs)): 23 specs, each with requirements, design and tasks, adding up to 692 tasks. They run from the simulation engine through the UI, themes, audio and the Darwin mode.
- **Steering** ([`.kiro/steering`](.kiro/steering)): four files (product, structure, tech, references) that fix the audience, keep the engine free of UI code, set the animation rules and point to the 1961 source notes.
- **Hooks** ([`.kiro/hooks`](.kiro/hooks)): a stop hook runs the typecheck and tests before the agent can finish, and a pre-tool hook blocks dangerous shell commands.

The decision log at the top of [`theme-foundation/requirements.md`](.kiro/specs/theme-foundation/requirements.md) records every design decision, including the name (D157).

## Under the hood

| Folder | What lives there |
| --- | --- |
| `src/core` | The puzzle engine and the Darwin engine. Pure TypeScript with no React or Three.js, covered by more than 2,300 automated tests. |
| `src/store` | Zustand stores that connect the engine to the screen. |
| `src/scene` | The React Three Fiber 3D scene. |
| `src/ui` | The 2D screens, menus and controls. |
| `src/audio` | The synthesized sound layer. |
| `video` | The Remotion project that made the demo video. |

TypeScript (strict), React, Three.js with React Three Fiber, Zustand, anime.js, Vite and Vitest.

## Run it locally

You need [Node.js](https://nodejs.org) (built and tested on version 24).

```bash
git clone https://github.com/NurazimRoizan/bumbergeist.git
cd bumbergeist
npm install
npm run dev
```

Then open the address Vite prints, usually http://localhost:5173. To run the tests, use `npm test`. To make a production build, use `npm run build`.

## About the 1961 rules

Our rules follow the 1971 letter that describes the game. A transcript and notes are in [`docs/references`](docs/references). The famous programs in the game are our reconstructions from that description, not the original code, and the original paper does not say whether the arena wrapped around, so the game does not claim it did.

## License

[MIT](LICENSE)
