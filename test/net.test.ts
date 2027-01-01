import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lanAddress } from '../server/address.ts';
import { Hub } from '../server/hub.ts';
import { Inbox } from '../src/net/link.ts';
import { KEEP_SLOT_MS, Room } from '../src/net/room.ts';
import { cleanCode, newCode } from '../src/net/rooms.ts';
import { buttonsAt } from '../src/phone/touch.ts';
import { JUMP, LEFT, RIGHT } from '../src/shared/protocol.ts';

class Fake {
  got: any[] = [];
  closed = false;
  send(m: unknown) { this.got.push(structuredClone(m)); }
  close() { this.closed = true; }
  last(t: string) { return this.got.filter((m) => m.t === t).at(-1); }
}

function setup() {
  const clock = { now: 0 };
  const room = new Room(() => clock.now);
  const heard: unknown[] = [];
  room.listen({ act: (key, act) => heard.push([key, act]), input: (key, buttons) => heard.push([key, buttons]) });
  const join = (n: number, name = '') => {
    const phone = new Fake();
    room.receive(phone, { t: 'join', id: `phone-id-${n}`, name });
    return phone;
  };
  return { clock, room, heard, join };
}

test('eight phones join, the ninth is told the game is full', () => {
  const { room, join } = setup();
  for (let i = 0; i < 8; i++) assert.equal(join(i).last('joined').slot, i);
  assert.equal(join(8).got[0].t, 'full');
  assert.equal(room.players.length, 8);
});

test('a phone that comes back gets its slot and name again', () => {
  const { room, join } = setup();
  join(0, 'Ana');
  room.disconnect(join(1, 'Bo'));
  assert.equal(room.players[1].connected, false);
  assert.deepEqual(join(1).last('joined'), { t: 'joined', slot: 1, name: 'Bo' });
});

test('the old connection closing late does not drop the new one', () => {
  const { room, join } = setup();
  const old = join(0);
  join(0);
  assert.equal(old.closed, true);
  room.disconnect(old);
  assert.equal(room.players[0].connected, true);
});

test('empty slots are freed after a while, or sooner when the room is full', () => {
  const { clock, room, join } = setup();
  const phones = Array.from({ length: 8 }, (_, i) => join(i));
  room.disconnect(phones[3]);
  assert.equal(join(20).last('joined').slot, 3);
  room.disconnect(phones[5]);
  clock.now = KEEP_SLOT_MS;
  room.expire();
  assert.equal(room.players.length, 7);
});

test('the game hears phones, and a screen comes back after reconnecting', () => {
  const { room, heard, join } = setup();
  join(0);
  const phone = join(1);
  const { key } = room.players[1];
  room.receive(phone, { t: 'input', buttons: 5 });
  assert.deepEqual(heard, [[key, 5]]);
  room.receive(phone, { t: 'ping', at: 42 });
  assert.deepEqual(phone.last('pong'), { t: 'pong', at: 42 });
  room.show(key, { v: 'pad', keys: 'jump' });
  room.show(key, { v: 'pad', keys: 'jump' });
  assert.equal(phone.got.filter((m) => m.t === 'view').length, 1);
  room.disconnect(phone);
  // Otherwise a player whose phone died would keep running.
  assert.deepEqual(heard.at(-1), [key, 0]);
  assert.deepEqual(join(1).last('view').view, { v: 'pad', keys: 'jump' });
});

test('broken messages are ignored', () => {
  const { room, heard, join } = setup();
  const phone = join(0);
  const acts = [
    null, { a: 'x' }, { a: 'game', id: 'x' }, { a: 'move', dx: 'a', dy: 1 }, { a: 'vote', id: -1 }, { a: 'text', text: 5 },
    { a: 'stroke', i: 0, ink: 0, points: [1] }, { a: 'stroke', i: 0, ink: 0, points: [1, 5000] },
  ].map((act) => ({ t: 'act', act }));
  for (const m of [undefined, '', null, [], 5, { t: 'input', buttons: 'x' }, { t: 'join', id: '<b>' }, ...acts]) room.receive(phone, m);
  assert.deepEqual(heard, []);
  assert.equal(room.players.length, 1);
});

test('messages are put back in order, and a lost one only holds up the rest briefly', (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const got: unknown[] = [];
  const inbox = new Inbox((m) => got.push(m));
  inbox.add(1, 'b');
  inbox.add(0, 'a');
  inbox.add(0, 'a again');
  assert.deepEqual(got, ['a', 'b']);
  inbox.add(3, 'd');
  inbox.add(4, 'e');
  assert.deepEqual(got, ['a', 'b']);
  t.mock.timers.tick(1000);
  inbox.add(2, 'too late');
  assert.deepEqual(got, ['a', 'b', 'd', 'e']);
});

test('the home relay passes messages to the others on the same topic', () => {
  const hub = new Hub();
  const client = () => {
    const got: any[] = [];
    return { got, send: (s: string) => void got.push(JSON.parse(s)) };
  };
  const [a, b, c] = [client(), client(), client()];
  const say = (from: typeof a, m: unknown) => hub.receive(from, JSON.stringify(m));
  say(a, { op: 'subscribe', topic: 'x' });
  say(b, { op: 'subscribe', topic: 'x' });
  say(c, { op: 'subscribe', topic: 'y' });
  say(a, { op: 'send', topic: 'x', data: 1 });
  say(c, { op: 'send', topic: 'x', data: 2 });
  for (const broken of ['', 'null', '5', '{"op":"send"}']) hub.receive(a, broken);
  assert.deepEqual(b.got, [{ op: 'ready', topic: 'x' }, { op: 'message', topic: 'x', data: 1 }]);
  hub.leave(b);
  say(a, { op: 'send', topic: 'x', data: 3 });
  assert.equal(b.got.length, 2);
  assert.equal(a.got.length + c.got.length, 2);
});

test('room codes can be typed in any case', () => {
  assert.equal(cleanCode(' bx-k7z '), 'BXKZ');
  for (let i = 0; i < 50; i++) assert.match(newCode(), /^[B-Z]{4}$/);
});

test('fingers map to buttons, several at once', () => {
  const area = { left: 100, width: 400 };
  const at = (...xs: number[]) => buttonsAt(xs.map((clientX) => ({ clientX })), area);
  assert.equal(at(), 0);
  assert.equal(at(110), LEFT);
  assert.equal(at(250), RIGHT);
  assert.equal(at(250, 450), RIGHT | JUMP);
});

test('the address skips container and VM networks', () => {
  const v4 = (address: string, internal = false) => [{ address, family: 'IPv4', internal } as any];
  assert.equal(lanAddress({ lo: v4('127.0.0.1', true), virbr0: v4('192.168.122.1'), wlp2s0: v4('192.168.1.20') }), '192.168.1.20');
  assert.equal(lanAddress({ lo: v4('127.0.0.1', true) }), null);
});
