import type { Act, PlayerInfo, View } from '../shared/protocol.ts';

/** The rules of one minigame, with no drawing code. A TV scene draws it and passes on what players do. */
export interface Game {
  /** Everyone in the room, updated as people join and leave. */
  players: readonly PlayerInfo[];
  readonly scores: ReadonlyMap<string, number>;
  readonly over: boolean;
  /** Seconds left in the current part, or null when there is no limit. */
  readonly timeLeft: number | null;
  viewFor(key: string): View;
  act(key: string, act: Act): void;
  input?(key: string, buttons: number): void;
  update(dt: number): void;
}

export type Random = () => number;

export function shuffle<T>(items: readonly T[], random: Random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
