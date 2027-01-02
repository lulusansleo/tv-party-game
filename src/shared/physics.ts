import { JUMP, LEFT, RIGHT } from './protocol.ts';

/** Platformer movement with no drawing code, so it can be tested and tuned on its own. Units: pixels, seconds. */

export const WORLD = { width: 1280, height: 720 };
export const STEP = 1 / 120;

/** The numbers to tune when the jump feels wrong. */
export const FEEL = {
  runSpeed: 340,
  groundAccel: 3600,
  airAccel: 2400,
  gravity: 2200,
  maxFall: 900,
  jumpSpeed: 800,
  /** Letting go of jump early caps the upward speed at this, giving a short hop. */
  hopSpeed: 320,
  /** You can still jump this long after running off a ledge. */
  coyote: 0.1,
  /** A jump pressed this long before landing still counts. */
  jumpBuffer: 0.13,
};

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** One-way platforms can be jumped up through. */
export interface Platform extends Rect {
  oneWay?: boolean;
}

export interface Body extends Rect {
  vx: number;
  vy: number;
  buttons: number;
  grounded: boolean;
  coyote: number;
  buffered: number;
  jumping: boolean;
}

export function createBody(x: number, y: number): Body {
  return { x, y, w: 40, h: 48, vx: 0, vy: 0, buttons: 0, grounded: false, coyote: 0, buffered: 0, jumping: false };
}

/** Applies a button change right away, so a tap shorter than one frame still jumps. */
export function setButtons(b: Body, buttons: number): void {
  if (buttons & JUMP && !(b.buttons & JUMP)) b.buffered = FEEL.jumpBuffer;
  b.buttons = buttons;
}

export function step(b: Body, platforms: readonly Platform[], dt = STEP, runSpeed = FEEL.runSpeed): void {
  const direction = (b.buttons & RIGHT ? 1 : 0) - (b.buttons & LEFT ? 1 : 0);
  const accel = (b.grounded ? FEEL.groundAccel : FEEL.airAccel) * dt;
  const target = direction * runSpeed;
  b.vx += Math.max(-accel, Math.min(accel, target - b.vx));

  b.coyote = b.grounded ? FEEL.coyote : Math.max(0, b.coyote - dt);
  if (b.buffered > 0 && b.coyote > 0) {
    b.vy = -FEEL.jumpSpeed;
    b.buffered = 0;
    b.coyote = 0;
    b.jumping = true;
  }
  b.buffered = Math.max(0, b.buffered - dt);
  if (b.jumping && !(b.buttons & JUMP)) {
    b.vy = Math.max(b.vy, -FEEL.hopSpeed);
    b.jumping = false;
  }
  b.vy = Math.min(FEEL.maxFall, b.vy + FEEL.gravity * dt);

  b.x = Math.max(0, Math.min(WORLD.width - b.w, b.x + b.vx * dt));
  for (const p of platforms) {
    if (p.oneWay || !overlaps(b, p)) continue;
    b.x = b.vx > 0 ? p.x - b.w : p.x + p.w;
    b.vx = 0;
  }

  const bottomBefore = b.y + b.h;
  b.y += b.vy * dt;
  b.grounded = false;
  for (const p of platforms) {
    if (!overlaps(b, p)) continue;
    if (b.vy >= 0 && bottomBefore <= p.y + 0.001) {
      b.y = p.y - b.h;
      b.vy = 0;
      b.grounded = true;
      b.jumping = false;
    } else if (!p.oneWay && b.vy < 0) {
      b.y = p.y + p.h;
      b.vy = 0;
      b.jumping = false;
    }
  }
}

export function overlaps(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}
