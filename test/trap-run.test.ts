import assert from 'node:assert/strict';
import { test } from 'node:test';
import { LEVELS, PARTS, RUN_SECONDS, TrapRun } from '../src/games/trap-run.ts';
import type { PartKind } from '../src/games/trap-run.ts';
import { createBody, overlaps, setButtons, step, STEP, WORLD } from '../src/shared/physics.ts';
import { JUMP, LEFT, RIGHT } from '../src/shared/protocol.ts';
import { people, seeded } from './helpers.ts';

/** Skips placing parts, so a test can set up its own course. */
function racing(count: number, parts: [PartKind, number, number, string][] = []) {
  const g = new TrapRun(people(count), 8, () => 0);
  g.parts = parts.map(([kind, x, y, owner]) => ({ kind, x, y, owner, w: PARTS[kind].w, h: PARTS[kind].h }));
  for (const b of g.builders.values()) b.placed = true;
  g.update(0);
  assert.equal(g.phase, 'run');
  return g;
}
const teleport = (g: TrapRun, key: string, x: number, y: number) => Object.assign(g.runners.get(key)!.body, { x, y, vx: 0, vy: 0 });
const atFlag = (g: TrapRun, key: string) => teleport(g, key, g.level.flag.x - 10, g.level.flag.y + 20);

test('every level can be finished without any parts', () => {
  for (const level of LEVELS) {
    const random = seeded(7);
    let finished = false;
    for (let attempt = 0; attempt < 4000 && !finished; attempt++) {
      const b = createBody(level.start.x, level.start.y);
      let hold = 0;
      for (let t = 0; t < 12 && b.y < WORLD.height && !finished; t += STEP) {
        if ((hold -= STEP) <= 0) {
          hold = 0.1 + random() * 0.5;
          setButtons(b, (random() < 0.85 ? RIGHT : random() < 0.5 ? LEFT : 0) | (random() < 0.55 ? JUMP : 0));
        }
        step(b, level.platforms);
        finished = overlaps(b, level.flag);
      }
    }
    assert.ok(finished, level.name);
  }
});

test('finishing scores when someone else fails, with a bonus for being first', () => {
  const g = racing(3);
  atFlag(g, 'p0');
  g.update(STEP);
  atFlag(g, 'p1');
  teleport(g, 'p2', 300, 2000);
  g.update(STEP);
  assert.equal(g.phase, 'score');
  assert.deepEqual([...g.scores], [['p0', 4], ['p1', 3], ['p2', 0]]);
});

test('nobody scores when everyone or no one finishes', () => {
  for (const all of [true, false]) {
    const g = racing(2);
    for (const key of ['p0', 'p1']) all ? atFlag(g, key) : teleport(g, key, 300, 2000);
    g.update(STEP);
    assert.equal(g.phase, 'score');
    assert.deepEqual([...g.scores.values()], [0, 0]);
  }
});

test('a trap scores for its owner, but not for catching its owner', () => {
  const g = racing(3, [['spikes', 400, 580, 'p1']]);
  teleport(g, 'p0', 420, 550);
  teleport(g, 'p1', 420, 550);
  atFlag(g, 'p2');
  g.update(STEP);
  assert.deepEqual([...g.scores], [['p0', 0], ['p1', 1], ['p2', 4]]);
});

test('springs launch, and arrows stop at walls', () => {
  const g = racing(2, [['spring', 400, 580, 'p0'], ['launcher', 700, 300, 'p0'], ['block', 560, 280, 'p0']]);
  teleport(g, 'p0', 410, 540);
  for (let i = 0; i < 4; i++) g.update(STEP);
  assert.ok(g.runners.get('p0')!.body.vy < -1000);
  g.clock = 0.05;
  assert.ok(g.arrowAt(g.parts[1]));
  g.clock = 0.5;
  assert.equal(g.arrowAt(g.parts[1]), null);
});

test('parts can only go in free space, and bombs only on parts', () => {
  const g = new TrapRun(people(2), 8, () => 0);
  const at = (kind: PartKind, x: number, y: number) => g.canPlace(kind, { x, y, w: PARTS[kind].w, h: PARTS[kind].h });
  assert.equal(at('plank', 300, 300), true);
  assert.equal(at('plank', 20, 560), false, 'on the start');
  assert.equal(at('plank', 400, 600), false, 'inside a platform');
  assert.equal(at('bomb', 300, 300), false);
  g.parts.push({ kind: 'block', x: 300, y: 300, w: 40, h: 80, owner: 'p0' });
  assert.equal(at('plank', 300, 300), false);
  assert.equal(at('bomb', 300, 300), true);
});

test('offers always include something helpful, and time limits keep the game moving', () => {
  const g = new TrapRun(people(4), 8, seeded(3));
  let rounds = 0;
  for (let t = 0; t < 2000 && !g.over; t += 0.05) {
    if (g.phase === 'place' && g.round > rounds) {
      rounds = g.round;
      for (const b of g.builders.values()) {
        assert.equal(new Set(b.offers).size, 3);
        assert.ok(b.offers.some((k) => PARTS[k].helps));
      }
    }
    g.update(0.05);
  }
  assert.equal(g.over, true);
  assert.equal(rounds, 8);
});

test('someone who leaves does not hold up the others, and a newcomer plays next round', () => {
  const g = racing(2);
  const [a, b] = people(3);
  g.players = [a, { ...b, connected: false }, people(3)[2]];
  assert.equal(g.viewFor('p2').v, 'wait');
  atFlag(g, 'p0');
  g.update(STEP);
  assert.equal(g.phase, 'score');
  g.update(RUN_SECONDS);
  assert.deepEqual([...g.builders.keys()], ['p0', 'p2']);
});
