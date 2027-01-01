import { BadArt } from '../games/bad-art.ts';
import type { Game } from '../games/game.ts';
import { TrapRun } from '../games/trap-run.ts';
import type { GameId, PlayerInfo } from '../shared/protocol.ts';

/** Every minigame. Each needs a scene with the same name as its id. */
export const GAMES: { id: GameId; name: string; about: string; needs: number; create: (players: PlayerInfo[]) => Game }[] = [
  { id: 'trap-run', name: 'Trap Run', about: 'Add a trap, then race', needs: 2, create: (p) => new TrapRun(p) },
  { id: 'bad-art', name: 'Bad Art', about: 'Draw, lie and guess', needs: 3, create: (p) => new BadArt(p) },
];
