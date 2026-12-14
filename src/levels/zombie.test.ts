import { describe, expect, it } from 'vitest';
import { bfs, dfs, edgeKey, pathTo, runSearch, withoutEdges } from '../algorithms/graphSearch';
import { BUILDING_NAMES, cityGraph, ZOMBIE_LEVELS } from './zombie';

function subsets<T>(items: T[], k: number): T[][] {
  if (k === 0) return [[]];
  const out: T[][] = [];
  items.forEach((x, i) => subsets(items.slice(i + 1), k - 1).forEach((rest) => out.push([x, ...rest])));
  return out;
}

describe('zombie levels', () => {
  it('have unique ids and well-formed cities', () => {
    expect(new Set(ZOMBIE_LEVELS.map((l) => l.id)).size).toBe(ZOMBIE_LEVELS.length);
    for (const level of ZOMBIE_LEVELS) {
      const ids = level.city.buildings.map((b) => b.id);
      expect(new Set(ids).size).toBe(ids.length);
      for (const id of ids) expect(BUILDING_NAMES[id]).toBeDefined();
      for (const s of level.city.streets) {
        expect(s).toHaveLength(2);
        expect(ids).toContain(s[0]);
        expect(ids).toContain(s[1]);
      }
      const keys = level.city.streets.map((s) => edgeKey(s[0], s[1]));
      expect(new Set(keys).size).toBe(keys.length);
      // every building is reachable, so every prediction round covers the whole city
      const { result } = runSearch(bfs(cityGraph(level.city), ids[0]));
      expect(result.order).toHaveLength(ids.length);
    }
  });

  it('keep buildings apart and inside the city area', () => {
    for (const level of ZOMBIE_LEVELS) {
      const bs = level.city.buildings;
      for (const a of bs) {
        expect(a.x).toBeGreaterThanOrEqual(60);
        expect(a.x).toBeLessThanOrEqual(840);
        expect(a.y).toBeGreaterThanOrEqual(150);
        expect(a.y).toBeLessThanOrEqual(570);
        for (const c of bs) if (a !== c) expect(Math.hypot(a.x - c.x, a.y - c.y)).toBeGreaterThan(140);
      }
    }
  });

  it('never let the queue or stack outgrow the lab monitor', () => {
    for (const level of ZOMBIE_LEVELS) {
      const g = cityGraph(level.city);
      for (const start of g.nodes) {
        for (const gen of [bfs(g, start), dfs(g, start)]) {
          const { events } = runSearch(gen);
          const sizes = events.flatMap((e) => ('frontier' in e ? [e.frontier.length] : []));
          expect(Math.max(...sizes)).toBeLessThanOrEqual(12);
        }
      }
    }
  });

  it('barricade puzzle needs every barricade, and can be solved', () => {
    for (const level of ZOMBIE_LEVELS) {
      if (level.kind !== 'barricade') continue;
      const g = cityGraph(level.city);
      const keys = level.city.streets.map((s) => edgeKey(s[0], s[1]));
      const safe = (blocked: string[]) => {
        const { result } = runSearch(bfs(withoutEdges(g, blocked), level.start));
        return !(level.hospital in result.depth) || result.depth[level.hospital] > level.cureRing;
      };
      for (let k = 0; k < level.barricades; k++) expect(subsets(keys, k).some(safe)).toBe(false);
      expect(subsets(keys, level.barricades).some(safe)).toBe(true);
    }
  });

  it('lab finale: BFS route is shorter than the DFS one', () => {
    for (const level of ZOMBIE_LEVELS) {
      if (level.kind !== 'path') continue;
      const g = cityGraph(level.city);
      const viaBfs = pathTo(runSearch(bfs(g, level.start)).result.parent, level.target);
      const viaDfs = pathTo(runSearch(dfs(g, level.start)).result.parent, level.target);
      expect(viaBfs.length).toBeGreaterThan(1);
      expect(viaDfs.length).toBeGreaterThan(viaBfs.length);
    }
  });
});
