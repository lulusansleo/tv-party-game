import { STEP, WORLD } from '../shared/physics.ts';
import { LEFT, RIGHT } from '../shared/protocol.ts';
import type { PlayerInfo, View } from '../shared/protocol.ts';
import type { Random } from './game.ts';
import { LastStanding } from './last-standing.ts';

/** The field starts below the scores. */
export const TOP = 60;
export const TRAIL_RADIUS = 5;
const CELL = 2;
const COLUMNS = WORLD.width / CELL;
const ROWS = WORLD.height / CELL;
const TURN = 2.8;
const GAP_EVERY = 2.4;
const GAP_LENGTH = 0.28;

export interface Head {
  x: number;
  y: number;
  angle: number;
  buttons: number;
  /** Shifts this player's gaps, so they don't all open together. */
  offset: number;
  /** In a gap, no line is drawn. */
  gap: boolean;
}

/** You always move and leave a line. Touch a line or the edge and you are out. */
export class Trails extends LastStanding {
  readonly heads = new Map<string, Head>();
  private filled = new Uint8Array(COLUMNS * ROWS);
  private random: Random;

  constructor(players: readonly PlayerInfo[], rounds = 5, random: Random = Math.random) {
    super(players, rounds, 75);
    this.random = random;
  }

  input(key: string, buttons: number): void {
    const head = this.heads.get(key);
    if (head) head.buttons = buttons;
  }

  protected controls(): View {
    return { v: 'pad', keys: 'turn' };
  }

  protected begin(keys: string[]): void {
    this.filled.fill(0);
    this.heads.clear();
    const turn = this.random() * Math.PI * 2;
    keys.forEach((key, i) => {
      // On a ring, each heading along it, so nobody starts facing a neighbor.
      const a = turn + (i / keys.length) * Math.PI * 2;
      const x = WORLD.width / 2 + Math.cos(a) * 400;
      const y = (WORLD.height + TOP) / 2 + Math.sin(a) * 210;
      this.heads.set(key, { x, y, angle: a + Math.PI / 2 + 0.4, buttons: 0, offset: this.random() * GAP_EVERY, gap: false });
    });
  }

  protected advance(): void {
    const speed = 150 + Math.min(90, this.clock * 2);
    const moving = [...this.heads].filter(([key]) => this.isIn(key));
    for (const [, h] of moving) {
      h.angle += ((h.buttons & RIGHT ? 1 : 0) - (h.buttons & LEFT ? 1 : 0)) * TURN * STEP;
      h.x += Math.cos(h.angle) * speed * STEP;
      h.y += Math.sin(h.angle) * speed * STEP;
      h.gap = (this.clock + h.offset) % GAP_EVERY < GAP_LENGTH;
    }
    // Everyone is checked before anyone draws, so a head-on crash takes both out.
    const crashed = moving.filter(([key, h]) => this.hitsLine(h) || this.hitsHead(key, h));
    for (const [, h] of moving) if (!h.gap) this.fill(h);
    for (const [key] of crashed) this.goOut(key);
  }

  /** Looks just ahead of the dot, so the line behind it never counts. */
  private hitsLine(h: Head): boolean {
    return [-0.9, 0, 0.9].some((side) => {
      const x = h.x + Math.cos(h.angle + side) * (TRAIL_RADIUS + 3);
      const y = h.y + Math.sin(h.angle + side) * (TRAIL_RADIUS + 3);
      if (x < 0 || x >= WORLD.width || y < TOP || y >= WORLD.height) return true;
      return this.filled[Math.floor(y / CELL) * COLUMNS + Math.floor(x / CELL)] === 1;
    });
  }

  private hitsHead(key: string, h: Head): boolean {
    return [...this.heads].some(([k, o]) => k !== key && this.isIn(k) && Math.hypot(o.x - h.x, o.y - h.y) < TRAIL_RADIUS * 2);
  }

  private fill(h: Head): void {
    const reach = Math.ceil(TRAIL_RADIUS / CELL);
    const column = Math.floor(h.x / CELL);
    const row = Math.floor(h.y / CELL);
    for (let r = Math.max(0, row - reach); r <= Math.min(ROWS - 1, row + reach); r++) {
      for (let c = Math.max(0, column - reach); c <= Math.min(COLUMNS - 1, column + reach); c++) {
        if (Math.hypot((c + 0.5) * CELL - h.x, (r + 0.5) * CELL - h.y) <= TRAIL_RADIUS) this.filled[r * COLUMNS + c] = 1;
      }
    }
  }
}
