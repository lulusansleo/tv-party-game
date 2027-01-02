import { AUTO, Game, Scale } from 'phaser';
import { WORLD } from '../shared/physics.ts';
import { BadArtScene } from './bad-art.ts';
import { ColorPanicScene } from './color-panic.ts';
import { FakeArtistScene } from './fake-artist.ts';
import { GreedyVaultScene } from './greedy-vault.ts';
import { HotBombScene } from './hot-bomb.ts';
import { LobbyScene } from './lobby.ts';
import { ResultsScene } from './results.ts';
import { SumoScene } from './sumo.ts';
import { TrailsScene } from './trails.ts';
import { TrapRunScene } from './trap-run.ts';

const game = new Game({
  type: AUTO,
  parent: 'game',
  backgroundColor: '#14121f',
  scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH, ...WORLD },
  scene: [
    LobbyScene,
    TrapRunScene,
    BadArtScene,
    FakeArtistScene,
    TrailsScene,
    SumoScene,
    ColorPanicScene,
    HotBombScene,
    GreedyVaultScene,
    ResultsScene,
  ],
});

if (location.search.includes('debug')) Object.assign(window, { game });
