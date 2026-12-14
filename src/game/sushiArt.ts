import Phaser from 'phaser';
import type { Item } from '../algorithms/mergeSort';
import { FONT } from './ui';

export const SUSHI_KINDS = ['salmon', 'tuna', 'tamago', 'maki', 'ebi'] as const;

/** Plate rim colour by price tier, like a real conveyor-belt sushi bar. */
const TIERS = [
  { max: 20, color: 0x3fbf5f },
  { max: 40, color: 0x3a8ee6 },
  { max: 60, color: 0xe04848 },
  { max: 80, color: 0xffb627 },
  { max: 101, color: 0x2b2b38 },
];

export const tierOf = (value: number) => TIERS.findIndex((t) => value < t.max);

/** Draw every texture the game uses. Called once at boot: no image files needed. */
export function makeTextures(scene: Phaser.Scene) {
  const g = scene.make.graphics({}, false);
  const gen = (key: string, w: number, h: number, draw: () => void) => {
    g.clear();
    draw();
    g.generateTexture(key, w, h);
  };

  TIERS.forEach((t, i) =>
    gen(`plate-${i}`, 76, 80, () => {
      g.fillStyle(0x000000, 0.28).fillEllipse(38, 44, 70, 64);
      g.fillStyle(0xffffff, 1).fillCircle(38, 38, 34);
      g.lineStyle(8, t.color, 1).strokeCircle(38, 38, 30);
      g.lineStyle(2, 0xe6ddd0, 1).strokeCircle(38, 38, 20);
    }),
  );

  const nigiri = (fish: number, stripe: number) => () => {
    g.fillStyle(0xfafafa, 1).fillRoundedRect(8, 16, 40, 18, 8);
    g.fillStyle(fish, 1).fillRoundedRect(3, 5, 50, 19, 9);
    g.lineStyle(2, stripe, 0.9);
    for (let x = 12; x < 48; x += 9) g.lineBetween(x, 7, x - 5, 22);
  };
  gen('sushi-salmon', 56, 40, nigiri(0xff8a50, 0xffd4b8));
  gen('sushi-tuna', 56, 40, nigiri(0xd7263d, 0xf27a8a));
  gen('sushi-tamago', 56, 40, () => {
    g.fillStyle(0xfafafa, 1).fillRoundedRect(8, 16, 40, 18, 8);
    g.fillStyle(0xffd23f, 1).fillRoundedRect(3, 5, 50, 19, 6);
    g.fillStyle(0x1b2a1b, 1).fillRect(23, 3, 10, 32);
  });
  gen('sushi-maki', 56, 40, () => {
    g.fillStyle(0x1b2a1b, 1).fillCircle(28, 20, 18);
    g.fillStyle(0xfafafa, 1).fillCircle(28, 20, 13);
    g.fillStyle(0xff8a50, 1).fillCircle(26, 19, 6);
    g.fillStyle(0x5cb85c, 1).fillCircle(32, 23, 3);
  });
  gen('sushi-ebi', 56, 40, () => {
    g.fillStyle(0xfafafa, 1).fillRoundedRect(10, 16, 36, 18, 8);
    g.fillStyle(0xd7263d, 1).fillTriangle(44, 14, 55, 4, 55, 24);
    g.fillStyle(0xff9f80, 1).fillRoundedRect(3, 6, 46, 18, 9);
    g.lineStyle(2, 0xffffff, 0.8);
    for (let x = 12; x < 46; x += 8) g.lineBetween(x, 7, x, 23);
  });

  gen('glow', 110, 110, () => {
    for (let r = 54; r > 34; r -= 2) g.fillStyle(0xfff3a0, 0.07).fillCircle(55, 55, r);
  });

  gen('heart', 30, 28, () => {
    g.fillStyle(0xe04848, 1).fillCircle(8, 9, 8).fillCircle(22, 9, 8).fillTriangle(1, 12, 29, 12, 15, 27);
    g.fillStyle(0xffffff, 0.5).fillCircle(7, 7, 3);
  });

  gen('star', 64, 62, () => {
    const pts: Phaser.Math.Vector2[] = [];
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? 30 : 13;
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      pts.push(new Phaser.Math.Vector2(32 + r * Math.cos(a), 33 + r * Math.sin(a)));
    }
    g.fillStyle(0xffc93c, 1).fillPoints(pts, true);
    g.lineStyle(3, 0xc77d00, 1).strokePoints(pts, true);
  });

  gen('belt', 64, 60, () => {
    g.fillStyle(0x3a3f47, 1).fillRect(0, 0, 64, 60);
    g.fillStyle(0x4a505a, 1).fillRect(0, 8, 30, 44);
    g.fillStyle(0x9aa3ad, 1).fillRect(0, 0, 64, 6).fillRect(0, 54, 64, 6);
  });

  gen('confetti', 8, 14, () => g.fillStyle(0xffffff, 1).fillRect(0, 0, 8, 14));
  gen('spark', 10, 10, () => g.fillStyle(0xffffff, 1).fillCircle(5, 5, 5));
  g.destroy();
}

/** A plate of sushi with its price. */
export class Plate extends Phaser.GameObjects.Container {
  readonly item: Item;
  private glow: Phaser.GameObjects.Image;
  private glowTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, x: number, y: number, item: Item) {
    super(scene, x, y);
    this.item = item;
    const kind = SUSHI_KINDS[(item.id * 7 + item.value) % SUSHI_KINDS.length];
    this.glow = scene.add.image(0, 0, 'glow').setVisible(false);
    const plate = scene.add.image(0, 0, `plate-${tierOf(item.value)}`);
    const sushi = scene.add.image(0, -6, `sushi-${kind}`).setScale(0.9);
    const tagBg = scene.add.graphics();
    tagBg.fillStyle(0x2b1a12, 0.92).fillRoundedRect(-22, 12, 44, 24, 10);
    const price = scene.add
      .text(0, 24, `${item.value}`, { fontFamily: FONT, fontSize: '19px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5);
    this.add([this.glow, plate, sushi, tagBg, price]);
    this.setSize(72, 72);
    scene.add.existing(this);
  }

  setHighlight(on: boolean) {
    this.glow.setVisible(on);
    this.glowTween?.stop();
    if (on) {
      this.glowTween = this.scene.tweens.add({
        targets: this.glow,
        scale: { from: 0.9, to: 1.15 },
        alpha: { from: 1, to: 0.6 },
        duration: 450,
        yoyo: true,
        repeat: -1,
      });
    }
  }

  shake() {
    this.scene.tweens.add({ targets: this, x: this.x + 8, duration: 45, yoyo: true, repeat: 3 });
  }
}

export type Mood = 'happy' | 'ok' | 'angry';

/** A cat customer drawn with shapes. */
export class Cat extends Phaser.GameObjects.Container {
  private face: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);
    this.face = scene.add.graphics();
    this.add(this.face);
    scene.add.existing(this);
    this.setMood('ok');
    scene.tweens.add({ targets: this, y: y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
  }

  setMood(mood: Mood) {
    const g = this.face.clear();
    const fur = 0xf0a050;
    g.fillStyle(fur, 1).fillTriangle(-38, -18, -30, -58, -6, -34).fillTriangle(38, -18, 30, -58, 6, -34);
    g.fillStyle(0xffc0b0, 1).fillTriangle(-32, -26, -28, -48, -14, -34).fillTriangle(32, -26, 28, -48, 14, -34);
    g.fillStyle(fur, 1).fillCircle(0, 0, 42);
    g.fillStyle(0xd9853a, 1).fillRect(-6, -42, 4, 14).fillRect(4, -42, 4, 14);
    g.fillStyle(0xfff1e0, 1).fillEllipse(0, 16, 46, 30);
    g.fillStyle(0xe06070, 1).fillTriangle(-5, 6, 5, 6, 0, 12);
    g.lineStyle(2, 0x5a3010, 1);
    g.lineBetween(-14, 14, -40, 8).lineBetween(-14, 18, -40, 20).lineBetween(14, 14, 40, 8).lineBetween(14, 18, 40, 20);
    g.lineStyle(3, 0x2b1a12, 1);
    if (mood === 'happy') {
      g.beginPath().arc(-15, -6, 7, Math.PI, 0).strokePath();
      g.beginPath().arc(15, -6, 7, Math.PI, 0).strokePath();
      g.beginPath().arc(0, 16, 9, 0.2, Math.PI - 0.2).strokePath();
      g.fillStyle(0xff8fa0, 0.6).fillCircle(-26, 8, 6).fillCircle(26, 8, 6);
    } else if (mood === 'ok') {
      g.fillStyle(0x2b1a12, 1).fillCircle(-15, -6, 5).fillCircle(15, -6, 5);
      g.lineBetween(-6, 20, 6, 20);
    } else {
      g.lineBetween(-24, -16, -8, -8).lineBetween(24, -16, 8, -8);
      g.fillStyle(0x2b1a12, 1).fillCircle(-14, -3, 4).fillCircle(14, -3, 4);
      g.beginPath().arc(0, 26, 8, Math.PI + 0.3, -0.3).strokePath();
      g.fillStyle(0xff4040, 0.5).fillCircle(-26, 8, 7).fillCircle(26, 8, 7);
    }
  }
}
