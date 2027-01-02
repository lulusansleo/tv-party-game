import type { Act, PlayerInfo, View } from '../shared/protocol.ts';
import type { Game, Random } from './game.ts';
import { t } from '../shared/lang.ts';

export const PICK_SECONDS = 12;
/** The first round leaves time to read how the game works. */
const FIRST_PICK_SECONDS = 20;
const OPEN_SECONDS = 6;

/** Everyone secretly picks a chest. You keep the gold only if nobody else picked the same one. */
export class GreedyVault implements Game {
  players: readonly PlayerInfo[];
  readonly scores = new Map<string, number>();
  phase: 'pick' | 'open' = 'pick';
  round = 0;
  readonly rounds: number;
  over = false;
  timeLeft = 0;
  /** The gold in each chest. */
  chests: number[] = [];
  /** Which chest each player picked. */
  picks = new Map<string, number>();
  gains = new Map<string, number>();

  private random: Random;

  constructor(players: readonly PlayerInfo[], rounds = 7, random: Random = Math.random) {
    this.players = players;
    this.rounds = rounds;
    this.random = random;
    this.startRound();
  }

  viewFor(key: string): View {
    if (!this.scores.has(key)) return { v: 'wait', title: t('You play next round') };
    if (this.phase === 'open') {
      const gold = this.gains.get(key);
      if (gold) return { v: 'wait', title: t('+{gold} gold!', { gold }) };
      return { v: 'wait', title: t('Nothing!'), text: this.picks.has(key) ? t('Someone else picked your chest') : t("You didn't pick a chest") };
    }
    return {
      v: 'vote',
      id: this.round,
      question: t('Pick a chest. Share it and you get nothing.'),
      options: this.chests.map((gold, id) => ({ id, text: t('{gold} gold', { gold }) })),
      picked: this.picks.get(key) ?? -1,
      hurry: this.timeLeft <= 4,
    };
  }

  act(key: string, act: Act): void {
    // You can change your mind until time runs out, because the bluffing is the game.
    if (act.a === 'vote' && this.phase === 'pick' && this.scores.has(key) && act.id < this.chests.length) this.picks.set(key, act.id);
  }

  update(dt: number): void {
    if (this.over) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft > 0) return;
    if (this.phase === 'pick') this.open();
    else if (this.round < this.rounds) this.startRound();
    else this.over = true;
  }

  whoPicked(chest: number): string[] {
    return [...this.picks].filter(([, c]) => c === chest).map(([key]) => key);
  }

  private startRound(): void {
    this.round++;
    this.phase = 'pick';
    this.timeLeft = this.round === 1 ? FIRST_PICK_SECONDS : PICK_SECONDS;
    this.picks.clear();
    this.gains = new Map();
    const here = this.players.filter((p) => p.connected);
    for (const p of here) if (!this.scores.has(p.key)) this.scores.set(p.key, 0);
    // Fewer chests than players in a big group, so someone always has to share.
    const count = Math.max(3, Math.ceil(here.length * 0.75));
    const step = 1 + Math.ceil(this.round / 2);
    let gold = this.round - 1;
    this.chests = Array.from({ length: count }, () => (gold += 1 + Math.floor(this.random() * step)));
  }

  private open(): void {
    this.phase = 'open';
    this.timeLeft = OPEN_SECONDS;
    this.chests.forEach((gold, i) => {
      const who = this.whoPicked(i);
      if (who.length !== 1) return;
      this.gains.set(who[0], gold);
      this.scores.set(who[0], this.scores.get(who[0])! + gold);
    });
  }
}
