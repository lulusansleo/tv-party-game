import { STEP } from '../shared/physics.ts';
import type { Act, PlayerInfo, View } from '../shared/protocol.ts';
import { LastStanding } from './last-standing.ts';

export const RING = { x: 640, y: 392 };
export const BALL = 27;
const START_RADIUS = 300;
const END_RADIUS = 70;
const SHRINK_SECONDS = 50;
const LAUNCH_SPEED = 540;
const COOLDOWN = 0.6;
/** Above 1, bumps add energy, which makes knocking people out easier. */
const BOUNCE = 1.15;
const SLOWDOWN = 1.5;

export interface Ball {
  x: number;
  y: number;
  vx: number;
  vy: number;
  lastX: number;
  lastY: number;
  /** Where the player is aiming, up to length 1. */
  aimX: number;
  aimY: number;
  rest: number;
}

/** Launch your ball to knock the others off a shrinking platform. */
export class Sumo extends LastStanding {
  readonly balls = new Map<string, Ball>();
  radius = START_RADIUS;

  constructor(players: readonly PlayerInfo[], rounds = 5) {
    super(players, rounds, 65);
  }

  override act(key: string, act: Act): void {
    const b = this.balls.get(key);
    if (act.a !== 'aim' || !b || !this.isIn(key)) return;
    const length = Math.max(1, Math.hypot(act.x, act.y));
    b.aimX = act.x / length;
    b.aimY = act.y / length;
    if (!act.go) return;
    if (this.phase === 'play' && b.rest === 0) {
      b.vx += b.aimX * LAUNCH_SPEED;
      b.vy += b.aimY * LAUNCH_SPEED;
      b.rest = COOLDOWN;
    }
    b.aimX = b.aimY = 0;
  }

  protected controls(): View {
    return { v: 'aim' };
  }

  protected begin(keys: string[]): void {
    this.radius = START_RADIUS;
    this.balls.clear();
    keys.forEach((key, i) => {
      const a = (i / keys.length + this.round * 0.13) * Math.PI * 2;
      const x = RING.x + Math.cos(a) * 190;
      const y = RING.y + Math.sin(a) * 190;
      this.balls.set(key, { x, y, lastX: x, lastY: y, vx: 0, vy: 0, aimX: 0, aimY: 0, rest: 0 });
    });
  }

  protected advance(): void {
    this.radius = START_RADIUS - (START_RADIUS - END_RADIUS) * Math.min(1, this.clock / SHRINK_SECONDS);
    const playing = [...this.balls].filter(([key]) => this.isIn(key));
    const slow = Math.exp(-SLOWDOWN * STEP);
    for (const [, b] of playing) {
      b.lastX = b.x;
      b.lastY = b.y;
      b.x += b.vx * STEP;
      b.y += b.vy * STEP;
      b.vx *= slow;
      b.vy *= slow;
      b.rest = Math.max(0, b.rest - STEP);
    }
    playing.forEach(([, a], i) => playing.slice(i + 1).forEach(([, b]) => bump(a, b)));
    for (const [key, b] of playing) if (Math.hypot(b.x - RING.x, b.y - RING.y) > this.radius) this.goOut(key);
  }
}

function bump(a: Ball, b: Ball): void {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const distance = Math.hypot(dx, dy) || 0.01;
  const overlap = BALL * 2 - distance;
  if (overlap <= 0) return;
  const nx = dx / distance;
  const ny = dy / distance;
  a.x -= (nx * overlap) / 2;
  a.y -= (ny * overlap) / 2;
  b.x += (nx * overlap) / 2;
  b.y += (ny * overlap) / 2;
  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
  if (closing <= 0) return;
  const push = (closing * (1 + BOUNCE)) / 2;
  a.vx -= push * nx;
  a.vy -= push * ny;
  b.vx += push * nx;
  b.vy += push * ny;
}
