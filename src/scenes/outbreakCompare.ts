import Phaser from 'phaser';
import { bfs, dfs, type NodeId, runSearch, type SearchResult } from '../algorithms/graphSearch';
import { button, H, text, W } from '../game/ui';
import { Z } from '../game/zombieArt';
import { zsfx } from '../game/zombieAudio';
import { type City, cityGraph } from '../levels/zombie';

const PANEL_W = 580;
const PANEL_H = 430;
const TOP = 110;

/**
 * After the DFS level: replay BFS and DFS on the same town side by side, one
 * infection per beat, so the ring shape and the tunnel shape can be compared.
 */
export function showCompare(scene: Phaser.Scene, city: City, start: NodeId, onDone: () => void) {
  const g = cityGraph(city);
  const runs: [string, string, number, SearchResult][] = [
    ['BFS · queue', 'rings: nearest first', Z.queue, runSearch(bfs(g, start)).result],
    ['DFS · stack', 'one tunnel, then backtrack', Z.stack, runSearch(dfs(g, start)).result],
  ];
  const root = scene.add.container(0, 0).setDepth(800);
  root.add(scene.add.rectangle(W / 2, H / 2, W, H, 0x02040c, 0.92).setInteractive());
  root.add(
    text(scene, W / 2, 62, 'Same town, two outbreaks', 34, '#c8ffd0', { fontStyle: 'bold' }).setOrigin(0.5),
  );

  const xs = city.buildings.map((b) => b.x);
  const ys = city.buildings.map((b) => b.y);
  const minX = Math.min(...xs);
  const minY = Math.min(...ys);
  const scale = Math.min((PANEL_W - 90) / (Math.max(...xs) - minX), (PANEL_H - 190) / (Math.max(...ys) - minY));

  const panels = runs.map(([title, sub, color, result], p) => {
    const px = 40 + p * (PANEL_W + 40);
    const at = (id: NodeId) => {
      const b = city.buildings.find((x) => x.id === id)!;
      return { x: px + 45 + (b.x - minX) * scale, y: TOP + 90 + (b.y - minY) * scale };
    };
    const bg = scene.add.graphics();
    bg.fillStyle(Z.panel, 1).fillRoundedRect(px, TOP, PANEL_W, PANEL_H, 18);
    bg.lineStyle(3, color, 0.9).strokeRoundedRect(px, TOP, PANEL_W, PANEL_H, 18);
    bg.lineStyle(8, Z.street, 1);
    for (const [a, b] of g.edges) bg.lineBetween(at(a).x, at(a).y, at(b).x, at(b).y);
    const live = scene.add.graphics();
    const head = text(scene, px + 20, TOP + 14, title, 24, '#ffffff', { fontStyle: 'bold' });
    const subT = text(scene, px + PANEL_W - 20, TOP + 20, sub, 17, '#9fb3d9').setOrigin(1, 0);
    const dots = new Map<NodeId, Phaser.GameObjects.Arc>();
    const parts: Phaser.GameObjects.GameObject[] = [bg, live, head, subT];
    for (const b of city.buildings) {
      const { x, y } = at(b.id);
      const dot = scene.add.circle(x, y, 20, 0x2a3350).setStrokeStyle(3, 0xffffff, 0.7);
      dots.set(b.id, dot);
      parts.push(dot, text(scene, x, y, b.id, 18, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5));
    }
    const orderText = text(scene, px + 20, TOP + PANEL_H - 44, '', 20, '#c8ffd0', { fontStyle: 'bold', fontFamily: 'monospace' });
    parts.push(orderText);
    root.add(parts);
    return { result, at, live, dots, orderText, color };
  });

  const n = runs[0][3].order.length;
  let k = 0;
  const step = () => {
    for (const p of panels) {
      const id = p.result.order[k];
      const from = p.result.parent[id];
      if (from) {
        p.live.lineStyle(7, Z.slime, 1).lineBetween(p.at(from).x, p.at(from).y, p.at(id).x, p.at(id).y);
      }
      const dot = p.dots.get(id)!;
      dot.setFillStyle(Z.slimeDark).setStrokeStyle(4, Z.slime, 1);
      scene.tweens.add({ targets: dot, scale: { from: 1.5, to: 1 }, duration: 260, ease: 'Back.easeOut' });
      const label = text(scene, p.at(id).x + 20, p.at(id).y - 30, `${k}`, 15, '#06210f', {
        fontStyle: 'bold',
        backgroundColor: '#5dff7a',
        padding: { x: 5, y: 1 },
      }).setOrigin(0.5);
      root.add(label);
      p.orderText.setText(p.result.order.slice(0, k + 1).join(' '));
    }
    zsfx.infect(k);
    k++;
    if (k < n) scene.time.delayedCall(650, step);
    else finish();
  };
  const finish = () => {
    const depths = panels[0].result.depth;
    const rings: string[] = [];
    for (const id of panels[0].result.order) (rings[depths[id]] = rings[depths[id]] ? `${rings[depths[id]]} ${id}` : id);
    const caption = text(
      scene,
      W / 2,
      TOP + PANEL_H + 24,
      `BFS went ring by ring: ${rings.join(' | ')}.   DFS dug ${panels[1].result.order.join(' ')} and backtracked at each dead end.`,
      18,
      '#dbe6ff',
      { wordWrap: { width: W - 120 }, align: 'center' },
    ).setOrigin(0.5, 0);
    const btn = button(scene, W / 2, H - 40, 'Continue ▶', () => {
      root.destroy();
      onDone();
    }, { w: 220, h: 48, fill: Z.slimeDark });
    root.add([caption, btn]);
  };
  scene.time.delayedCall(500, step);
}
