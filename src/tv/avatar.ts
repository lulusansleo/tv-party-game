import type { GameObjects, Scene } from 'phaser';
import type { Body } from '../shared/physics.ts';
import { INK, look, number, text } from './look.ts';

interface Avatar {
  box: GameObjects.Container;
  tag: GameObjects.Text;
  eyes: GameObjects.Rectangle[];
}
interface Figure {
  body: Body;
  lastX: number;
  lastY: number;
}

/** Draws the little characters of the platform games. */
export class Avatars {
  private all = new Map<string, Avatar>();
  private scene: Scene;

  constructor(scene: Scene) {
    this.scene = scene;
  }

  update(figures: ReadonlyMap<string, Figure>, blend: (key: string) => number, isOut: (key: string) => boolean): void {
    for (const [key, a] of this.all) {
      if (figures.has(key)) continue;
      a.box.destroy();
      a.tag.destroy();
      this.all.delete(key);
    }
    for (const [key, { body: b, lastX, lastY }] of figures) {
      let a = this.all.get(key);
      if (!a) {
        a = this.make(key);
        this.all.set(key, a);
      }
      const t = blend(key);
      const x = lastX + (b.x - lastX) * t + b.w / 2;
      const y = lastY + (b.y - lastY) * t + b.h / 2;
      const out = isOut(key);
      a.box.setPosition(x, y).setAlpha(out ? 0.3 : 1).setAngle(out ? 90 : 0);
      a.tag.setPosition(x, y - b.h / 2 - 4).setVisible(!out);
      if (b.vx) a.eyes.forEach((eye, i) => eye.setX((i ? 8 : -8) + Math.sign(b.vx) * 5));
    }
  }

  private make(key: string): Avatar {
    const { color, shape } = look(key);
    const skin = this.scene.add.graphics().fillStyle(number(color)).fillRoundedRect(-20, -24, 40, 48, 10);
    const eyes = [-8, 8].map((x) => this.scene.add.rectangle(x, -6, 6, 12, INK));
    return {
      box: this.scene.add.container(0, 0, [skin, ...eyes]).setDepth(3),
      tag: text(this.scene, 0, 0, shape, 24, color).setOrigin(0.5, 1).setDepth(4),
      eyes,
    };
  }
}
