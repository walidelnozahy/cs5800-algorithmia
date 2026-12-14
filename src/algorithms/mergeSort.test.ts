import { describe, expect, it } from 'vitest';
import { type Item, merge, mergeSort, newStats, runAll, splitBoundaries } from './mergeSort';

const items = (values: number[]): Item[] => values.map((value, id) => ({ id, value }));

function randomValues(n: number, max: number): number[] {
  return Array.from({ length: n }, () => 1 + Math.floor(Math.random() * max));
}

describe('mergeSort', () => {
  it('sorts random arrays of many sizes', () => {
    for (let n = 0; n <= 40; n++) {
      for (let trial = 0; trial < 20; trial++) {
        const values = randomValues(n, 10);
        const { result } = runAll(mergeSort(items(values)));
        expect(result.map((x) => x.value)).toEqual([...values].sort((a, b) => a - b));
      }
    }
  });

  it('is stable: equal values keep their original order', () => {
    const values = [3, 1, 3, 2, 1, 3, 2, 1];
    const { result } = runAll(mergeSort(items(values)));
    for (let k = 1; k < result.length; k++) {
      if (result[k].value === result[k - 1].value) {
        expect(result[k].id).toBeGreaterThan(result[k - 1].id);
      }
    }
  });

  it('uses at most n*ceil(log2 n) comparisons', () => {
    for (let n = 2; n <= 64; n++) {
      const stats = newStats();
      runAll(mergeSort(items(randomValues(n, 100)), stats));
      expect(stats.comparisons).toBeLessThanOrEqual(n * Math.ceil(Math.log2(n)));
    }
  });

  it('emits a take after every compare, matching the expected side', () => {
    const { events } = runAll(mergeSort(items(randomValues(13, 20))));
    events.forEach((ev, k) => {
      if (ev.type !== 'compare') return;
      const next = events[k + 1];
      expect(next.type).toBe('take');
      if (next.type === 'take') {
        expect(next.side).toBe(ev.expected);
        expect(next.forced).toBe(false);
      }
    });
  });

  it('take targets fill each span left to right', () => {
    const { events } = runAll(mergeSort(items(randomValues(9, 50))));
    let expectedTo = -1;
    for (const ev of events) {
      if (ev.type === 'mergeStart') expectedTo = ev.lo;
      if (ev.type === 'take') expect(ev.to).toBe(expectedTo++);
      if (ev.type === 'mergeEnd') expect(expectedTo).toBe(ev.hi);
    }
  });

  it('splits in top-down, left-first order', () => {
    const { events } = runAll(mergeSort(items([4, 3, 2, 1])));
    const shape = events
      .filter((e) => e.type === 'split' || e.type === 'mergeEnd')
      .map((e) => `${e.type}:${e.lo}-${e.hi}`);
    expect(shape).toEqual([
      'split:0-4',
      'split:0-2',
      'mergeEnd:0-2',
      'split:2-4',
      'mergeEnd:2-4',
      'mergeEnd:0-4',
    ]);
  });
});

describe('merge', () => {
  it('prefers the left item on ties', () => {
    const left = [{ id: 1, value: 5 }];
    const right = [{ id: 2, value: 5 }];
    const { events, result } = runAll(merge(left, right, { lo: 0, mid: 1, hi: 2, depth: 0 }));
    expect(events[0]).toMatchObject({ type: 'compare', expected: 'left' });
    expect(result.map((x) => x.id)).toEqual([1, 2]);
  });

  it('pours leftovers as forced takes once one side is empty', () => {
    const { events } = runAll(merge(items([1, 2]), items([10, 11, 12]), { lo: 0, mid: 2, hi: 5, depth: 0 }));
    const forced = events.filter((e) => e.type === 'take' && e.forced);
    expect(forced).toHaveLength(3);
  });
});

describe('splitBoundaries', () => {
  it('maps each split point to the depth where it appears', () => {
    expect([...splitBoundaries(4).entries()].sort()).toEqual([
      [1, 2],
      [2, 1],
      [3, 2],
    ]);
    expect(splitBoundaries(1).size).toBe(0);
    expect(splitBoundaries(8).size).toBe(7);
  });
});
