import Phaser from 'phaser';
import { sfx } from '../game/audio';
import { getStars, isUnlocked } from '../game/progress';
import { button, text, W } from '../game/ui';
import { nightBackdrop, Z } from '../game/zombieArt';
import { ZOMBIE_LEVELS, type ZombieLevel } from '../levels/zombie';
import { startZombieLevel } from './zombieFlow';

function tagOf(level: ZombieLevel): { label: string; color: number } {
  if (level.kind === 'barricade') return { label: 'Barricades · BFS', color: 0xd9822b };
  if (level.kind === 'path') return { label: 'Shortest path', color: 0xc9a227 };
  const modes = new Set(level.rounds.map((r) => r.mode));
  if (modes.size > 1) return { label: 'BFS + DFS', color: 0x3f6fd1 };
  return modes.has('bfs') ? { label: 'BFS · queue', color: Z.queue } : { label: 'DFS · stack', color: Z.stack };
}

function detailOf(level: ZombieLevel): string {
  const base = `${level.city.buildings.length} buildings · ${level.city.streets.length} streets`;
  if (level.kind === 'barricade') return `${base}\n${level.barricades} barricades · save the Hospital`;
  if (level.kind === 'path') return `${base}\ntrace the route to the Lab`;
  if (level.random) return `${base}\n${level.rounds.length} rounds · random order`;
  return level.rounds.length > 1 ? `${base}\n${level.rounds.length} rounds` : base;
}

/** Level select for the BFS / DFS land. */
export class ZombieLabScene extends Phaser.Scene {
  constructor() {
    super('ZombieLab');
  }

  create() {
    this.cameras.main.fadeIn(250, 0, 0, 0);
    nightBackdrop(this, { moon: { x: W - 110, y: 110 } });
    text(this, W / 2, 70, 'ZOMBIE OUTBREAK LAB', 54, '#c8ffd0', {
      fontStyle: 'bold',
      stroke: '#06210f',
      strokeThickness: 8,
    }).setOrigin(0.5);
    text(this, W / 2, 122, 'Land of BFS & DFS · predict how the outbreak spreads through the city graph', 20, '#9fd3a8').setOrigin(0.5);
    button(this, 90, 40, '◀ Map', () => this.scene.start('WorldMap'), { w: 130, h: 44, size: 18, fill: 0x1f3a2c });

    const ids = ZOMBIE_LEVELS.map((l) => l.id);
    ZOMBIE_LEVELS.forEach((level, i) => {
      const cx = 260 + (i % 3) * 380;
      const cy = 300 + Math.floor(i / 3) * 240;
      const unlocked = isUnlocked(ids, i);
      const stars = getStars(level.id);
      const c = this.add.container(cx, cy);
      const g = this.add.graphics();
      g.fillStyle(0x000000, 0.4).fillRoundedRect(-160, -92, 320, 196, 22);
      g.fillStyle(unlocked ? 0x14223a : 0x1a1e28, 1).fillRoundedRect(-160, -100, 320, 196, 22);
      g.lineStyle(3, unlocked ? Z.slime : 0x3a4050, unlocked ? 0.8 : 1).strokeRoundedRect(-160, -100, 320, 196, 22);
      g.fillStyle(unlocked ? Z.slimeDark : 0x3a4050, 1).fillCircle(-112, -52, 28);
      c.add(g);
      c.add(text(this, -112, -52, `${i + 1}`, 28, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
      c.add(text(this, -72, -68, level.title, 20, unlocked ? '#e6f0ff' : '#7a8296', { fontStyle: 'bold' }));
      const tag = tagOf(level);
      const tg = this.add.graphics();
      const tagText = text(this, -64, -24, tag.label, 15, '#ffffff', { fontStyle: 'bold' }).setOrigin(0, 0.5);
      tg.fillStyle(tag.color, unlocked ? 1 : 0.4).fillRoundedRect(-72, -37, tagText.width + 16, 26, 9);
      c.add([tg, tagText]);
      c.add(text(this, -136, 0, detailOf(level), 15, unlocked ? '#9fb3d9' : '#5a6276', { lineSpacing: 3 }));
      for (let s = 0; s < 3; s++) {
        const star = this.add.image(-100 + s * 44, 68, 'star').setScale(0.55);
        if (s >= stars) star.setTint(0x3a4050).setAlpha(0.5);
        c.add(star);
      }
      if (!unlocked) {
        const lock = this.add.graphics();
        lock.fillStyle(0x9fb3d9, 1).fillRoundedRect(104, 52, 36, 30, 6);
        lock.lineStyle(5, 0x9fb3d9, 1).beginPath().arc(122, 52, 11, Math.PI, 0).strokePath();
        c.add(lock);
      } else {
        const zombie = this.add.image(122, 60, 'zombie').setScale(0.75);
        c.add(zombie);
        this.tweens.add({ targets: zombie, angle: { from: -6, to: 6 }, duration: 800 + i * 70, yoyo: true, repeat: -1 });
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
        startZombieLevel(this, i);
      });
    });
  }
}
