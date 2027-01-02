import type { GameObjects } from 'phaser';
import type { LastStanding } from '../games/last-standing.ts';
import { GameScene } from './game-scene.ts';
import { look, MUTED, text, TopBar } from './look.ts';
import { t } from '../shared/lang.ts';
import type { Text } from '../shared/lang.ts';

/** What the quick games share: scores, the countdown, and who won the round. */
export abstract class LastStandingScene<G extends LastStanding> extends GameScene<G> {
  /** One line on how to play, shown before the first round. */
  protected abstract readonly howTo: Text;
  protected readonly showClock: boolean = true;
  private bar!: TopBar;
  private big!: GameObjects.Text;
  private small!: GameObjects.Text;
  private shownRound = 0;

  create() {
    this.bar = new TopBar(this);
    this.big = text(this, 640, 200, '', 60).setOrigin(0.5).setDepth(20);
    this.small = text(this, 640, 262, '', 28, MUTED, false).setOrigin(0.5).setDepth(20);
    for (const t of [this.big, this.small]) t.setStroke('#14121f', 10);
    this.shownRound = 0;
    this.setUp();
  }

  protected abstract setUp(): void;
  /** Clears what the last round left behind. */
  protected newRound(): void {}
  protected abstract drawRound(dt: number): void;

  protected draw(dt: number) {
    const g = this.rules;
    if (g.round !== this.shownRound) {
      this.shownRound = g.round;
      this.newRound();
    }
    this.bar.update(
      [...g.scores].map(([key, score]) => ({ key, label: `${look(key).name} ${score}`, dim: !g.isIn(key) })),
      g.phase === 'play' && this.showClock ? g.timeLeft : null,
    );
    const ready = g.phase === 'ready';
    const big = ready ? (g.timeLeft > 3 ? t('Round {n} of {all}', { n: g.round, all: g.rounds }) : String(Math.ceil(g.timeLeft))) : g.phase === 'score' ? g.headline : '';
    const gains = [...g.gains].filter(([, n]) => n).map(([key, n]) => `${look(key).name} +${n}`);
    const small = ready && g.round === 1 ? t(this.howTo) : g.phase === 'score' ? gains.join('   ') : '';
    if (this.big.text !== big) this.big.setText(big);
    if (this.small.text !== small) this.small.setText(small);
    this.drawRound(dt);
  }
}
