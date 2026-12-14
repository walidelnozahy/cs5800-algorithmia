/**
 * Breadth-first and depth-first search written as *step generators*, in the
 * same style as `mergeSort.ts`.
 *
 * Each search yields every step it takes (enqueue, dequeue, push, pop, visit,
 * skip). The game replays these steps: it animates them, and when a step needs
 * a decision (`dequeue` in BFS, `push` in DFS: "which building is infected
 * next?") it waits for the player and checks the pick against `expected`.
 *
 * Neighbour order rule: streets are always checked in A→Z order of the node
 * ids, so the next step is never ambiguous.
 */

export type NodeId = string;

/** An undirected graph. Buildings are nodes, streets are edges. */
export interface Graph {
  nodes: NodeId[];
  edges: [NodeId, NodeId][];
}

export type SearchMode = 'bfs' | 'dfs';

export type SearchEvent =
  /** BFS: `node` was marked and joined the back of the queue. `frontier` is the queue after the step. */
  | { type: 'enqueue'; node: NodeId; from: NodeId | null; depth: number; frontier: NodeId[] }
  /** BFS decision: the front of the queue leaves it. `frontier` is the queue after the step. */
  | { type: 'dequeue'; node: NodeId; expected: NodeId; depth: number; frontier: NodeId[] }
  /** DFS decision: `node` is the first clean neighbour of the stack top and goes on the stack. */
  | { type: 'push'; node: NodeId; expected: NodeId; from: NodeId | null; depth: number; frontier: NodeId[] }
  /** DFS: dead end, the top of the stack is removed (backtracking). */
  | { type: 'pop'; node: NodeId; frontier: NodeId[] }
  /** `node` is infected (visited). `order` counts from 0 (patient zero). */
  | { type: 'visit'; node: NodeId; from: NodeId | null; depth: number; order: number }
  /**
   * The street from → node was checked, but `node` is already infected or already waiting in the queue.
   * (The street back to `from`'s own parent is checked and counted too, but emits no skip.)
   */
  | { type: 'skip'; node: NodeId; from: NodeId; reason: 'infected' | 'queued' }
  | ({ type: 'done' } & SearchResult);

export type DecisionEvent = Extract<SearchEvent, { expected: NodeId }>;

export interface SearchResult {
  /** Nodes in the order they were visited. */
  order: NodeId[];
  /** Who reached each visited node first. Patient zero maps to null. */
  parent: Record<NodeId, NodeId | null>;
  /** Depth in the search tree. In BFS this is the shortest distance in streets. */
  depth: Record<NodeId, number>;
}

export interface SearchStats {
  /** Every time a street is looked at from one of its ends. A full search checks each street twice. */
  edgesChecked: number;
}

export const newSearchStats = (): SearchStats => ({ edgesChecked: 0 });

const byId = (a: NodeId, b: NodeId) => (a < b ? -1 : a > b ? 1 : 0);

/** Adjacency lists, each sorted A→Z: the neighbour-order rule lives here. */
export function adjacency(graph: Graph): Map<NodeId, NodeId[]> {
  const adj = new Map<NodeId, NodeId[]>();
  for (const n of graph.nodes) adj.set(n, []);
  for (const [a, b] of graph.edges) {
    if (a === b) continue;
    const la = adj.get(a);
    const lb = adj.get(b);
    if (!la || !lb) throw new Error(`edge ${a}-${b} uses an unknown node`);
    if (!la.includes(b)) la.push(b);
    if (!lb.includes(a)) lb.push(a);
  }
  for (const list of adj.values()) list.sort(byId);
  return adj;
}

/** Neighbours of one node, A→Z. */
export function neighbours(graph: Graph, id: NodeId): NodeId[] {
  return adjacency(graph).get(id) ?? [];
}

/** Order-independent key for a street. */
export function edgeKey(a: NodeId, b: NodeId): string {
  return a < b ? `${a}-${b}` : `${b}-${a}`;
}

/** The same graph with some streets barricaded (removed). */
export function withoutEdges(graph: Graph, blocked: Iterable<string>): Graph {
  const set = new Set(blocked);
  return { nodes: graph.nodes, edges: graph.edges.filter(([a, b]) => !set.has(edgeKey(a, b))) };
}

/**
 * Breadth-first search. A node is *marked* when it joins the queue, so it can
 * never join twice; it is *infected* when it leaves the queue (oldest first).
 */
export function* bfs(
  graph: Graph,
  start: NodeId,
  stats: SearchStats = newSearchStats(),
): Generator<SearchEvent, SearchResult> {
  const adj = adjacency(graph);
  if (!adj.has(start)) throw new Error(`unknown start ${start}`);
  const order: NodeId[] = [];
  const parent: Record<NodeId, NodeId | null> = { [start]: null };
  const depth: Record<NodeId, number> = { [start]: 0 };
  const infected = new Set<NodeId>();
  const queue: NodeId[] = [start];
  yield { type: 'enqueue', node: start, from: null, depth: 0, frontier: [...queue] };

  while (queue.length) {
    const u = queue.shift()!;
    yield { type: 'dequeue', node: u, expected: u, depth: depth[u], frontier: [...queue] };
    infected.add(u);
    yield { type: 'visit', node: u, from: parent[u], depth: depth[u], order: order.length };
    order.push(u);
    for (const v of adj.get(u)!) {
      stats.edgesChecked++;
      if (v in parent) {
        // the street back to whoever infected u is the way the outbreak came in: not worth a skip event
        if (v !== parent[u]) yield { type: 'skip', node: v, from: u, reason: infected.has(v) ? 'infected' : 'queued' };
        continue;
      }
      parent[v] = u;
      depth[v] = depth[u] + 1;
      queue.push(v);
      yield { type: 'enqueue', node: v, from: u, depth: depth[v], frontier: [...queue] };
    }
  }
  const result = { order, parent, depth };
  yield { type: 'done', ...result };
  return result;
}

/**
 * Depth-first search with an explicit stack that holds the current "tunnel"
 * from patient zero. From the top of the stack, take the first clean street
 * (A→Z) and push; at a dead end, pop and backtrack. This is exactly what the
 * recursive version does with its call stack.
 */
export function* dfs(
  graph: Graph,
  start: NodeId,
  stats: SearchStats = newSearchStats(),
): Generator<SearchEvent, SearchResult> {
  const adj = adjacency(graph);
  if (!adj.has(start)) throw new Error(`unknown start ${start}`);
  const order: NodeId[] = [];
  const parent: Record<NodeId, NodeId | null> = { [start]: null };
  const depth: Record<NodeId, number> = { [start]: 0 };
  /** How far along its (sorted) street list each node has looked. */
  const next = new Map<NodeId, number>();
  const stack: NodeId[] = [start];
  yield { type: 'push', node: start, expected: start, from: null, depth: 0, frontier: [...stack] };
  yield { type: 'visit', node: start, from: null, depth: 0, order: 0 };
  order.push(start);

  while (stack.length) {
    const u = stack[stack.length - 1];
    const list = adj.get(u)!;
    let i = next.get(u) ?? 0;
    let found: NodeId | null = null;
    while (i < list.length) {
      const v = list[i++];
      stats.edgesChecked++;
      if (v in parent) {
        // the street back to the building we came from is the tunnel itself: not worth a skip event
        if (v !== parent[u]) yield { type: 'skip', node: v, from: u, reason: 'infected' };
        continue;
      }
      found = v;
      break;
    }
    next.set(u, i);
    if (found === null) {
      stack.pop();
      yield { type: 'pop', node: u, frontier: [...stack] };
      continue;
    }
    parent[found] = u;
    depth[found] = depth[u] + 1;
    stack.push(found);
    yield { type: 'push', node: found, expected: found, from: u, depth: depth[found], frontier: [...stack] };
    yield { type: 'visit', node: found, from: u, depth: depth[found], order: order.length };
    order.push(found);
  }
  const result = { order, parent, depth };
  yield { type: 'done', ...result };
  return result;
}

export function search(
  mode: SearchMode,
  graph: Graph,
  start: NodeId,
  stats: SearchStats = newSearchStats(),
): Generator<SearchEvent, SearchResult> {
  return mode === 'bfs' ? bfs(graph, start, stats) : dfs(graph, start, stats);
}

/** Path from the search root to `target`, following parents. Empty if unreached. */
export function pathTo(parent: Record<NodeId, NodeId | null>, target: NodeId): NodeId[] {
  if (!(target in parent)) return [];
  const path: NodeId[] = [];
  for (let n: NodeId | null = target; n !== null; n = parent[n]) path.push(n);
  return path.reverse();
}

export interface TraceEvent {
  type: 'trace';
  /** The building we are standing on. */
  node: NodeId;
  /** Who infected it: the next step back towards patient zero. */
  expected: NodeId;
}

/**
 * Walk back from `target` to the root, one parent at a time. Each step is a
 * decision ("who infected this building?"). Returns the root → target path.
 */
export function* tracePath(parent: Record<NodeId, NodeId | null>, target: NodeId): Generator<TraceEvent, NodeId[]> {
  const path = pathTo(parent, target);
  for (let k = path.length - 1; k > 0; k--) yield { type: 'trace', node: path[k], expected: path[k - 1] };
  return path;
}

/** Run a generator to completion, returning all events and the final value. */
export function runSearch<E, R>(gen: Generator<E, R>): { events: E[]; result: R } {
  const events: E[] = [];
  for (;;) {
    const step = gen.next();
    if (step.done) return { events, result: step.value };
    events.push(step.value);
  }
}
