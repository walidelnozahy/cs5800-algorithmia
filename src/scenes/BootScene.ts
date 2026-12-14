import Phaser from 'phaser';
import { makeTextures } from '../game/sushiArt';
import { makeZombieTextures } from '../game/zombieArt';

export class BootScene extends Phaser.Scene {
  constructor() {
    super('Boot');
  }

  create() {
    makeTextures(this);
    makeZombieTextures(this);
    this.scene.start('WorldMap');
  }
}
