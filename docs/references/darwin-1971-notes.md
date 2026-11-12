# Darwin (1961): notes from the original rules

**Source file:** [`darwin_1971.pdf`](./darwin_1971.pdf) (6 pages, in this folder). It is a transcript, made by OCR with manual editing, of a letter dated **June 29, 1971** from M. D. McIlroy, R. Morris and V. A. Vyssotsky (Bell Laboratories, Murray Hill) to the editor of *Software—Practice and Experience*. The letter was the basis of the first public description of Darwin, in the "Computer Recreations" column by "Aleph-Null" (Vol. 2, 1972, pp. 91-96). It attaches the original 1961 flyer, "Darwin: A Game of Survival and (Hopefully) Evolution", with the rules. The transcript carries a note that A. K. Dewdney's May 1984 Scientific American column described an updated version called Core Wars.

**Why "1971" for a 1961 game:** the game was devised by Vyssotsky in **August 1961** (McIlroy wrote the umpire that night; Morris's winning program appeared a couple of weeks later). The PDF is dated 1971 because that is when the rules were written up for publication.

> AI agents cannot read PDFs directly. This file is the readable summary, written in our own words. Check the PDF for exact wording.

## The game in the original

- Two or more players each write programs (a *species*) in IBM 7090 machine code. All programs sit together in a section of memory called the **arena**, usually about **10,000 locations**.
- The program in control tries to **replicate itself** into unoccupied arena space and, to do so, to **destroy other species** by attacking their vulnerable locations.
- A separate **umpire** program tracks who occupies what, and which cells are protected.
- The game ends when time runs out or only one species remains.
- After each round all programs are shown to all players ("honesty rule"), so players learn from each other.

## Species and organisms

- A species has a number N, a size S(N) (under 2000), an origin (entry point) O(N), and up to **twenty protected locations** P1..P20.
- An organism **occupies S(N) contiguous locations**. It has one entry point. It may not look outside the arena, may not change storage outside its own block without telling the umpire, must identify itself by species number on every umpire call, and may not use input-output.
- It may read any cell in the arena, including enemy cells. Members of a species may cooperate, ignore each other, or differ (subspecies).
- Start-up: each player gets as many organisms as fit into the smaller of 2000 or A/(2M) locations (A = arena size, M = players); the umpire places them pseudo-randomly.

## The three umpire calls

```
hisno,bot,top = probe(loc, myno)
kill(loc, myno)
claim(loc, myno)
```

- `loc` is **any address in the arena**, so a program could look at, attack or claim in either direction.
- `probe` returns the species number at `loc` (0 if empty) and the limits `bot`..`top` (first and last+1) of the largest contiguous **free space** around `loc`, including the space taken by whoever occupies `loc`.
- A `probe` of a location must come before a `kill` or `claim` on it.
- `kill` removes whichever individual is at `loc`, **regardless of species**.
- `claim` takes an **origin chosen by the caller** (it must lie between `bot` and `top`) for a newly reproduced individual.
- Any unreasonable request makes the umpire exterminate the offending species.
- **Protection:** if a probe lands on a protected cell of another program, control **passes to the probed program** immediately (the prober's control "vanished without a trace"); that program keeps control until it in turn probes a protected cell of someone else.

## Programs people wrote

- Smallest creature that loops through memory and does all three jobs: about **30 instructions**. Most of the code is searching and reproduction. Copies had to be **relocated**, not just copied; Vyssotsky's five-instruction "move-and-relocate loop" became standard.
- McIlroy's **15-cell killer**: could probe and kill but not reproduce. Shorter than the 20 protected cells, so it was immortal until the limit was reduced; it won a few early rounds.
- Morris's **44-cell adaptive hunter**: after finding the start of an enemy it probes a small distance into it. A successful kill remembers that distance; losing control changes it. New copies inherit a successful distance, giving subspecies adapted to each enemy's protection pattern. It ended the game.
- A two-sex species (searchers and reproducers) flopped: finding each other cost too much space, and killing one sex wiped out the species.
- With three or more species, populations oscillated (A beats B, B beats C, C beats A).

## What this means for Chomp & Clone

Facts that matter when comparing with our rules:

| Original Darwin | Our game (v1) | Our game (v2 plan) |
|---|---|---|
| 1D contiguous memory; the paper does **not** say it wraps | 64 cells on a ring, drawn as 8×8 | 8×8 torus |
| Programs probe/kill/claim at **any** address | Peeks scan forward only | Direction chosen per sticker |
| `claim` chooses where the copy goes | Baby goes in the first free window after the tail | Same, but in the chosen direction |
| Protected cells hand control to the enemy | No protected cells; hits keep your turn, locks can be stolen | Unchanged |
| `kill` hits whoever is at `loc` | Bonk kills the locked critter | Unchanged |
| Organisms are arbitrary code | Fixed belts of 2-6 stickers | Belt slots carry a direction |

Also note the paper never calls the arena "circular". Earlier notes in `.kiro/specs/core-simulation-engine/design.md` §11 said so; treat that as unsupported.
