import { BadArt } from '../games/bad-art.ts';
import { ColorPanic } from '../games/color-panic.ts';
import { FakeArtist } from '../games/fake-artist.ts';
import type { Game } from '../games/game.ts';
import { GreedyVault } from '../games/greedy-vault.ts';
import { HotBomb } from '../games/hot-bomb.ts';
import { Sumo } from '../games/sumo.ts';
import type { Tournament } from '../games/tournament.ts';
import { Trails } from '../games/trails.ts';
import { TrapRun } from '../games/trap-run.ts';
import type { Text } from '../shared/lang.ts';
import type { GameId, PlayerInfo } from '../shared/protocol.ts';

/** Passed from scene to scene. Without a tournament, a game is played on its own. */
export interface Session {
  tournament: Tournament | null;
}

interface MenuEntry {
  id: GameId;
  name: Text;
  about: Text;
  needs: number;
  /** In a tournament, `short` keeps each game to a few rounds. */
  create: (players: PlayerInfo[], short: boolean) => Game;
}

/** Every minigame. Each needs a scene with the same name as its id. */
export const GAMES: MenuEntry[] = [
  { id: 'trap-run', name: 'Trap Run', about: 'Add a trap, then race', needs: 2, create: (p, short) => new TrapRun(p, short ? 4 : 8) },
  { id: 'bad-art', name: 'Bad Art', about: 'Draw, lie and guess', needs: 3, create: (p, short) => new BadArt(p, short ? 1 : 2) },
  { id: 'fake-artist', name: 'Fake Artist', about: 'Find who doesn\'t know the word', needs: 4, create: (p, short) => new FakeArtist(p, short ? 1 : 3) },
  { id: 'trails', name: 'Trails', about: 'Don\'t hit the lines', needs: 2, create: (p, short) => new Trails(p, short ? 3 : 5) },
  { id: 'sumo', name: 'Sumo Balls', about: 'Knock everyone off', needs: 2, create: (p, short) => new Sumo(p, short ? 3 : 5) },
  { id: 'color-panic', name: 'Color Panic', about: 'Run to the right color', needs: 2, create: (p, short) => new ColorPanic(p, short ? 3 : 5) },
  { id: 'hot-bomb', name: 'Hot Bomb', about: 'Pass it before it explodes', needs: 3, create: (p, short) => new HotBomb(p, short ? 2 : 3) },
  { id: 'greedy-vault', name: 'Greedy Vault', about: 'Pick the chest nobody else picks', needs: 3, create: (p, short) => new GreedyVault(p, short ? 5 : 7) },
];

export const TOURNAMENT = { id: 'tournament', name: 'Tournament', about: 'Five games, one winner', needs: 3 } as const;

export const gameById = (id: GameId) => GAMES.find((g) => g.id === id)!;
