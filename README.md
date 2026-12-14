# Algorithmia

A browser game where algorithms come alive. Each land of Algorithmia teaches one algorithm through a game mechanic.

**Now playable: Sushi Coast (merge sort).**

- **Levels 1–3, Merge Rush:** two sorted conveyor belts, one customer. Always take the cheaper front plate. Teaches the merge step, leftovers, and stability (ties go left).
- **Levels 4–6, Full Merge Sort:** you run the whole algorithm on a recursion tree. **Split:** choose where the knife cuts each group (mid = len / 2, rounded down) until every plate is alone, which counts as already sorted. **Merge:** join the pieces back up by taking the cheaper front plate. A live code panel highlights the line of merge sort you are executing.

Coming later on the world map: Heap Volcano (heaps), Pivot City (quicksort), Bubble Beats Bay (bubble sort), Lantern Dungeon (graphs).

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

Other scripts: `npm test` (algorithm unit tests), `npm run build` (type-check + production build into `dist/`).

## How it works

Every algorithm is written once as a **step generator** (`src/algorithms/mergeSort.ts`). It yields events such as `split`, `compare`, `take` and `mergeEnd`. The game replays those events: it animates them, and at each `compare` it waits for the player and checks their pick against the algorithm's `expected` answer. That guarantees players follow the real algorithm, not just "any way to sort". The same stream drives the "Watch chef" demo, and can drive future modes (ghost race, rhythm mode, other algorithms).

```
src/
  algorithms/   step generators + tests (pure TypeScript, no Phaser)
  levels/       level data and random level generation
  game/         art (drawn in code, no image files), synth sound, UI helpers, save progress
  scenes/       world map, level select, Merge Rush, Merge Sort
```

Tech: TypeScript, Phaser 3, Vite, Vitest. All art and sound are generated in code, so there are no asset files.

## Adding a new algorithm

1. Write a step generator in `src/algorithms/` and test it.
2. Add a scene that consumes its events (see `SushiBase` for the compare → pick → check loop).
3. Open its island in `src/scenes/WorldMapScene.ts`.
