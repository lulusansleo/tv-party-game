import { AUTO, Game, Scale } from 'phaser';
import { WORLD } from '../shared/physics.ts';
import { BadArtScene } from './bad-art.ts';
import { LobbyScene } from './lobby.ts';
import { ResultsScene } from './results.ts';
import { TrapRunScene } from './trap-run.ts';

const game = new Game({
  type: AUTO,
  parent: 'game',
  backgroundColor: '#14121f',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH, ...WORLD },
  scene: [LobbyScene, TrapRunScene, BadArtScene, ResultsScene],
});

if (location.search.includes('debug')) Object.assign(window, { game });
