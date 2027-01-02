import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ColorPanic, PANEL_WIDTH } from '../src/games/color-panic.ts';
import { HotBomb } from '../src/games/hot-bomb.ts';
import type { LastStanding } from '../src/games/last-standing.ts';
import { RING, Sumo } from '../src/games/sumo.ts';
import { PLACE_POINTS, ranking, Tournament } from '../src/games/tournament.ts';
import { Trails } from '../src/games/trails.ts';
import { STEP } from '../src/shared/physics.ts';
import { LEFT, RIGHT } from '../src/shared/protocol.ts';
import { people, seeded } from './helpers.ts';

/** Skips to the moment a round starts. */
function playing<G extends LastStanding>(g: G): G {
  while (g.phase !== 'play') g.update(0.1);
  return g;
}
const run = (g: LastStanding, seconds: number) => {
  for (let t = 0; t < seconds; t += STEP) g.update(STEP);
};
const games: Record<string, (count: number, seed: number) => LastStanding & { input?(k: string, b: number): void }> = {
  trails: (n, s) => new Trails(people(n), 3, seeded(s)),
  sumo: (n) => new Sumo(people(n), 3),
  panic: (n, s) => new ColorPanic(people(n), 3, seeded(s)),
  bomb: (n, s) => new HotBomb(people(n), 3, seeded(s)),
};

test('every quick game ends, whether players do nothing or press at random', () => {
  for (const [name, create] of Object.entries(games)) {
    for (const active of [false, true]) {
      const g = create(8, 11);
      const random = seeded(4);
      let t = 0;
      for (; t < 400 && !g.over; t += 1 / 30) {
        if (active) {
          const key = `p${Math.floor(random() * 8)}`;
          g.input?.(key, Math.floor(random() * 8));
          g.act(key, { a: 'aim', x: random() * 2 - 1, y: random() * 2 - 1, go: true });
        }
        g.update(1 / 30);
      }
      assert.ok(g.over, `${name} was still going`);
    }
  }
});

test('you score one point for each player you outlast, and ties share', () => {
  const g = playing(new Sumo(people(4), 3));
  const fling = (key: string) => Object.assign(g.balls.get(key)!, { x: 5000 });
  fling('p0');
  g.update(STEP);
  fling('p1');
  fling('p2');
  g.update(STEP);
  assert.equal(g.phase, 'score');
  assert.deepEqual([...g.scores.values()], [0, 1, 1, 3]);
  assert.equal(g.headline, 'P3 survives!');
});

test('someone who leaves is out, and a newcomer waits for the next round', () => {
  const g = playing(new Trails(people(3), 3, seeded(1)));
  const [a, b, c] = people(3);
  g.players = [a, b, { ...c, connected: false }, { ...c, key: 'new' }];
  g.update(STEP);
  assert.equal(g.isIn('p2'), false);
  assert.equal(g.viewFor('new').v, 'wait');
});

test('in Trails, turning in a full circle hits your own line, but turning alone does not', () => {
  const g = playing(new Trails(people(2), 3, seeded(1)));
  const h = g.heads.get('p0')!;
  Object.assign(h, { x: 300, y: 300, offset: 0.5 });
  g.input('p0', LEFT);
  run(g, 1.8);
  assert.equal(g.isIn('p0'), true);
  run(g, 0.7);
  assert.equal(g.isIn('p0'), false);
});

test('in Trails, a fresh line blocks others, and a head-on crash takes both out', () => {
  const crossing = playing(new Trails(people(3), 3, seeded(1)));
  Object.assign(crossing.heads.get('p0')!, { x: 300, y: 300, angle: 0, offset: 0.5 });
  Object.assign(crossing.heads.get('p1')!, { x: 340, y: 420, angle: -Math.PI / 2, offset: 0.5 });
  run(crossing, 1);
  assert.equal(crossing.isIn('p0'), true);
  assert.equal(crossing.isIn('p1'), false);

  const headOn = playing(new Trails(people(3), 3, seeded(1)));
  Object.assign(headOn.heads.get('p0')!, { x: 300, y: 300, angle: 0 });
  Object.assign(headOn.heads.get('p1')!, { x: 400, y: 300, angle: Math.PI });
  run(headOn, 0.5);
  assert.equal(headOn.isIn('p0') || headOn.isIn('p1'), false);
  assert.equal(headOn.outAt.get('p0'), headOn.outAt.get('p1'));
});

test('in Sumo, a launch pushes the ball it hits, and there is a pause between launches', () => {
  const g = playing(new Sumo(people(2), 3));
  const [a, b] = [g.balls.get('p0')!, g.balls.get('p1')!];
  Object.assign(a, { x: RING.x - 100, y: RING.y });
  Object.assign(b, { x: RING.x, y: RING.y });
  g.act('p0', { a: 'aim', x: 1, y: 0, go: true });
  const speed = a.vx;
  g.act('p0', { a: 'aim', x: 1, y: 0, go: true });
  assert.equal(a.vx, speed);
  run(g, 0.3);
  assert.ok(b.vx > 300 && a.vx < b.vx);
});

test('in Color Panic, the right panel holds, the others drop, and each call is quicker', () => {
  const g = playing(new ColorPanic(people(3), 3, seeded(9)));
  const first: number[] = [];
  const safe = () => g.panels.indexOf(g.called) * PANEL_WIDTH + 30;
  const wrong = g.panels.findIndex((c) => c !== g.called) * PANEL_WIDTH + 30;
  g.jumpers.get('p0')!.body.x = g.jumpers.get('p1')!.body.x = safe();
  g.jumpers.get('p2')!.body.x = wrong;
  for (let t = 0; t < 30 && g.calls < 4; t += STEP) {
    if (g.stage === 'call' && first.length < g.calls) first.push(g.stageLength);
    if (g.stage === 'call') for (const key of ['p0', 'p1']) g.jumpers.get(key)!.body.x = safe();
    g.update(STEP);
  }
  assert.equal(g.isIn('p2'), false);
  assert.equal(g.isIn('p0') && g.isIn('p1'), true);
  assert.ok(first[0] > first[1] && first[1] > first[2]);
  g.input('p0', RIGHT);
});

test('in Hot Bomb, a touch passes the bomb once, and the holder goes out when it explodes', () => {
  const g = playing(new HotBomb(people(4), 3, seeded(3)));
  const first = g.holder!;
  const [victim, far1, far2] = [...g.jumpers.keys()].filter((k) => k !== first);
  g.jumpers.get(far1)!.body.x = 1200;
  g.jumpers.get(far2)!.body.x = 1100;
  g.jumpers.get(first)!.body.x = 300;
  g.jumpers.get(victim)!.body.x = 310;
  g.fuse = 20;
  run(g, 0.7);
  assert.equal(g.holder, victim);
  run(g, 0.3);
  assert.equal(g.holder, victim, 'it does not bounce straight back');
  g.fuse = 0.01;
  run(g, 0.1);
  assert.equal(g.isIn(victim), false);
  assert.equal(g.holder, null);
  run(g, 2);
  assert.ok(g.holder && g.isIn(g.holder));
  // The bomb moves on when its holder's phone disconnects.
  g.players = people(4).map((p) => ({ ...p, connected: p.key !== g.holder }));
  const gone = g.holder;
  run(g, 0.1);
  assert.notEqual(g.holder, gone);
});

test('a tournament plays five different games and ends with a big one', () => {
  for (let seed = 1; seed < 20; seed++) {
    assert.ok(!new Tournament(3, seeded(seed)).order.includes('fake-artist'), 'it needs 4 players');
    const t = new Tournament(8, seeded(seed));
    assert.equal(new Set(t.order).size, 5);
    assert.ok(['trap-run', 'bad-art', 'fake-artist'].includes(t.order[4]));
  }
});

test('tournament points follow the places, ties share, and latecomers can join', () => {
  const t = new Tournament(8, seeded(1));
  t.record([['a', 3], ['b', 9], ['c', 9], ['d', 0]]);
  assert.deepEqual(Object.fromEntries(t.totals), { b: 5, c: 5, a: 2, d: 1 });
  t.record([['a', 1], ['e', 4]]);
  assert.equal(t.totals.get('e'), PLACE_POINTS[0]);
  assert.equal(t.played, 2);
  assert.deepEqual(ranking(t.totals).map((r) => r.place), [1, 1, 1, 1, 5]);
});
