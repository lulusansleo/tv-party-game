import type { GameObjects } from 'phaser';
import { ARENA } from '../games/hot-bomb.ts';
import type { HotBomb } from '../games/hot-bomb.ts';
import { Avatars } from './avatar.ts';
import { LastStandingScene } from './last-standing.ts';
import { INK } from './look.ts';

const BLAST_SECONDS = 0.6;

export class HotBombScene extends LastStandingScene<HotBomb> {
  protected readonly howTo = 'Touch someone to pass the bomb before it explodes.';
  /** The time limit is only a safety net, and a number on screen would look like the fuse. */
  protected readonly showClock = false;
  private avatars!: Avatars;
  private bomb!: GameObjects.Container;
  private spark!: GameObjects.Arc;
  private blast!: GameObjects.Arc;

  constructor() {
    super('hot-bomb');
  }

  protected setUp() {
    const arena = this.add.graphics().fillStyle(0x56517a);
    for (const p of ARENA) arena.fillRoundedRect(p.x, p.y, p.w, p.h, 6);
    this.avatars = new Avatars(this);
    this.spark = this.add.circle(18, -26, 7, 0xffd23f);
    this.bomb = this.add
      .container(0, 0, [
        this.add.circle(0, 0, 24, INK).setStrokeStyle(4, 0xffffff),
        this.add.line(0, 0, 10, -20, 18, -26, 0xffffff).setOrigin(0).setLineWidth(3),
        this.add.circle(-8, -8, 5, 0xffffff, 0.7),
        this.spark,
      ])
      .setDepth(6);
    this.blast = this.add.circle(0, 0, 130, 0xffa53d).setDepth(7);
  }

  protected drawRound() {
    const g = this.rules;
    this.avatars.update(g.jumpers, (key) => (g.isIn(key) ? g.blend : 1), (key) => !g.isIn(key));
    const holder = g.phase !== 'score' && g.holder ? g.jumpers.get(g.holder) : undefined;
    this.bomb.setVisible(!!holder);
    if (holder) {
      const { body: b, lastX, lastY } = holder;
      const x = lastX + (b.x - lastX) * g.blend + b.w / 2;
      const y = lastY + (b.y - lastY) * g.blend;
      // The beat never changes, so it gives nothing away.
      const beat = Math.sin(this.time.now / 90);
      this.bomb.setPosition(x, y - 52).setScale(1 + beat * 0.08);
      this.spark.setScale(1 + beat * 0.5);
    }
    const age = g.blast ? g.clock - g.blast.at : Infinity;
    this.blast.setVisible(g.phase === 'play' && age < BLAST_SECONDS);
    if (g.blast) this.blast.setPosition(g.blast.x, g.blast.y).setScale(0.3 + age / BLAST_SECONDS).setAlpha(Math.max(0, 1 - age / BLAST_SECONDS));
  }
}
