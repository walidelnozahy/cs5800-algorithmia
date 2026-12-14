import type Phaser from 'phaser';
import { sfx } from '../game/audio';
import { saveStars } from '../game/progress';
import { confetti, modal, W } from '../game/ui';
import { LAB_MODAL } from '../game/zombieUi';
import { ZOMBIE_LEVELS } from '../levels/zombie';
import { starsFor } from './sushiFlow';

export function startZombieLevel(scene: Phaser.Scene, index: number) {
  scene.scene.start('Outbreak', { index });
}

export function showZombieBriefing(scene: Phaser.Scene, index: number, onStart: () => void) {
  const level = ZOMBIE_LEVELS[index];
  const m = modal(scene, {
    title: `${index + 1}. ${level.title}`,
    body: level.briefing,
    theme: LAB_MODAL,
    buttons: [
      { label: 'Back', onClick: () => scene.scene.start('ZombieLab') },
      {
        label: 'Start outbreak',
        onClick: () => {
          m.destroy();
          onStart();
        },
      },
    ],
  });
}

export function showZombieWin(scene: Phaser.Scene, index: number, mistakes: number, demoUsed: boolean, extra = '') {
  const level = ZOMBIE_LEVELS[index];
  const stars = starsFor(mistakes, demoUsed);
  saveStars(level.id, stars);
  sfx.win();
  confetti(scene, W / 2, 200);
  const hasNext = index + 1 < ZOMBIE_LEVELS.length;
  const tip = demoUsed ? '\n\n(You watched the lab replay, so this counts as 1 star. Try it solo for 3!)' : '';
  modal(scene, {
    title: hasNext ? 'Lab notes' : 'Outbreak contained!',
    stars,
    body: `${extra}${level.notes}${tip}`,
    theme: LAB_MODAL,
    buttons: [
      { label: 'Lab', onClick: () => scene.scene.start('ZombieLab') },
      { label: 'Replay', onClick: () => startZombieLevel(scene, index) },
      ...(hasNext ? [{ label: 'Next ▶', onClick: () => startZombieLevel(scene, index + 1) }] : []),
    ],
  });
}

export function showZombieLose(scene: Phaser.Scene, index: number, title: string, reason: string) {
  sfx.lose();
  modal(scene, {
    title,
    body: reason,
    theme: LAB_MODAL,
    buttons: [
      { label: 'Lab', onClick: () => scene.scene.start('ZombieLab') },
      { label: 'Try again', onClick: () => startZombieLevel(scene, index) },
    ],
  });
}
