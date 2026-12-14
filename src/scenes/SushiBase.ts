import Phaser from 'phaser';
import type { SortEvent, Side } from '../algorithms/mergeSort';
import { sfx } from '../game/audio';
import type { Plate } from '../game/sushiArt';
import { button, Hud, popText, W } from '../game/ui';
import { SUSHI_LEVELS, type SushiLevel } from '../levels/sushi';
import { showLose } from './sushiFlow';

export type CompareEvent = Extract<SortEvent, { type: 'compare' }>;
export type TakeEvent = Extract<SortEvent, { type: 'take' }>;

const MAX_HEARTS = 3;
const CHEERS = ['Yum!', 'Good pick!', 'Nice!', 'Purrfect!'];

/**
 * Shared rules for every Sushi Coast level: the algorithm generator asks a
 * question (`compare`), the player picks a side, we check it against the
 * algorithm's `expected` answer. Hearts, combo, score and demo live here.
 */
export abstract class SushiBase extends Phaser.Scene {
  protected index = 0;
  protected hud!: Hud;
  protected current: CompareEvent | null = null;
  protected started = false;
  protected over = false;
  protected hearts = MAX_HEARTS;
  protected score = 0;
  protected combo = 0;
  protected mistakes = 0;
  protected demo = false;
  protected demoUsed = false;
  private demoTimer?: Phaser.Time.TimerEvent;

  /** The plate the player would take for this side right now. */
  protected abstract frontPlate(side: Side): Plate;
  /** Pull steps from the algorithm until one needs the player. */
  protected abstract advance(): void;

  protected get levelData(): SushiLevel {
    return SUSHI_LEVELS[this.index];
  }

  protected resetState(index: number) {
    this.index = index;
    this.current = null;
    this.started = false;
    this.over = false;
    this.hearts = MAX_HEARTS;
    this.score = 0;
    this.combo = 0;
    this.mistakes = 0;
    this.demo = false;
    this.demoUsed = false;
    this.demoTimer = undefined;
  }

  protected createHud() {
    this.hud = new Hud(this, `${this.index + 1}. ${this.levelData.title}`, MAX_HEARTS, () =>
      this.scene.start('SushiCoast'),
    );
  }

  protected setupControls(demoX = W - 120, demoY = 660) {
    const kb = this.input.keyboard!;
    kb.on('keydown-LEFT', () => this.choose('left'));
    kb.on('keydown-A', () => this.choose('left'));
    kb.on('keydown-RIGHT', () => this.choose('right'));
    kb.on('keydown-D', () => this.choose('right'));
    const demoBtn = button(
      this,
      demoX,
      demoY,
      'Watch chef',
      () => {
        this.demo = !this.demo;
        if (this.demo) this.demoUsed = true;
        (demoBtn.list[1] as Phaser.GameObjects.Text).setText(this.demo ? 'Stop demo' : 'Watch chef');
        if (this.demo) this.scheduleDemo();
      },
      { w: 180, h: 46, size: 18, fill: 0x5a3424 },
    );
  }

  protected beginCompare(ev: CompareEvent) {
    this.current = ev;
    this.frontPlate('left').setHighlight(true);
    this.frontPlate('right').setHighlight(true);
    if (this.demo) this.scheduleDemo();
  }

  protected scheduleDemo() {
    this.demoTimer?.remove();
    const ev = this.current;
    if (!ev) return;
    this.demoTimer = this.time.delayedCall(700, () => {
      if (this.demo && this.current === ev) this.choose(ev.expected, true);
    });
  }

  /** Route a plate click to a side, if it is one of the two front plates. */
  protected clickPlate(p: Plate) {
    if (!this.current) return;
    if (p.item.id === this.current.left.id) return this.choose('left');
    if (p.item.id === this.current.right.id) return this.choose('right');
    this.hud.say('Only the two glowing FRONT plates can be taken!', '#ffc93c');
  }

  protected choose(side: Side, fromDemo = false) {
    const ev = this.current;
    if (!ev || !this.started || this.over) return;
    if (this.demo && !fromDemo) return;
    if (side !== ev.expected) return this.mistake(side, ev);

    const picked = this.frontPlate(side);
    this.frontPlate('left').setHighlight(false);
    this.frontPlate('right').setHighlight(false);
    this.current = null;
    this.reward(picked.x, picked.y - 50);
    const tie = ev.left.value === ev.right.value;
    this.hud.say(tie ? 'Tie → left first. That keeps the sort stable!' : CHEERS[this.combo % CHEERS.length]);
    this.onCorrect(ev);
    this.advance();
  }

  protected onCorrect(_ev: CompareEvent) {}
  protected onMistake() {}

  protected mistake(side: Side | 'timeout', ev: CompareEvent) {
    if (side !== 'timeout') this.frontPlate(side).shake();
    const a = ev.left.value;
    const b = ev.right.value;
    let msg: string;
    if (side === 'timeout') msg = 'Too slow! The customer is getting hungry…';
    else if (a === b) msg = `It's a tie (${a} = ${b}). House rule: ties go LEFT.`;
    else msg = `${Math.max(a, b)} costs more than ${Math.min(a, b)}. Take the cheaper one!`;
    this.penalize(msg, side === 'timeout' ? 'Too slow!' : 'Too many wrong plates.');
  }

  /** Any wrong move: lose a heart, break the combo, explain why. */
  protected penalize(msg: string, loseReason = 'Too many wrong moves.') {
    this.mistakes++;
    this.combo = 0;
    this.hud.setCombo(0);
    this.hearts--;
    this.hud.setHearts(this.hearts);
    sfx.wrong();
    this.cameras.main.shake(180, 0.006);
    this.hud.say(msg, '#ff8080');
    this.onMistake();
    if (this.hearts <= 0) {
      this.over = true;
      this.current = null;
      this.time.delayedCall(500, () => showLose(this, this.index, loseReason));
    }
  }

  /** Reward a correct move: combo, score, floating points. */
  protected reward(x: number, y: number) {
    this.combo++;
    const gained = 10 + 2 * Math.min(this.combo, 10);
    this.score += gained;
    this.hud.setScore(this.score);
    this.hud.setCombo(this.combo);
    popText(this, x, y, `+${gained}`);
  }
}
