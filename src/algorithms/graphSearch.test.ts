import { describe, expect, it } from 'vitest';
import {
  adjacency,
  bfs,
  dfs,
  edgeKey,
  type Graph,
  newSearchStats,
  type NodeId,
  pathTo,
  runSearch,
  type SearchEvent,
  type SearchMode,
  search,
  tracePath,
  withoutEdges,
} from './graphSearch';

const graph = (nodes: string, edges: string): Graph => ({
  nodes: nodes.split(''),
  edges: edges
    .split(' ')
    .filter(Boolean)
    .map((e) => [e[0], e[1]] as [NodeId, NodeId]),
});

/** Tree town from levels 1-2: D is patient zero. */
const TREE = graph('ABCDEFGH', 'DB DF DH BA BE FC HG');
/** A square with a diagonal and a tail: cycles everywhere. */
const CYCLE = graph('ABCDE', 'AB BC CD DA AC DE');

const visits = (events: SearchEvent[]) => events.filter((e) => e.type === 'visit').map((e) => e.node);

function randomGraph(n: number, p: number): Graph {
  const nodes = Array.from({ length: n }, (_, i) => String.fromCharCode(65 + i));
  // shuffle labels so A→Z order is not the same as creation order
  for (let i = nodes.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [nodes[i], nodes[j]] = [nodes[j], nodes[i]];
  }
  const edges: [NodeId, NodeId][] = [];
  for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (Math.random() < p) edges.push([nodes[i], nodes[j]]);
  return { nodes, edges };
}

/** Reference: textbook recursive DFS with A→Z neighbours. */
function recursiveDfs(g: Graph, start: NodeId): NodeId[] {
  const adj = adjacency(g);
  const seen = new Set<NodeId>();
  const out: NodeId[] = [];
  const go = (u: NodeId) => {
    seen.add(u);
    out.push(u);
    for (const v of adj.get(u)!) if (!seen.has(v)) go(v);
  };
  go(start);
  return out;
}

/** Reference: shortest distances by repeated relaxation (no BFS involved). */
function distances(g: Graph, start: NodeId): Record<NodeId, number> {
  const d: Record<NodeId, number> = { [start]: 0 };
  for (let round = 0; round < g.nodes.length; round++) {
    for (const [a, b] of g.edges) {
      if (a in d && (!(b in d) || d[a] + 1 < d[b])) d[b] = d[a] + 1;
      if (b in d && (!(a in d) || d[b] + 1 < d[a])) d[a] = d[b] + 1;
    }
  }
  return d;
}

describe('visit order on hand-made graphs', () => {
  it('BFS spreads in rings, A→Z within each parent', () => {
    expect(runSearch(bfs(TREE, 'D')).result.order).toEqual(['D', 'B', 'F', 'H', 'A', 'E', 'C', 'G']);
  });

  it('DFS tunnels down one street, then backtracks', () => {
    expect(runSearch(dfs(TREE, 'D')).result.order).toEqual(['D', 'B', 'A', 'E', 'F', 'C', 'H', 'G']);
  });

  it('handles cycles', () => {
    expect(runSearch(bfs(CYCLE, 'A')).result.order).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(runSearch(dfs(CYCLE, 'A')).result.order).toEqual(['A', 'B', 'C', 'D', 'E']);
    expect(runSearch(bfs(CYCLE, 'E')).result.order).toEqual(['E', 'D', 'A', 'C', 'B']);
    expect(runSearch(dfs(CYCLE, 'E')).result.order).toEqual(['E', 'D', 'A', 'B', 'C']);
  });

  it('a single building is its own whole search', () => {
    for (const mode of ['bfs', 'dfs'] as SearchMode[]) {
      expect(runSearch(search(mode, graph('Q', ''), 'Q')).result.order).toEqual(['Q']);
    }
  });

  it('rejects an unknown start', () => {
    expect(() => runSearch(bfs(TREE, 'Z'))).toThrow();
    expect(() => runSearch(dfs(TREE, 'Z'))).toThrow();
  });
});

describe('both searches', () => {
  const modes: SearchMode[] = ['bfs', 'dfs'];

  it('never visit disconnected nodes', () => {
    const g = graph('ABCDXYZ', 'AB BC CD AD XY');
    for (const mode of modes) {
      const { events, result } = runSearch(search(mode, g, 'A'));
      expect(new Set(result.order)).toEqual(new Set(['A', 'B', 'C', 'D']));
      const touched = events.flatMap((e) => ('node' in e ? [e.node] : []));
      for (const lonely of ['X', 'Y', 'Z']) expect(touched).not.toContain(lonely);
    }
  });

  it('visit every reachable node exactly once', () => {
    for (let trial = 0; trial < 200; trial++) {
      const g = randomGraph(2 + (trial % 14), 0.1 + (trial % 5) * 0.12);
      const start = g.nodes[0];
      const reachable = Object.keys(distances(g, start)).sort();
      for (const mode of modes) {
        const { events, result } = runSearch(search(mode, g, start));
        const order = visits(events);
        expect(order).toEqual(result.order);
        expect(new Set(order).size).toBe(order.length);
        expect([...order].sort()).toEqual(reachable);
      }
    }
  });

  it('check every street twice: O(V + E)', () => {
    for (let trial = 0; trial < 50; trial++) {
      const g = randomGraph(10, 0.4);
      const reachable = new Set(Object.keys(distances(g, g.nodes[0])));
      const inside = g.edges.filter(([a]) => reachable.has(a)).length;
      for (const mode of modes) {
        const stats = newSearchStats();
        runSearch(search(mode, g, g.nodes[0], stats));
        expect(stats.edgesChecked).toBe(2 * inside);
      }
    }
  });

  it('every decision event expects the node it reveals, and is followed by its visit', () => {
    for (const mode of modes) {
      const { events } = runSearch(search(mode, CYCLE, 'C'));
      events.forEach((e, k) => {
        if (e.type !== 'dequeue' && e.type !== 'push') return;
        expect(e.expected).toBe(e.node);
        expect(events[k + 1]).toMatchObject({ type: 'visit', node: e.node });
      });
    }
  });

  it('end with a done event that matches the return value', () => {
    for (const mode of modes) {
      const { events, result } = runSearch(search(mode, TREE, 'A'));
      const last = events[events.length - 1];
      expect(last.type).toBe('done');
      if (last.type === 'done') expect(last.order).toEqual(result.order);
    }
  });
});

describe('neighbour-order rule (A→Z)', () => {
  it('BFS enqueues each building\'s new neighbours in A→Z order', () => {
    for (let trial = 0; trial < 100; trial++) {
      const g = randomGraph(9, 0.35);
      const { events } = runSearch(bfs(g, g.nodes[0]));
      const children = new Map<NodeId, NodeId[]>();
      for (const e of events) {
        if (e.type === 'enqueue' && e.from) children.set(e.from, [...(children.get(e.from) ?? []), e.node]);
      }
      for (const list of children.values()) expect(list).toEqual([...list].sort());
    }
  });

  it('DFS always pushes the first clean neighbour of the stack top', () => {
    for (let trial = 0; trial < 100; trial++) {
      const g = randomGraph(9, 0.35);
      const adj = adjacency(g);
      const { events } = runSearch(dfs(g, g.nodes[0]));
      const infected = new Set<NodeId>();
      let stack: NodeId[] = [];
      for (const e of events) {
        if (e.type === 'push' && e.from) {
          expect(e.from).toBe(stack[stack.length - 1]);
          const firstClean = adj.get(e.from)!.find((v) => !infected.has(v));
          expect(e.node).toBe(firstClean);
        }
        if (e.type === 'pop') expect(adj.get(e.node)!.every((v) => infected.has(v))).toBe(true);
        if (e.type === 'visit') infected.add(e.node);
        if (e.type === 'push' || e.type === 'pop') stack = e.frontier;
      }
    }
  });

  it('DFS matches the textbook recursive version', () => {
    for (let trial = 0; trial < 200; trial++) {
      const g = randomGraph(2 + (trial % 12), 0.3);
      expect(runSearch(dfs(g, g.nodes[0])).result.order).toEqual(recursiveDfs(g, g.nodes[0]));
    }
  });

  it('ignores the order edges are listed in', () => {
    const shuffled: Graph = { nodes: [...TREE.nodes].reverse(), edges: [...TREE.edges].reverse().map(([a, b]) => [b, a]) };
    expect(runSearch(bfs(shuffled, 'D')).result.order).toEqual(runSearch(bfs(TREE, 'D')).result.order);
    expect(runSearch(dfs(shuffled, 'D')).result.order).toEqual(runSearch(dfs(TREE, 'D')).result.order);
  });
});

describe('queue and stack', () => {
  it('BFS queue is first in, first out', () => {
    const { events } = runSearch(bfs(TREE, 'D'));
    const enqueued = events.filter((e) => e.type === 'enqueue').map((e) => e.node);
    const dequeued = events.filter((e) => e.type === 'dequeue').map((e) => e.node);
    expect(dequeued).toEqual(enqueued);
  });

  it('BFS visits in non-decreasing distance, and depth is the shortest distance', () => {
    for (let trial = 0; trial < 100; trial++) {
      const g = randomGraph(11, 0.25);
      const { events, result } = runSearch(bfs(g, g.nodes[0]));
      const ds = events.filter((e) => e.type === 'visit').map((e) => e.depth);
      expect(ds).toEqual([...ds].sort((a, b) => a - b));
      expect(result.depth).toEqual(distances(g, g.nodes[0]));
    }
  });

  it('DFS stack is last in, first out, and holds the tunnel from patient zero', () => {
    const { events } = runSearch(dfs(TREE, 'D'));
    let stack: NodeId[] = [];
    for (const e of events) {
      if (e.type === 'push') {
        expect(e.frontier).toEqual([...stack, e.node]);
        stack = e.frontier;
      }
      if (e.type === 'pop') {
        expect(stack[stack.length - 1]).toBe(e.node);
        stack = e.frontier;
      }
    }
    expect(stack).toEqual([]);
    const pops = events.filter((e) => e.type === 'pop').map((e) => e.node);
    expect(pops).toEqual(['A', 'E', 'B', 'C', 'F', 'G', 'H', 'D']);
  });

  it('skips buildings that are already marked, with the right reason', () => {
    const b = runSearch(bfs(CYCLE, 'A')).events.filter((e) => e.type === 'skip');
    // from B, C is already waiting in the queue; from C, D is too; from D, C is infected
    expect(b).toContainEqual({ type: 'skip', node: 'C', from: 'B', reason: 'queued' });
    expect(b).toContainEqual({ type: 'skip', node: 'C', from: 'D', reason: 'infected' });
    const d = runSearch(dfs(CYCLE, 'A')).events.filter((e) => e.type === 'skip');
    expect(d.length).toBeGreaterThan(0);
    expect(d.every((e) => e.type === 'skip' && e.reason === 'infected')).toBe(true);
  });

  it('a tree has nothing to skip', () => {
    for (const mode of ['bfs', 'dfs'] as SearchMode[]) {
      expect(runSearch(search(mode, TREE, 'D')).events.some((e) => e.type === 'skip')).toBe(false);
    }
  });
});

describe('paths and barricades', () => {
  it('pathTo follows parents back to the root', () => {
    const { result } = runSearch(bfs(TREE, 'D'));
    expect(pathTo(result.parent, 'G')).toEqual(['D', 'H', 'G']);
    expect(pathTo(result.parent, 'D')).toEqual(['D']);
    expect(pathTo(result.parent, 'Z')).toEqual([]);
  });

  it('BFS parents give a shortest path; DFS ones may not', () => {
    const ring = graph('ABCDEF', 'AB BC CD DE EF FA');
    const b = runSearch(bfs(ring, 'A')).result;
    const d = runSearch(dfs(ring, 'A')).result;
    expect(pathTo(b.parent, 'F')).toEqual(['A', 'F']);
    expect(pathTo(d.parent, 'F')).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
  });

  it('tracePath asks for each parent from the target back to the root', () => {
    const { result } = runSearch(bfs(TREE, 'D'));
    const { events, result: path } = runSearch(tracePath(result.parent, 'C'));
    expect(events).toEqual([
      { type: 'trace', node: 'C', expected: 'F' },
      { type: 'trace', node: 'F', expected: 'D' },
    ]);
    expect(path).toEqual(['D', 'F', 'C']);
  });

  it('withoutEdges blocks streets in either direction', () => {
    const g = withoutEdges(TREE, [edgeKey('F', 'D')]);
    expect(runSearch(bfs(g, 'D')).result.order).not.toContain('F');
    expect(edgeKey('F', 'D')).toBe(edgeKey('D', 'F'));
  });
});
