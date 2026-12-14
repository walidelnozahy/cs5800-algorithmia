import type Phaser from 'phaser';
import { sfx } from '../game/audio';
import { saveStars } from '../game/progress';
import { confetti, modal, W } from '../game/ui';
import { SUSHI_LEVELS } from '../levels/sushi';

export function startLevel(scene: Phaser.Scene, index: number) {
  const level = SUSHI_LEVELS[index];
  scene.scene.start(level.mode === 'rush' ? 'MergeRush' : 'MergeSort', { index });
}

export function starsFor(mistakes: number, demoUsed: boolean): number {
  if (demoUsed) return 1;
  if (mistakes === 0) return 3;
  return mistakes <= 2 ? 2 : 1;
}

export function showBriefing(scene: Phaser.Scene, index: number, onStart: () => void) {
  const level = SUSHI_LEVELS[index];
  const m = modal(scene, {
    title: `${index + 1}. ${level.title}`,
    body: level.briefing,
    buttons: [
      { label: 'Back', onClick: () => scene.scene.start('SushiCoast') },
      {
        label: "Let's cook!",
        onClick: () => {
          m.destroy();
          onStart();
        },
      },
    ],
  });
}

export function showWin(scene: Phaser.Scene, index: number, mistakes: number, demoUsed: boolean, extra = '') {
  const level = SUSHI_LEVELS[index];
  const stars = starsFor(mistakes, demoUsed);
  saveStars(level.id, stars);
  sfx.win();
  confetti(scene, W / 2, 200);
  const hasNext = index + 1 < SUSHI_LEVELS.length;
  const tip = demoUsed ? '\n\n(You watched the chef, so this counts as 1 star. Try it solo for 3!)' : '';
  modal(scene, {
    title: hasNext ? 'Order up!' : 'Sushi Master!',
    stars,
    body: `${extra}${level.notes}${tip}`,
    buttons: [
      { label: 'Coast', onClick: () => scene.scene.start('SushiCoast') },
      { label: 'Replay', onClick: () => startLevel(scene, index) },
      ...(hasNext ? [{ label: 'Next ▶', onClick: () => startLevel(scene, index + 1) }] : []),
    ],
  });
}

export function showLose(scene: Phaser.Scene, index: number, reason: string) {
  sfx.lose();
  modal(scene, {
    title: 'Kitchen closed!',
    body: `${reason}\n\nThe customer stormed out. Take a breath and try again.`,
    buttons: [
      { label: 'Coast', onClick: () => scene.scene.start('SushiCoast') },
      { label: 'Try again', onClick: () => startLevel(scene, index) },
    ],
  });
}
