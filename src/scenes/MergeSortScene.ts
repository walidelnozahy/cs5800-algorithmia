import Phaser from 'phaser';
import { type Item, mergeSort, newStats, type SortEvent, type Side, type Span, splitBoundaries } from '../algorithms/mergeSort';
import { sfx } from '../game/audio';
import { Plate } from '../game/sushiArt';
import { C, MONO, restaurantBackdrop, text } from '../game/ui';
import { randomPrices, type SushiLevel } from '../levels/sushi';
import { type CompareEvent, SushiBase, type TakeEvent } from './SushiBase';
import { showBriefing, showWin } from './sushiFlow';

type SortLevel = Extract<SushiLevel, { mode: 'sort' }>;

const TREE_W = 900;
const SPACING = 84;
const GAP = 22;
const TOP_Y = 150;

const CODE = [
  'mergeSort(plates):',
  '  if len ≤ 1: return',
  '  mid = len / 2',
  '  L = mergeSort(left half)',
  '  R = mergeSort(right half)',
  '  merge(L, R)',
  '',
  'merge(L, R):',
  '  while L and R not empty:',
  '    if L.front ≤ R.front:',
  '      take L.front',
  '    else: take R.front',
  '  slide leftovers over',
];
const LINE_H = 27;
const CODE_X = 922;
const CODE_Y = 104;

/**
 * Levels 4-6: full top-down merge sort. Chef splits automatically; the player
 * does every merge. Plates live on a recursion tree: row = depth.
 */
export class MergeSortScene extends SushiBase {
  private plates = new Map<number, Plate>();
  private boundaries = new Map<number, number>();
  private startX = 0;
  private rowH = 0;
  private gen!: Generator<SortEvent, Item[]>;
  private stats = newStats();
  private trays!: Phaser.GameObjects.Graphics;
  private trayLabels: Phaser.GameObjects.Text[] = [];
  private codeHighlight!: Phaser.GameObjects.Graphics;
  private nowText!: Phaser.GameObjects.Text;
  private statsText!: Phaser.GameObjects.Text;
  private n = 0;

  constructor() {
    super('MergeSort');
  }

  private get level() {
    return this.levelData as SortLevel;
  }

  init(data: { index: number }) {
    this.resetState(data.index);
    this.plates = new Map();
    this.stats = newStats();
    this.trayLabels = [];
  }

  create() {
    restaurantBackdrop(this, false);
    this.createHud();

    this.n = this.level.size;
    this.boundaries = splitBoundaries(this.n);
    const maxDepth = Math.max(0, ...this.boundaries.values());
    this.rowH = maxDepth ? Math.min(125, 375 / maxDepth) : 0;
    const treeW = (this.n - 1) * (SPACING + GAP);
    this.startX = 40 + (TREE_W - 40 - treeW) / 2;

    // faint row guides, one per recursion depth
    const guides = this.add.graphics();
    const left = this.startX - 86;
    text(this, left + 6, TOP_Y - 76, 'depth', 14, '#c9a88a');
    for (let d = 0; d <= maxDepth; d++) {
      guides.fillStyle(0x000000, 0.18).fillRoundedRect(left, this.y(d) - 46, treeW + 130, 92, 18);
      text(this, left + 22, this.y(d), `${d}`, 22, '#c9a88a', { fontStyle: 'bold' }).setOrigin(0.5);
    }
    this.trays = this.add.graphics();

    this.buildCodePanel();

    const items = randomPrices(this.n, this.level.ties).map((value, id) => ({ id, value }));
    items.forEach((item, i) => {
      const p = new Plate(this, this.x(i, 0), this.y(0), item);
      p.setInteractive({ useHandCursor: true });
      p.on('pointerdown', () => this.clickPlate(p));
      this.plates.set(item.id, p);
    });
    this.gen = mergeSort(items, this.stats);

    this.setupControls(1090, 655);
    this.hud.say('Chef splits. You merge: take the cheaper FRONT plate (click, or ← / →).');
    showBriefing(this, this.index, () => {
      this.started = true;
      this.advance();
    });
  }

  private buildCodePanel() {
    const g = this.add.graphics();
    const h = CODE.length * LINE_H + 56;
    g.fillStyle(0x120a08, 0.85).fillRoundedRect(CODE_X - 14, CODE_Y - 8, 352, h, 16);
    g.lineStyle(2, C.gold, 0.6).strokeRoundedRect(CODE_X - 14, CODE_Y - 8, 352, h, 16);
    text(this, CODE_X, CODE_Y + 2, "CHEF'S RECIPE", 16, '#ffc93c', { fontStyle: 'bold' });
    this.codeHighlight = this.add.graphics();
    CODE.forEach((line, i) => {
      this.add.text(CODE_X, this.codeY(i), line, { fontFamily: MONO, fontSize: '16px', color: '#e8dcc8' });
    });
    const below = CODE_Y + h + 4;
    this.statsText = text(this, CODE_X - 4, below, 'Comparisons: 0', 18, '#7fe0d4', { fontStyle: 'bold' });
    this.nowText = text(this, CODE_X - 4, below + 30, '', 17, '#fff4e0', { wordWrap: { width: 340 }, lineSpacing: 4 });
  }

  private codeY(line: number) {
    return CODE_Y + 30 + line * LINE_H;
  }

  private highlight(...lines: number[]) {
    const g = this.codeHighlight.clear();
    for (const l of lines) g.fillStyle(C.gold, 0.28).fillRoundedRect(CODE_X - 8, this.codeY(l) - 3, 340, LINE_H - 2, 6);
  }

  /** x of array slot i on tree row d: slots are spread apart by every split made at or above d. */
  private x(i: number, d: number) {
    let gaps = 0;
    for (const [mid, depth] of this.boundaries) if (mid <= i && depth <= d) gaps++;
    return this.startX + i * SPACING + gaps * GAP;
  }

  private y(d: number) {
    return TOP_Y + d * this.rowH;
  }

  protected frontPlate(side: Side) {
    const ev = this.current!;
    return this.plates.get(side === 'left' ? ev.left.id : ev.right.id)!;
  }

  protected advance() {
    const step = this.gen.next();
    if (step.done) return this.finish(step.value);
    const ev = step.value;
    switch (ev.type) {
      case 'split':
        return this.doSplit(ev);
      case 'mergeStart':
        return this.doMergeStart(ev);
      case 'compare':
        return this.beginCompare(ev);
      case 'take':
        return this.doTake(ev);
      case 'mergeEnd':
        return this.doMergeEnd(ev, ev.result);
    }
  }

  /** Current left-to-right order of plates (by x, then row), used to find a span's plates. */
  private orderAt(depth: number): Plate[] {
    const row = [...this.plates.values()].filter((p) => Math.abs(p.y - this.y(depth)) < 1);
    return row.sort((a, b) => a.x - b.x);
  }

  private doSplit(ev: Span) {
    this.highlight(2, 3, 4);
    this.nowText.setText(`Chef splits ${ev.hi - ev.lo} plates into ${ev.mid - ev.lo} + ${ev.hi - ev.mid}.`);
    sfx.chop();
    // plates of this span currently sit on row `depth`, in slots lo..hi
    const row = this.orderAt(ev.depth).filter((p) => {
      const slot = this.slotOf(p, ev.depth);
      return slot >= ev.lo && slot < ev.hi;
    });
    const cutX = (this.x(ev.mid - 1, ev.depth + 1) + this.x(ev.mid, ev.depth + 1)) / 2;
    const slash = this.add.graphics().setDepth(20);
    slash.lineStyle(5, 0xffffff, 1).lineBetween(cutX + 10, this.y(ev.depth) - 46, cutX - 10, this.y(ev.depth) + 46);
    this.tweens.add({ targets: slash, alpha: 0, duration: 400, onComplete: () => slash.destroy() });
    row.forEach((p, k) => {
      const slot = ev.lo + k;
      this.tweens.add({
        targets: p,
        x: this.x(slot, ev.depth + 1),
        y: this.y(ev.depth + 1),
        duration: 320,
        delay: 120 + k * 25,
        ease: 'Back.easeOut',
      });
    });
    this.time.delayedCall(560 + row.length * 25, () => this.advance());
  }

  private slotOf(p: Plate, depth: number) {
    let best = 0;
    let bestDist = Infinity;
    for (let i = 0; i < this.n; i++) {
      const d = Math.abs(this.x(i, depth) - p.x);
      if (d < bestDist) {
        bestDist = d;
        best = i;
      }
    }
    return best;
  }

  private doMergeStart(ev: Span) {
    this.highlight(5, 7);
    this.nowText.setText(`Merge time! Left tray: ${ev.mid - ev.lo} plate(s), right tray: ${ev.hi - ev.mid}.`);
    const g = this.trays.clear();
    this.trayLabels.forEach((t) => t.destroy());
    this.trayLabels = [];
    const cd = ev.depth + 1;
    const box = (lo: number, hi: number, d: number) => ({
      x: this.x(lo, d) - 44,
      y: this.y(d) - 46,
      w: this.x(hi - 1, d) - this.x(lo, d) + 88,
      h: 92,
    });
    const l = box(ev.lo, ev.mid, cd);
    const r = box(ev.mid, ev.hi, cd);
    const t = box(ev.lo, ev.hi, ev.depth);
    g.fillStyle(C.teal, 0.22).fillRoundedRect(l.x, l.y, l.w, l.h, 14);
    g.lineStyle(3, C.teal, 0.9).strokeRoundedRect(l.x, l.y, l.w, l.h, 14);
    g.fillStyle(C.orange, 0.22).fillRoundedRect(r.x, r.y, r.w, r.h, 14);
    g.lineStyle(3, C.orange, 0.9).strokeRoundedRect(r.x, r.y, r.w, r.h, 14);
    g.lineStyle(3, 0xffffff, 0.45).strokeRoundedRect(t.x, t.y, t.w, t.h, 14);
    for (let i = ev.lo; i < ev.hi; i++) g.lineStyle(2, 0xffffff, 0.25).strokeCircle(this.x(i, ev.depth), this.y(ev.depth), 30);
    this.trayLabels.push(
      text(this, l.x + 8, l.y - 20, 'L', 16, '#7fe0d4', { fontStyle: 'bold' }),
      text(this, r.x + r.w - 8, r.y - 20, 'R', 16, '#f6b073', { fontStyle: 'bold' }).setOrigin(1, 0),
    );
    this.time.delayedCall(350, () => this.advance());
  }

  protected beginCompare(ev: CompareEvent) {
    this.highlight(8, 9);
    const { value: a } = ev.left;
    const { value: b } = ev.right;
    this.nowText.setText(
      a === b ? `Compare the fronts: ${a} = ${b}, a tie! Which tray goes first?` : `Compare the fronts: ${a} vs ${b}. Which is cheaper?`,
    );
    super.beginCompare(ev);
  }

  protected onCorrect(ev: CompareEvent) {
    this.statsText.setText(`Comparisons: ${this.stats.comparisons}`);
    this.highlight(ev.expected === 'left' ? 10 : 11);
  }

  private doTake(ev: TakeEvent) {
    const p = this.plates.get(ev.item.id)!;
    if (ev.forced) {
      this.highlight(12);
      this.nowText.setText(`${ev.side === 'left' ? 'Right' : 'Left'} tray is empty: leftovers slide over, no comparing needed.`);
      sfx.slide(ev.item.value);
    } else {
      sfx.pick(ev.item.value);
    }
    p.setDepth(10);
    this.tweens.add({
      targets: p,
      x: this.x(ev.to, ev.depth),
      y: this.y(ev.depth),
      duration: ev.forced ? 200 : 260,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        p.setDepth(1);
        this.time.delayedCall(ev.forced ? 90 : 30, () => this.advance());
      },
    });
  }

  private doMergeEnd(ev: Span, result: Item[]) {
    this.trays.clear();
    this.trayLabels.forEach((t) => t.destroy());
    this.trayLabels = [];
    this.highlight(5);
    this.nowText.setText(`Merged ${result.length} plates: ${result.map((r) => r.value).join(' ≤ ')}`);
    sfx.melody(
      result.map((r) => r.value),
      0.05,
    );
    const sparks = this.add
      .particles(0, 0, 'spark', {
        x: { min: this.x(ev.lo, ev.depth) - 30, max: this.x(ev.hi - 1, ev.depth) + 30 },
        y: this.y(ev.depth) + 30,
        speedY: { min: -180, max: -60 },
        speedX: { min: -40, max: 40 },
        lifespan: 600,
        scale: { start: 0.6, end: 0 },
        tint: [C.gold, 0xffffff, C.teal],
        emitting: false,
      })
      .setDepth(30);
    sparks.explode(10 + result.length * 3);
    this.time.delayedCall(900, () => sparks.destroy());
    this.time.delayedCall(ev.depth === 0 ? 300 : 650, () => this.advance());
  }

  private finish(result: Item[]) {
    this.over = true;
    this.highlight();
    const n = this.n;
    const bound = n * Math.ceil(Math.log2(n));
    this.nowText.setText(`Sorted! ${this.stats.comparisons} comparisons (merge sort never needs more than ${bound} for ${n} plates).`);
    this.hud.say('Order up! A sorted counter plays a rising tune.', '#7fe0d4');
    this.time.delayedCall(300, () => sfx.melody(result.map((r) => r.value)));
    this.time.delayedCall(1500, () =>
      showWin(
        this,
        this.index,
        this.mistakes,
        this.demoUsed,
        `${this.stats.comparisons} comparisons · score ${this.score}\n\n`,
      ),
    );
  }
}
