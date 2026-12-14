/**
 * Merge sort written as a *step generator*.
 *
 * Instead of sorting silently, it yields every step it takes (split, compare,
 * take, ...). The game replays these steps: it animates them, and when a step
 * needs a decision (a `compare`), it waits for the player and checks their
 * choice against `expected`. Any future mode (demo, ghost race, rhythm, ...)
 * can consume the same stream.
 */

export interface Item {
  id: number;
  value: number;
}

export type Side = 'left' | 'right';

/** The slice of the array a step is working on. Children of a split live at depth + 1. */
export interface Span {
  lo: number;
  mid: number;
  hi: number;
  depth: number;
}

export type SortEvent =
  | ({ type: 'split' } & Span)
  | ({ type: 'mergeStart' } & Span)
  | ({ type: 'compare'; left: Item; right: Item; expected: Side } & Span)
  | ({ type: 'take'; side: Side; item: Item; forced: boolean; to: number } & Span)
  | ({ type: 'mergeEnd'; result: Item[] } & Span);

export interface SortStats {
  comparisons: number;
}

export const newStats = (): SortStats => ({ comparisons: 0 });

/**
 * Merge two sorted lists. Ties take from the left, which keeps the sort stable.
 * `to` on each take is the absolute output index the item lands on.
 */
export function* merge(
  left: Item[],
  right: Item[],
  span: Span,
  stats: SortStats = newStats(),
): Generator<SortEvent, Item[]> {
  const out: Item[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length && j < right.length) {
    const a = left[i];
    const b = right[j];
    const expected: Side = a.value <= b.value ? 'left' : 'right';
    stats.comparisons++;
    yield { type: 'compare', left: a, right: b, expected, ...span };
    const item = expected === 'left' ? left[i++] : right[j++];
    yield { type: 'take', side: expected, item, forced: false, to: span.lo + out.length, ...span };
    out.push(item);
  }
  while (i < left.length) {
    const item = left[i++];
    yield { type: 'take', side: 'left', item, forced: true, to: span.lo + out.length, ...span };
    out.push(item);
  }
  while (j < right.length) {
    const item = right[j++];
    yield { type: 'take', side: 'right', item, forced: true, to: span.lo + out.length, ...span };
    out.push(item);
  }
  return out;
}

/** Top-down merge sort. `lo` is the absolute index of items[0] in the full array. */
export function* mergeSort(
  items: Item[],
  stats: SortStats = newStats(),
  lo = 0,
  depth = 0,
): Generator<SortEvent, Item[]> {
  if (items.length <= 1) return items.slice();
  const half = Math.floor(items.length / 2);
  const span: Span = { lo, mid: lo + half, hi: lo + items.length, depth };
  yield { type: 'split', ...span };
  const left = yield* mergeSort(items.slice(0, half), stats, lo, depth + 1);
  const right = yield* mergeSort(items.slice(half), stats, lo + half, depth + 1);
  yield { type: 'mergeStart', ...span };
  const result = yield* merge(left, right, span, stats);
  yield { type: 'mergeEnd', result, ...span };
  return result;
}

/**
 * The split boundaries merge sort will create, mapped to the depth at which
 * each boundary first appears. Used to lay out the recursion tree on screen.
 */
export function splitBoundaries(n: number): Map<number, number> {
  const out = new Map<number, number>();
  const rec = (lo: number, hi: number, depth: number) => {
    if (hi - lo <= 1) return;
    const mid = Math.floor((lo + hi) / 2);
    out.set(mid, depth + 1);
    rec(lo, mid, depth + 1);
    rec(mid, hi, depth + 1);
  };
  rec(0, n, 0);
  return out;
}

/** Run a generator to completion, returning all events and the final value. */
export function runAll(gen: Generator<SortEvent, Item[]>): { events: SortEvent[]; result: Item[] } {
  const events: SortEvent[] = [];
  for (;;) {
    const step = gen.next();
    if (step.done) return { events, result: step.value };
    events.push(step.value);
  }
}
