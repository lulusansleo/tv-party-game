import { Scene } from 'phaser';
import type { GameObjects } from 'phaser';
import { ranking, Tournament } from '../games/tournament.ts';
import type { GameId, View } from '../shared/protocol.ts';
import { look, MUTED, number, PANEL, text } from './look.ts';
import { gameById } from './menu.ts';
import type { Session } from './menu.ts';
import { room } from './net.ts';
import { ordinal, t } from '../shared/lang.ts';
import type { Text } from '../shared/lang.ts';

/** Between tournament games, the next one starts by itself after this long. */
const NEXT_SECONDS = 20;

/** The ranking after a game. In a tournament, the standings so far or the final winner. */
export class ResultsScene extends Scene {
  private views = new Map<string, View>();
  private session!: Session;
  private id!: GameId;
  private next: GameId | undefined;
  private left = 0;
  private footer!: GameObjects.Text;

  constructor() {
    super('results');
  }

  create({ tournament, id, scores }: Session & { id: GameId; scores: [string, number][] }) {
    this.session = { tournament };
    this.id = id;
    // Someone may have left for good. Tournaments need 3, and only some games need more.
    while (tournament?.next && gameById(tournament.next).needs > 3 && !this.enough(tournament.next)) tournament.skip();
    this.next = tournament?.next;
    this.left = NEXT_SECONDS;
    const game = gameById(id);
    const inGame = ranking(scores);
    const rows = tournament ? ranking(tournament.totals) : inGame;
    const names = (list: typeof rows) => list.filter((r) => r.place === 1).map((r) => look(r.key).name);
    const wins = (list: typeof rows, one: Text, tie: Text) => {
      const first = names(list);
      return t(first.length > 1 ? tie : one, { names: first.join(', '), game: t(game.name) });
    };
    const winsGame = wins(inGame, '{names} wins {game}!', '{names} tie for {game}!');

    const final = tournament && !this.next;
    const title = text(this, 640, 50, final ? wins(rows, '{names} wins the tournament!', '{names} tie for the tournament!') : tournament ? winsGame : wins(inGame, '{names} wins!', '{names} tie!'), 52).setOrigin(0.5, 0);
    if (title.width > 1200) title.setScale(1200 / title.width);
    const about = !tournament
      ? t(game.name)
      : final
        ? t('Last game: {result}', { result: winsGame })
        : t('Tournament standings after game {n} of {all}', { n: tournament.played, all: tournament.order.length });
    text(this, 640, 118, about, 26, MUTED, false).setOrigin(0.5, 0);
    this.drawRows(rows, tournament?.latest);
    this.footer = text(this, 640, 676, '', 22, MUTED, false).setOrigin(0.5);

    const places = new Map(rows.map((r) => [r.key, r.place]));
    const placesInGame = new Map(inGame.map((r) => [r.key, r.place]));
    this.views.clear();
    for (const { key } of rows) {
      const place = (this.next ? placesInGame : places).get(key);
      const standing = tournament ? t('{place} in the tournament with {points} points', { place: ordinal(places.get(key)!), points: tournament.totals.get(key)! }) : '';
      this.views.set(key, this.viewWith(!place ? t('Game over') : place === 1 ? t('You won!') : t('You came {place}', { place: ordinal(place) }), final ? '' : standing));
    }

    room.listen({
      act: (_key, act) => {
        if (act.a === 'quit') this.scene.start('lobby');
        if (act.a === 'again') this.goOn();
      },
    });
  }

  update(_time: number, delta: number) {
    for (const p of room.players) room.show(p.key, this.views.get(p.key) ?? this.viewWith(t('Game over'), ''));
    if (!this.next) {
      this.footer.setText(t('Play again or pick another game on any phone'));
      return;
    }
    // Waits for enough players, so a tournament survives a break.
    const ready = this.enough(this.next);
    if (ready) this.left -= delta / 1000;
    const values = { game: t(gameById(this.next).name), seconds: Math.max(0, Math.ceil(this.left)) };
    this.footer.setText(t(ready ? 'Next: {game}, in {seconds}' : 'Next: {game}. Waiting for more players.', values));
    if (this.left <= 0) this.goOn();
  }

  private goOn() {
    const { tournament } = this.session;
    if (this.next) {
      if (this.enough(this.next)) this.scene.start(this.next, this.session);
    } else if (!this.enough(this.id)) {
      this.scene.start('lobby');
    } else if (tournament) {
      const again = new Tournament(this.here());
      this.scene.start(again.next, { tournament: again } satisfies Session);
    } else {
      this.scene.start(this.id, this.session);
    }
  }

  private here(): number {
    return room.players.filter((p) => p.connected).length;
  }

  private enough(id: GameId): boolean {
    return this.here() >= gameById(id).needs;
  }

  private viewWith(title: string, standing: string): View {
    const { tournament } = this.session;
    if (this.next) return { v: 'results', title, text: standing, again: t('Next game: {game}', { game: t(gameById(this.next).name) }), quit: t('End the tournament') };
    return { v: 'results', title, text: standing, again: tournament ? t('New tournament') : t('Play again'), quit: t('Pick another game') };
  }

  private drawRows(rows: { key: string; score: number; place: number }[], latest?: Map<string, number>) {
    const best = Math.max(1, rows[0]?.score ?? 1);
    rows.slice(0, 8).forEach(({ key, score, place }, i) => {
      const { color, shape, name } = look(key);
      const y = 184 + i * 58;
      this.add.rectangle(330, y, 760, 46, PANEL).setOrigin(0);
      const bar = this.add.rectangle(330, y, (760 * score) / best, 46, number(color), 0.45).setOrigin(0);
      bar.scaleX = 0;
      this.tweens.add({ targets: bar, scaleX: 1, duration: 700, delay: 200, ease: 'Cubic.out' });
      text(this, 190, y + 23, String(place), 28, MUTED).setOrigin(0.5);
      text(this, 250, y + 23, shape, 30, color).setOrigin(0.5);
      text(this, 350, y + 23, name, 26).setOrigin(0, 0.5);
      text(this, 1070, y + 23, String(score), 28).setOrigin(1, 0.5);
      const gained = latest?.get(key);
      if (gained) text(this, 1110, y + 23, `+${gained}`, 24, '#ffd23f').setOrigin(0, 0.5);
    });
  }
}
