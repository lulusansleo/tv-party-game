import { lang, t } from '../shared/lang.ts';
import type { Lang } from '../shared/lang.ts';
import { MAX_PLAYERS, parsePhoneMessage } from '../shared/protocol.ts';
import type { Act, PlayerInfo, TvToPhone, View } from '../shared/protocol.ts';

/** The part of a phone's link the room needs, so tests can use a plain object. */
export interface Connection {
  send(m: TvToPhone): void;
  close(): void;
}

interface Player {
  key: string;
  name: string;
  slot: number;
  conn: Connection | null;
  leftAt: number;
  /** What the phone shows, sent again when it reconnects. */
  view: string;
}

interface Listener {
  act(key: string, act: Act): void;
  input?(key: string, buttons: number): void;
}

/** How long a slot is kept for a phone that locked or lost its connection. */
export const KEEP_SLOT_MS = 60_000;

/** Who is playing. Runs on the TV and keeps each player's place, color and screen while phones come and go. */
export class Room {
  /** Sorted by slot, and replaced whenever someone joins or leaves. */
  players: readonly PlayerInfo[] = [];
  private all: Player[] = [];
  private listener: Listener | null = null;
  private now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** Sends what players do to one scene. The next scene to call this takes over. */
  listen(l: Listener): void {
    this.listener = l;
  }

  /** Sets what a phone shows. Cheap to call every frame: only changes are sent. */
  show(key: string, view: View): void {
    const player = this.all.find((p) => p.key === key);
    const json = JSON.stringify(view);
    if (!player || player.view === json) return;
    player.view = json;
    player.conn?.send({ t: 'view', view });
  }

  /** Tells phones which language their own buttons should use. */
  speak(lang: Lang): void {
    for (const p of this.all) p.conn?.send({ t: 'lang', lang });
  }

  receive(conn: Connection, raw: unknown): void {
    const m = parsePhoneMessage(raw);
    if (!m) return;
    if (m.t === 'join') {
      this.join(conn, m.id, m.name);
      return;
    }
    if (m.t === 'ping') {
      conn.send({ t: 'pong', at: m.at });
      return;
    }
    const player = this.all.find((p) => p.conn === conn);
    if (!player) return;
    if (m.t === 'act') this.listener?.act(player.key, m.act);
    if (m.t === 'input') this.listener?.input?.(player.key, m.buttons);
  }

  disconnect(conn: Connection): void {
    const player = this.all.find((p) => p.conn === conn);
    if (!player) return;
    player.conn = null;
    player.leftAt = this.now();
    this.listener?.input?.(player.key, 0);
    this.update();
  }

  /** Frees the slots of phones that have been gone too long. */
  expire(): void {
    const kept = this.all.filter((p) => p.conn || this.now() - p.leftAt < KEEP_SLOT_MS);
    if (kept.length === this.all.length) return;
    this.all = kept;
    this.update();
  }

  private join(conn: Connection, id: string, name: string): void {
    let player = this.all.find((p) => p.key === id);
    if (player) {
      if (player.conn && player.conn !== conn) {
        player.conn.send({ t: 'replaced' });
        player.conn.close();
      }
      player.conn = conn;
      player.name = name || player.name;
    } else {
      const slot = this.freeSlot();
      if (slot === null) {
        conn.send({ t: 'full' });
        return;
      }
      player = { key: id, name: name || t('Player {n}', { n: slot + 1 }), slot, conn, leftAt: 0, view: '' };
      this.all.push(player);
    }
    conn.send({ t: 'lang', lang: lang() });
    conn.send({ t: 'joined', slot: player.slot, name: player.name });
    if (player.view) conn.send({ t: 'view', view: JSON.parse(player.view) });
    this.update();
  }

  private freeSlot(): number | null {
    const used = new Set(this.all.map((p) => p.slot));
    for (let s = 0; s < MAX_PLAYERS; s++) if (!used.has(s)) return s;
    // Full, but someone here may have left: reuse the slot that has been empty the longest.
    const gone = this.all.filter((p) => !p.conn).sort((a, b) => a.leftAt - b.leftAt)[0];
    if (!gone) return null;
    this.all = this.all.filter((p) => p !== gone);
    return gone.slot;
  }

  private update(): void {
    this.players = [...this.all]
      .sort((a, b) => a.slot - b.slot)
      .map(({ key, slot, name, conn }) => ({ key, slot, name, connected: conn !== null }));
  }
}
