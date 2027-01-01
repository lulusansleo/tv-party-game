import type { GameObjects } from 'phaser';
import { BALL, RING } from '../games/sumo.ts';
import type { Sumo } from '../games/sumo.ts';
import { LastStandingScene } from './last-standing.ts';
import { INK, look, number, text } from './look.ts';

interface BallView {
  ball: GameObjects.Container;
  arrow: GameObjects.Graphics;
}

export class SumoScene extends LastStandingScene<Sumo> {
  protected readonly howTo = 'Drag and let go to launch. Knock the others off!';
  private platform!: GameObjects.Arc;
  private views = new Map<string, BallView>();

  constructor() {
    super('sumo');
  }

  protected setUp() {
    this.views.clear();
    this.platform = this.add.circle(RING.x, RING.y, 100, 0x3a3560).setStrokeStyle(8, 0x8f87c9);
  }

  protected override newRound() {
    for (const v of this.views.values()) {
      v.ball.destroy();
      v.arrow.destroy();
    }
    this.views.clear();
    for (const key of this.rules.balls.keys()) {
      const { color, shape } = look(key);
      const skin = this.add.circle(0, 0, BALL, number(color)).setStrokeStyle(3, 0xffffff, 0.5);
      const mark = text(this, 0, 0, shape, 28, '#14121f').setOrigin(0.5);
      this.views.set(key, { ball: this.add.container(0, 0, [skin, mark]).setDepth(3), arrow: this.add.graphics().setDepth(4) });
    }
  }

  protected drawRound(dt: number) {
    const g = this.rules;
    this.platform.setRadius(g.radius).setPosition(RING.x, RING.y);
    for (const [key, b] of g.balls) {
      const { ball, arrow } = this.views.get(key)!;
      const x = b.lastX + (b.x - b.lastX) * g.blend;
      const y = b.lastY + (b.y - b.lastY) * g.blend;
      if (g.isIn(key)) ball.setPosition(x, y);
      // Someone who is out falls away.
      else ball.setScale(Math.max(0, ball.scale - dt * 1.6));
      arrow.clear();
      if (!g.isIn(key) || (!b.aimX && !b.aimY)) continue;
      const angle = Math.atan2(b.aimY, b.aimX);
      const from = BALL + 6;
      const to = from + Math.hypot(b.aimX, b.aimY) * 80;
      const at = (r: number, side: number): [number, number] => [
        x + Math.cos(angle) * r - Math.sin(angle) * side,
        y + Math.sin(angle) * r + Math.cos(angle) * side,
      ];
      arrow.setAlpha(b.rest ? 0.35 : 1);
      // A dark edge keeps the arrow visible over other balls.
      for (const [width, color] of [[14, INK], [8, 0xffffff]] as const) {
        arrow.lineStyle(width, color).lineBetween(...at(from, 0), ...at(to, 0));
      }
      arrow.fillStyle(0xffffff).fillTriangle(...at(to + 20, 0), ...at(to - 2, 14), ...at(to - 2, -14));
    }
  }
}
