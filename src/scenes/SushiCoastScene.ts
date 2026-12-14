import Phaser from 'phaser';
import { sfx } from '../game/audio';
import { getStars, isUnlocked } from '../game/progress';
import { button, C, restaurantBackdrop, text, W } from '../game/ui';
import { SUSHI_LEVELS } from '../levels/sushi';
import { startLevel } from './sushiFlow';

/** Level select for the merge sort land. */
export class SushiCoastScene extends Phaser.Scene {
  constructor() {
    super('SushiCoast');
  }

  create() {
    this.cameras.main.fadeIn(250, 0, 0, 0);
    restaurantBackdrop(this);
    text(this, W / 2, 70, 'SUSHI COAST', 56, '#fff4e0', { fontStyle: 'bold', stroke: '#2b1a12', strokeThickness: 8 }).setOrigin(0.5);
    text(this, W / 2, 122, 'Land of MERGE SORT · learn the merge on the belts, then cook a full sort', 20, '#ffd9a8').setOrigin(0.5);
    button(this, 90, 40, '◀ Map', () => this.scene.start('WorldMap'), { w: 130, h: 44, size: 18, fill: 0x5a3424 });

    const ids = SUSHI_LEVELS.map((l) => l.id);
    SUSHI_LEVELS.forEach((level, i) => {
      const cx = 260 + (i % 3) * 380;
      const cy = 300 + Math.floor(i / 3) * 240;
      const unlocked = isUnlocked(ids, i);
      const stars = getStars(level.id);
      const c = this.add.container(cx, cy);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.35).fillRoundedRect(-160, -92, 320, 196, 22);
      g.fillStyle(unlocked ? C.cream : 0x8a7a6a, 1).fillRoundedRect(-160, -100, 320, 196, 22);
      g.fillStyle(unlocked ? C.red : 0x5a4a3a, 1).fillCircle(-110, -52, 30);
      c.add(g);
      c.add(text(this, -110, -52, `${i + 1}`, 30, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      c.add(text(this, -66, -66, level.title, 26, '#2b1a12', { fontStyle: 'bold' }));
      const isRush = level.mode === 'rush';
      const tag = this.add.graphics();
      tag.fillStyle(isRush ? C.teal : C.orange, 1).fillRoundedRect(-66, -30, isRush ? 120 : 160, 28, 10);
      c.add(tag);
      c.add(text(this, -58, -26, isRush ? 'Merge Rush' : 'Full Merge Sort', 16, '#ffffff', { fontStyle: 'bold' }));
      const detail =
        level.mode === 'rush'
          ? `${level.leftCount} + ${level.rightCount} plates${level.patience ? ' · timer' : ''}${level.ties ? ' · ties' : ''}`
          : `${level.size} plates${level.ties ? ' · ties' : ''}`;
      c.add(text(this, -136, 14, detail, 17, '#6b4a34'));
      for (let s = 0; s < 3; s++) {
        const star = this.add.image(-90 + s * 46, 62, 'star').setScale(0.6);
        if (s >= stars) star.setTint(0x6b5a4a).setAlpha(0.35);
        c.add(star);
      }
      if (!unlocked) {
        const lock = this.add.graphics();
        lock.fillStyle(0x2b1a12, 1).fillRoundedRect(100, 30, 40, 34, 6);
        lock.lineStyle(6, 0x2b1a12, 1).beginPath().arc(120, 30, 13, Math.PI, 0).strokePath();
        c.add(lock);
      }
      c.setSize(320, 196);
      c.setInteractive({ useHandCursor: unlocked });
      c.on('pointerover', () => unlocked && this.tweens.add({ targets: c, scale: 1.05, duration: 100 }));
      c.on('pointerout', () => this.tweens.add({ targets: c, scale: 1, duration: 100 }));
      c.on('pointerdown', () => {
        if (!unlocked) {
          sfx.wrong();
          this.tweens.add({ targets: c, x: cx + 8, duration: 50, yoyo: true, repeat: 2 });
          return;
        }
        sfx.click();
        startLevel(this, i);
      });
    });
  }
}
