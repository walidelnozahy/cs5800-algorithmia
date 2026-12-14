import Phaser from 'phaser';
import { type Item, type SortEvent, type Side, merge, newStats } from '../algorithms/mergeSort';
import { sfx } from '../game/audio';
import { Cat, Plate } from '../game/sushiArt';
import { C, restaurantBackdrop, text, W } from '../game/ui';
import { rushBelts, type SushiLevel } from '../levels/sushi';
import { type CompareEvent, SushiBase, type TakeEvent } from './SushiBase';
import { showBriefing, showWin } from './sushiFlow';

type RushLevel = Extract<SushiLevel, { mode: 'rush' }>;

const BELT_Y = 330;
const LEFT_FRONT = 566;
const RIGHT_FRONT = 714;
const SPACING = 82;
const OUT_Y = 585;
const OUT_SPACING = 78;

/**
 * Levels 1-3: the MERGE step on its own. Two sorted belts, one output belt,
 * the player always takes the cheaper front plate.
 */
export class MergeRushScene extends SushiBase {
  private cat!: Cat;
  private queues: Record<Side, Plate[]> = { left: [], right: [] };
  private belts!: Record<Side, Phaser.GameObjects.TileSprite>;
  private outBelt!: Phaser.GameObjects.TileSprite;
  private vsText!: Phaser.GameObjects.Text;
  private timerBar!: Phaser.GameObjects.Graphics;
  private gen!: Generator<SortEvent, Item[]>;
  private stats = newStats();
  private outCount = 0;
  private total = 0;
  private timeLeft = 0;
  private toldLeftovers = false;

  constructor() {
    super('MergeRush');
  }

  private get level() {
    return this.levelData as RushLevel;
  }

  init(data: { index: number }) {
    this.resetState(data.index);
    this.queues = { left: [], right: [] };
    this.stats = newStats();
    this.outCount = 0;
    this.toldLeftovers = false;
  }

  create() {
    restaurantBackdrop(this);
    this.createHud();

    this.cat = new Cat(this, 520, 170);
    const bubble = this.add.graphics();
    bubble.fillStyle(C.cream, 1).fillRoundedRect(590, 120, 300, 64, 18).fillTriangle(590, 140, 590, 166, 566, 160);
    text(this, 740, 152, 'Cheapest first, please!', 22, '#2b1a12', { fontStyle: 'bold' }).setOrigin(0.5);

    this.belts = {
      left: this.add.tileSprite(320, BELT_Y, 590, 60, 'belt'),
      right: this.add.tileSprite(960, BELT_Y, 590, 60, 'belt'),
    };
    this.outBelt = this.add.tileSprite(W / 2, OUT_Y, 1200, 60, 'belt');
    text(this, 60, BELT_Y - 66, 'LEFT BELT  →', 20, '#ffc93c', { fontStyle: 'bold' });
    text(this, W - 60, BELT_Y - 66, '←  RIGHT BELT', 20, '#ffc93c', { fontStyle: 'bold' }).setOrigin(1, 0);
    text(this, 60, OUT_Y - 68, 'TO THE CUSTOMER  (cheapest → priciest)', 18, '#fff4e0');
    this.vsText = text(this, W / 2, BELT_Y - 56, '', 30, '#ffffff', {
      fontStyle: 'bold',
      stroke: '#000',
      strokeThickness: 5,
    }).setOrigin(0.5);
    this.timerBar = this.add.graphics();

    const [leftVals, rightVals] = rushBelts(this.level.leftCount, this.level.rightCount, this.level.ties);
    const leftItems = leftVals.map((value, i) => ({ id: i, value }));
    const rightItems = rightVals.map((value, i) => ({ id: 100 + i, value }));
    this.total = leftItems.length + rightItems.length;
    for (const side of ['left', 'right'] as Side[]) {
      (side === 'left' ? leftItems : rightItems).forEach((item, k) => {
        const p = new Plate(this, this.slotX(side, k), BELT_Y, item);
        p.setInteractive({ useHandCursor: true });
        p.on('pointerdown', () => this.clickPlate(p));
        this.queues[side].push(p);
      });
    }
    this.gen = merge(leftItems, rightItems, { lo: 0, mid: leftItems.length, hi: this.total, depth: 0 }, this.stats);

    this.setupControls();
    this.hud.say('Take the cheaper FRONT plate:  click it, or press  ←  /  →');
    showBriefing(this, this.index, () => {
      this.started = true;
      this.advance();
    });
  }

  protected frontPlate(side: Side) {
    return this.queues[side][0];
  }

  private slotX(side: Side, k: number) {
    return side === 'left' ? LEFT_FRONT - k * SPACING : RIGHT_FRONT + k * SPACING;
  }

  private outX(k: number) {
    return W / 2 - ((this.total - 1) * OUT_SPACING) / 2 + k * OUT_SPACING;
  }

  protected advance() {
    for (;;) {
      const step = this.gen.next();
      if (step.done) return this.finish(step.value);
      const ev = step.value;
      if (ev.type === 'compare') return this.beginCompare(ev);
      if (ev.type === 'take') return this.animateTake(ev, () => this.advance());
    }
  }

  protected beginCompare(ev: CompareEvent) {
    this.timeLeft = this.level.patience;
    this.vsText.setText(`${ev.left.value}  ?  ${ev.right.value}`);
    this.cat.setMood('ok');
    super.beginCompare(ev);
  }

  protected onCorrect(ev: CompareEvent) {
    const a = ev.left.value;
    const b = ev.right.value;
    this.vsText.setText(a < b ? `${a}  <  ${b}` : a > b ? `${a}  >  ${b}` : `${a}  =  ${b}`);
    this.cat.setMood('happy');
  }

  protected onMistake() {
    this.cat.setMood('angry');
    this.timeLeft = this.level.patience;
  }

  private animateTake(ev: TakeEvent, done: () => void) {
    const plate = this.queues[ev.side].shift()!;
    plate.setHighlight(false);
    plate.disableInteractive();
    if (ev.forced && !this.toldLeftovers) {
      this.toldLeftovers = true;
      const empty = ev.side === 'left' ? 'Right' : 'Left';
      this.hud.say(`${empty} belt is empty! The rest is already sorted, so it slides straight over.`, '#7fe0d4');
      this.vsText.setText('');
    }
    if (ev.forced) sfx.slide(ev.item.value);
    else sfx.pick(ev.item.value);

    const k = this.outCount++;
    plate.setDepth(10);
    this.tweens.chain({
      targets: plate,
      tweens: [
        { x: W / 2, y: (BELT_Y + OUT_Y) / 2, scale: 1.15, duration: ev.forced ? 110 : 150, ease: 'Quad.easeOut' },
        { x: this.outX(k), y: OUT_Y, scale: 1, duration: ev.forced ? 150 : 200, ease: 'Quad.easeIn' },
      ],
      onComplete: () => {
        plate.setDepth(1);
        this.time.delayedCall(ev.forced ? 70 : 20, done);
      },
    });
    // the belt carries the rest forward
    this.queues[ev.side].forEach((p, i) =>
      this.tweens.add({ targets: p, x: this.slotX(ev.side, i), duration: 220, ease: 'Sine.easeInOut' }),
    );
    const belt = this.belts[ev.side];
    const dir = ev.side === 'left' ? -1 : 1;
    this.tweens.add({ targets: belt, tilePositionX: belt.tilePositionX + dir * SPACING, duration: 220 });
    this.tweens.add({ targets: this.outBelt, tilePositionX: this.outBelt.tilePositionX - 30, duration: 220 });
  }

  private finish(result: Item[]) {
    this.over = true;
    this.vsText.setText('');
    this.cat.setMood('happy');
    this.hud.say(`All ${this.total} plates in order! Listen: a sorted row plays a rising tune.`, '#7fe0d4');
    sfx.melody(result.map((x) => x.value));
    this.time.delayedCall(1300, () =>
      showWin(
        this,
        this.index,
        this.mistakes,
        this.demoUsed,
        `${this.stats.comparisons} comparisons for ${this.total} plates · score ${this.score}\n\n`,
      ),
    );
  }

  update(_time: number, delta: number) {
    const g = this.timerBar.clear();
    if (!this.level.patience || !this.current || this.over) return;
    if (!this.demo) {
      this.timeLeft -= delta / 1000;
      if (this.timeLeft <= 0) return this.mistake('timeout', this.current);
    }
    const frac = Math.max(0, this.timeLeft / this.level.patience);
    const w = 240;
    g.fillStyle(0x000000, 0.5).fillRoundedRect(W / 2 - w / 2 - 3, 405, w + 6, 18, 9);
    g.fillStyle(frac > 0.5 ? C.teal : frac > 0.25 ? C.gold : C.red, 1).fillRoundedRect(
      W / 2 - w / 2,
      408,
      w * frac,
      12,
      6,
    );
  }
}
