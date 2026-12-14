import Phaser from 'phaser';
import type { NodeId } from '../algorithms/graphSearch';
import { nameOf } from '../levels/zombie';
import { FONT, H, W } from './ui';

export const Z = {
  night: 0x0b1030,
  night2: 0x1a0f2e,
  panel: 0x0a1422,
  slime: 0x5dff7a,
  slimeDark: 0x2f9e4a,
  amber: 0xffb627,
  siren: 0xff4d5e,
  sirenBlue: 0x4da3ff,
  street: 0x2a3350,
  path: 0xffd84d,
  queue: 0x2bb3a3,
  stack: 0x9b6cff,
};

const BODY = [0x4a5a8c, 0x6a4f8c, 0x3f7280, 0x7a6450, 0x56689a, 0x7a5068, 0x4d7a62];

function mix(a: number, b: number, t: number): number {
  const ca = Phaser.Display.Color.IntegerToColor(a);
  const cb = Phaser.Display.Color.IntegerToColor(b);
  const r = Math.round(ca.red + (cb.red - ca.red) * t);
  const g = Math.round(ca.green + (cb.green - ca.green) * t);
  const bl = Math.round(ca.blue + (cb.blue - ca.blue) * t);
  return Phaser.Display.Color.GetColor(r, g, bl);
}

/** Draw one building into a 72×84 box (ground at y = 78). Shape depends only on its letter. */
function drawBuilding(g: Phaser.GameObjects.Graphics, id: NodeId, infected: boolean) {
  const i = id.charCodeAt(0) - 65;
  const hospital = id === 'H';
  const lab = id === 'L';
  const w = hospital ? 58 : lab ? 54 : [40, 48, 56][(i * 7) % 3];
  const h = hospital ? 56 : lab ? 46 : [42, 50, 58, 64][(i * 5) % 4];
  const x0 = 36 - w / 2;
  const y0 = 78 - h;
  let body = hospital ? 0xdfe8f0 : lab ? 0x5d6f80 : BODY[i % BODY.length];
  if (infected) body = mix(body, 0x3b8a3b, hospital ? 0.55 : 0.45);
  const dark = mix(body, 0x000000, 0.35);
  const lit = infected ? Z.slime : hospital ? 0x9fd3ff : 0xffe08a;

  g.fillStyle(0x000000, 0.35).fillEllipse(36, 79, w + 16, 10);

  // roof
  if (lab) {
    g.fillStyle(0xb9c7d6, 1).fillCircle(36, y0 + 2, 20);
    g.fillStyle(dark, 1).fillRect(34, y0 - 24, 4, 8);
    g.fillStyle(infected ? Z.slime : 0x7fe0d4, 1).fillCircle(36, y0 - 26, 4);
  } else if (!hospital && i % 3 === 1) {
    g.fillStyle(dark, 1).fillTriangle(x0 - 4, y0 + 2, x0 + w + 4, y0 + 2, 36, y0 - 16);
  } else if (!hospital && i % 3 === 2) {
    g.lineStyle(2, dark, 1).lineBetween(x0 + w - 10, y0, x0 + w - 10, y0 - 16);
    g.fillStyle(0xff4d5e, 1).fillCircle(x0 + w - 10, y0 - 17, 3);
    g.fillStyle(dark, 1).fillRect(x0 + 6, y0 - 8, 12, 8);
  }

  g.fillStyle(body, 1).fillRect(x0, y0, w, h);
  g.fillStyle(dark, 1).fillRect(x0 - 2, y0, w + 4, 5);

  if (hospital) {
    g.fillStyle(infected ? 0x2f6e2f : 0xe04848, 1).fillRect(31, y0 + 10, 10, 26).fillRect(23, y0 + 18, 26, 10);
    g.fillStyle(lit, 1).fillRect(x0 + 5, y0 + 42, 8, 7).fillRect(x0 + w - 13, y0 + 42, 8, 7);
    g.fillStyle(lit, 1).fillRect(x0 + 5, y0 + 12, 8, 7).fillRect(x0 + w - 13, y0 + 12, 8, 7);
  } else if (lab) {
    // a flask on the front
    g.fillStyle(0xe8f4ff, 1).fillRect(32, y0 + 8, 8, 10);
    g.fillStyle(0xe8f4ff, 1).fillTriangle(24, y0 + 34, 48, y0 + 34, 36, y0 + 14);
    g.fillStyle(infected ? Z.slime : 0x7fe0d4, 1).fillTriangle(28, y0 + 32, 44, y0 + 32, 36, y0 + 22);
  } else {
    const cols = Math.max(2, Math.floor((w - 12) / 13));
    const rows = Math.max(1, Math.floor((h - 22) / 13));
    const gap = (w - cols * 7) / (cols + 1);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const on = (i * 3 + r * 5 + c * 7) % 5 !== 0;
        g.fillStyle(on ? lit : 0x161a2c, on ? 1 : 0.9).fillRect(x0 + gap + c * (7 + gap), y0 + 10 + r * 13, 7, 8);
      }
    }
  }
  g.fillStyle(0x161a2c, 1).fillRoundedRect(31, 66, 10, 12, { tl: 4, tr: 4, bl: 0, br: 0 });

  if (infected) {
    // cartoon slime oozing over the roof edge
    g.fillStyle(Z.slime, 0.95);
    for (let k = 0; k < 4; k++) {
      const dx = x0 + 4 + k * ((w - 8) / 3);
      g.fillRoundedRect(dx - 3, y0, 6, 8 + ((i + k * 3) % 3) * 5, 3);
      g.fillCircle(dx, y0 + 8 + ((i + k * 3) % 3) * 5, 3.5);
    }
    g.fillRect(x0 - 2, y0, w + 4, 4);
  }
}

/** Draw every Zombie Outbreak Lab texture. Called once at boot: no image files needed. */
export function makeZombieTextures(scene: Phaser.Scene) {
  const g = scene.make.graphics({}, false);
  const gen = (key: string, w: number, h: number, draw: () => void) => {
    g.clear();
    draw();
    g.generateTexture(key, w, h);
  };

  for (let c = 65; c <= 90; c++) {
    const id = String.fromCharCode(c);
    gen(`bld-${id}`, 72, 84, () => drawBuilding(g, id, false));
    gen(`bld-${id}-z`, 72, 84, () => drawBuilding(g, id, true));
  }

  gen('zombie', 52, 58, () => {
    // arms reaching forward
    g.fillStyle(0x6fbf55, 1).fillRoundedRect(26, 34, 24, 7, 3).fillRoundedRect(24, 42, 22, 7, 3);
    // torn shirt
    g.fillStyle(0x6c4fd1, 1).fillRoundedRect(12, 33, 24, 20, 5);
    g.fillStyle(0x6c4fd1, 1).fillTriangle(12, 52, 18, 52, 15, 57).fillTriangle(24, 52, 32, 52, 28, 57);
    g.fillStyle(0x4b37a0, 1).fillRect(22, 36, 3, 14);
    // head
    g.fillStyle(0x8ad46a, 1).fillCircle(24, 20, 15);
    g.fillStyle(0x74bd57, 1).fillCircle(15, 26, 5);
    g.fillStyle(0x2f5e2a, 1).fillTriangle(12, 10, 20, 4, 20, 12).fillTriangle(20, 8, 28, 2, 29, 10).fillTriangle(27, 8, 36, 6, 33, 13);
    // goofy mismatched eyes
    g.fillStyle(0xffffff, 1).fillCircle(18, 19, 5).fillCircle(30, 18, 6.5);
    g.fillStyle(0x111111, 1).fillCircle(19, 20, 2).fillCircle(32, 19, 3);
    // stitched grin
    g.fillStyle(0x24401f, 1).fillRoundedRect(15, 27, 18, 4, 2);
    g.fillStyle(0xffffff, 1).fillRect(19, 27, 3, 3).fillRect(26, 27, 3, 3);
    g.lineStyle(1.5, 0x2f5e2a, 1).lineBetween(29, 8, 31, 13).lineBetween(31, 9, 28, 12);
  });

  gen('zglow', 140, 140, () => {
    for (let r = 68; r > 20; r -= 3) g.fillStyle(0x5dff7a, 0.045).fillCircle(70, 70, r);
  });

  gen('zring', 96, 96, () => {
    g.lineStyle(5, 0xffffff, 1).strokeCircle(48, 48, 44);
  });

  gen('barricade', 50, 26, () => {
    g.fillStyle(0x2b2b2b, 1).fillRect(6, 14, 4, 12).fillRect(40, 14, 4, 12);
    g.fillStyle(0xffffff, 1).fillRoundedRect(0, 2, 50, 14, 3);
    g.fillStyle(0xff7a1a, 1);
    for (let x = 2; x < 50; x += 12) g.fillTriangle(x, 16, x + 6, 2, x + 12, 2).fillTriangle(x, 16, x + 6, 16, x + 12, 2);
    g.fillStyle(0xffd84d, 1).fillCircle(5, 2, 3).fillCircle(45, 2, 3);
  });

  gen('fog', 64, 64, () => {
    for (let r = 32; r > 4; r -= 2) g.fillStyle(0xffffff, 0.035).fillCircle(32, 32, r);
  });

  gen('shield', 34, 38, () => {
    const pts = [
      new Phaser.Math.Vector2(17, 1),
      new Phaser.Math.Vector2(33, 7),
      new Phaser.Math.Vector2(31, 22),
      new Phaser.Math.Vector2(17, 37),
      new Phaser.Math.Vector2(3, 22),
      new Phaser.Math.Vector2(1, 7),
    ];
    g.fillStyle(0x4da3ff, 1).fillPoints(pts, true);
    g.lineStyle(3, 0xffffff, 0.9).strokePoints(pts, true);
    g.fillStyle(0xffffff, 1).fillRect(14, 9, 6, 18).fillRect(8, 15, 18, 6);
  });

  g.destroy();
}

/** Night sky, stars, moon, a faint street map, distant skyline and drifting green fog. */
export function nightBackdrop(scene: Phaser.Scene, opts: { moon?: { x: number; y: number } | null; grid?: boolean } = {}) {
  const g = scene.add.graphics();
  g.fillGradientStyle(Z.night, Z.night, Z.night2, Z.night2, 1).fillRect(0, 0, W, H);
  for (let i = 0; i < 70; i++) {
    const s = scene.add.circle(Phaser.Math.Between(0, W), Phaser.Math.Between(66, H), Phaser.Math.FloatBetween(0.6, 1.8), 0xffffff, 0.6);
    scene.tweens.add({
      targets: s,
      alpha: { from: 0.15, to: 0.8 },
      duration: Phaser.Math.Between(900, 2400),
      yoyo: true,
      repeat: -1,
      delay: Phaser.Math.Between(0, 2000),
    });
  }
  const moon = opts.moon === undefined ? { x: W - 120, y: 150 } : opts.moon;
  if (moon) {
    g.fillStyle(0xfff4c8, 0.08).fillCircle(moon.x, moon.y, 70);
    g.fillStyle(0xfff4c8, 1).fillCircle(moon.x, moon.y, 34);
    g.fillStyle(0xe8dca8, 1).fillCircle(moon.x - 10, moon.y - 6, 7).fillCircle(moon.x + 12, moon.y + 10, 5);
  }

  // distant skyline
  g.fillStyle(0x070a1c, 0.9);
  let x = 0;
  let k = 0;
  while (x < W) {
    const bw = 30 + ((k * 37) % 50);
    const bh = 40 + ((k * 53) % 90);
    g.fillRect(x, H - bh, bw, bh);
    x += bw + 4;
    k++;
  }
  if (opts.grid) {
    g.lineStyle(1, 0x5d7bff, 0.06);
    for (let gx = 0; gx < W; gx += 40) g.lineBetween(gx, 66, gx, H);
    for (let gy = 66; gy < H; gy += 40) g.lineBetween(0, gy, W, gy);
  }

  const fog = scene.add.particles(0, 0, 'fog', {
    x: { min: -40, max: W },
    y: { min: H - 140, max: H },
    speedX: { min: 6, max: 18 },
    lifespan: 9000,
    scale: { min: 2, max: 4 },
    alpha: { start: 0.4, end: 0 },
    tint: 0x5dff7a,
    frequency: 500,
  });
  fog.setAlpha(0.5);
}

export type BuildingState = 'clean' | 'queued' | 'infected';

/** A building on the city map: picture, letter badge, name, zombie and status marks. */
export class BuildingSprite extends Phaser.GameObjects.Container {
  readonly id: NodeId;
  state: BuildingState = 'clean';
  private img: Phaser.GameObjects.Image;
  private glow: Phaser.GameObjects.Image;
  private ring: Phaser.GameObjects.Image;
  private zombie: Phaser.GameObjects.Image;
  private chipBg: Phaser.GameObjects.Graphics;
  private chip: Phaser.GameObjects.Text;
  private shield?: Phaser.GameObjects.Image;
  private ringTween?: Phaser.Tweens.Tween;

  constructor(scene: Phaser.Scene, x: number, y: number, id: NodeId) {
    super(scene, x, y);
    this.id = id;
    this.glow = scene.add.image(0, 0, 'zglow').setVisible(false);
    this.ring = scene.add.image(0, 2, 'zring').setVisible(false).setScale(0.8);
    this.img = scene.add.image(0, -4, `bld-${id}`);
    const badge = scene.add.graphics();
    badge.fillStyle(0x0a1422, 1).fillCircle(-34, -34, 15);
    badge.lineStyle(3, 0xffffff, 0.85).strokeCircle(-34, -34, 15);
    const letter = scene.add
      .text(-34, -34, id, { fontFamily: FONT, fontSize: '19px', color: '#ffffff', fontStyle: 'bold' })
      .setOrigin(0.5);
    const name = scene.add
      .text(0, 46, nameOf(id), {
        fontFamily: FONT,
        fontSize: '15px',
        color: '#dbe6ff',
        fontStyle: 'bold',
        stroke: '#05070f',
        strokeThickness: 4,
      })
      .setOrigin(0.5, 0);
    this.zombie = scene.add.image(26, 20, 'zombie').setScale(0.75).setVisible(false);
    this.chipBg = scene.add.graphics().setVisible(false);
    this.chip = scene.add
      .text(34, -36, '', { fontFamily: FONT, fontSize: '14px', color: '#06210f', fontStyle: 'bold' })
      .setOrigin(0.5)
      .setVisible(false);
    this.add([this.glow, this.ring, this.img, this.zombie, badge, letter, name, this.chipBg, this.chip]);
    this.setSize(100, 112);
    scene.add.existing(this);
  }

  setInfected(on: boolean, animate = true) {
    this.state = on ? 'infected' : 'clean';
    this.img.setTexture(on ? `bld-${this.id}-z` : `bld-${this.id}`);
    this.glow.setVisible(on);
    this.zombie.setVisible(on);
    this.scene.tweens.killTweensOf(this.zombie);
    if (!on) {
      this.setChip('');
      return;
    }
    if (animate) {
      this.zombie.setScale(0);
      this.scene.tweens.add({ targets: this.zombie, scale: 0.75, duration: 320, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: this.img, scaleY: { from: 0.85, to: 1 }, duration: 260, ease: 'Back.easeOut' });
      this.scene.tweens.add({ targets: this.glow, scale: { from: 0.4, to: 1 }, alpha: { from: 1, to: 0.9 }, duration: 400 });
    }
    this.scene.tweens.add({
      targets: this.zombie,
      angle: { from: -6, to: 6 },
      duration: 700 + (this.id.charCodeAt(0) % 5) * 90,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  /** Coloured pulsing ring: amber = waiting in the queue/stack, white = current, gold = route. Null hides it. */
  setRing(color: number | null, pulse = true) {
    this.ringTween?.stop();
    this.ring.setVisible(color !== null).setScale(0.8).setAlpha(1);
    if (color === null) return;
    this.ring.setTint(color);
    if (pulse) {
      this.ringTween = this.scene.tweens.add({
        targets: this.ring,
        scale: { from: 0.78, to: 0.9 },
        alpha: { from: 1, to: 0.55 },
        duration: 520,
        yoyo: true,
        repeat: -1,
      });
    }
  }

  setChip(str: string, color = Z.slime) {
    const g = this.chipBg.clear();
    this.chip.setText(str).setVisible(!!str);
    g.setVisible(!!str);
    if (!str) return;
    const w = Math.max(26, this.chip.width + 12);
    g.fillStyle(color, 1).fillRoundedRect(34 - w / 2, -47, w, 22, 11);
    g.lineStyle(2, 0x06210f, 1).strokeRoundedRect(34 - w / 2, -47, w, 22, 11);
  }

  setShield(on: boolean) {
    if (on && !this.shield) {
      this.shield = this.scene.add.image(34, -32, 'shield');
      this.add(this.shield);
    }
    this.shield?.setVisible(on);
  }

  shake() {
    this.scene.tweens.add({ targets: this, x: this.x + 7, duration: 45, yoyo: true, repeat: 3 });
  }

  bounce() {
    this.scene.tweens.add({ targets: this, scale: { from: 1.12, to: 1 }, duration: 240, ease: 'Back.easeOut' });
  }
}
