import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FakeArtist, SECRET_SECONDS } from '../src/games/fake-artist.ts';
import { GreedyVault } from '../src/games/greedy-vault.ts';
import { WORDS } from '../src/games/words.ts';
import type { Act } from '../src/shared/protocol.ts';
import { people, seeded } from './helpers.ts';

const LINE: Act = { a: 'stroke', i: 0, ink: 0, points: [1, 1, 9, 9] };

/** Skips to the vote, with everyone drawing. */
function voting(count = 4, rounds = 1) {
  const g = new FakeArtist(people(count), rounds, seeded(7));
  g.update(SECRET_SECONDS);
  while (g.phase === 'draw') {
    g.act(g.artist!, LINE);
    g.act(g.artist!, { a: 'drawn' });
  }
  assert.equal(g.phase, 'vote');
  const honest = g.players.map((p) => p.key).filter((k) => k !== g.faker);
  const vote = (key: string, suspect: string) => g.act(key, { a: 'vote', id: g.players.findIndex((p) => p.key === suspect) });
  return { g, honest, vote };
}
const pickWord = (g: FakeArtist, right: boolean) => {
  const view = g.viewFor(g.faker);
  assert.ok(view.v === 'vote');
  assert.equal(view.options.length, 6);
  g.act(g.faker, { a: 'vote', id: view.options.find((o) => (o.text === g.word) === right)!.id });
};

test('every word is there once, and each category has enough for the faker to choose from', () => {
  for (const words of Object.values(WORDS)) {
    const all = Object.values(words).flat();
    assert.equal(new Set(all).size, all.length);
    assert.ok(Object.values(words).every((w) => w.length >= 6));
  }
});

test('only the faker is kept in the dark, and never draws first', () => {
  for (let seed = 1; seed < 20; seed++) {
    const g = new FakeArtist(people(5), 1, seeded(seed));
    const knows = (key: string) => JSON.stringify(g.viewFor(key)).includes(`"${g.word}"`);
    for (const p of g.players) assert.equal(knows(p.key), p.key !== g.faker);
    g.update(SECRET_SECONDS);
    assert.notEqual(g.artist, g.faker);
    while (g.artist !== g.faker) g.act(g.artist!, LINE), g.act(g.artist!, { a: 'drawn' });
    assert.ok(!JSON.stringify(g.viewFor(g.faker)).includes(g.word));
  }
});

test('each player adds two lines, and a phone that is gone only holds things up briefly', () => {
  const { g } = voting(4);
  assert.equal(g.lines.length, 8);
  const h = new FakeArtist(people(4), 1, seeded(2));
  h.update(SECRET_SECONDS);
  const gone = h.artist!;
  h.players = people(4).map((p) => ({ ...p, connected: p.key !== gone }));
  h.update(0.1);
  h.update(5);
  assert.notEqual(h.artist, gone);
});

test('a caught faker loses, unless they find the word', () => {
  for (const right of [false, true]) {
    const { g, honest: [a, b, c], vote } = voting();
    vote(a, g.faker);
    vote(a, b);
    vote(b, g.faker);
    vote(c, a);
    vote(g.faker, b);
    g.update(0.1);
    assert.equal(g.phase, 'guess');
    pickWord(g, right);
    assert.equal(g.phase, 'reveal');
    assert.deepEqual([a, b, c, g.faker].map((k) => g.scores.get(k)), right ? [1, 1, 0, 3] : [2, 2, 1, 0]);
    g.update(60);
    assert.ok(g.over);
  }
});

test('a tied vote lets the faker get away', () => {
  const { g, honest: [a, b, c], vote } = voting();
  vote(a, g.faker);
  vote(b, g.faker);
  vote(c, a);
  vote(g.faker, a);
  g.update(0.1);
  assert.equal(g.phase, 'reveal');
  assert.equal(g.scores.get(g.faker), 3);
});

test('in Greedy Vault, only a chest picked by one player pays', () => {
  const g = new GreedyVault(people(4), 2, seeded(3));
  assert.deepEqual([...g.chests], [...new Set(g.chests)], 'no two chests are worth the same');
  g.act('p0', { a: 'vote', id: 0 });
  g.act('p1', { a: 'vote', id: 2 });
  g.act('p2', { a: 'vote', id: 1 });
  g.act('p2', { a: 'vote', id: 2 });
  g.act('p3', { a: 'vote', id: 50 });
  const [small] = g.chests;
  g.update(60);
  assert.equal(g.phase, 'open');
  assert.deepEqual([...g.scores.values()], [small, 0, 0, 0]);
  g.act('p3', { a: 'vote', id: 1 });
  assert.equal(g.picks.has('p3'), false, 'too late');
  g.players = people(5);
  g.update(60);
  assert.equal(g.viewFor('p4').v, 'vote', 'a newcomer joins the next round');
  g.update(60);
  g.update(60);
  assert.ok(g.over);
});
