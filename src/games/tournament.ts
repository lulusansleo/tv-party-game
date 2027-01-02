import type { GameId } from '../shared/protocol.ts';
import type { Random } from './game.ts';
import { shuffle } from './game.ts';

/** Points for 1st, 2nd, 3rd and 4th place in each game. */
export const PLACE_POINTS = [5, 3, 2, 1];

/** Places players by score. Equal scores share a place. */
export function ranking(scores: Iterable<[string, number]>): { key: string; score: number; place: number }[] {
  const sorted = [...scores].sort(([, a], [, b]) => b - a);
  return sorted.map(([key, score]) => ({ key, score, place: 1 + sorted.filter(([, s]) => s > score).length }));
}

/** Five different games, in a random order that ends with a big one. */
export class Tournament {
  readonly order: GameId[];
  readonly totals = new Map<string, number>();
  /** Points from the latest game. */
  latest = new Map<string, number>();
  played = 0;

  constructor(players: number, random: Random = Math.random) {
    const big: GameId[] = players >= 4 ? ['trap-run', 'bad-art', 'fake-artist'] : ['trap-run', 'bad-art'];
    const [first, last] = shuffle(big, random);
    const quick = shuffle<GameId>(['trails', 'sumo', 'color-panic', 'hot-bomb', 'greedy-vault'], random);
    this.order = [quick[0], first, quick[1], quick[2], last];
  }

  get next(): GameId | undefined {
    return this.order[this.played];
  }

  /** Goes on without a game that there are no longer enough players for. */
  skip(): void {
    this.order.splice(this.played, 1);
  }

  record(scores: Iterable<[string, number]>): void {
    this.played++;
    this.latest = new Map(ranking(scores).map((r) => [r.key, PLACE_POINTS[r.place - 1] ?? 0]));
    for (const [key, points] of this.latest) this.totals.set(key, (this.totals.get(key) ?? 0) + points);
  }
}
