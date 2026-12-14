import Phaser from 'phaser';
import { H, W } from './game/ui';
import { BootScene } from './scenes/BootScene';
import { MergeRushScene } from './scenes/MergeRushScene';
import { MergeSortScene } from './scenes/MergeSortScene';
import { OutbreakScene } from './scenes/OutbreakScene';
import { SushiCoastScene } from './scenes/SushiCoastScene';
import { WorldMapScene } from './scenes/WorldMapScene';
import { ZombieLabScene } from './scenes/ZombieLabScene';

const game = new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'app',
  width: W,
  height: H,
  backgroundColor: '#120a14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  scene: [BootScene, WorldMapScene, SushiCoastScene, MergeRushScene, MergeSortScene, ZombieLabScene, OutbreakScene],
});

if (import.meta.env.DEV) (window as unknown as { __game: Phaser.Game }).__game = game;
