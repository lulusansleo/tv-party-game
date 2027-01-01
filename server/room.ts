import { createHash } from 'node:crypto';
import { MAX_PLAYERS, parsePhoneMessage } from '../src/shared/protocol.ts';
import type { PlayerInfo, ServerToPhone, ServerToTv, TvMessage, View } from '../src/shared/protocol.ts';

/** The part of a WebSocket the room needs, so tests can use a plain object. */
export interface Connection {
  send(data: string): void;
  close(): void;
}

interface Player {
  id: string;
  key: string;
  name: string;
  slot: number;
  conn: Connection | null;
  leftAt: number;
  /** The last screen the TV sent, shown again when the phone reconnects. */
  view: View | null;
}

/** How long a slot is kept for a phone that locked or lost Wi-Fi. */
export const KEEP_SLOT_MS = 60_000;

/** One room: a TV, up to 8 phones, and the relay between them. */
export class Room {
  private tv: Connection | null = null;
  private players: Player[] = [];
  private url: string;
  private now: () => number;

  constructor(url: string, now: () => number = Date.now) {
    this.url = url;
    this.now = now;
  }

  receive(conn: Connection, raw: string): void {
    let m: unknown;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (conn === this.tv) this.fromTv(m as TvMessage);
    else if ((m as TvMessage | null)?.t === 'tv') this.setTv(conn);
    else this.fromPhone(conn, m);
  }

  disconnect(conn: Connection): void {
    if (conn === this.tv) {
      this.tv = null;
      this.tellPhonesAboutTv();
      return;
    }
    const player = this.players.find((p) => p.conn === conn);
    if (!player) return;
    player.conn = null;
    player.leftAt = this.now();
    this.sendState();
  }

  /** Frees the slots of phones that have been gone too long. */
  expire(): void {
    const kept = this.players.filter((p) => p.conn || this.now() - p.leftAt < KEEP_SLOT_MS);
    if (kept.length === this.players.length) return;
    this.players = kept;
    this.sendState();
  }

  private setTv(conn: Connection): void {
    if (this.tv) {
      this.toTv({ t: 'replaced' });
      this.tv.close();
    }
    this.tv = conn;
    this.tellPhonesAboutTv();
    this.sendState();
  }

  private tellPhonesAboutTv(): void {
    for (const p of this.players) this.toPhone(p.conn, { t: 'tv', on: this.tv !== null });
  }

  private fromTv(m: TvMessage): void {
    if (m?.t !== 'view' && m?.t !== 'pong') return;
    const player = this.players.find((p) => p.key === m.key);
    if (!player) return;
    if (m.t === 'pong') {
      this.toPhone(player.conn, { t: 'pong', at: m.at });
    } else {
      player.view = m.view;
      this.toPhone(player.conn, { t: 'view', view: m.view });
    }
  }

  private fromPhone(conn: Connection, raw: unknown): void {
    const m = parsePhoneMessage(raw);
    if (!m) return;
    if (m.t === 'join') {
      this.join(conn, m.id, m.name, m.slot);
      return;
    }
    const key = this.players.find((p) => p.conn === conn)?.key;
    if (key) this.toTv({ ...m, key });
  }

  private join(conn: Connection, id: string, name: string, wanted: number | null): void {
    let player = this.players.find((p) => p.id === id);
    if (player) {
      if (player.conn && player.conn !== conn) {
        this.toPhone(player.conn, { t: 'replaced' });
        player.conn.close();
      }
      player.conn = conn;
      player.name = name || player.name;
    } else {
      const slot = this.freeSlot(wanted);
      if (slot === null) {
        this.toPhone(conn, { t: 'full' });
        return;
      }
      const key = createHash('sha256').update(id).digest('hex').slice(0, 12);
      player = { id, key, name: name || `Player ${slot + 1}`, slot, conn, leftAt: 0, view: null };
      this.players.push(player);
    }
    this.toPhone(conn, { t: 'joined', slot: player.slot, name: player.name });
    this.toPhone(conn, { t: 'tv', on: this.tv !== null });
    if (player.view) this.toPhone(conn, { t: 'view', view: player.view });
    this.sendState();
  }

  /** After a server restart, phones ask for the slot they had, so colors don't change mid-game. */
  private freeSlot(wanted: number | null): number | null {
    const used = new Set(this.players.map((p) => p.slot));
    if (wanted !== null && !used.has(wanted)) return wanted;
    for (let s = 0; s < MAX_PLAYERS; s++) if (!used.has(s)) return s;
    // Full, but someone here may have left: reuse the slot that has been empty the longest.
    const gone = this.players.filter((p) => !p.conn).sort((a, b) => a.leftAt - b.leftAt)[0];
    if (!gone) return null;
    this.players = this.players.filter((p) => p !== gone);
    return gone.slot;
  }

  private sendState(): void {
    const players: PlayerInfo[] = [...this.players]
      .sort((a, b) => a.slot - b.slot)
      .map(({ key, slot, name, conn }) => ({ key, slot, name, connected: conn !== null }));
    this.toTv({ t: 'state', players, url: this.url });
  }

  private toTv(m: ServerToTv): void {
    this.tv?.send(JSON.stringify(m));
  }

  private toPhone(conn: Connection | null, m: ServerToPhone): void {
    conn?.send(JSON.stringify(m));
  }
}
