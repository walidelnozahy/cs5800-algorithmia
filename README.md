# Algorithmia

A browser game where algorithms come alive. Each land of Algorithmia teaches one algorithm through a game mechanic.

**Now playable: Sushi Coast (merge sort) and Zombie Outbreak Lab (BFS & DFS).**

### Sushi Coast (merge sort)

- **Levels 1–3, Merge Rush:** two sorted conveyor belts, one customer. Always take the cheaper front plate. Teaches the merge step, leftovers, and stability (ties go left).
- **Levels 4–6, Full Merge Sort:** you run the whole algorithm on a recursion tree. **Split:** choose where the knife cuts each group (mid = len / 2, rounded down) until every plate is alone, which counts as already sorted. **Merge:** join the pieces back up by taking the cheaper front plate. A live code panel highlights the line of merge sort you are executing.

### Zombie Outbreak Lab (BFS & DFS)

A night-time city is a graph: buildings are nodes, streets are edges. A cartoon zombie outbreak spreads from patient zero exactly like BFS or DFS, and you **predict the spread**: click (or type the letter of) the building that gets infected next. Streets are always checked A → Z, so the answer is never ambiguous. A wrong pick costs a heart and explains why ("BFS takes the oldest building in the queue: Bakery was added before Hospital."). The lab HUD shows the queue (a tube: in at the back, out at the front) or the stack (a bin: in and out at the top), plus a live BFS/DFS pseudocode panel.

- **1. Ring Around the Town:** BFS on a small tree. The queue makes the outbreak spread in rings.
- **2. Tunnel Vision:** the same town with DFS: push, dead end, pop, backtrack. Ends with a side-by-side BFS vs DFS replay.
- **3. Round and Round:** a grid with loops, BFS then DFS. The visited check (red ✕ skips) is what stops infinite loops.
- **4. City Lockdown:** a 12-building city, BFS and DFS in random order from random patient zeros.
- **5. Hold the Hospital:** place 2 barricades so the hospital is at least 4 streets away before the cure arrives after ring 3. BFS reaches nodes in order of distance.
- **6. Race to the Lab:** BFS until it reaches the Lab, then trace who-infected-whom back to patient zero: BFS gives shortest paths in unweighted graphs (and the DFS route is shown for comparison).

Each level has a briefing and lab notes (queue vs stack, visited set, shortest paths, O(V + E)). "Watch lab" auto-plays a level for 1 star.

| | |
|---|---|
| ![Zombie Outbreak Lab level select](docs/screenshots/zombie-lab.png) | ![DFS with the stack](docs/screenshots/zombie-dfs.png) |
| ![Barricade puzzle](docs/screenshots/zombie-barricades.png) | ![BFS vs DFS replay](docs/screenshots/zombie-compare.png) |

Coming later on the world map: Heap Volcano (heaps), Pivot City (quicksort), Bubble Beats Bay (bubble sort), Lantern Dungeon (graphs).

## Run it

```bash
npm install
npm run dev
```

Then open the URL Vite prints (usually http://localhost:5173).

Other scripts: `npm test` (algorithm unit tests), `npm run build` (type-check + production build into `dist/`).

## How it works

Every algorithm is written once as a **step generator** (`src/algorithms/mergeSort.ts`, `src/algorithms/graphSearch.ts`). It yields events such as `split`, `compare`, `take` and `mergeEnd`. The game replays those events: it animates them, and at each `compare` it waits for the player and checks their pick against the algorithm's `expected` answer. BFS and DFS work the same way: they yield `enqueue`/`dequeue`, `push`/`pop`, `visit`, `skip` and `done`, and each `dequeue` (BFS) or `push` (DFS) carries the `expected` building the player must predict. That guarantees players follow the real algorithm, not just "any way to sort". The same stream drives the "Watch chef" demo, and can drive future modes (ghost race, rhythm mode, other algorithms).

```
src/
  algorithms/   step generators + tests (pure TypeScript, no Phaser)
  levels/       level data and random level generation
  game/         art (drawn in code, no image files), synth sound, UI helpers, save progress
  scenes/       world map, level selects, Merge Rush, Merge Sort, Outbreak (BFS/DFS)
```

Tech: TypeScript, Phaser 3, Vite, Vitest. All art and sound are generated in code, so there are no asset files.

## Adding a new algorithm

1. Write a step generator in `src/algorithms/` and test it.
2. Add a scene that consumes its events (see `SushiBase` for the compare → pick → check loop).
3. Open its island in `src/scenes/WorldMapScene.ts`.
