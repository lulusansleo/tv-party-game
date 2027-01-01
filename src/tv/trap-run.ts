import type { GameObjects } from 'phaser';
import { PARTS, TrapRun } from '../games/trap-run.ts';
import type { Part, PartKind } from '../games/trap-run.ts';
import { WORLD } from '../shared/physics.ts';
import type { Rect } from '../shared/physics.ts';
import { GameScene } from './game-scene.ts';
import { INK, look, number, PANEL, text, TopBar } from './look.ts';

interface Avatar {
  box: GameObjects.Container;
  tag: GameObjects.Text;
  eyes: GameObjects.Rectangle[];
}

interface GhostView {
  kind: PartKind;
  art: GameObjects.Graphics;
  tag: GameObjects.Text;
}

export class TrapRunScene extends GameScene<TrapRun> {
  private bar!: TopBar;
  private title!: GameObjects.Text;
  private parts = new Map<Part, GameObjects.Graphics>();
  private arrows = new Map<Part, GameObjects.Rectangle>();
  private avatars = new Map<string, Avatar>();
  private ghosts = new Map<string, GhostView>();
  private board: GameObjects.Container | null = null;

  constructor() {
    super('trap-run');
  }

  create() {
    for (const m of [this.parts, this.arrows, this.avatars, this.ghosts]) m.clear();
    this.board = null;
    const { platforms, flag } = this.rules.level;
    for (const p of platforms) {
      this.add.rectangle(p.x, p.y, p.w, p.h, p.oneWay ? 0x6a63a0 : 0x3a3560).setOrigin(0);
      this.add.rectangle(p.x, p.y, p.w, 6, 0x8f87c9).setOrigin(0);
    }
    this.add.rectangle(flag.x, flag.y, 6, flag.h, 0xffffff).setOrigin(0);
    this.add.triangle(flag.x + 6, flag.y, 0, 0, 44, 17, 0, 34, 0xffd23f).setOrigin(0);
    this.bar = new TopBar(this);
    this.title = text(this, 640, 74, '', 30).setOrigin(0.5, 0).setDepth(10);
  }

  protected draw(dt: number) {
    const g = this.rules;
    this.bar.update(
      [...g.scores].map(([key, score]) => ({
        key,
        label: `${look(key).name} ${score}`,
        dim: g.phase === 'place' ? g.builders.get(key)?.placed : g.phase === 'run' && g.runners.get(key)?.state !== 'running',
      })),
      g.phase === 'score' ? null : g.timeLeft,
    );
    const title = g.phase === 'place' ? `Round ${g.round}: add a part with your phone` : '';
    if (this.title.text !== title) this.title.setText(title);
    this.drawParts(dt);
    this.drawGhosts();
    this.drawRunners();
    this.drawBoard();
  }

  private drawParts(dt: number) {
    const g = this.rules;
    for (const [part, art] of this.parts) {
      if (g.parts.includes(part)) continue;
      art.destroy();
      this.parts.delete(part);
      this.arrows.get(part)?.destroy();
      this.arrows.delete(part);
    }
    for (const part of g.parts) {
      let art = this.parts.get(part);
      if (!art) {
        art = drawPart(this.add.graphics(), part.kind).setPosition(part.x + part.w / 2, part.y + part.h / 2);
        this.parts.set(part, art);
        if (part.kind === 'launcher') this.arrows.set(part, this.add.rectangle(0, 0, 30, 8, 0xff8a5c).setOrigin(0));
        this.tweens.add({ targets: art, scale: { from: 1.5, to: 1 }, duration: 220, ease: 'Back.out' });
      }
      if (part.kind === 'saw') {
        art.x = g.sawAt(part).x + part.w / 2;
        art.rotation += dt * 7;
      }
      const arrow = this.arrows.get(part);
      if (arrow) {
        const at = g.phase === 'run' ? g.arrowAt(part) : null;
        arrow.setVisible(!!at);
        if (at) arrow.setPosition(at.x, at.y);
      }
    }
  }

  private drawGhosts() {
    for (const key of new Set([...this.ghosts.keys(), ...this.rules.builders.keys()])) {
      const ghost = this.rules.phase === 'place' ? this.rules.ghost(key) : null;
      let view = this.ghosts.get(key);
      if (view && view.kind !== ghost?.kind) {
        view.art.destroy();
        view.tag.destroy();
        this.ghosts.delete(key);
        view = undefined;
      }
      if (!ghost) continue;
      if (!view) {
        const { color, shape, name } = look(key);
        const art = drawPart(this.add.graphics(), ghost.kind);
        art.lineStyle(3, number(color)).strokeRect(-ghost.w / 2 - 4, -ghost.h / 2 - 4, ghost.w + 8, ghost.h + 8);
        view = { kind: ghost.kind, art: art.setDepth(5), tag: text(this, 0, 0, '', 18, color).setOrigin(0.5, 1).setDepth(6) };
        view.tag.setName(`${shape} ${name}`);
        this.ghosts.set(key, view);
      }
      const label = ghost.ok ? view.tag.name : ghost.kind === 'bomb' ? 'Move onto a part' : "Can't go here";
      if (view.tag.text !== label) view.tag.setText(label);
      view.art.setPosition(ghost.x + ghost.w / 2, ghost.y + ghost.h / 2).setAlpha(ghost.ok ? 0.95 : 0.35);
      view.tag.setPosition(ghost.x + ghost.w / 2, ghost.y - 8);
    }
  }

  private drawRunners() {
    const g = this.rules;
    for (const [key, a] of this.avatars) {
      if (g.runners.has(key)) continue;
      a.box.destroy();
      a.tag.destroy();
      this.avatars.delete(key);
    }
    for (const [key, r] of g.runners) {
      const { body: b } = r;
      let a = this.avatars.get(key);
      if (!a) {
        a = this.makeAvatar(key);
        this.avatars.set(key, a);
      }
      const blend = g.phase === 'run' && r.state === 'running' ? g.blend : 1;
      const x = r.lastX + (b.x - r.lastX) * blend + b.w / 2;
      const y = r.lastY + (b.y - r.lastY) * blend + b.h / 2;
      a.box.setPosition(x, y).setAlpha(r.state === 'out' ? 0.3 : 1).setAngle(r.state === 'out' ? 90 : 0);
      a.tag.setPosition(x, y - b.h / 2 - 4).setVisible(r.state !== 'out');
      if (b.vx) a.eyes.forEach((eye, i) => eye.setX((i ? 8 : -8) + Math.sign(b.vx) * 5));
    }
  }

  private makeAvatar(key: string): Avatar {
    const { color, shape } = look(key);
    const skin = this.add.graphics().fillStyle(number(color)).fillRoundedRect(-20, -24, 40, 48, 10);
    const eyes = [-8, 8].map((x) => this.add.rectangle(x, -6, 6, 12, INK));
    return {
      box: this.add.container(0, 0, [skin, ...eyes]).setDepth(3),
      tag: text(this, 0, 0, shape, 24, color).setOrigin(0.5, 1).setDepth(4),
      eyes,
    };
  }

  /** The points from the round that just ended. */
  private drawBoard() {
    const g = this.rules;
    if (g.phase !== 'score') {
      this.board?.destroy();
      this.board = null;
      return;
    }
    if (this.board) return;
    const height = 110 + g.gains.length * 44;
    const y0 = (WORLD.height - height) / 2;
    this.board = this.add.container(0, 0).setDepth(20);
    this.board.add(this.add.rectangle(290, y0, 700, height, PANEL, 0.97).setOrigin(0));
    this.board.add(text(this, 640, y0 + 30, g.headline, 36).setOrigin(0.5, 0));
    g.gains.forEach((gain, i) => {
      const { color, shape, name } = look(gain.key);
      const y = y0 + 96 + i * 44;
      this.board!.add(text(this, 330, y, `${shape} ${name}`, 24, color));
      this.board!.add(text(this, 950, y, gain.reasons.join(', '), 24, '#ffffff', false).setOrigin(1, 0));
    });
  }
}

/** Draws a part around its center. */
function drawPart(g: GameObjects.Graphics, kind: PartKind): GameObjects.Graphics {
  const { w, h } = PARTS[kind];
  const box: Rect = { x: -w / 2, y: -h / 2, w, h };
  const danger = 0xff6b5e;
  if (kind === 'plank') g.fillStyle(0xc98d4f).fillRect(box.x, box.y, w, h).fillStyle(0xe3ad72).fillRect(box.x, box.y, w, 6);
  if (kind === 'block') g.fillStyle(0x8a86a3).fillRect(box.x, box.y, w, h).lineStyle(3, 0xb5b1cc).strokeRect(box.x + 2, box.y + 2, w - 4, h - 4);
  if (kind === 'spring') {
    g.fillStyle(0x4cd97b).fillRect(box.x, box.y, w, 7).lineStyle(4, 0xb9f5cd);
    for (let x = box.x + 8; x < box.x + w - 12; x += 14) g.lineBetween(x, h / 2, x + 7, box.y + 7).lineBetween(x + 7, box.y + 7, x + 14, h / 2);
  }
  if (kind === 'spikes') {
    g.fillStyle(danger);
    for (let x = box.x; x < box.x + w; x += 20) g.fillTriangle(x, h / 2, x + 10, box.y, x + 20, h / 2);
  }
  if (kind === 'saw') {
    g.fillStyle(danger);
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      g.fillTriangle(30 * Math.cos(a), 30 * Math.sin(a), 20 * Math.cos(a + 0.5), 20 * Math.sin(a + 0.5), 20 * Math.cos(a - 0.5), 20 * Math.sin(a - 0.5));
    }
    g.fillCircle(0, 0, 21).fillStyle(INK).fillCircle(0, 0, 7);
  }
  if (kind === 'launcher') g.fillStyle(0xb04a3f).fillRect(box.x, box.y, w, h).fillStyle(INK).fillRect(box.x, -6, 16, 12);
  if (kind === 'bomb') g.fillStyle(0x0a0910).lineStyle(3, 0xffffff).fillCircle(0, 6, 28).strokeCircle(0, 6, 28).lineStyle(5, 0xffd23f).lineBetween(14, -20, 26, -36);
  return g;
}
