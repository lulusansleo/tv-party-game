import { MAX_PLAYERS, parseClientMessage } from '../src/shared/protocol.ts';
import type { Phase, PlayerInfo, ServerToPhone, ServerToTv } from '../src/shared/protocol.ts';

/** The part of a WebSocket the room needs, so tests can use a plain object. */
export interface Connection {
  send(data: string): void;
  close(): void;
}

interface Player {
  id: string;
  name: string;
  slot: number;
  conn: Connection | null;
  leftAt: number;
}

/** How long a slot is kept for a phone that locked or lost Wi-Fi. */
export const KEEP_SLOT_MS = 60_000;

/** One room: a TV, up to 8 phones, and the relay between them. */
export class Room {
  private tv: Connection | null = null;
  private players = new Map<string, Player>();
  private phase: Phase = 'lobby';
  private url: string;
  private now: () => number;

  constructor(url: string, now: () => number = Date.now) {
    this.url = url;
    this.now = now;
  }

  receive(conn: Connection, raw: string): void {
    const m = parseClientMessage(raw);
    if (!m) return;

    if (m.t === 'tv') {
      if (this.tv && this.tv !== conn) {
        this.toTv({ t: 'replaced' });
        this.tv.close();
      }
      this.tv = conn;
      this.sendState();
      return;
    }
    if (m.t === 'join') {
      this.join(conn, m.id, m.name);
      return;
    }

    if (conn === this.tv) {
      if (m.t === 'phase') this.setPhase(m.phase);
      if (m.t === 'pong') {
        const target = [...this.players.values()].find((p) => p.slot === m.slot);
        this.toPhone(target?.conn, { t: 'pong', at: m.at });
      }
      return;
    }

    const player = this.playerOf(conn);
    if (!player) return;
    if (m.t === 'input') this.toTv({ t: 'input', slot: player.slot, buttons: m.buttons });
    if (m.t === 'ping') this.toTv({ t: 'ping', slot: player.slot, at: m.at, delay: m.delay });
    if (m.t === 'phase') this.setPhase(m.phase);
  }

  disconnect(conn: Connection): void {
    if (conn === this.tv) {
      this.tv = null;
      return;
    }
    const player = this.playerOf(conn);
    if (!player) return;
    player.conn = null;
    player.leftAt = this.now();
    this.sendState();
  }

  /** Frees the slots of phones that have been gone too long. */
  expire(): void {
    let changed = false;
    for (const p of this.players.values()) {
      if (!p.conn && this.now() - p.leftAt >= KEEP_SLOT_MS) {
        this.players.delete(p.id);
        changed = true;
      }
    }
    if (changed) this.sendState();
  }

  private join(conn: Connection, id: string, name: string): void {
    let player = this.players.get(id);
    if (player) {
      if (player.conn && player.conn !== conn) {
        this.toPhone(player.conn, { t: 'replaced' });
        player.conn.close();
      }
      player.conn = conn;
      player.name = name || player.name;
    } else {
      const slot = this.freeSlot();
      if (slot === null) {
        this.toPhone(conn, { t: 'full' });
        return;
      }
      player = { id, name: name || `Player ${slot + 1}`, slot, conn, leftAt: 0 };
      this.players.set(id, player);
    }
    this.toPhone(conn, { t: 'joined', slot: player.slot, name: player.name, phase: this.phase });
    this.sendState();
  }

  private freeSlot(): number | null {
    const used = new Set([...this.players.values()].map((p) => p.slot));
    for (let s = 0; s < MAX_PLAYERS; s++) if (!used.has(s)) return s;
    // Full, but someone here may have left: reuse the slot that has been empty the longest.
    const gone = [...this.players.values()].filter((p) => !p.conn).sort((a, b) => a.leftAt - b.leftAt)[0];
    if (!gone) return null;
    this.players.delete(gone.id);
    return gone.slot;
  }

  private setPhase(phase: Phase): void {
    if (phase === this.phase) return;
    this.phase = phase;
    for (const p of this.players.values()) this.toPhone(p.conn, { t: 'phase', phase });
    this.sendState();
  }

  private playerOf(conn: Connection): Player | undefined {
    return [...this.players.values()].find((p) => p.conn === conn);
  }

  private sendState(): void {
    const players: PlayerInfo[] = [...this.players.values()]
      .sort((a, b) => a.slot - b.slot)
      .map(({ slot, name, conn }) => ({ slot, name, connected: conn !== null }));
    this.toTv({ t: 'state', players, phase: this.phase, url: this.url });
  }

  private toTv(m: ServerToTv): void {
    this.tv?.send(JSON.stringify(m));
  }

  private toPhone(conn: Connection | null | undefined, m: ServerToPhone): void {
    conn?.send(JSON.stringify(m));
  }
}
