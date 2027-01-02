import { createBody, FEEL, overlaps, setButtons, step, STEP } from '../shared/physics.ts';
import type { Body, Platform } from '../shared/physics.ts';
import type { PlayerInfo, View } from '../shared/protocol.ts';
import { shuffle } from './game.ts';
import type { Random } from './game.ts';
import { LastStanding } from './last-standing.ts';

const FUSE_MIN = 7;
const FUSE_MAX = 15;
/** The bomb can't be passed again right away, so it doesn't flicker between two players. */
const PASS_PAUSE = 0.6;
/** A moment to look at the explosion before the next bomb. */
const QUIET_SECONDS = 1.5;
/** The player with the bomb is a little faster, or nobody would ever be caught. */
const HOLDER_SPEED = FEEL.runSpeed * 1.25;

export const ARENA: Platform[] = [
  { x: 0, y: 660, w: 1280, h: 60 },
  { x: 130, y: 540, w: 220, h: 20, oneWay: true },
  { x: 530, y: 520, w: 220, h: 20, oneWay: true },
  { x: 930, y: 540, w: 220, h: 20, oneWay: true },
  { x: 330, y: 400, w: 200, h: 20, oneWay: true },
  { x: 750, y: 400, w: 200, h: 20, oneWay: true },
  { x: 0, y: 290, w: 200, h: 20, oneWay: true },
  { x: 540, y: 270, w: 200, h: 20, oneWay: true },
  { x: 1080, y: 290, w: 200, h: 20, oneWay: true },
];

export interface Runner {
  body: Body;
  lastX: number;
  lastY: number;
}

/** Touch someone to pass them the bomb. Whoever holds it when it explodes is out, and a new bomb appears. */
export class HotBomb extends LastStanding {
  readonly jumpers = new Map<string, Runner>();
  /** Who has the bomb, or null between two bombs. */
  holder: string | null = null;
  /** Seconds until it explodes. Players never see this. */
  fuse = 0;
  /** Where and when the last bomb went off, for drawing. */
  blast: { x: number; y: number; at: number } | null = null;

  private pause = 0;
  private quiet = 0;
  private random: Random;

  constructor(players: readonly PlayerInfo[], rounds = 3, random: Random = Math.random) {
    super(players, rounds, 180);
    this.random = random;
  }

  input(key: string, buttons: number): void {
    const r = this.jumpers.get(key);
    if (r) setButtons(r.body, buttons);
  }

  protected controls(): View {
    return { v: 'pad', keys: 'jump' };
  }

  protected begin(keys: string[]): void {
    this.jumpers.clear();
    this.blast = null;
    shuffle(keys, this.random).forEach((key, i) => {
      const body = createBody(((i + 0.5) / keys.length) * 1100 + 70, 612);
      this.jumpers.set(key, { body, lastX: body.x, lastY: body.y });
    });
    this.newBomb();
  }

  protected advance(): void {
    for (const [key, r] of this.jumpers) {
      if (!this.isIn(key)) continue;
      r.lastX = r.body.x;
      r.lastY = r.body.y;
      step(r.body, ARENA, STEP, key === this.holder ? HOLDER_SPEED : FEEL.runSpeed);
    }
    if (this.holder === null) {
      this.quiet -= STEP;
      if (this.quiet <= 0) this.newBomb();
      return;
    }
    // The holder's phone may have disconnected.
    if (!this.isIn(this.holder)) {
      this.newBomb();
      return;
    }
    const { body } = this.jumpers.get(this.holder)!;
    this.fuse -= STEP;
    if (this.fuse <= 0) {
      this.blast = { x: body.x + body.w / 2, y: body.y + body.h / 2, at: this.clock };
      this.goOut(this.holder);
      this.holder = null;
      this.quiet = QUIET_SECONDS;
      return;
    }
    this.pause -= STEP;
    if (this.pause > 0) return;
    const touched = this.stillIn().find((key) => key !== this.holder && overlaps(body, this.jumpers.get(key)!.body));
    if (!touched) return;
    this.holder = touched;
    this.pause = PASS_PAUSE;
  }

  private newBomb(): void {
    [this.holder] = shuffle(this.stillIn(), this.random);
    this.fuse = FUSE_MIN + this.random() * (FUSE_MAX - FUSE_MIN);
    this.pause = PASS_PAUSE;
  }
}
