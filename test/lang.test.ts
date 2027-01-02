import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { same } from '../src/games/bad-art.ts';
import { FakeArtist } from '../src/games/fake-artist.ts';
import { WORDS } from '../src/games/words.ts';
import { Room } from '../src/net/room.ts';
import { cleanCode } from '../src/net/rooms.ts';
import { ordinal, setLang, t } from '../src/shared/lang.ts';
import { people, seeded } from './helpers.ts';

afterEach(() => setLang('en'));

test('text follows the language, with its values filled in', () => {
  assert.equal(t('Round {n} of {all}', { n: 2, all: 5 }), 'Round 2 of 5');
  assert.equal(ordinal(2), '2nd');
  setLang('ja');
  assert.equal(t('Round {n} of {all}', { n: 2, all: 5 }), 'ラウンド 2／5');
  assert.equal(ordinal(2), '2位');
  // A player's name must not be treated as a placeholder.
  assert.equal(t('{names} wins!', { names: '{game}' }), '{game}の勝ち！');
});

test('Japanese titles count as the same in either script, but not with different sounds', () => {
  assert.ok(same('ネコ', 'ねこ。'));
  assert.ok(same('ﾊﾞﾅﾅ', 'バナナ'));
  assert.ok(!same('かき', 'かぎ'));
  assert.ok(!same('はは', 'ぱぱ'));
});

test('secret words come from the chosen language', () => {
  setLang('ja');
  const g = new FakeArtist(people(4), 1, seeded(1));
  assert.ok(WORDS.ja[g.category].includes(g.word));
});

test('phones learn the language when they join and when it changes', () => {
  const got: any[] = [];
  const room = new Room();
  room.receive({ send: (m) => got.push(m), close() {} }, { t: 'join', id: 'phone-id-1', name: '' });
  room.speak('ja');
  assert.deepEqual(got.filter((m) => m.t === 'lang').map((m) => m.lang), ['en', 'ja']);
});

test('a code typed on a Japanese keyboard works', () => {
  assert.equal(cleanCode('ｂｘｋｚ'), 'BXKZ');
});
