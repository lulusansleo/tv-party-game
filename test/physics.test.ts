import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBody, FEEL, setButtons, step, STEP } from '../src/shared/physics.ts';
import type { Body, Platform } from '../src/shared/physics.ts';
import { JUMP, RIGHT } from '../src/shared/protocol.ts';

const FLOOR: Platform[] = [{ x: 0, y: 600, w: 500, h: 50 }];

function run(b: Body, seconds: number, level = FLOOR): number {
  let top = b.y;
  for (let t = 0; t < seconds; t += STEP) {
    step(b, level);
    top = Math.min(top, b.y);
  }
  return top;
}

function standing(x = 100): Body {
  const b = createBody(x, 552);
  run(b, 0.1);
  assert.equal(b.grounded, true);
  return b;
}

test('holding jump goes much higher than tapping it', () => {
  const held = standing();
  setButtons(held, JUMP);
  const high = 552 - run(held, 1);

  const tapped = standing();
  setButtons(tapped, JUMP);
  setButtons(tapped, 0);
  const low = 552 - run(tapped, 1);

  assert.ok(low > 10, `a tap within one frame still jumps, got ${low}`);
  assert.ok(high > low * 3, `held ${high}, tapped ${low}`);
});

test('holding jump does not bounce forever', () => {
  const b = standing();
  setButtons(b, JUMP);
  run(b, 1);
  assert.equal(run(b, 1), 552);
});

test('a jump pressed just after leaving a ledge still works, a late one does not', () => {
  for (const [wait, works] of [[FEEL.coyote - 0.03, true], [FEEL.coyote + 0.03, false]] as const) {
    const b = standing(480);
    setButtons(b, RIGHT);
    while (b.grounded) step(b, FLOOR);
    run(b, wait);
    setButtons(b, RIGHT | JUMP);
    step(b, FLOOR);
    assert.equal(b.vy < 0, works, `waited ${wait}`);
  }
});

test('a jump pressed just before landing still works', () => {
  const b = createBody(100, 540);
  setButtons(b, JUMP);
  assert.ok(run(b, 0.5) < 500);
});

test('one-way platforms let you up through them and then hold you', () => {
  const level = [...FLOOR, { x: 50, y: 500, w: 200, h: 20, oneWay: true }];
  const b = standing();
  setButtons(b, JUMP);
  run(b, 1, level);
  assert.equal(b.y, 452);
  assert.equal(b.grounded, true);
});

test('walls stop you', () => {
  const level = [...FLOOR, { x: 200, y: 500, w: 40, h: 100 }];
  const b = standing();
  setButtons(b, RIGHT);
  run(b, 1, level);
  assert.equal(b.x, 160);
});
