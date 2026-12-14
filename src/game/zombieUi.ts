import Phaser from 'phaser';
import { Z } from './zombieArt';
import { button, H, type ModalTheme, text, W } from './ui';

export const LAB_MODAL: ModalTheme = {
  panel: 0x101a2e,
  border: Z.slime,
  title: '#c8ffd0',
  body: '#dbe6ff',
  button: 0x2b4a6b,
  primary: Z.slimeDark,
};

export interface LabHudOpts {
  /** Centre of the message line, and how wide it may wrap. */
  msgX?: number;
  msgY?: number;
  msgWidth?: number;
}

/** The Lab HUD: top bar with sirens, hearts and score; a wrapped message line at the bottom. */
export class LabHud {
  private hearts: Phaser.GameObjects.Image[] = [];
  private scoreText: Phaser.GameObjects.Text;
  private comboText: Phaser.GameObjects.Text;
  private msg: Phaser.GameObjects.Text;
  private lights: Phaser.GameObjects.Arc[] = [];

  constructor(
    private scene: Phaser.Scene,
    title: string,
    maxHearts: number,
    onBack: () => void,
    opts: LabHudOpts = {},
  ) {
    const bar = scene.add.graphics().setDepth(50);
    bar.fillStyle(0x050a14, 0.9).fillRect(0, 0, W, 60);
    bar.fillStyle(Z.slime, 1).fillRect(0, 60, W, 3);
    button(scene, 80, 30, '◀ Back', onBack, { w: 120, h: 40, size: 18, fill: 0x1f3a2c }).setDepth(51);
    text(scene, W / 2, 30, title, 28, '#c8ffd0', { fontStyle: 'bold' }).setOrigin(0.5).setDepth(51);
    for (const [k, color] of [Z.siren, Z.sirenBlue].entries()) {
      this.lights.push(scene.add.circle(W - 318 + k * 22, 30, 8, color, 0.35).setDepth(51));
    }
    for (let i = 0; i < maxHearts; i++) {
      this.hearts.push(scene.add.image(W - 250 + i * 34, 30, 'heart').setDepth(51));
    }
    this.scoreText = text(scene, W - 24, 30, '0', 26, '#ffd84d', { fontStyle: 'bold' }).setOrigin(1, 0.5).setDepth(51);
    this.comboText = text(scene, W - 24, 80, '', 18, '#ffd84d', { fontStyle: 'bold' }).setOrigin(1, 0.5).setDepth(51);
    this.msg = text(scene, opts.msgX ?? W / 2, opts.msgY ?? H - 32, '', 21, '#e6f0ff', {
      align: 'center',
      stroke: '#000000',
      strokeThickness: 4,
      wordWrap: { width: opts.msgWidth ?? W - 80 },
    })
      .setOrigin(0.5)
      .setDepth(51);
  }

  /** Flash the siren lights a few times. */
  siren(times = 6) {
    this.lights.forEach((l, k) => {
      this.scene.tweens.killTweensOf(l);
      l.setAlpha(0.35);
      this.scene.tweens.add({ targets: l, alpha: 1, duration: 160, delay: k * 160, yoyo: true, repeat: times });
    });
  }

  setHearts(n: number) {
    this.hearts.forEach((h, i) => {
      const alive = i < n;
      if (!alive && h.alpha === 1) {
        this.scene.tweens.add({ targets: h, scale: 1.6, alpha: 0.2, duration: 250 });
        h.setTint(0x333333);
      }
      if (alive) h.setAlpha(1).setScale(1).clearTint();
    });
  }

  setScore(n: number) {
    this.scoreText.setText(`${n}`);
  }

  setCombo(n: number) {
    this.comboText.setText(n >= 2 ? `combo ×${n}` : '');
    if (n >= 2) this.scene.tweens.add({ targets: this.comboText, scale: { from: 1.4, to: 1 }, duration: 160 });
  }

  say(str: string, color = '#e6f0ff') {
    this.msg.setText(str).setColor(color);
    this.scene.tweens.add({ targets: this.msg, scale: { from: 1.08, to: 1 }, duration: 160 });
  }
}
