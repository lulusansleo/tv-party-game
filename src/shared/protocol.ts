/** Messages between phones, the server and the TV. The TV runs the game; the server only relays. */

export const MAX_PLAYERS = 8;
export const MAX_NAME_LENGTH = 12;

export const LEFT = 1;
export const RIGHT = 2;
export const JUMP = 4;
const ALL_BUTTONS = LEFT | RIGHT | JUMP;

export type Phase = 'lobby' | 'play';

export interface PlayerInfo {
  slot: number;
  name: string;
  connected: boolean;
}

export type PhoneMessage =
  | { t: 'join'; id: string; name: string }
  | { t: 'input'; buttons: number }
  | { t: 'phase'; phase: Phase }
  | { t: 'ping'; at: number; delay: number | null };

export type TvMessage =
  | { t: 'tv' }
  | { t: 'phase'; phase: Phase }
  | { t: 'pong'; slot: number; at: number };

export type ServerToPhone =
  | { t: 'joined'; slot: number; name: string; phase: Phase }
  | { t: 'full' }
  | { t: 'replaced' }
  | { t: 'phase'; phase: Phase }
  | { t: 'pong'; at: number };

export type ServerToTv =
  | { t: 'state'; players: PlayerInfo[]; phase: Phase; url: string }
  | { t: 'replaced' }
  | { t: 'input'; slot: number; buttons: number }
  | { t: 'ping'; slot: number; at: number; delay: number | null };

/** One color per slot. `shape` tells players apart without relying on color. */
export const SLOTS = [
  { color: '#ff5a5f', shape: '●' },
  { color: '#3fa7ff', shape: '■' },
  { color: '#ffd23f', shape: '▲' },
  { color: '#4cd97b', shape: '◆' },
  { color: '#b57bff', shape: '★' },
  { color: '#ff9a3d', shape: '✚' },
  { color: '#3fe0d8', shape: '♥' },
  { color: '#ff8fd0', shape: '☾' },
] as const;

/** Parses a message from a phone or TV, returning null for anything malformed. */
export function parseClientMessage(raw: string): PhoneMessage | TvMessage | null {
  let m: Record<string, unknown>;
  try {
    m = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof m !== 'object' || m === null) return null;
  const at = Number.isFinite(m.at) ? (m.at as number) : null;
  switch (m.t) {
    case 'join': {
      if (typeof m.id !== 'string' || !/^[\w-]{8,64}$/.test(m.id)) return null;
      const name = typeof m.name === 'string' ? cleanName(m.name) : '';
      return { t: 'join', id: m.id, name };
    }
    case 'input':
      if (!Number.isInteger(m.buttons)) return null;
      return { t: 'input', buttons: (m.buttons as number) & ALL_BUTTONS };
    case 'phase':
      return m.phase === 'lobby' || m.phase === 'play' ? { t: 'phase', phase: m.phase } : null;
    case 'ping':
      return at === null ? null : { t: 'ping', at, delay: Number.isFinite(m.delay) ? (m.delay as number) : null };
    case 'pong':
      return at === null || !Number.isInteger(m.slot) ? null : { t: 'pong', slot: m.slot as number, at };
    case 'tv':
      return { t: 'tv' };
    default:
      return null;
  }
}

export function cleanName(name: string): string {
  return [...name.replace(/\s+/g, ' ').trim()].slice(0, MAX_NAME_LENGTH).join('');
}
