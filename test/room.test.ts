import assert from 'node:assert/strict';
import { test } from 'node:test';
import { lanAddress } from '../server/address.ts';
import { KEEP_SLOT_MS, Room } from '../server/room.ts';
import { buttonsAt } from '../src/phone/touch.ts';
import { JUMP, LEFT, RIGHT } from '../src/shared/protocol.ts';

class Fake {
  got: any[] = [];
  closed = false;
  send(data: string) { this.got.push(JSON.parse(data)); }
  close() { this.closed = true; }
  last(t: string) { return this.got.filter((m) => m.t === t).at(-1); }
}

function setup() {
  const clock = { now: 0 };
  const room = new Room('http://tv/', () => clock.now);
  const tv = new Fake();
  room.receive(tv, '{"t":"tv"}');
  const join = (n: number, name = '') => {
    const phone = new Fake();
    room.receive(phone, JSON.stringify({ t: 'join', id: `phone-id-${n}`, name }));
    return phone;
  };
  return { clock, room, tv, join };
}

test('eight phones join, the ninth is told the game is full', () => {
  const { tv, join } = setup();
  for (let i = 0; i < 8; i++) assert.equal(join(i).last('joined').slot, i);
  assert.equal(join(8).last('joined'), undefined);
  assert.equal(join(9).got[0].t, 'full');
  assert.equal(tv.last('state').players.length, 8);
});

test('a phone that comes back gets its slot and name again', () => {
  const { room, tv, join } = setup();
  join(0, 'Ana');
  const phone = join(1, 'Bo');
  room.disconnect(phone);
  assert.equal(tv.last('state').players[1].connected, false);
  const back = join(1);
  assert.deepEqual(back.last('joined'), { t: 'joined', slot: 1, name: 'Bo', phase: 'lobby' });
});

test('the old connection closing late does not drop the new one', () => {
  const { room, tv, join } = setup();
  const old = join(0);
  join(0);
  assert.equal(old.closed, true);
  room.disconnect(old);
  assert.equal(tv.last('state').players[0].connected, true);
});

test('empty slots are freed after a while, or sooner when the room is full', () => {
  const { clock, room, tv, join } = setup();
  const phones = Array.from({ length: 8 }, (_, i) => join(i));
  room.disconnect(phones[3]);
  assert.equal(join(20).last('joined').slot, 3);
  room.disconnect(phones[5]);
  clock.now = KEEP_SLOT_MS;
  room.expire();
  assert.equal(tv.last('state').players.length, 7);
});

test('input and delay checks travel between the phone and the TV', () => {
  const { room, tv, join } = setup();
  join(0);
  const phone = join(1);
  room.receive(phone, '{"t":"input","buttons":5}');
  assert.deepEqual(tv.last('input'), { t: 'input', slot: 1, buttons: 5 });
  room.receive(phone, '{"t":"ping","at":42,"delay":9}');
  assert.deepEqual(tv.last('ping'), { t: 'ping', slot: 1, at: 42, delay: 9 });
  room.receive(tv, '{"t":"pong","slot":1,"at":42}');
  assert.deepEqual(phone.last('pong'), { t: 'pong', at: 42 });
});

test('broken messages are ignored', () => {
  const { room, tv, join } = setup();
  const phone = join(0);
  const before = tv.got.length;
  for (const raw of ['', 'null', '[]', '{"t":"input","buttons":"x"}', '{"t":"join","id":"<b>"}', '{"t":"phase","phase":"x"}']) {
    room.receive(phone, raw);
  }
  assert.equal(tv.got.length, before);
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
