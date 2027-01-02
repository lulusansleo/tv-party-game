import { STEP } from '../shared/physics.ts';
import type { Act, PlayerInfo, View } from '../shared/protocol.ts';
import type { Game } from './game.ts';
import { t } from '../shared/lang.ts';

const READY_SECONDS = 3;
/** The first round leaves time to read how the game works. */
const FIRST_READY_SECONDS = 7;
const SCORE_SECONDS = 4;

/** Rounds where you score one point for every player you outlast. Subclasses say what happens during a round. */
export abstract class LastStanding implements Game {
  players: readonly PlayerInfo[];
  readonly scores = new Map<string, number>();
  phase: 'ready' | 'play' | 'score' = 'ready';
  round = 0;
  over = false;
  timeLeft = 0;
  headline = '';
  /** Who is still in, and when the others went out. Equal numbers are a tie. */
  readonly outAt = new Map<string, number>();
  gains = new Map<string, number>();
  /** Seconds since the round started. */
  clock = 0;

  readonly rounds: number;
  private roundSeconds: number;
  private spare = 0;

  constructor(players: readonly PlayerInfo[], rounds: number, roundSeconds: number) {
    this.players = players;
    this.rounds = rounds;
    this.roundSeconds = roundSeconds;
  }

  /** Puts everyone in place for a new round. */
  protected abstract begin(keys: string[]): void;
  /** Advances one physics step. Calls `goOut` for whoever fails. */
  protected abstract advance(): void;
  /** What a phone shows while its player is in. */
  protected abstract controls(key: string): View;
  act(_key: string, _act: Act): void {}

  viewFor(key: string): View {
    if (this.phase === 'score') return { v: 'wait', title: this.headline, text: this.round < this.rounds ? t('Next round soon') : '' };
    if (!this.isIn(key)) return this.outAt.has(key) ? { v: 'wait', title: t('You are out!') } : { v: 'wait', title: t('You play next round') };
    return this.controls(key);
  }

  isIn(key: string): boolean {
    return this.outAt.get(key) === Infinity;
  }

  /** How far between two physics steps we are, for smooth drawing. */
  get blend(): number {
    return this.phase === 'play' ? this.spare / STEP : 1;
  }

  update(dt: number): void {
    if (this.over) return;
    if (this.round === 0) this.startRound();
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.phase === 'ready') {
      if (this.timeLeft === 0) {
        this.phase = 'play';
        this.timeLeft = this.roundSeconds;
      }
    } else if (this.phase === 'play') {
      this.spare += dt;
      while (this.spare >= STEP && this.phase === 'play') {
        this.spare -= STEP;
        this.clock += STEP;
        this.advance();
        for (const key of this.outAt.keys()) if (this.isIn(key) && !this.isHere(key)) this.goOut(key);
        if (this.stillIn().length <= 1 || this.timeLeft === 0) this.endRound();
      }
    } else if (this.timeLeft === 0) {
      if (this.round >= this.rounds) this.over = true;
      else this.startRound();
    }
  }

  protected stillIn(): string[] {
    return [...this.outAt.keys()].filter((key) => this.isIn(key));
  }

  /** `when` can group players who failed together, so they tie. */
  protected goOut(key: string, when = this.clock): void {
    this.outAt.set(key, when);
  }

  private startRound(): void {
    this.round++;
    this.phase = 'ready';
    this.timeLeft = this.round === 1 ? FIRST_READY_SECONDS : READY_SECONDS;
    this.clock = this.spare = 0;
    this.outAt.clear();
    for (const p of this.players) {
      if (!p.connected) continue;
      this.outAt.set(p.key, Infinity);
      if (!this.scores.has(p.key)) this.scores.set(p.key, 0);
    }
    this.begin([...this.outAt.keys()]);
  }

  private endRound(): void {
    this.phase = 'score';
    this.timeLeft = SCORE_SECONDS;
    const times = [...this.outAt.values()];
    this.gains = new Map([...this.outAt].map(([key, at]) => [key, times.filter((t) => t < at).length]));
    for (const [key, points] of this.gains) this.scores.set(key, this.scores.get(key)! + points);
    const last = Math.max(...times);
    const best = [...this.outAt].filter(([, at]) => at === last).map(([key]) => this.nameOf(key));
    this.headline = best.length === 1 ? t('{name} survives!', { name: best[0] }) : best.length === times.length ? t('Everyone ties!') : t('{names} tie!', { names: best.join(', ') });
  }

  private nameOf(key: string): string {
    return this.players.find((p) => p.key === key)?.name ?? t('Nobody');
  }

  private isHere(key: string): boolean {
    return this.players.some((p) => p.key === key && p.connected);
  }
}
