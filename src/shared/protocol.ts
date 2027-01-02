import { LANGS } from './lang.ts';
import type { Lang } from './lang.ts';

/** Messages between phones and the TV. The TV runs the games and decides what each phone shows. */

export const MAX_PLAYERS = 8;
export const MAX_NAME_LENGTH = 12;
export const MAX_TITLE_LENGTH = 40;
/** Drawings use a square of this many units, whatever the phone's screen size. */
export const PAPER = 1000;
/** How far a part moves on the TV when a finger crosses the whole phone. */
export const WORLD_PER_SWIPE = 1000;
export const MAX_STROKES = 300;
export const MAX_STROKE_NUMBERS = 1200;
/** Shorter for shared drawings, because the whole drawing is sent to each phone. */
export const MAX_LINE_NUMBERS = 400;

export const LEFT = 1;
export const RIGHT = 2;
export const JUMP = 4;
const ALL_BUTTONS = LEFT | RIGHT | JUMP;

export interface PlayerInfo {
  /** Stays the same when a phone reconnects. */
  key: string;
  /** Picks the color and shape. */
  slot: number;
  name: string;
  connected: boolean;
}

export const GAME_IDS = ['trap-run', 'bad-art', 'trails', 'sumo', 'color-panic', 'fake-artist', 'hot-bomb', 'greedy-vault'] as const;
export type GameId = (typeof GAME_IDS)[number];
export type MenuId = GameId | 'tournament';

/** What a phone shows. `hurry` adds a warning without resetting what the player was doing. */
export type View = (
  | { v: 'lobby'; players: number; games: { id: MenuId; name: string; about: string; needs: number }[]; lang: Lang }
  /** `turn` has only left and right. */
  | { v: 'pad'; keys: 'jump' | 'turn' }
  | { v: 'aim' }
  | { v: 'place'; round: number; parts: { name: string; about: string }[]; picked: number }
  /** With `under`, the player adds just one line to what others have drawn. */
  | { v: 'draw'; round: number; prompt: string; under?: { slot: number; points: number[] }[] }
  | { v: 'write'; id: number; question: string; note?: string }
  /** With `picked` (-1 for none yet), players can change their mind. */
  | { v: 'vote'; id: number; question: string; options: { id: number; text: string }[]; picked?: number }
  | { v: 'wait'; title: string; text?: string }
  | { v: 'results'; title: string; text: string; again: string; quit: string }
) & { hurry?: boolean };

export interface Stroke {
  /** 0 is black ink, 1 is the player's own color. */
  ink: number;
  /** x, y, x, y… in paper units. */
  points: number[];
}

/** What a player does on a phone screen. */
export type Act =
  | { a: 'game'; id: MenuId }
  | { a: 'lang'; lang: Lang }
  | { a: 'again' }
  | { a: 'quit' }
  | { a: 'pick'; i: number }
  | { a: 'move'; dx: number; dy: number }
  | { a: 'place' }
  /** x and y from -1 to 1. `go` launches. */
  | { a: 'aim'; x: number; y: number; go: boolean }
  | ({ a: 'stroke'; i: number } & Stroke)
  /** Keeps only the first n strokes: undo and clear. */
  | { a: 'strokes'; n: number }
  | { a: 'drawn' }
  | { a: 'text'; text: string; done: boolean }
  | { a: 'vote'; id: number };

export type PhoneMessage =
  | { t: 'join'; id: string; name: string }
  | { t: 'input'; buttons: number }
  | { t: 'act'; act: Act }
  | { t: 'ping'; at: number };

export type TvToPhone =
  | { t: 'welcome' }
  /** The phone page and the TV app are from different versions. */
  | { t: 'update'; who: 'tv' | 'phone' }
  | { t: 'joined'; slot: number; name: string }
  | { t: 'lang'; lang: Lang }
  | { t: 'full' }
  | { t: 'replaced' }
  | { t: 'view'; view: View }
  | { t: 'pong'; at: number };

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

type Loose = Record<string, unknown>;
const isObject = (x: unknown): x is Loose => typeof x === 'object' && x !== null;
const isIndex = (x: unknown, below: number): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < below;

/** Parses a message from a phone, returning null for anything malformed. */
export function parsePhoneMessage(m: unknown): PhoneMessage | null {
  if (!isObject(m)) return null;
  switch (m.t) {
    case 'join': {
      if (typeof m.id !== 'string' || !/^[\w-]{8,64}$/.test(m.id)) return null;
      const name = typeof m.name === 'string' ? cleanText(m.name, MAX_NAME_LENGTH) : '';
      return { t: 'join', id: m.id, name };
    }
    case 'input':
      return Number.isInteger(m.buttons) ? { t: 'input', buttons: (m.buttons as number) & ALL_BUTTONS } : null;
    case 'act': {
      const act = parseAct(m.act);
      return act && { t: 'act', act };
    }
    case 'ping':
      return Number.isFinite(m.at) ? { t: 'ping', at: m.at as number } : null;
    default:
      return null;
  }
}

function parseAct(m: unknown): Act | null {
  if (!isObject(m)) return null;
  switch (m.a) {
    case 'again':
    case 'quit':
    case 'place':
    case 'drawn':
      return { a: m.a };
    case 'game':
      return m.id === 'tournament' || GAME_IDS.includes(m.id as GameId) ? { a: 'game', id: m.id as MenuId } : null;
    case 'lang':
      return LANGS.includes(m.lang as Lang) ? { a: 'lang', lang: m.lang as Lang } : null;
    case 'pick':
      return isIndex(m.i, 10) ? { a: 'pick', i: m.i } : null;
    case 'move':
      return Number.isFinite(m.dx) && Number.isFinite(m.dy) ? { a: 'move', dx: m.dx as number, dy: m.dy as number } : null;
    case 'aim':
      return Number.isFinite(m.x) && Number.isFinite(m.y) ? { a: 'aim', x: m.x as number, y: m.y as number, go: m.go === true } : null;
    case 'stroke': {
      const points = m.points;
      if (!isIndex(m.i, MAX_STROKES) || !isIndex(m.ink, 2) || !Array.isArray(points)) return null;
      if (points.length < 2 || points.length % 2 || points.length > MAX_STROKE_NUMBERS) return null;
      if (!points.every((p) => isIndex(p, PAPER + 1))) return null;
      return { a: 'stroke', i: m.i, ink: m.ink, points };
    }
    case 'strokes':
      return isIndex(m.n, MAX_STROKES + 1) ? { a: 'strokes', n: m.n } : null;
    case 'text':
      return typeof m.text === 'string'
        ? { a: 'text', text: cleanText(m.text, MAX_TITLE_LENGTH), done: m.done === true }
        : null;
    case 'vote':
      return isIndex(m.id, 100) ? { a: 'vote', id: m.id } : null;
    default:
      return null;
  }
}

export function cleanText(text: string, max: number): string {
  return [...text.replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();
}
