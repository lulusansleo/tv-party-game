import { BadArt } from '../games/bad-art.ts';
import { ColorPanic } from '../games/color-panic.ts';
import type { Game } from '../games/game.ts';
import { Sumo } from '../games/sumo.ts';
import type { Tournament } from '../games/tournament.ts';
import { Trails } from '../games/trails.ts';
import { TrapRun } from '../games/trap-run.ts';
import type { GameId, PlayerInfo } from '../shared/protocol.ts';

/** Passed from scene to scene. Without a tournament, a game is played on its own. */
export interface Session {
  tournament: Tournament | null;
}

interface MenuEntry {
  id: GameId;
  name: string;
  about: string;
  needs: number;
  /** In a tournament, `short` keeps each game to a few rounds. */
  create: (players: PlayerInfo[], short: boolean) => Game;
}

/** Every minigame. Each needs a scene with the same name as its id. */
export const GAMES: MenuEntry[] = [
  { id: 'trap-run', name: 'Trap Run', about: 'Add a trap, then race', needs: 2, create: (p, short) => new TrapRun(p, short ? 4 : 8) },
  { id: 'bad-art', name: 'Bad Art', about: 'Draw, lie and guess', needs: 3, create: (p, short) => new BadArt(p, short ? 1 : 2) },
  { id: 'trails', name: 'Trails', about: 'Don\'t hit the lines', needs: 2, create: (p, short) => new Trails(p, short ? 3 : 5) },
  { id: 'sumo', name: 'Sumo Balls', about: 'Knock everyone off', needs: 2, create: (p, short) => new Sumo(p, short ? 3 : 5) },
  { id: 'color-panic', name: 'Color Panic', about: 'Run to the right color', needs: 2, create: (p, short) => new ColorPanic(p, short ? 3 : 5) },
];

export const TOURNAMENT = { id: 'tournament', name: 'Tournament', about: 'All five games, one winner', needs: 3 } as const;

export const gameById = (id: GameId) => GAMES.find((g) => g.id === id)!;
