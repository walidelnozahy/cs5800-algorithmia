export type SushiLevel =
  | {
      id: string;
      title: string;
      mode: 'rush';
      leftCount: number;
      rightCount: number;
      /** Seconds the customer waits per pick. 0 = no timer. */
      patience: number;
      ties: boolean;
      briefing: string;
      notes: string;
    }
  | {
      id: string;
      title: string;
      mode: 'sort';
      size: number;
      ties: boolean;
      briefing: string;
      notes: string;
    };

export const SUSHI_LEVELS: SushiLevel[] = [
  {
    id: 'sushi-1',
    title: 'First Shift',
    mode: 'rush',
    leftCount: 4,
    rightCount: 4,
    patience: 0,
    ties: false,
    briefing:
      'Two belts of sushi arrive, each already sorted from cheapest to priciest.\n\n' +
      'Your customer wants ONE line of plates, cheapest first.\n\n' +
      'Only the two FRONT plates matter. Take the cheaper one: click it, or press ← / →.',
    notes:
      'That was the MERGE step: two sorted lists become one by repeatedly taking the smaller front item.\n\n' +
      'You never had to look past the front plates. That is why merging n plates takes at most n − 1 comparisons.',
  },
  {
    id: 'sushi-2',
    title: 'Lunch Rush',
    mode: 'rush',
    leftCount: 6,
    rightCount: 6,
    patience: 5,
    ties: false,
    briefing:
      'Same job, more plates, and the customer is hungry: each pick has a patience timer.\n\n' +
      'Keep your combo going!',
    notes:
      'Did one belt run out first? Then the rest of the other belt slid over by itself.\n\n' +
      'Leftovers are already sorted, so merge needs no more comparisons once one side is empty.',
  },
  {
    id: 'sushi-3',
    title: 'Tie Breaker',
    mode: 'rush',
    leftCount: 7,
    rightCount: 7,
    patience: 4,
    ties: true,
    briefing:
      'Some plates cost the same!\n\n' + 'House rule: on a tie, take from the LEFT belt first.',
    notes:
      'Taking the left plate on ties makes merge sort STABLE: equal items keep their original order.\n\n' +
      'That matters when you sort by one thing (price) but still care about another (who ordered first).',
  },
  {
    id: 'sushi-4',
    title: "Chef's Table",
    mode: 'sort',
    size: 4,
    ties: false,
    briefing:
      'Now the counter is a mess. Merge sort fixes it with two moves:\n\n' +
      '1. SPLIT: cut each group in half (click the gap in the middle), again and again, until every plate is alone. ' +
      'A single plate is already sorted!\n' +
      '2. MERGE: join the pieces back together, taking the cheaper front plate, just like on the belts.\n\n' +
      'The recipe on the right is the real code. Watch it light up.',
    notes:
      'You just ran a full MERGE SORT: split until pieces have size 1, then merge back up.\n\n' +
      'Notice the order: you finished the whole LEFT side (split and merge) before touching the right. That is recursion.',
  },
  {
    id: 'sushi-5',
    title: 'Odd Order',
    mode: 'sort',
    size: 7,
    ties: false,
    briefing:
      'Seven plates, so the halves cannot be equal.\n\n' +
      'The rule is mid = len / 2, rounded DOWN. So when a group is odd, the LEFT half gets the smaller share.',
    notes:
      'Merge sort makes about log₂(n) levels of splits, and each level merges n plates in total.\n\n' +
      'So it runs in O(n log n) time, even in the worst case.',
  },
  {
    id: 'sushi-6',
    title: 'Omakase',
    mode: 'sort',
    size: 8,
    ties: true,
    briefing: "The chef's full course: eight plates, some of them ties. Remember the house rule: ties go LEFT.",
    notes:
      'Merge sort is always O(n log n), and it is stable.\n\n' +
      'Its price: extra space. Every merge needed an empty row to put plates into.',
  },
];

function shuffle<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Random prices. With `ties`, values come from a small pool so duplicates are guaranteed. */
export function randomPrices(n: number, ties: boolean): number[] {
  if (!ties) return shuffle(Array.from({ length: 98 }, (_, i) => i + 2)).slice(0, n);
  const pool = shuffle(Array.from({ length: 98 }, (_, i) => i + 2)).slice(0, Math.max(2, Math.ceil(n / 2)));
  const out = [...pool];
  while (out.length < n) out.push(pool[Math.floor(Math.random() * pool.length)]);
  return shuffle(out.slice(0, n));
}

/** Two sorted belts. With `ties`, some prices appear on both belts. */
export function rushBelts(leftCount: number, rightCount: number, ties: boolean): [number[], number[]] {
  const asc = (a: number, b: number) => a - b;
  if (!ties) {
    const all = randomPrices(leftCount + rightCount, false);
    return [all.slice(0, leftCount).sort(asc), all.slice(leftCount).sort(asc)];
  }
  const shared = randomPrices(3, false);
  const left = [...shared, ...randomPrices(leftCount - 3, false)];
  const right = [...shared, ...randomPrices(rightCount - 3, false)];
  return [left.sort(asc), right.sort(asc)];
}
