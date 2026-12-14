import Phaser from 'phaser';
import { sfx } from '../game/audio';
import { button, C, H, text, W } from '../game/ui';

interface Island {
  key: 'sushi' | 'zombie' | 'volcano' | 'pivot' | 'bubble' | 'lantern';
  name: string;
  algo: string;
  x: number;
  y: number;
  open: boolean;
}

/** Scene each open island leads to. */
const LAND_SCENE: Partial<Record<Island['key'], string>> = { sushi: 'SushiCoast', zombie: 'ZombieLab' };

const ISLANDS: Island[] = [
  { key: 'sushi', name: 'Sushi Coast', algo: 'Merge Sort', x: 300, y: 520, open: true },
  { key: 'zombie', name: 'Zombie Outbreak Lab', algo: 'BFS & DFS', x: 250, y: 250, open: true },
  { key: 'volcano', name: 'Heap Volcano', algo: 'Heaps & Heapsort', x: 690, y: 290, open: false },
  { key: 'lantern', name: 'Lantern Dungeon', algo: 'Graphs & Pathfinding', x: 1070, y: 230, open: false },
  { key: 'pivot', name: 'Pivot City', algo: 'Quicksort', x: 1050, y: 500, open: false },
  { key: 'bubble', name: 'Bubble Beats Bay', algo: 'Bubble Sort', x: 680, y: 540, open: false },
];

export class WorldMapScene extends Phaser.Scene {
  constructor() {
    super('WorldMap');
  }

  create() {
    const sea = this.add.graphics();
    sea.fillGradientStyle(0x2386c8, 0x2386c8, 0x0d3b66, 0x0d3b66, 1).fillRect(0, 0, W, H);

    // twinkling waves
    for (let i = 0; i < 40; i++) {
      const wx = Phaser.Math.Between(20, W - 20);
      const wy = Phaser.Math.Between(140, H - 20);
      const wave = this.add.graphics();
      wave.lineStyle(2, 0xffffff, 0.5).beginPath().arc(wx, wy, 10, Math.PI * 1.15, Math.PI * 1.85).strokePath();
      this.tweens.add({
        targets: wave,
        alpha: { from: 0.1, to: 0.8 },
        duration: Phaser.Math.Between(900, 2000),
        yoyo: true,
        repeat: -1,
        delay: Phaser.Math.Between(0, 1500),
      });
    }

    // drifting clouds
    for (let i = 0; i < 4; i++) {
      const cloud = this.add.graphics();
      cloud.fillStyle(0xffffff, 0.55).fillEllipse(0, 0, 120, 40).fillEllipse(-35, -12, 70, 40).fillEllipse(30, -16, 80, 46);
      cloud.setPosition(Phaser.Math.Between(0, W), Phaser.Math.Between(120, 640));
      this.tweens.add({
        targets: cloud,
        x: cloud.x + W + 200,
        duration: Phaser.Math.Between(40000, 70000),
        repeat: -1,
        onRepeat: () => cloud.setX(-150),
      });
    }

    ISLANDS.forEach((isl) => this.drawIsland(isl));


    const title = text(this, W / 2, 62, 'ALGORITHMIA', 72, '#fff4e0', {
      fontStyle: 'bold',
      stroke: '#0d3b66',
      strokeThickness: 10,
    }).setOrigin(0.5);
    title.setShadow(0, 6, '#00000066', 4, false, true);
    text(this, W / 2, 118, 'a world where algorithms come alive', 22, '#cfe9ff', { fontStyle: 'italic' }).setOrigin(0.5);

    const mute = button(
      this,
      W - 70,
      40,
      sfx.muted ? 'Sound: off' : 'Sound: on',
      () => {
        const m = sfx.toggleMute();
        (mute.list[1] as Phaser.GameObjects.Text).setText(m ? 'Sound: off' : 'Sound: on');
      },
      { w: 120, h: 38, size: 16, fill: 0x0d3b66 },
    );
  }

  private drawIsland(isl: Island) {
    const c = this.add.container(isl.x, isl.y);
    const g = this.add.graphics();
    g.fillStyle(0x7fd3ff, 0.35).fillEllipse(0, 28, 300, 160);
    g.fillStyle(0xf2d49b, 1).fillEllipse(0, 24, 260, 130);
    const grass = { volcano: 0x6b8f3a, lantern: 0x4d5b47, zombie: 0x2e3b4f } as Partial<Record<Island['key'], number>>;
    g.fillStyle(grass[isl.key] ?? 0x58b368, 1).fillEllipse(0, 14, 210, 96);
    c.add(g);
    c.add(this.drawIcon(isl.key));

    const ribbon = this.add.graphics();
    ribbon.fillStyle(isl.open ? (isl.key === 'zombie' ? 0x2f9e4a : C.red) : 0x3b4a5a, 1).fillRoundedRect(-120, 64, 240, 58, 14);
    c.add(ribbon);
    c.add(text(this, 0, 80, isl.name, 22, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    c.add(text(this, 0, 105, isl.algo, 16, '#ffe9c4').setOrigin(0.5));

    if (!isl.open) {
      const tag = this.add.graphics();
      tag.fillStyle(0x000000, 0.55).fillRoundedRect(-62, 124, 124, 28, 12);
      c.add(tag);
      c.add(text(this, 0, 138, 'coming soon', 15, '#ffffff').setOrigin(0.5));
      c.setAlpha(0.82);
    } else {
      const arrow = text(this, 0, -96, '▼ PLAY', 24, '#ffc93c', {
        fontStyle: 'bold',
        stroke: '#000',
        strokeThickness: 5,
      }).setOrigin(0.5);
      c.add(arrow);
      this.tweens.add({ targets: arrow, y: -86, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
    }

    c.setSize(260, 200);
    c.setInteractive({ useHandCursor: true });
    c.on('pointerover', () => this.tweens.add({ targets: c, scale: 1.06, duration: 120 }));
    c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 120 }));
    c.on('pointerdown', () => {
      sfx.click();
      if (isl.open) {
        this.cameras.main.fadeOut(250, 0, 0, 0);
        this.cameras.main.once('camerafadeoutcomplete', () => this.scene.start(LAND_SCENE[isl.key]!));
      } else {
        this.tweens.add({ targets: c, angle: { from: -3, to: 3 }, duration: 60, yoyo: true, repeat: 2, onComplete: () => c.setAngle(0) });
        const toast = text(this, isl.x, isl.y - 120, `${isl.name} is still being built!`, 20, '#ffffff', {
          stroke: '#000',
          strokeThickness: 5,
        }).setOrigin(0.5);
        this.tweens.add({ targets: toast, y: toast.y - 30, alpha: 0, delay: 700, duration: 600, onComplete: () => toast.destroy() });
      }
    });
  }

  private drawIcon(key: Island['key']): Phaser.GameObjects.GameObject[] {
    const g = this.add.graphics();
    switch (key) {
      case 'sushi': {
        const plate = this.add.image(-30, 0, 'plate-2').setScale(0.9);
        const sushi = this.add.image(-30, -5, 'sushi-salmon').setScale(0.8);
        const plate2 = this.add.image(34, 8, 'plate-1').setScale(0.9);
        const sushi2 = this.add.image(34, 3, 'sushi-maki').setScale(0.8);
        g.fillStyle(0xd23b2e, 1).fillRect(-80, -40, 8, 50).fillRect(-50, -40, 8, 50).fillRect(-88, -46, 54, 8);
        return [g, plate, sushi, plate2, sushi2];
      }
      case 'zombie': {
        // a tiny night town: moon, three buildings with green windows, and a zombie
        g.fillStyle(0xfff4c8, 1).fillCircle(58, -62, 14);
        g.fillStyle(0x2e3b4f, 1).fillCircle(64, -66, 12);
        g.fillStyle(0x5dff7a, 0.18).fillEllipse(-8, 10, 170, 50);
        const blocks: [number, number, number][] = [
          [-78, 40, 62],
          [-36, 34, 86],
          [6, 30, 54],
        ];
        for (const [bx, bw, bh] of blocks) {
          g.fillStyle(0x4a5a8c, 1).fillRect(bx, 20 - bh, bw, bh);
          g.fillStyle(0x161a2c, 1).fillRect(bx - 2, 20 - bh, bw + 4, 4);
          for (let wy = 28 - bh; wy < 10; wy += 13) {
            for (let wx = bx + 6; wx < bx + bw - 8; wx += 12) g.fillStyle((wx + wy) % 3 ? 0x5dff7a : 0xffe08a, 1).fillRect(wx, wy, 6, 7);
          }
        }
        g.fillStyle(0x5dff7a, 1).fillRoundedRect(-38, 14 - 86, 6, 12, 3).fillRoundedRect(-14, 14 - 86, 6, 18, 3);
        const zombie = this.add.image(62, 0, 'zombie');
        this.tweens.add({ targets: zombie, angle: { from: -7, to: 7 }, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.easeInOut' });
        return [g, zombie];
      }
      case 'volcano': {
        g.fillStyle(0x6b4430, 1).fillTriangle(-70, 30, 70, 30, 0, -70);
        g.fillStyle(0xff5a1f, 1).fillTriangle(-22, -40, 22, -40, 0, -70);
        g.fillStyle(0xffc93c, 1).fillCircle(-10, -74, 7).fillCircle(8, -82, 6);
        g.fillStyle(0x9a9a9a, 0.7).fillCircle(14, -96, 12).fillCircle(-4, -110, 15);
        return [g];
      }
      case 'pivot': {
        const heights = [50, 80, 64, 96, 58];
        heights.forEach((h, i) => {
          const bx = -62 + i * 26;
          g.fillStyle(i % 2 ? 0x6c4fd1 : 0x8e6cf0, 1).fillRect(bx, 24 - h, 22, h);
          g.fillStyle(0xffe27a, 1);
          for (let wy = 30 - h; wy < 16; wy += 14) g.fillRect(bx + 5, wy, 4, 5).fillRect(bx + 13, wy, 4, 5);
        });
        return [g];
      }
      case 'bubble': {
        for (const [bx, by, r] of [
          [-30, -10, 22],
          [10, -34, 15],
          [32, 0, 18],
          [-4, 14, 10],
        ]) {
          g.fillStyle(0xbfe8ff, 0.5).fillCircle(bx, by, r);
          g.lineStyle(2, 0xffffff, 0.9).strokeCircle(bx, by, r);
          g.fillStyle(0xffffff, 0.9).fillCircle(bx - r / 3, by - r / 3, r / 5);
        }
        return [g];
      }
      case 'lantern': {
        g.fillStyle(0xffd36b, 0.25).fillCircle(0, -40, 40);
        g.fillStyle(0x3a3a46, 1).fillRect(-26, -50, 52, 76);
        g.fillTriangle(-34, -50, 34, -50, 0, -84);
        g.fillStyle(0x1b1b22, 1).fillRoundedRect(-10, 0, 20, 26, { tl: 10, tr: 10, bl: 0, br: 0 });
        g.fillStyle(0xffd36b, 1).fillCircle(0, -26, 8);
        return [g];
      }
    }
  }
}
