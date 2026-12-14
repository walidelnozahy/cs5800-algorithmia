import type { Graph, NodeId, SearchMode } from '../algorithms/graphSearch';

/** Every building is named after its letter, so the A→Z rule reads naturally. H and L are special. */
export const BUILDING_NAMES: Record<string, string> = {
  A: 'Arcade',
  B: 'Bakery',
  C: 'Cafe',
  D: 'Diner',
  E: 'Embassy',
  F: 'Firehouse',
  G: 'Gym',
  H: 'Hospital',
  I: 'Ice Rink',
  J: 'Juice Bar',
  K: 'Karaoke',
  L: 'Lab',
  M: 'Museum',
  N: 'Newsstand',
  O: 'Observatory',
  P: 'Pizzeria',
  Q: 'Quilt Shop',
  R: 'Radio Tower',
  S: 'School',
  T: 'Theater',
  U: 'University',
  V: 'Vet',
  W: 'Warehouse',
  X: 'Xylophone Hall',
  Y: 'Yoga Studio',
  Z: 'Zoo',
};

export const nameOf = (id: NodeId) => BUILDING_NAMES[id] ?? id;

export interface Building {
  id: NodeId;
  /** Screen position of the building's centre. The city area is roughly x 40..850, y 150..600. */
  x: number;
  y: number;
}

export interface City {
  buildings: Building[];
  /** Two-letter strings, e.g. 'AB' is the street between Arcade and Bakery. */
  streets: string[];
}

export interface Round {
  mode: SearchMode;
  start: NodeId;
}

interface LevelBase {
  id: string;
  title: string;
  city: City;
  briefing: string;
  notes: string;
}

export type ZombieLevel =
  | (LevelBase & {
      kind: 'predict';
      rounds: Round[];
      /** Shuffle the rounds and pick a random patient zero for each one. */
      random?: boolean;
      /** After the last round, replay BFS and DFS side by side. */
      compare?: boolean;
    })
  | (LevelBase & {
      kind: 'barricade';
      start: NodeId;
      hospital: NodeId;
      barricades: number;
      /** The cure arrives once this many rings are infected. */
      cureRing: number;
    })
  | (LevelBase & {
      kind: 'path';
      start: NodeId;
      target: NodeId;
    });

export function cityGraph(city: City): Graph {
  return {
    nodes: city.buildings.map((b) => b.id),
    edges: city.streets.map((s) => [s[0], s[1]] as [NodeId, NodeId]),
  };
}

const b = (id: NodeId, x: number, y: number): Building => ({ id, x, y });

/** A small tree: one way to reach every building. */
const TREE_TOWN: City = {
  buildings: [
    b('D', 445, 180),
    b('H', 185, 340),
    b('B', 445, 340),
    b('F', 705, 340),
    b('G', 185, 520),
    b('A', 355, 520),
    b('E', 535, 520),
    b('C', 745, 520),
  ],
  streets: ['DB', 'DF', 'DH', 'BA', 'BE', 'FC', 'HG'],
};

/** A 3×3 grid of blocks: lots of loops. */
const GRID_TOWN: City = {
  buildings: [
    b('K', 175, 190),
    b('B', 445, 180),
    b('M', 715, 190),
    b('E', 165, 370),
    b('A', 445, 370),
    b('S', 725, 370),
    b('P', 175, 545),
    b('G', 445, 555),
    b('C', 715, 545),
  ],
  streets: ['KB', 'BM', 'KE', 'BA', 'MS', 'EA', 'AS', 'EP', 'AG', 'SC', 'PG', 'GC'],
};

const BIG_CITY: City = {
  buildings: [
    b('T', 110, 185),
    b('D', 340, 175),
    b('W', 570, 190),
    b('O', 790, 180),
    b('N', 120, 375),
    b('R', 345, 365),
    b('F', 575, 380),
    b('I', 785, 370),
    b('U', 110, 555),
    b('V', 340, 550),
    b('K', 570, 560),
    b('Z', 790, 550),
  ],
  streets: ['TD', 'DW', 'WO', 'TN', 'DR', 'WF', 'OI', 'NR', 'RF', 'FI', 'NU', 'RV', 'FK', 'IZ', 'UV', 'VK', 'KZ', 'TR', 'WI'],
};

const HOSPITAL_TOWN: City = {
  buildings: [
    b('Z', 100, 370),
    b('A', 290, 190),
    b('C', 300, 370),
    b('B', 290, 550),
    b('D', 490, 190),
    b('E', 500, 370),
    b('F', 490, 550),
    b('G', 690, 200),
    b('J', 690, 540),
    b('H', 810, 370),
  ],
  streets: ['ZA', 'ZB', 'ZC', 'AD', 'CE', 'BF', 'DE', 'DG', 'FJ', 'EH', 'FH', 'GH', 'JH'],
};

const LAB_TOWN: City = {
  buildings: [
    b('P', 100, 360),
    b('A', 240, 190),
    b('B', 430, 160),
    b('C', 610, 190),
    b('D', 770, 250),
    b('G', 400, 360),
    b('F', 610, 380),
    b('M', 270, 540),
    b('N', 530, 560),
    b('L', 800, 460),
  ],
  streets: ['PA', 'AB', 'BC', 'CD', 'DL', 'PM', 'MN', 'NL', 'AG', 'GM', 'GF', 'FC', 'FN'],
};

export const ZOMBIE_LEVELS: ZombieLevel[] = [
  {
    id: 'zombie-1',
    title: 'Ring Around the Town',
    kind: 'predict',
    city: TREE_TOWN,
    rounds: [{ mode: 'bfs', start: 'D' }],
    briefing:
      'Patient zero is in the Diner. The outbreak spreads by BREADTH-FIRST SEARCH (BFS).\n\n' +
      'When a building is infected, its clean neighbours join the back of a QUEUE (checked A→Z). ' +
      'The next building infected is always the one at the FRONT: first in, first out.\n\n' +
      'Click the building you think gets infected next.',
    notes:
      'BFS spread in RINGS: first everything 1 street away, then everything 2 streets away.\n\n' +
      'The queue did that: buildings leave it in the order they joined, so closer buildings always go first.',
  },
  {
    id: 'zombie-2',
    title: 'Tunnel Vision',
    kind: 'predict',
    city: TREE_TOWN,
    rounds: [{ mode: 'dfs', start: 'D' }],
    compare: true,
    briefing:
      'Same town, different zombie: this one spreads by DEPTH-FIRST SEARCH (DFS).\n\n' +
      'It keeps a STACK: the path it tunnelled down. From the TOP of the stack it takes the first clean street (A→Z) ' +
      'and pushes. At a dead end it POPS and backtracks: last in, first out.',
    notes:
      'DFS dives as deep as it can, then backtracks. The stack is exactly the recursion call stack of the textbook version.\n\n' +
      'Same town, same streets, a completely different order. Only the queue vs stack changed.',
  },
  {
    id: 'zombie-3',
    title: 'Round and Round',
    kind: 'predict',
    city: GRID_TOWN,
    rounds: [
      { mode: 'bfs', start: 'A' },
      { mode: 'dfs', start: 'A' },
    ],
    briefing:
      'This town has LOOPS: some buildings can be reached by more than one street.\n\n' +
      'Both outbreaks keep a VISITED set: a building that is already infected (or already waiting in the queue) is skipped. ' +
      'Watch for the red ✕ on streets. Round 1 is BFS, round 2 is DFS.',
    notes:
      'Without the visited check, the outbreak would walk around the loops forever.\n\n' +
      'Thanks to it, every building is infected exactly once and every street is looked at twice (once from each end): ' +
      'that is why BFS and DFS run in O(V + E) time.',
  },
  {
    id: 'zombie-4',
    title: 'City Lockdown',
    kind: 'predict',
    city: BIG_CITY,
    rounds: [
      { mode: 'bfs', start: 'R' },
      { mode: 'dfs', start: 'R' },
    ],
    random: true,
    briefing:
      'A big city and two outbreaks in a random order, each from a random patient zero. ' +
      'The siren tells you which kind is coming: BFS (queue) or DFS (stack).\n\n' +
      'Your hearts carry over between rounds. Predict every single infection!',
    notes:
      'You can now run both searches by hand.\n\n' +
      'BFS: queue, rings, closest first. DFS: stack, deep tunnels, backtracking. Both: visited set, O(V + E).',
  },
  {
    id: 'zombie-5',
    title: 'Hold the Hospital',
    kind: 'barricade',
    city: HOSPITAL_TOWN,
    start: 'Z',
    hospital: 'H',
    barricades: 2,
    cureRing: 3,
    briefing:
      'An outbreak at the Zoo! It will spread by BFS, one ring at a time. ' +
      'The cure arrives after ring 3 has been infected.\n\n' +
      'Place 2 barricades on streets (click a street) so the Hospital is at least 4 streets from the Zoo. ' +
      'Then release the outbreak and predict the spread as usual.',
    notes:
      'BFS reaches buildings in order of DISTANCE: ring k is everything exactly k streets away.\n\n' +
      'So the only way to buy time was to make every route to the Hospital longer. ' +
      'Blocking one route was not enough while another short one was open.',
  },
  {
    id: 'zombie-6',
    title: 'Race to the Lab',
    kind: 'path',
    city: LAB_TOWN,
    start: 'P',
    target: 'L',
    briefing:
      'The cure team is at the Pizzeria and must reach the Lab using the fewest streets.\n\n' +
      'Trick: run BFS from the Pizzeria. Each building remembers WHO infected it. ' +
      'When BFS reaches the Lab, follow those arrows back: that is a shortest route.',
    notes:
      'In an unweighted graph, BFS finds SHORTEST PATHS: the first time it reaches a building, it got there with the fewest streets possible.\n\n' +
      'DFS also reaches the Lab, but along whatever tunnel it happened to dig. Both are O(V + E); only BFS guarantees the shortest route.',
  },
];
