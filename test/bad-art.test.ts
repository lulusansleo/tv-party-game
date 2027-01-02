import assert from 'node:assert/strict';
import { test } from 'node:test';
import { BadArt, DRAW_SECONDS, same, VOTE_SECONDS, WRITE_SECONDS } from '../src/games/bad-art.ts';
import { PROMPTS } from '../src/games/prompts.ts';
import { MAX_TITLE_LENGTH } from '../src/shared/protocol.ts';
import type { Act } from '../src/shared/protocol.ts';
import { people, seeded } from './helpers.ts';

const LINE: Act = { a: 'stroke', i: 0, ink: 0, points: [1, 1, 9, 9] };

/** A game where everyone has drawn, and the first drawing is waiting for titles. */
function writing(count = 3) {
  const g = new BadArt(people(count), 2, seeded(5));
  for (const p of g.players) {
    g.act(p.key, LINE);
    g.act(p.key, { a: 'drawn' });
  }
  g.update(0.01);
  assert.equal(g.phase, 'write');
  const artist = g.current.artist;
  return { g, artist, others: g.players.map((p) => p.key).filter((k) => k !== artist) };
}
const write = (g: BadArt, key: string, text: string, done = true) => g.act(key, { a: 'text', text, done });

test('prompts fit on a phone and are all different', () => {
  for (const list of Object.values(PROMPTS)) {
    assert.equal(new Set(list).size, list.length);
    assert.deepEqual(list.filter((p) => p.length > MAX_TITLE_LENGTH), []);
  }
});

test('points go to the finder, the artist and the liar', () => {
  const { g, artist, others: [a, b, c] } = writing(4);
  write(g, a, 'fake one');
  write(g, b, 'fake two');
  write(g, c, 'fake three');
  g.update(0.01);
  assert.equal(g.phase, 'vote');
  const real = g.options.find((o) => o.real)!;
  const fake = g.options.find((o) => o.author === a)!;
  g.act(a, { a: 'vote', id: fake.id });
  assert.equal(fake.voters.length, 0, 'nobody votes for their own title');
  g.act(artist, { a: 'vote', id: real.id });
  assert.equal(real.voters.length, 0, 'the artist does not vote');
  g.act(a, { a: 'vote', id: real.id });
  g.act(a, { a: 'vote', id: real.id });
  g.act(b, { a: 'vote', id: fake.id });
  g.act(c, { a: 'vote', id: fake.id });
  g.update(0.01);
  assert.equal(g.phase, 'reveal');
  assert.deepEqual(Object.fromEntries(g.scores), { [artist]: 1, [a]: 3, [b]: 0, [c]: 0 });
});

test('the real title and copies are sent back to be rewritten', () => {
  const { g, others: [a, b] } = writing();
  write(g, a, `The ${g.current.prompt.toUpperCase()}!`);
  const view = g.viewFor(a);
  assert.ok(view.v === 'write' && view.note);
  write(g, a, 'sad lamp');
  write(g, b, 'A sad lamp.');
  assert.equal(g.viewFor(a).v, 'wait');
  assert.equal(g.viewFor(b).v, 'write');
});

test('unfinished titles count when time runs out, and small groups get extra fakes', () => {
  const { g, others: [a] } = writing();
  write(g, a, 'half a tit', false);
  g.update(WRITE_SECONDS);
  assert.ok(g.options.some((o) => o.text === 'half a tit' && o.author === a));
  assert.equal(g.options.length, 4);
  assert.equal(g.options.filter((o) => o.real).length, 1);
});

test('no phone sees the real title early, apart from the artist', () => {
  const { g, others } = writing();
  for (const key of others) assert.ok(!JSON.stringify(g.viewFor(key)).includes(g.current.prompt));
});

test('the game ends on time even if nobody does anything, and skips empty paper', () => {
  const idle = new BadArt(people(3), 2, seeded(1));
  idle.update(DRAW_SECONDS);
  assert.equal(idle.round, 2);
  idle.update(DRAW_SECONDS);
  assert.equal(idle.over, true);

  const { g } = writing(5);
  for (let t = 0; t < 5 * (WRITE_SECONDS + VOTE_SECONDS + 10); t++) g.update(1);
  assert.equal(g.over, true);
});

test('strokes can be undone, and a gap in the strokes is refused', () => {
  const g = new BadArt(people(3), 2, seeded(2));
  const mine = g.drawings.find((d) => d.artist === 'p0')!;
  g.act('p0', { ...LINE, i: 2 });
  assert.equal(mine.strokes.length, 0);
  g.act('p0', LINE);
  g.act('p0', { ...LINE, i: 1 });
  g.act('p0', { a: 'strokes', n: 1 });
  assert.equal(mine.strokes.length, 1);
});

test('titles are compared without case, accents, punctuation or articles', () => {
  assert.ok(same('The Haunted  toilet!', 'haunted toilet'));
  assert.ok(same('Café', 'cafe'));
  assert.ok(!same('haunted toilet', 'haunted sink'));
});
