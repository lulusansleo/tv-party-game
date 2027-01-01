import type { GameObjects } from 'phaser';
import { TOP, TRAIL_RADIUS } from '../games/trails.ts';
import type { Trails } from '../games/trails.ts';
import { WORLD } from '../shared/physics.ts';
import { LastStandingScene } from './last-standing.ts';
import { look, number, text } from './look.ts';

interface Line {
  brush: GameObjects.Graphics;
  dot: GameObjects.Arc;
  tag: GameObjects.Text;
  x: number;
  y: number;
}

export class TrailsScene extends LastStandingScene<Trails> {
  protected readonly howTo = 'Turn left or right. Don\'t touch any line, not even your own.';
  /** Lines are painted once onto this, so a long round costs no more to draw than a short one. */
  private paper!: GameObjects.RenderTexture;
  private lines = new Map<string, Line>();

  constructor() {
    super('trails');
  }

  protected setUp() {
    this.lines.clear();
    this.add.rectangle(2, TOP, WORLD.width - 4, WORLD.height - TOP - 2).setOrigin(0).setStrokeStyle(4, 0x6a63a0);
    this.paper = this.add.renderTexture(0, 0, WORLD.width, WORLD.height).setOrigin(0);
  }

  protected override newRound() {
    this.paper.clear().render();
    for (const l of this.lines.values()) for (const o of [l.brush, l.dot, l.tag]) o.destroy();
    this.lines.clear();
    for (const [key, h] of this.rules.heads) {
      const { color, shape } = look(key);
      this.lines.set(key, {
        brush: this.make.graphics({}, false),
        dot: this.add.circle(h.x, h.y, TRAIL_RADIUS + 3, number(color)).setDepth(3),
        tag: text(this, h.x, h.y, shape, 24, color).setOrigin(0.5, 1).setDepth(4),
        x: h.x,
        y: h.y,
      });
    }
  }

  protected drawRound() {
    let painted = false;
    for (const [key, h] of this.rules.heads) {
      const l = this.lines.get(key)!;
      if (h.x !== l.x || h.y !== l.y) {
        if (!h.gap) {
          const color = number(look(key).color);
          l.brush.clear().lineStyle(TRAIL_RADIUS * 2, color).lineBetween(l.x, l.y, h.x, h.y);
          l.brush.fillStyle(color).fillCircle(h.x, h.y, TRAIL_RADIUS);
          this.paper.draw(l.brush);
          painted = true;
        }
        l.x = h.x;
        l.y = h.y;
      }
      const isIn = this.rules.isIn(key);
      l.dot.setPosition(h.x, h.y).setAlpha(isIn ? 1 : 0.5);
      l.tag.setPosition(h.x, h.y - 12).setVisible(isIn);
      // Before the start, show which way each player will go.
      if (this.rules.phase === 'ready') l.tag.setPosition(h.x + Math.cos(h.angle) * 34, h.y + Math.sin(h.angle) * 34 + 14);
    }
    if (painted) this.paper.render();
  }
}
