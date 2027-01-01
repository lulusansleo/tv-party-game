import { AUTO, Game, Scale } from 'phaser';
import { WORLD } from '../shared/physics.ts';
import { LobbyScene } from './lobby.ts';
import { link } from './net.ts';
import { TestRoomScene } from './test-room.ts';

const game = new Game({
  type: AUTO,
  parent: 'game',
  backgroundColor: '#14121f',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH, ...WORLD },
  scene: [LobbyScene, TestRoomScene],
});

// The TV remote's center button starts the room.
addEventListener('keydown', (e) => {
  if (e.key === 'Enter') link.send({ t: 'phase', phase: 'play' });
});

if (import.meta.env.DEV || location.search.includes('debug')) Object.assign(window, { game });
