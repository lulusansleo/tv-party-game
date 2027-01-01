import { Scene } from 'phaser';
import type { GameId } from '../shared/protocol.ts';
import { look, MUTED, number, PANEL, text } from './look.ts';
import { GAMES } from './menu.ts';
import { listen, room, showOnPhone } from './net.ts';

/** The final ranking of one game. */
export class ResultsScene extends Scene {
  private ranks = new Map<string, number>();

  constructor() {
    super('results');
  }

  create({ id, scores }: { id: GameId; scores: [string, number][] }) {
    const game = GAMES.find((g) => g.id === id)!;
    const sorted = [...scores].sort(([, a], [, b]) => b - a);
    const rankOf = (score: number) => 1 + sorted.filter(([, s]) => s > score).length;
    this.ranks = new Map(sorted.map(([key, score]) => [key, rankOf(score)]));
    const winners = sorted.filter(([, s]) => rankOf(s) === 1).map(([key]) => look(key).name);

    text(this, 640, 50, winners.length > 1 ? `${winners.join(' and ')} tie!` : `${winners[0]} wins!`, 52).setOrigin(0.5, 0);
    text(this, 640, 116, game.name, 26, MUTED, false).setOrigin(0.5, 0);
    const best = Math.max(1, sorted[0]?.[1] ?? 1);
    sorted.forEach(([key, score], i) => {
      const { color, shape, name } = look(key);
      const y = 190 + i * 58;
      this.add.rectangle(330, y, 760, 46, PANEL).setOrigin(0);
      const bar = this.add.rectangle(330, y, (760 * score) / best, 46, number(color), 0.45).setOrigin(0);
      bar.scaleX = 0;
      this.tweens.add({ targets: bar, scaleX: 1, duration: 700, delay: 200, ease: 'Cubic.out' });
      text(this, 190, y + 23, `${this.ranks.get(key)}`, 28, MUTED).setOrigin(0.5);
      text(this, 250, y + 23, shape, 30, color).setOrigin(0.5);
      text(this, 350, y + 23, name, 26).setOrigin(0, 0.5);
      text(this, 1070, y + 23, `${score}`, 28).setOrigin(1, 0.5);
    });
    text(this, 640, 676, 'Play again or pick another game on any phone', 22, MUTED, false).setOrigin(0.5);

    listen({
      act: (_key, act) => {
        if (act.a === 'quit') this.scene.start('lobby');
        const here = room.players.filter((p) => p.connected).length;
        if (act.a === 'again') this.scene.start(here >= game.needs ? id : 'lobby');
      },
    });
  }

  update() {
    for (const p of room.players) {
      const rank = this.ranks.get(p.key);
      showOnPhone(p.key, { v: 'results', title: rank === 1 ? 'You won!' : rank ? `You came ${ordinal(rank)}` : 'Game over' });
    }
  }
}

function ordinal(n: number): string {
  return `${n}${{ 2: 'nd', 3: 'rd' }[n] ?? 'th'}`;
}
