import type { PlayerInfo } from '../src/shared/protocol.ts';

export const people = (count: number): PlayerInfo[] =>
  Array.from({ length: count }, (_, slot) => ({ key: `p${slot}`, slot, name: `P${slot}`, connected: true }));

/** Repeatable random numbers. */
export function seeded(seed: number): () => number {
  let s = seed;
  return () => {
    s = (s * 48271) % 2147483647;
    return s / 2147483647;
  };
}
