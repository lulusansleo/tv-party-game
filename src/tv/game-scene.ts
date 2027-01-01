import { Scene } from 'phaser';
import type { Game } from '../games/game.ts';
import type { GameId } from '../shared/protocol.ts';
import { GAMES } from './menu.ts';
import { listen, room, showOnPhone } from './net.ts';

/** Runs a minigame: feeds it players, time and input, and keeps every phone up to date. Subclasses draw it. */
export abstract class GameScene<G extends Game> extends Scene {
  protected rules!: G;
  private id: GameId;

  constructor(id: GameId) {
    super(id);
    this.id = id;
  }

  init() {
    this.rules = GAMES.find((g) => g.id === this.id)!.create(room.players) as Game as G;
    listen({
      act: (key, act) => {
        if (act.a === 'quit') this.scene.start('lobby');
        else this.rules.act(key, act);
      },
      input: (key, buttons) => this.rules.input?.(key, buttons),
    });
  }

  update(_time: number, delta: number) {
    const game = this.rules;
    game.players = room.players;
    // After a long stall, slow down instead of jumping ahead. Without the server, nobody can play, so wait.
    if (room.online) game.update(Math.min(delta / 1000, 0.1));
    if (game.over) {
      this.scene.start('results', { id: this.id, scores: [...game.scores] });
      return;
    }
    for (const p of room.players) showOnPhone(p.key, game.viewFor(p.key));
    this.draw(delta / 1000);
  }

  protected abstract draw(dt: number): void;
}
