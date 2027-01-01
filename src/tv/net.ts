import { connect } from '../shared/connect.ts';
import type { Act, PlayerInfo, ServerToTv, TvMessage, View } from '../shared/protocol.ts';

/** What the TV knows about the room. Scenes read it every frame. */
export const room = {
  players: [] as PlayerInfo[],
  url: '',
  online: false,
  replaced: false,
};

interface Listener {
  act(key: string, act: Act): void;
  input?(key: string, buttons: number): void;
}
let listener: Listener | null = null;

/** Sends what players do to one scene. The next scene to call this takes over. */
export function listen(l: Listener): void {
  listener = l;
}

const sent = new Map<string, string>();

/** Sets what a phone shows. Cheap to call every frame: only changes are sent. */
export function showOnPhone(key: string, view: View): void {
  if (!room.online) return;
  const json = JSON.stringify(view);
  if (sent.get(key) === json) return;
  sent.set(key, json);
  link.send({ t: 'view', key, view });
}

export function playerByKey(key: string): PlayerInfo | undefined {
  return room.players.find((p) => p.key === key);
}

const link = connect<ServerToTv, TvMessage>(
  () => {
    room.online = true;
    // The server may have restarted and forgotten every screen.
    sent.clear();
    link.send({ t: 'tv' });
  },
  (m) => {
    if (m.t === 'state') {
      room.players = m.players;
      room.url = m.url;
      for (const key of sent.keys()) if (!playerByKey(key)) sent.delete(key);
      for (const p of m.players) if (!p.connected) listener?.input?.(p.key, 0);
    } else if (m.t === 'input') {
      listener?.input?.(m.key, m.buttons);
    } else if (m.t === 'act') {
      listener?.act(m.key, m.act);
    } else if (m.t === 'ping') {
      link.send({ t: 'pong', key: m.key, at: m.at });
    } else if (m.t === 'replaced') {
      room.replaced = true;
      link.stop();
    }
  },
  () => {
    room.online = false;
    for (const p of room.players) listener?.input?.(p.key, 0);
  },
);
