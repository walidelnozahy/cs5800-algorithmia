import Phaser from 'phaser';
import { sfx } from './audio';

export const W = 1280;
export const H = 720;
export const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';
export const MONO = 'Menlo, Consolas, "DejaVu Sans Mono", monospace';

export const C = {
  cream: 0xfff4e0,
  ink: 0x2b1a12,
  red: 0xe04848,
  teal: 0x2bb3a3,
  orange: 0xf28c38,
  gold: 0xffc93c,
  wood: 0x8b5a3c,
};

type TextStyle = Phaser.Types.GameObjects.Text.TextStyle;

export function text(
  scene: Phaser.Scene,
  x: number,
  y: number,
  str: string,
  size = 24,
  color = '#fff4e0',
  extra: TextStyle = {},
): Phaser.GameObjects.Text {
  return scene.add.text(x, y, str, { fontFamily: FONT, fontSize: `${size}px`, color, ...extra });
}

export interface ButtonOpts {
  w?: number;
  h?: number;
  fill?: number;
  size?: number;
}

export function button(
  scene: Phaser.Scene,
  x: number,
  y: number,
  label: string,
  onClick: () => void,
  opts: ButtonOpts = {},
): Phaser.GameObjects.Container {
  const w = opts.w ?? 200;
  const h = opts.h ?? 54;
  const fill = opts.fill ?? C.red;
  const c = scene.add.container(x, y);
  const g = scene.add.graphics();
  g.fillStyle(0x000000, 0.35).fillRoundedRect(-w / 2, -h / 2 + 5, w, h, 14);
  g.fillStyle(fill, 1).fillRoundedRect(-w / 2, -h / 2, w, h, 14);
  g.lineStyle(3, 0xffffff, 0.3).strokeRoundedRect(-w / 2 + 2, -h / 2 + 2, w - 4, h - 4, 12);
  const t = text(scene, 0, 0, label, opts.size ?? 22, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5);
  c.add([g, t]);
  c.setSize(w, h);
  c.setInteractive({ useHandCursor: true });
  c.on('pointerover', () => scene.tweens.add({ targets: c, scale: 1.06, duration: 90 }));
  c.on('pointerout', () => scene.tweens.add({ targets: c, scale: 1, duration: 90 }));
  c.on('pointerdown', () => {
    sfx.click();
    onClick();
  });
  return c;
}

/** Colours for a modal card. Lands can pass their own; the default is the warm Sushi Coast look. */
export interface ModalTheme {
  panel: number;
  border: number;
  title: string;
  body: string;
  button: number;
  primary: number;
}

const SUSHI_MODAL: ModalTheme = { panel: C.cream, border: C.red, title: '#2b1a12', body: '#4a3020', button: C.teal, primary: C.red };

export interface ModalOpts {
  title: string;
  body: string;
  stars?: number;
  buttons: { label: string; onClick: () => void; fill?: number }[];
  theme?: ModalTheme;
}

/** A centered card that blocks the game behind it. Returns the container so callers can destroy it. */
export function modal(scene: Phaser.Scene, opts: ModalOpts): Phaser.GameObjects.Container {
  const c = scene.add.container(0, 0).setDepth(1000);
  const dim = scene.add.rectangle(W / 2, H / 2, W, H, 0x000000, 0.6).setInteractive();
  const pw = 760;
  const theme = opts.theme ?? SUSHI_MODAL;
  const title = text(scene, W / 2, 0, opts.title, 40, theme.title, { fontStyle: 'bold' }).setOrigin(0.5, 0);
  const body = text(scene, W / 2, 0, opts.body, 21, theme.body, {
    wordWrap: { width: pw - 100 },
    lineSpacing: 6,
    align: 'center',
  }).setOrigin(0.5, 0);
  const starsH = opts.stars !== undefined ? 70 : 0;
  const ph = 60 + title.height + 20 + starsH + body.height + 40 + 60 + 36;
  const top = H / 2 - ph / 2;

  const panel = scene.add.graphics();
  panel.fillStyle(0x000000, 0.35).fillRoundedRect(W / 2 - pw / 2, top + 8, pw, ph, 24);
  panel.fillStyle(theme.panel, 1).fillRoundedRect(W / 2 - pw / 2, top, pw, ph, 24);
  panel.lineStyle(6, theme.border, 1).strokeRoundedRect(W / 2 - pw / 2 + 8, top + 8, pw - 16, ph - 16, 18);

  title.setY(top + 40);
  const parts: Phaser.GameObjects.GameObject[] = [dim, panel, title];
  let y = top + 40 + title.height + 20;
  if (opts.stars !== undefined) {
    for (let i = 0; i < 3; i++) {
      const s = scene.add.image(W / 2 + (i - 1) * 70, y + 30, 'star').setScale(0);
      if (i >= opts.stars) s.setTint(0x6b5a4a).setAlpha(0.45);
      scene.tweens.add({ targets: s, scale: 1, duration: 300, delay: 250 + i * 180, ease: 'Back.easeOut' });
      parts.push(s);
    }
    y += starsH;
  }
  body.setY(y);
  parts.push(body);
  y += body.height + 40;

  const bw = 210;
  const total = opts.buttons.length * bw + (opts.buttons.length - 1) * 20;
  opts.buttons.forEach((b, i) => {
    const btn = button(scene, W / 2 - total / 2 + bw / 2 + i * (bw + 20), y + 28, b.label, b.onClick, {
      w: bw,
      fill: b.fill ?? (i === opts.buttons.length - 1 ? theme.primary : theme.button),
    });
    parts.push(btn);
  });

  c.add(parts);
  c.setAlpha(0);
  scene.tweens.add({ targets: c, alpha: 1, duration: 180 });
  return c;
}

/** Warm sushi-bar backdrop: wall gradient, wood planks, paper lanterns. */
export function restaurantBackdrop(scene: Phaser.Scene, lanterns = true) {
  const g = scene.add.graphics();
  g.fillGradientStyle(0x5a3424, 0x5a3424, 0x24140e, 0x24140e, 1).fillRect(0, 0, W, H);
  g.lineStyle(2, 0x000000, 0.12);
  for (let y = 90; y < H; y += 46) g.lineBetween(0, y, W, y);
  for (const x of lanterns ? [70, W - 70] : []) {
    g.lineStyle(2, 0x1a0f0a, 1).lineBetween(x, 56, x, 92);
    g.fillStyle(0xff7a3c, 0.12).fillCircle(x, 130, 70);
    g.fillStyle(0xd23b2e, 1).fillEllipse(x, 130, 62, 78);
    g.lineStyle(2, 0x8c1f17, 1);
    for (const dy of [-22, -8, 6, 20]) g.lineBetween(x - 28, 130 + dy, x + 28, 130 + dy);
    g.fillStyle(0x1a0f0a, 1).fillRect(x - 14, 88, 28, 8).fillRect(x - 14, 166, 28, 8);
  }
}

/** Top bar: back button, title, hearts, score. Bottom: a message line. */
export class Hud {
  private hearts: Phaser.GameObjects.Image[] = [];
  private scoreText: Phaser.GameObjects.Text;
  private comboText: Phaser.GameObjects.Text;
  private msg: Phaser.GameObjects.Text;

  constructor(
    private scene: Phaser.Scene,
    title: string,
    maxHearts: number,
    onBack: () => void,
  ) {
    const bar = scene.add.graphics().setDepth(50);
    bar.fillStyle(0x120a08, 0.75).fillRect(0, 0, W, 60);
    bar.fillStyle(C.red, 1).fillRect(0, 60, W, 4);
    button(scene, 80, 30, '◀ Back', onBack, { w: 120, h: 40, size: 18, fill: 0x5a3424 }).setDepth(51);
    text(scene, W / 2, 30, title, 28, '#fff4e0', { fontStyle: 'bold' }).setOrigin(0.5).setDepth(51);
    for (let i = 0; i < maxHearts; i++) {
      this.hearts.push(scene.add.image(W - 250 + i * 34, 30, 'heart').setDepth(51));
    }
    this.scoreText = text(scene, W - 24, 30, '0', 26, '#ffc93c', { fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setDepth(51);
    this.comboText = text(scene, W - 24, 82, '', 20, '#ffc93c', { fontStyle: 'bold' })
      .setOrigin(1, 0.5)
      .setDepth(51);
    this.msg = text(scene, W / 2, H - 32, '', 22, '#fff4e0', {
      align: 'center',
      stroke: '#000000',
      strokeThickness: 4,
    })
      .setOrigin(0.5)
      .setDepth(51);
  }

  setHearts(n: number) {
    this.hearts.forEach((h, i) => {
      const alive = i < n;
      if (!alive && h.alpha === 1) {
        this.scene.tweens.add({ targets: h, scale: 1.6, alpha: 0.2, duration: 250, yoyo: false });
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

  say(str: string, color = '#fff4e0') {
    this.msg.setText(str).setColor(color);
    this.scene.tweens.add({ targets: this.msg, scale: { from: 1.12, to: 1 }, duration: 160 });
  }
}

/** Floating "+10" style text. */
export function popText(scene: Phaser.Scene, x: number, y: number, str: string, color = '#ffc93c') {
  const t = text(scene, x, y, str, 24, color, { fontStyle: 'bold', stroke: '#000', strokeThickness: 4 })
    .setOrigin(0.5)
    .setDepth(200);
  scene.tweens.add({ targets: t, y: y - 50, alpha: 0, duration: 700, ease: 'Cubic.easeOut', onComplete: () => t.destroy() });
}

export function confetti(scene: Phaser.Scene, x: number, y: number, count = 60) {
  const e = scene.add
    .particles(x, y, 'confetti', {
      speed: { min: 200, max: 520 },
      angle: { min: 200, max: 340 },
      gravityY: 700,
      rotate: { min: 0, max: 360 },
      lifespan: 1600,
      scale: { min: 0.6, max: 1.1 },
      tint: [0xe04848, 0xffc93c, 0x2bb3a3, 0xf28c38, 0xffffff, 0x8e6cf0],
      emitting: false,
    })
    .setDepth(900);
  e.explode(count);
  scene.time.delayedCall(2000, () => e.destroy());
}
