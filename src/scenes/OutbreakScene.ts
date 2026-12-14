import Phaser from 'phaser';
import {
  adjacency,
  type DecisionEvent,
  edgeKey,
  type Graph,
  newSearchStats,
  type NodeId,
  pathTo,
  runSearch,
  search,
  type SearchEvent,
  type SearchMode,
  type SearchResult,
  type TraceEvent,
  tracePath,
  withoutEdges,
} from '../algorithms/graphSearch';
import { sfx } from '../game/audio';
import { button, MONO, popText, text } from '../game/ui';
import { BuildingSprite, nightBackdrop, Z } from '../game/zombieArt';
import { zsfx } from '../game/zombieAudio';
import { LabHud } from '../game/zombieUi';
import { cityGraph, nameOf, type Round, ZOMBIE_LEVELS, type ZombieLevel } from '../levels/zombie';
import { showCompare } from './outbreakCompare';
import { showZombieBriefing, showZombieLose, showZombieWin } from './zombieFlow';

const MAX_HEARTS = 3;
const CHEERS = ['Spot on!', 'Called it!', 'Nice read!', 'Lab-certified!'];

// right-hand lab column
const COL_X = 892;
const COL_W = 376;
const CODE_Y = 92;
const LINE_H = 21;
const CODE_LINES = 9;
const FRONT_Y = 352;
const FRONT_H = 276;
const ITEMS_TOP = FRONT_Y + 58;
const ITEMS_BOTTOM = FRONT_Y + FRONT_H - 32;
const CHIP_X = COL_X + COL_W / 2;

const BFS_CODE = [
  'BFS(city, zero):',
  '  mark zero; queue = [zero]',
  '  while queue not empty:',
  '    b = queue.dequeue() # oldest',
  '    infect(b)',
  '    for n in streets(b), A→Z:',
  '      if n is marked: skip',
  '      mark n; queue.enqueue(n)',
];
const DFS_CODE = [
  'DFS(city, zero):',
  '  infect(zero); stack = [zero]',
  '  while stack not empty:',
  '    b = stack.top()',
  '    n = first street of b, A→Z,',
  '        not yet infected',
  '    if n exists:',
  '      infect(n); stack.push(n)',
  '    else: stack.pop() # backtrack',
];
const TRACE_CODE = [
  'route(lab):   # after BFS',
  '  b = lab',
  '  while b ≠ zero:',
  '    b = infectedBy[b]',
  '    route.add(b)',
  '  return route, reversed',
];

type Decision = DecisionEvent | TraceEvent;
type Phase = 'briefing' | 'barricade' | 'spread' | 'trace' | 'over';

/**
 * Every Zombie Outbreak Lab level. The search generator drives the outbreak;
 * at each decision event (BFS dequeue / DFS push / route trace) the player
 * clicks the building they predict, and it is checked against `expected`.
 */
export class OutbreakScene extends Phaser.Scene {
  private index = 0;
  private hud!: LabHud;
  private phase: Phase = 'briefing';
  /** The decision the game is waiting on. Read by the automated play-tests. */
  current: Decision | null = null;
  private hearts = MAX_HEARTS;
  private score = 0;
  private combo = 0;
  private mistakes = 0;
  private demo = false;
  private demoUsed = false;
  private demoTimer?: Phaser.Time.TimerEvent;
  private demoBtn!: Phaser.GameObjects.Container;

  private rounds: Round[] = [];
  private roundIdx = 0;
  private mode: SearchMode = 'bfs';
  private graph!: Graph;
  private adj = new Map<NodeId, NodeId[]>();
  private gen!: Generator<SearchEvent, SearchResult>;
  private traceGen?: Generator<TraceEvent, NodeId[]>;
  private stats = newSearchStats();
  private infectedCount = 0;
  private parent: Record<NodeId, NodeId | null> = {};
  private depth: Record<NodeId, number> = {};

  private buildings = new Map<NodeId, BuildingSprite>();
  private streetLayer!: Phaser.GameObjects.Graphics;
  private fx: Phaser.GameObjects.GameObject[] = [];
  private blocked = new Set<string>();
  private barricadeImgs = new Map<string, Phaser.GameObjects.Image>();
  private slots: Phaser.GameObjects.GameObject[] = [];

  private codeLines: Phaser.GameObjects.Text[] = [];
  private codeTitle!: Phaser.GameObjects.Text;
  private codeHighlight!: Phaser.GameObjects.Graphics;
  private statsText!: Phaser.GameObjects.Text;
  private frontPanel!: Phaser.GameObjects.Graphics;
  private frontTitle!: Phaser.GameObjects.Text;
  private frontTop!: Phaser.GameObjects.Text;
  private frontBottom!: Phaser.GameObjects.Text;
  private chips = new Map<NodeId, Phaser.GameObjects.Container>();
  private frontier: NodeId[] = [];
  private modeChip!: Phaser.GameObjects.Container;
  private roundText!: Phaser.GameObjects.Text;
  private extraUi: Phaser.GameObjects.GameObject[] = [];

  constructor() {
    super('Outbreak');
  }

  get level(): ZombieLevel {
    return ZOMBIE_LEVELS[this.index];
  }

  init(data: { index: number }) {
    this.index = data.index;
    this.phase = 'briefing';
    this.current = null;
    this.hearts = MAX_HEARTS;
    this.score = 0;
    this.combo = 0;
    this.mistakes = 0;
    this.demo = false;
    this.demoUsed = false;
    this.demoTimer = undefined;
    this.roundIdx = 0;
    this.stats = newSearchStats();
    this.buildings = new Map();
    this.fx = [];
    this.blocked = new Set();
    this.barricadeImgs = new Map();
    this.slots = [];
    this.chips = new Map();
    this.frontier = [];
    this.codeLines = [];
    this.extraUi = [];
    this.traceGen = undefined;
    this.rounds = this.pickRounds();
  }

  private pickRounds(): Round[] {
    const level = this.level;
    if (level.kind === 'barricade' || level.kind === 'path') return [{ mode: 'bfs', start: level.start }];
    if (!level.random) return level.rounds;
    const ids = level.city.buildings.map((b) => b.id);
    const rounds = Phaser.Utils.Array.Shuffle([...level.rounds]);
    return rounds.map((r) => ({ mode: r.mode, start: Phaser.Utils.Array.GetRandom(ids) }));
  }

  create() {
    this.cameras.main.fadeIn(250, 0, 0, 0);
    nightBackdrop(this, { moon: null, grid: true });
    this.hud = new LabHud(this, `${this.index + 1}. ${this.level.title}`, MAX_HEARTS, () => this.scene.start('ZombieLab'), {
      msgX: 450,
      msgY: 664,
      msgWidth: 840,
    });

    this.graph = cityGraph(this.level.city);
    this.adj = adjacency(this.graph);
    this.streetLayer = this.add.graphics();
    this.drawStreets();
    for (const b of this.level.city.buildings) {
      const s = new BuildingSprite(this, b.x, b.y, b.id).setDepth(5);
      s.setInteractive({ useHandCursor: true });
      s.on('pointerdown', () => this.choose(b.id));
      this.buildings.set(b.id, s);
    }

    this.buildBanner();
    this.buildCodePanel();
    this.buildFrontierPanel();

    this.demoBtn = button(
      this,
      CHIP_X,
      664,
      'Watch lab',
      () => {
        this.demo = !this.demo;
        if (this.demo) this.demoUsed = true;
        (this.demoBtn.list[1] as Phaser.GameObjects.Text).setText(this.demo ? 'Stop demo' : 'Watch lab');
        if (this.demo && this.current) this.scheduleDemo();
      },
      { w: 200, h: 44, size: 18, fill: 0x1f3a2c },
    );
    this.input.keyboard!.on('keydown', (e: KeyboardEvent) => {
      const id = e.key.toUpperCase();
      if (id.length === 1 && this.buildings.has(id)) this.choose(id);
    });

    const level = this.level;
    this.setMode(this.rounds[0].mode);
    if (level.kind === 'barricade') {
      this.buildings.get(level.hospital)!.setShield(true);
      this.buildings.get(level.start)!.setChip('zero', Z.amber);
    }
    if (level.kind === 'path') this.buildings.get(level.target)!.setRing(Z.path);
    this.hud.say('Predict the outbreak: click the building that gets infected next (or press its letter).');
    showZombieBriefing(this, this.index, () => {
      if (level.kind === 'barricade') this.beginBarricades();
      else this.startRound(0);
    });
  }

  // ---------------------------------------------------------------- layout

  private buildBanner() {
    this.modeChip = this.add.container(24, 76);
    const rule = this.add.container(244, 76);
    const rg = this.add.graphics();
    rg.fillStyle(0x0a1422, 0.85).fillRoundedRect(0, 0, 268, 30, 12);
    rg.lineStyle(2, 0xffffff, 0.3).strokeRoundedRect(0, 0, 268, 30, 12);
    rule.add([rg, text(this, 134, 15, 'Streets are checked A → Z', 16, '#ffffff', { fontStyle: 'bold' }).setOrigin(0.5)]);
    this.roundText = text(this, 870, 91, '', 17, '#c8ffd0', { fontStyle: 'bold' }).setOrigin(1, 0.5);
  }

  private setMode(mode: SearchMode) {
    this.mode = mode;
    this.modeChip.removeAll(true);
    const g = this.add.graphics();
    const color = mode === 'bfs' ? Z.queue : Z.stack;
    g.fillStyle(color, 1).fillRoundedRect(0, 0, 206, 30, 12);
    this.modeChip.add([
      g,
      text(this, 103, 15, mode === 'bfs' ? 'BFS · uses a QUEUE' : 'DFS · uses a STACK', 16, '#ffffff', {
        fontStyle: 'bold',
      }).setOrigin(0.5),
    ]);
    this.setCode(mode === 'bfs' ? BFS_CODE : DFS_CODE, `LAB TERMINAL · ${mode.toUpperCase()}`);
    const queue = mode === 'bfs';
    this.drawFrontierFrame(queue ? Z.queue : Z.stack);
    this.frontTitle.setText(queue ? 'QUEUE · first in, first out' : 'STACK · last in, first out').setColor(queue ? '#7fe0d4' : '#c7b0ff');
    this.frontTop.setText(queue ? '▲ front: leaves first (oldest)' : '▼▲ top: push and pop here');
    this.frontBottom.setText(queue ? '▲ back: new buildings join here' : '▬ bottom: patient zero');
  }

  private buildCodePanel() {
    const g = this.add.graphics();
    const h = 34 + CODE_LINES * LINE_H + 10;
    g.fillStyle(Z.panel, 0.9).fillRoundedRect(COL_X, CODE_Y, COL_W, h, 14);
    g.lineStyle(2, Z.slime, 0.6).strokeRoundedRect(COL_X, CODE_Y, COL_W, h, 14);
    this.codeTitle = text(this, COL_X + 14, CODE_Y + 8, '', 15, '#5dff7a', { fontStyle: 'bold' });
    this.codeHighlight = this.add.graphics();
    for (let i = 0; i < CODE_LINES; i++) {
      this.codeLines.push(this.add.text(COL_X + 14, this.codeY(i), '', { fontFamily: MONO, fontSize: '14px', color: '#dbe6ff' }));
    }
    this.statsText = text(this, COL_X + 6, CODE_Y + h + 6, '', 16, '#7fe0d4', { fontStyle: 'bold' });
  }

  private setCode(lines: string[], title: string) {
    this.codeTitle.setText(title);
    this.codeLines.forEach((t, i) => t.setText(lines[i] ?? ''));
    this.highlight();
  }

  private codeY(line: number) {
    return CODE_Y + 34 + line * LINE_H;
  }

  private highlight(...lines: number[]) {
    const g = this.codeHighlight.clear();
    for (const l of lines) g.fillStyle(Z.slime, 0.22).fillRoundedRect(COL_X + 8, this.codeY(l) - 2, COL_W - 16, LINE_H - 1, 5);
  }

  private buildFrontierPanel() {
    this.frontPanel = this.add.graphics();
    this.frontTitle = text(this, COL_X + 14, FRONT_Y + 8, '', 17, '#7fe0d4', { fontStyle: 'bold' });
    this.frontTop = text(this, CHIP_X, ITEMS_TOP - 4, '', 13, '#9fb3d9').setOrigin(0.5, 1);
    this.frontBottom = text(this, CHIP_X, ITEMS_BOTTOM + 4, '', 13, '#9fb3d9').setOrigin(0.5, 0);
  }

  private drawFrontierFrame(color: number, plain = false) {
    const g = this.frontPanel.clear();
    g.fillStyle(Z.panel, 0.9).fillRoundedRect(COL_X, FRONT_Y, COL_W, FRONT_H, 14);
    g.lineStyle(2, color, 0.7).strokeRoundedRect(COL_X, FRONT_Y, COL_W, FRONT_H, 14);
    if (plain) return;
    const l = CHIP_X - 162;
    const r = CHIP_X + 162;
    g.lineStyle(3, color, 0.5);
    if (color === Z.queue) {
      // a tube open at both ends
      g.lineBetween(l, ITEMS_TOP, l, ITEMS_BOTTOM).lineBetween(r, ITEMS_TOP, r, ITEMS_BOTTOM);
    } else {
      // a bin: closed at the bottom, open at the top
      g.lineBetween(l, ITEMS_TOP, l, ITEMS_BOTTOM).lineBetween(r, ITEMS_TOP, r, ITEMS_BOTTOM).lineBetween(l, ITEMS_BOTTOM, r, ITEMS_BOTTOM);
    }
  }

  private drawStreets() {
    const g = this.streetLayer.clear();
    for (const [a, b] of this.graph.edges) {
      const pa = this.pos(a);
      const pb = this.pos(b);
      const blocked = this.blocked.has(edgeKey(a, b));
      g.lineStyle(16, 0x05070f, 0.8).lineBetween(pa.x, pa.y, pb.x, pb.y);
      g.lineStyle(12, blocked ? 0x1a1f30 : Z.street, 1).lineBetween(pa.x, pa.y, pb.x, pb.y);
      if (!blocked) {
        // dashed centre line
        const len = Phaser.Math.Distance.Between(pa.x, pa.y, pb.x, pb.y);
        const ux = (pb.x - pa.x) / len;
        const uy = (pb.y - pa.y) / len;
        g.lineStyle(2, 0xc9d4ff, 0.35);
        for (let d = 10; d < len - 10; d += 22) g.lineBetween(pa.x + ux * d, pa.y + uy * d, pa.x + ux * (d + 10), pa.y + uy * (d + 10));
      }
    }
  }

  private pos(id: NodeId) {
    const b = this.level.city.buildings.find((x) => x.id === id)!;
    return { x: b.x, y: b.y };
  }

  // ------------------------------------------------------------- frontier

  private makeChip(id: NodeId) {
    const queue = this.mode === 'bfs';
    const c = this.add.container(CHIP_X, 0).setDepth(20);
    const g = this.add.graphics();
    g.fillStyle(queue ? 0x123a3a : 0x2a1f4a, 1).fillRoundedRect(-150, -14, 300, 28, 9);
    g.lineStyle(2, queue ? Z.queue : Z.stack, 1).strokeRoundedRect(-150, -14, 300, 28, 9);
    const img = this.add.image(-128, -1, `bld-${id}`).setScale(0.3);
    const label = text(this, -108, 0, `${id} · ${nameOf(id)}`, 16, '#ffffff', { fontStyle: 'bold' }).setOrigin(0, 0.5);
    const right = text(this, 140, 0, '', 13, queue ? '#7fe0d4' : '#c7b0ff').setOrigin(1, 0.5);
    if (queue && this.depth[id] !== undefined) right.setText(`ring ${this.depth[id]}`);
    c.add([g, img, label, right]);
    return c;
  }

  /** Lay the chips out to match `list`. Queue: index 0 is the front (top). Stack: index 0 is the bottom. */
  private renderFrontier(list: NodeId[], leaving?: { id: NodeId; toCity: boolean }) {
    const queue = this.mode === 'bfs';
    const slot = Math.min(32, (ITEMS_BOTTOM - ITEMS_TOP) / Math.max(1, list.length));
    const scale = Math.min(1, (slot - 2) / 28);
    const yOf = (k: number) => (queue ? ITEMS_TOP + slot * k + slot / 2 : ITEMS_BOTTOM - slot * k - slot / 2);
    for (const [id, chip] of this.chips) {
      if (list.includes(id)) continue;
      this.chips.delete(id);
      const to = leaving?.id === id && leaving.toCity ? this.pos(id) : { x: CHIP_X, y: ITEMS_TOP - 30 };
      this.tweens.add({
        targets: chip,
        x: to.x,
        y: to.y,
        scale: 0.3,
        alpha: 0,
        duration: 380,
        ease: 'Cubic.easeIn',
        onComplete: () => chip.destroy(),
      });
    }
    list.forEach((id, k) => {
      let chip = this.chips.get(id);
      if (!chip) {
        chip = this.makeChip(id);
        chip.setPosition(CHIP_X, queue ? ITEMS_BOTTOM + 20 : ITEMS_TOP - 30).setAlpha(0).setScale(scale);
        this.chips.set(id, chip);
      }
      this.tweens.add({ targets: chip, y: yOf(k), alpha: 1, scale, duration: 260, ease: 'Cubic.easeOut' });
    });
    this.frontier = [...list];
    if (!queue) this.markStack();
  }

  private clearFrontier() {
    for (const chip of this.chips.values()) chip.destroy();
    this.chips.clear();
    this.frontier = [];
  }

  /** DFS: the whole tunnel gets a purple ring, the top a pulsing white one. */
  private markStack() {
    const top = this.frontier[this.frontier.length - 1];
    for (const [id, b] of this.buildings) {
      if (id === top) b.setRing(0xffffff);
      else if (this.frontier.includes(id)) b.setRing(Z.stack, false);
      else if (b.state === 'infected') b.setRing(null);
    }
  }

  // ----------------------------------------------------------------- rounds

  private startRound(r: number) {
    this.roundIdx = r;
    const round = this.rounds[r];
    this.phase = 'spread';
    if (r > 0) this.resetCity();
    this.setMode(round.mode);
    this.roundText.setText(this.rounds.length > 1 ? `Round ${r + 1} / ${this.rounds.length}` : '');
    this.stats = newSearchStats();
    this.infectedCount = 0;
    this.parent = {};
    this.depth = { [round.start]: 0 };
    const g = this.blocked.size ? withoutEdges(this.graph, this.blocked) : this.graph;
    this.adj = adjacency(g);
    this.gen = search(round.mode, g, round.start, this.stats);
    this.updateStats();
    this.hud.siren();
    zsfx.siren();
    this.hud.say(
      `${round.mode.toUpperCase()} outbreak! Patient zero: ${nameOf(round.start)}. ` +
        (round.mode === 'bfs' ? 'Next infected = FRONT of the queue.' : 'Next infected = first clean street from the TOP of the stack.'),
      '#ffd84d',
    );
    this.time.delayedCall(900, () => this.advance());
  }

  private resetCity() {
    for (const b of this.buildings.values()) {
      b.setInfected(false, false);
      b.setRing(null);
      b.setChip('');
    }
    this.fx.forEach((o) => o.destroy());
    this.fx = [];
    this.clearFrontier();
  }

  private advance() {
    if (this.phase !== 'spread') return;
    const step = this.gen.next();
    if (step.done) return;
    const ev = step.value;
    switch (ev.type) {
      case 'enqueue':
        return this.doEnqueue(ev);
      case 'dequeue':
      case 'push':
        return this.beginDecision(ev);
      case 'visit':
        return this.doVisit(ev);
      case 'skip':
        return this.doSkip(ev);
      case 'pop':
        return this.doPop(ev);
      case 'done':
        return this.roundDone(ev);
    }
  }

  private doEnqueue(ev: Extract<SearchEvent, { type: 'enqueue' }>) {
    this.highlight(ev.from ? 7 : 1);
    this.depth[ev.node] = ev.depth;
    this.parent[ev.node] = ev.from;
    const b = this.buildings.get(ev.node)!;
    b.setRing(Z.amber);
    if (ev.from) {
      this.flashStreet(ev.from, ev.node, Z.amber);
      zsfx.sight();
    }
    this.renderFrontier(ev.frontier);
    this.time.delayedCall(ev.from ? 330 : 500, () => this.advance());
  }

  private beginDecision(ev: DecisionEvent) {
    const level = this.level;
    if (level.kind === 'barricade' && ev.type === 'dequeue' && ev.depth > level.cureRing) return this.cureArrives();
    // patient zero is given, not predicted
    if ((ev.type === 'push' && ev.from === null) || (ev.type === 'dequeue' && this.infectedCount === 0)) return this.resolveDecision(ev, true);
    this.current = ev;
    if (ev.type === 'dequeue') {
      this.highlight(2, 3);
    } else {
      this.highlight(3, 4, 5);
    }
    if (this.demo) this.scheduleDemo();
  }

  private scheduleDemo() {
    this.demoTimer?.remove();
    const ev = this.current;
    if (!ev) return;
    this.demoTimer = this.time.delayedCall(800, () => {
      if (this.demo && this.current === ev) this.choose(ev.expected, true);
    });
  }

  choose(id: NodeId, fromDemo = false) {
    const ev = this.current;
    if (!ev || this.phase === 'over') return;
    if (this.demo && !fromDemo) return;
    if (id !== ev.expected) return this.mistake(id, ev);
    this.current = null;
    this.combo++;
    const gained = 10 + 2 * Math.min(this.combo, 10);
    this.score += gained;
    this.hud.setScore(this.score);
    this.hud.setCombo(this.combo);
    const b = this.buildings.get(id)!;
    popText(this, b.x, b.y - 64, `+${gained}`, '#5dff7a');
    if (ev.type === 'trace') return this.doTrace(ev);
    this.hud.say(this.cheer(ev), '#c8ffd0');
    this.resolveDecision(ev, false);
  }

  private cheer(ev: DecisionEvent): string {
    const c = CHEERS[this.combo % CHEERS.length];
    if (ev.type === 'dequeue') return `${c} ${nameOf(ev.node)} was at the front of the queue.`;
    return `${c} ${nameOf(ev.node)} is the first clean street from ${nameOf(ev.from!)}.`;
  }

  /** Correct (or automatic) decision: animate the dequeue / push, then the following visit. */
  private resolveDecision(ev: DecisionEvent, auto: boolean) {
    if (ev.type === 'dequeue') {
      this.highlight(3);
      this.renderFrontier(ev.frontier, { id: ev.node, toCity: true });
    } else {
      this.highlight(auto ? 1 : 7);
      this.parent[ev.node] = ev.from;
      this.depth[ev.node] = ev.depth;
      this.renderFrontier(ev.frontier);
    }
    this.time.delayedCall(auto ? 300 : 150, () => this.advance());
  }

  private doVisit(ev: Extract<SearchEvent, { type: 'visit' }>) {
    const level = this.level;
    this.highlight(this.mode === 'bfs' ? 4 : ev.from ? 7 : 1);
    this.infectedCount++;
    this.updateStats(ev.depth);
    const b = this.buildings.get(ev.node)!;
    const infect = () => {
      b.setInfected(true);
      if (this.mode === 'bfs') b.setRing(null);
      else this.markStack();
      b.setChip(level.kind === 'barricade' ? `ring ${ev.depth}` : `${ev.order}`);
      zsfx.infect(ev.order);
      this.cameras.main.flash(120, 40, 120, 50, false);
      if (level.kind === 'barricade' && ev.node === level.hospital) {
        this.time.delayedCall(500, () => this.hospitalLost(ev.depth));
        return;
      }
      if (level.kind === 'path' && ev.node === level.target) {
        this.time.delayedCall(700, () => this.beginTrace());
        return;
      }
      this.time.delayedCall(260, () => this.advance());
    };
    if (ev.from) this.slimeStreet(ev.from, ev.node, infect);
    else infect();
  }

  private doSkip(ev: Extract<SearchEvent, { type: 'skip' }>) {
    this.highlight(this.mode === 'bfs' ? 6 : 4);
    this.flashStreet(ev.from, ev.node, Z.siren, true);
    zsfx.skip();
    const why = ev.reason === 'queued' ? 'is already in the queue' : 'is already infected';
    this.hud.say(`${nameOf(ev.from)} → ${nameOf(ev.node)}: ${nameOf(ev.node)} ${why}, skip!`, '#ff9aa5');
    this.time.delayedCall(560, () => this.advance());
  }

  private doPop(ev: Extract<SearchEvent, { type: 'pop' }>) {
    this.highlight(8);
    zsfx.backtrack();
    const back = ev.frontier[ev.frontier.length - 1];
    this.hud.say(
      back
        ? `Dead end at ${nameOf(ev.node)}: no clean streets. Pop it and backtrack to ${nameOf(back)}.`
        : `Dead end at ${nameOf(ev.node)}, and the stack is empty: the outbreak is over.`,
      '#c7b0ff',
    );
    this.buildings.get(ev.node)!.setRing(null);
    this.renderFrontier(ev.frontier, { id: ev.node, toCity: false });
    this.time.delayedCall(560, () => this.advance());
  }

  private roundDone(ev: SearchResult) {
    this.highlight();
    const level = this.level;
    if (level.kind === 'barricade') return this.cureArrives();
    for (const b of this.buildings.values()) b.setRing(null);
    const order = ev.order.join(' ');
    this.hud.say(`Whole city infected in ${this.mode.toUpperCase()} order: ${order}`, '#c8ffd0');
    if (this.roundIdx + 1 < this.rounds.length) {
      this.time.delayedCall(2200, () => this.startRound(this.roundIdx + 1));
      return;
    }
    this.phase = 'over';
    const summary = `${ev.order.length} buildings · ${this.stats.edgesChecked} street checks · score ${this.score}\n\n`;
    if (level.kind === 'predict' && level.compare) {
      this.time.delayedCall(1400, () =>
        showCompare(this, level.city, this.rounds[0].start, () =>
          showZombieWin(this, this.index, this.mistakes, this.demoUsed, summary),
        ),
      );
      return;
    }
    this.time.delayedCall(1400, () => showZombieWin(this, this.index, this.mistakes, this.demoUsed, summary));
  }

  private updateStats(ring?: number) {
    const total = this.level.city.buildings.length;
    const level = this.level;
    let s = `Infected ${this.infectedCount}/${total} · street checks ${this.stats.edgesChecked}`;
    if (level.kind === 'barricade' && ring !== undefined) s = `Ring ${ring} · cure after ring ${level.cureRing} · checks ${this.stats.edgesChecked}`;
    this.statsText.setText(s);
  }

  // --------------------------------------------------------------- mistakes

  private mistake(id: NodeId, ev: Decision) {
    this.mistakes++;
    this.combo = 0;
    this.hud.setCombo(0);
    this.hearts--;
    this.hud.setHearts(this.hearts);
    sfx.wrong();
    this.cameras.main.shake(180, 0.006);
    this.buildings.get(id)?.shake();
    this.hud.say(this.explain(id, ev), '#ff8080');
    if (this.hearts <= 0) {
      this.phase = 'over';
      this.current = null;
      this.time.delayedCall(900, () =>
        showZombieLose(
          this,
          this.index,
          'The lab lost track!',
          'Too many wrong predictions.\n\nRemember: BFS takes the FRONT of the queue; DFS takes the first clean street (A→Z) from the TOP of the stack.',
        ),
      );
    }
  }

  private explain(id: NodeId, ev: Decision): string {
    const picked = nameOf(id);
    const want = nameOf(ev.expected);
    const infected = this.buildings.get(id)?.state === 'infected';
    if (ev.type === 'trace') {
      return `${nameOf(ev.node)} was infected by ${want}: follow the green arrow back along the street.`;
    }
    if (ev.type === 'dequeue') {
      const queue = [ev.node, ...ev.frontier];
      if (infected) return `${picked} is already infected. BFS never infects a building twice: it takes the FRONT of the queue.`;
      if (queue.includes(id)) return `BFS takes the OLDEST building in the queue: ${want} was added before ${picked}.`;
      return `${picked} is not in the queue yet: no infected building has spread to it. BFS only infects the front of the queue (${want}).`;
    }
    const top = ev.from!;
    if (infected) return `${picked} is already infected (it is in the visited set). DFS skips it.`;
    if (this.adj.get(top)?.includes(id)) return `From ${nameOf(top)}, streets are checked A→Z: ${want} comes before ${picked}.`;
    return `DFS keeps tunnelling from the TOP of the stack (${nameOf(top)}), and ${picked} is not on its street. It only backtracks at a dead end.`;
  }

  // ------------------------------------------------------------------ streets

  private flashStreet(a: NodeId, b: NodeId, color: number, cross = false) {
    const pa = this.pos(a);
    const pb = this.pos(b);
    const g = this.add.graphics().setDepth(2);
    g.lineStyle(8, color, 0.9).lineBetween(pa.x, pa.y, pb.x, pb.y);
    const parts: Phaser.GameObjects.GameObject[] = [g];
    if (cross) {
      parts.push(
        text(this, (pa.x + pb.x) / 2, (pa.y + pb.y) / 2, '✕', 30, '#ff4d5e', { fontStyle: 'bold', stroke: '#000', strokeThickness: 5 })
          .setOrigin(0.5)
          .setDepth(8),
      );
    }
    this.tweens.add({ targets: parts, alpha: 0, delay: 250, duration: 450, onComplete: () => parts.forEach((p) => p.destroy()) });
  }

  /** Green slime crawls along the street from a to b, leaving an arrow that shows who infected whom. */
  private slimeStreet(a: NodeId, b: NodeId, onArrive: () => void) {
    const pa = this.pos(a);
    const pb = this.pos(b);
    const g = this.add.graphics().setDepth(3);
    this.fx.push(g);
    const prog = { t: 0 };
    const draw = () => {
      const x = pa.x + (pb.x - pa.x) * prog.t;
      const y = pa.y + (pb.y - pa.y) * prog.t;
      g.clear();
      g.lineStyle(14, Z.slime, 0.25).lineBetween(pa.x, pa.y, x, y);
      g.lineStyle(7, Z.slime, 0.95).lineBetween(pa.x, pa.y, x, y);
      if (prog.t >= 1) {
        const ang = Math.atan2(pb.y - pa.y, pb.x - pa.x);
        const mx = pa.x + (pb.x - pa.x) * 0.55;
        const my = pa.y + (pb.y - pa.y) * 0.55;
        const s = 13;
        g.fillStyle(0x0a2a12, 1).fillTriangle(
          mx + Math.cos(ang) * s,
          my + Math.sin(ang) * s,
          mx + Math.cos(ang + 2.4) * s,
          my + Math.sin(ang + 2.4) * s,
          mx + Math.cos(ang - 2.4) * s,
          my + Math.sin(ang - 2.4) * s,
        );
      }
    };
    this.tweens.add({ targets: prog, t: 1, duration: 380, ease: 'Sine.easeIn', onUpdate: draw, onComplete: () => (draw(), onArrive()) });
  }

  // --------------------------------------------------------------- barricades

  private beginBarricades() {
    const level = this.level;
    if (level.kind !== 'barricade') return;
    this.phase = 'barricade';
    this.demoBtn.setVisible(false);
    this.frontTitle.setText(`BARRICADES  0 / ${level.barricades}`).setColor('#ffb627');
    this.frontTop.setText('');
    this.frontBottom.setText('');
    this.drawFrontierFrame(Z.amber, true);
    const info = text(
      this,
      COL_X + 18,
      FRONT_Y + 44,
      `Click a street to block it (click again to remove).\n\nBFS infects ring 1, then ring 2, ...\nThe cure arrives after ring ${level.cureRing}.\n\nGoal: every route from the ${nameOf(level.start)} to the ${nameOf(level.hospital)} is at least ${level.cureRing + 1} streets long.`,
      16,
      '#dbe6ff',
      { wordWrap: { width: COL_W - 36 }, lineSpacing: 4 },
    );
    const go = button(this, CHIP_X, 664, 'Release outbreak ▶', () => this.releaseOutbreak(), { w: 240, h: 44, size: 18, fill: Z.slimeDark });
    this.extraUi.push(info, go);
    for (const [a, b] of this.graph.edges) {
      const pa = this.pos(a);
      const pb = this.pos(b);
      const key = edgeKey(a, b);
      const mx = (pa.x + pb.x) / 2;
      const my = (pa.y + pb.y) / 2;
      const ring = this.add.circle(mx, my, 13, 0xffb627, 0.25).setStrokeStyle(2, 0xffb627, 0.9).setDepth(6);
      this.tweens.add({ targets: ring, scale: { from: 0.85, to: 1.15 }, duration: 600, yoyo: true, repeat: -1 });
      const zone = this.add.zone(mx, my, 52, 52).setInteractive({ useHandCursor: true }).setDepth(7);
      zone.on('pointerdown', () => this.toggleBarricade(key, mx, my, Math.atan2(pb.y - pa.y, pb.x - pa.x)));
      this.slots.push(ring, zone);
    }
    this.hud.say(`Place ${level.barricades} barricades on streets, then release the outbreak.`, '#ffb627');
  }

  private toggleBarricade(key: string, x: number, y: number, angle: number) {
    const level = this.level;
    if (this.phase !== 'barricade' || level.kind !== 'barricade') return;
    const img = this.barricadeImgs.get(key);
    if (img) {
      img.destroy();
      this.barricadeImgs.delete(key);
      this.blocked.delete(key);
    } else {
      if (this.blocked.size >= level.barricades) {
        sfx.wrong();
        this.hud.say(`Only ${level.barricades} barricades! Click one to pick it up again.`, '#ff8080');
        return;
      }
      this.blocked.add(key);
      const bar = this.add.image(x, y, 'barricade').setRotation(angle + Math.PI / 2).setDepth(9);
      this.tweens.add({ targets: bar, scale: { from: 1.6, to: 1 }, duration: 220, ease: 'Back.easeOut' });
      this.barricadeImgs.set(key, bar);
      zsfx.barricade();
    }
    this.drawStreets();
    this.frontTitle.setText(`BARRICADES  ${this.blocked.size} / ${level.barricades}`);
  }

  private releaseOutbreak() {
    if (this.phase !== 'barricade') return;
    this.slots.forEach((s) => s.destroy());
    this.slots = [];
    this.extraUi.forEach((o) => o.destroy());
    this.extraUi = [];
    this.demoBtn.setVisible(true);
    this.startRound(0);
  }

  private cureArrives() {
    const level = this.level;
    if (level.kind !== 'barricade' || this.phase === 'over') return;
    this.phase = 'over';
    this.current = null;
    this.highlight();
    zsfx.cure();
    this.cameras.main.flash(400, 80, 160, 255, false);
    this.hud.say(`The cure has arrived after ring ${level.cureRing}! The ${nameOf(level.hospital)} is safe.`, '#9fd3ff');
    const dist = runSearch(search('bfs', withoutEdges(this.graph, this.blocked), level.start)).result.depth[level.hospital];
    const extra =
      (dist === undefined
        ? `Your barricades cut the ${nameOf(level.hospital)} off completely: unreachable nodes are never visited.`
        : `With your barricades, the ${nameOf(level.hospital)} was ${dist} streets away: ring ${dist}, after the cure.`) +
      `\nscore ${this.score}\n\n`;
    this.time.delayedCall(1500, () => showZombieWin(this, this.index, this.mistakes, this.demoUsed, extra));
  }

  private hospitalLost(ring: number) {
    const level = this.level;
    if (level.kind !== 'barricade') return;
    this.phase = 'over';
    this.current = null;
    this.hud.siren(10);
    zsfx.siren();
    showZombieLose(
      this,
      this.index,
      'Hospital overrun!',
      `The ${nameOf(level.hospital)} was only ${ring} streets from the ${nameOf(level.start)}, so BFS reached it in ring ${ring}, ` +
        `before the cure (after ring ${level.cureRing}).\n\nBFS reaches buildings in order of distance. ` +
        `Make EVERY route at least ${level.cureRing + 1} streets long.`,
    );
  }

  // -------------------------------------------------------------- route trace

  private beginTrace() {
    const level = this.level;
    if (level.kind !== 'path') return;
    this.phase = 'trace';
    for (const b of this.buildings.values()) if (b.state !== 'infected') b.setRing(null);
    this.clearFrontier();
    this.setCode(TRACE_CODE, 'LAB TERMINAL · ROUTE');
    this.frontTitle.setText('ROUTE · Lab back to patient zero').setColor('#ffd84d');
    this.frontTop.setText('');
    this.frontBottom.setText('');
    this.drawFrontierFrame(Z.path);
    const ring = this.depth[level.target];
    this.hud.say(
      `BFS reached the ${nameOf(level.target)} in ring ${ring}, so BFS can stop. Now trace back: who infected the ${nameOf(level.target)}?`,
      '#ffd84d',
    );
    this.highlight(1);
    this.buildings.get(level.target)!.setRing(Z.path);
    this.routeChip(level.target, 0);
    this.traceGen = tracePath(this.parent, level.target);
    this.nextTrace();
  }

  private routeChip(id: NodeId, k: number) {
    const c = this.add.container(CHIP_X, ITEMS_TOP + 18 + k * 34).setDepth(20);
    const g = this.add.graphics();
    g.fillStyle(0x3a3210, 1).fillRoundedRect(-150, -14, 300, 28, 9);
    g.lineStyle(2, Z.path, 1).strokeRoundedRect(-150, -14, 300, 28, 9);
    c.add([
      g,
      this.add.image(-128, -1, `bld-${id}`).setScale(0.3),
      text(this, -108, 0, `${k === 0 ? '' : '← '}${id} · ${nameOf(id)}`, 16, '#ffffff', { fontStyle: 'bold' }).setOrigin(0, 0.5),
    ]);
    c.setAlpha(0);
    this.tweens.add({ targets: c, alpha: 1, x: { from: CHIP_X + 40, to: CHIP_X }, duration: 240 });
    this.extraUi.push(c);
  }

  private nextTrace() {
    const step = this.traceGen!.next();
    if (step.done) return this.traceDone(step.value);
    this.current = step.value;
    this.highlight(2, 3);
    if (this.demo) this.scheduleDemo();
  }

  private doTrace(ev: TraceEvent) {
    this.highlight(3, 4);
    const target = this.level.kind === 'path' ? this.level.target : ev.node;
    const k = this.depth[target] - this.depth[ev.expected];
    zsfx.trace(k);
    const pa = this.pos(ev.node);
    const pb = this.pos(ev.expected);
    const g = this.add.graphics().setDepth(4);
    g.lineStyle(16, Z.path, 0.3).lineBetween(pa.x, pa.y, pb.x, pb.y);
    g.lineStyle(6, Z.path, 1).lineBetween(pa.x, pa.y, pb.x, pb.y);
    this.fx.push(g);
    this.buildings.get(ev.expected)!.setRing(Z.path);
    this.routeChip(ev.expected, k);
    this.hud.say(`Yes: ${nameOf(ev.expected)} infected ${nameOf(ev.node)}.`, '#ffd84d');
    this.time.delayedCall(350, () => this.nextTrace());
  }

  private traceDone(path: NodeId[]) {
    const level = this.level;
    if (level.kind !== 'path') return;
    this.phase = 'over';
    this.current = null;
    this.highlight(5);
    const streets = path.length - 1;
    const dfsPath = pathTo(runSearch(search('dfs', this.graph, level.start)).result.parent, level.target);
    // show the DFS route for comparison, dotted purple
    const g = this.add.graphics().setDepth(4);
    g.lineStyle(4, Z.stack, 0.9);
    for (let k = 0; k + 1 < dfsPath.length; k++) {
      const pa = this.pos(dfsPath[k]);
      const pb = this.pos(dfsPath[k + 1]);
      const len = Phaser.Math.Distance.Between(pa.x, pa.y, pb.x, pb.y);
      for (let d = 0; d < len; d += 16) {
        const t0 = d / len;
        const t1 = Math.min(1, (d + 8) / len);
        g.lineBetween(pa.x + (pb.x - pa.x) * t0 + 9, pa.y + (pb.y - pa.y) * t0 + 9, pa.x + (pb.x - pa.x) * t1 + 9, pa.y + (pb.y - pa.y) * t1 + 9);
      }
    }
    this.fx.push(g);
    sfx.melody(path.map((_, i) => 20 + i * 15));
    this.hud.say(
      `Shortest route: ${path.map(nameOf).join(' → ')} (${streets} streets). DFS's tunnel (purple) took ${dfsPath.length - 1}.`,
      '#ffd84d',
    );
    const extra = `BFS route: ${path.join(' → ')} = ${streets} streets.\nDFS route: ${dfsPath.join(' → ')} = ${dfsPath.length - 1} streets.\nscore ${this.score}\n\n`;
    this.time.delayedCall(2600, () => showZombieWin(this, this.index, this.mistakes, this.demoUsed, extra));
  }
}
