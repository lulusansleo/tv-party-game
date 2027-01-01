import type { TvToPhone } from '../shared/protocol.ts';
import { Link } from './link.ts';
import type { Relay } from './relay.ts';
import { PROTOCOL, phoneTopic, randomId, tvTopic } from './rooms.ts';
import type { Knock } from './rooms.ts';
import type { Connection, Room } from './room.ts';

/** A phone that says nothing for this long is gone, or its screen is locked. */
const SILENT_MS = 9000;

export interface HostStatus {
  /** Connected to the relay, so new phones can join. Phones already connected directly don't need it. */
  online: boolean;
  /** Another screen has opened with the same code. */
  replaced: boolean;
}

/** The TV's side: answers phones that knock and hands their messages to the room. */
export function host(relay: Relay, code: string, room: Room): HostStatus {
  const status: HostStatus = { online: false, replaced: false };
  const links = new Map<string, { conn: Connection; heardAt: number }>();
  const me = randomId();
  let announced = false;

  const door = relay.subscribe(
    tvTopic(code),
    (data) => {
      const k = data as Knock;
      if (status.replaced) return;
      if (k?.k === 'tv' && k.id !== me) {
        status.replaced = true;
        for (const { conn } of links.values()) conn.close();
        door.close();
      }
      if (k?.k === 'phone' && typeof k.link === 'string' && /^\w{8,64}$/.test(k.link) && !links.has(k.link)) {
        answer(k.link, k.protocol);
      }
    },
    (ready) => {
      // The relay may reconnect many times, but only the first time is news to other TVs.
      if (ready && !announced) {
        announced = true;
        door.send({ k: 'tv', id: me } satisfies Knock);
      }
      status.online = ready;
    },
  );

  function answer(id: string, protocol: number): void {
    const topic = relay.subscribe(
      phoneTopic(code, id),
      (data) => void link.receive(data),
      (ready) => {
        if (!ready || greeted) return;
        greeted = true;
        conn.send(protocol === PROTOCOL ? { t: 'welcome' } : { t: 'update', who: protocol > PROTOCOL ? 'tv' : 'phone' });
        if (protocol === PROTOCOL) void link.offer();
      },
    );
    let greeted = false;
    const link = new Link(topic);
    const entry = { conn: null as unknown as Connection, heardAt: Date.now() };
    const conn: Connection = {
      send: (m: TvToPhone) => link.send(m),
      close: () => {
        links.delete(id);
        link.close();
      },
    };
    entry.conn = conn;
    links.set(id, entry);
    link.onMessage = (m) => {
      entry.heardAt = Date.now();
      room.receive(conn, m);
    };
    link.onLost = () => drop(conn);
  }

  function drop(conn: Connection): void {
    room.disconnect(conn);
    conn.close();
  }

  setInterval(() => {
    for (const { conn, heardAt } of links.values()) if (Date.now() - heardAt > SILENT_MS) drop(conn);
    room.expire();
  }, 1000);
  return status;
}
