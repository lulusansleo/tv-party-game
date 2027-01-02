import { MAX_LINE_NUMBERS, SLOTS } from '../shared/protocol.ts';
import type { Act, PlayerInfo, View } from '../shared/protocol.ts';
import { shuffle } from './game.ts';
import type { Game, Random } from './game.ts';
import { WORDS } from './words.ts';
import { lang, t } from '../shared/lang.ts';

export const SECRET_SECONDS = 9;
export const LINE_SECONDS = 20;
export const VOTE_SECONDS = 45;
export const GUESS_SECONDS = 20;
const REVEAL_SECONDS = 11;
/** How long everyone waits for a player whose phone lost its connection. */
const ABSENT_SECONDS = 5;
const LINES_EACH = 2;
const GUESS_CHOICES = 6;
const FAKER_POINTS = 3;

/** Words already used this evening. */
const used = new Set<string>();

/** Everyone adds lines to one drawing of a secret word, but one player only knows its category. Then all vote for the faker. */
export class FakeArtist implements Game {
  players: readonly PlayerInfo[];
  readonly scores = new Map<string, number>();
  phase: 'secret' | 'draw' | 'vote' | 'guess' | 'reveal' = 'secret';
  round = 0;
  readonly rounds: number;
  over = false;
  timeLeft = 0;
  category = '';
  word = '';
  faker = '';
  /** Who draws, in order, once for each line. */
  turns: string[] = [];
  turn = 0;
  lines: { key: string; points: number[] }[] = [];
  /** The line being drawn now. */
  active: number[] = [];
  /** Who each player voted for. */
  votes = new Map<string, string>();
  caught = false;
  guess: string | null = null;
  /** Points from the round being revealed. */
  gains = new Map<string, number>();

  private random: Random;
  private cast: string[];
  private fakers: string[];
  private choices: string[] = [];

  constructor(players: readonly PlayerInfo[], maxRounds = 3, random: Random = Math.random) {
    this.players = players;
    this.random = random;
    this.cast = players.filter((p) => p.connected).map((p) => p.key);
    this.fakers = shuffle(this.cast, random);
    for (const key of this.cast) this.scores.set(key, 0);
    // With a big group, each round takes longer.
    this.rounds = this.cast.length > 5 ? Math.min(2, maxRounds) : maxRounds;
    this.startRound();
  }

  /** Who is drawing now. */
  get artist(): string | null {
    return this.phase === 'draw' ? this.turns[this.turn] : null;
  }

  viewFor(key: string): View {
    if (!this.cast.includes(key)) return { v: 'wait', title: t('You play next game'), text: t('This one has started') };
    const { category } = this;
    const fake = key === this.faker;
    const title = fake ? t('You are the faker!') : this.word;
    const hurry = this.timeLeft <= 5;
    if (this.phase === 'secret') {
      const text = fake ? t('The others know the word. You only know it is from "{category}".', { category }) : t("Draw this together. One of you doesn't know the word.");
      return { v: 'wait', title, text };
    }
    if (this.phase === 'draw') {
      if (key !== this.artist) return { v: 'wait', title, text: t('From "{category}". Wait for your turn.', { category }) };
      return {
        v: 'draw',
        round: this.turn,
        prompt: fake ? t('Fake it: something from "{category}"', { category }) : this.word,
        under: this.lines.map((l) => ({ slot: this.slotOf(l.key), points: l.points })),
        hurry,
      };
    }
    if (this.phase === 'vote') {
      if (this.votes.has(key)) return { v: 'wait', title: t('Voted!'), text: t('Waiting for the others') };
      const options = this.cast.flatMap((k, id) => (k === key ? [] : [{ id, text: this.label(k) }]));
      return { v: 'vote', id: this.round, question: t('Who is the faker?'), options, hurry };
    }
    if (this.phase === 'guess' && fake) {
      const options = this.choices.map((text, id) => ({ id, text }));
      // The id must differ from the vote's, so that the phone shows new buttons.
      return { v: 'vote', id: 100 + this.round, question: t('Caught! Find the word and you still win'), options, hurry };
    }
    return { v: 'wait', title: t('Look at the TV') };
  }

  act(key: string, act: Act): void {
    if (key === this.artist) {
      if (act.a === 'stroke' && act.i === 0) this.active = act.points.slice(0, MAX_LINE_NUMBERS);
      if (act.a === 'strokes' && act.n === 0) this.active = [];
      if (act.a === 'drawn' && this.active.length) this.nextTurn();
    } else if (act.a === 'vote') {
      if (this.phase === 'vote' && this.cast.includes(key) && !this.votes.has(key)) {
        const suspect = this.cast[act.id];
        if (suspect && suspect !== key) this.votes.set(key, suspect);
      }
      if (this.phase === 'guess' && key === this.faker && this.choices[act.id]) {
        this.guess = this.choices[act.id];
        this.reveal();
      }
    }
  }

  update(dt: number): void {
    if (this.over) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const here = (key: string) => this.players.some((p) => p.key === key && p.connected);
    const needed = this.phase === 'guess' ? this.faker : this.artist;
    if (needed && !here(needed)) this.timeLeft = Math.min(this.timeLeft, ABSENT_SECONDS);
    if (this.phase === 'vote' && this.cast.every((key) => this.votes.has(key) || !here(key))) this.timeLeft = 0;
    if (this.timeLeft > 0) return;
    if (this.phase === 'secret') this.startTurn(0);
    else if (this.phase === 'draw') this.nextTurn();
    else if (this.phase === 'vote') this.count();
    else if (this.phase === 'guess') this.reveal();
    else if (this.round < this.rounds) this.startRound();
    else this.over = true;
  }

  private startRound(): void {
    this.round++;
    this.phase = 'secret';
    this.timeLeft = SECRET_SECONDS;
    this.faker = this.fakers[this.round - 1];
    this.lines = [];
    this.active = [];
    this.votes.clear();
    this.gains = new Map();
    this.guess = null;
    this.caught = false;
    this.pickWord();
    // Going first without knowing the word gives the faker no chance.
    const others = shuffle(this.cast.filter((key) => key !== this.faker), this.random);
    const order = [others[0], ...shuffle([...others.slice(1), this.faker], this.random)];
    this.turns = Array.from({ length: LINES_EACH }, () => order).flat();
  }

  private pickWord(): void {
    const all = Object.entries(WORDS[lang()]).flatMap(([category, words]) => words.map((word) => ({ category, word })));
    if (all.every((w) => used.has(w.word))) used.clear();
    const [pick] = shuffle(all.filter((w) => !used.has(w.word)), this.random);
    used.add(pick.word);
    this.category = pick.category;
    this.word = pick.word;
    const decoys = shuffle(WORDS[lang()][pick.category].filter((w) => w !== pick.word), this.random).slice(0, GUESS_CHOICES - 1);
    this.choices = shuffle([pick.word, ...decoys], this.random);
  }

  private startTurn(turn: number): void {
    this.phase = 'draw';
    this.turn = turn;
    this.active = [];
    this.timeLeft = LINE_SECONDS;
  }

  /** Keeps whatever was drawn, even if time ran out halfway. */
  private nextTurn(): void {
    if (this.active.length) this.lines.push({ key: this.turns[this.turn], points: this.active });
    if (this.turn + 1 < this.turns.length) {
      this.startTurn(this.turn + 1);
    } else {
      this.active = [];
      this.phase = 'vote';
      this.timeLeft = VOTE_SECONDS;
    }
  }

  /** The faker is caught when they get more votes than anyone else. */
  private count(): void {
    const against = (key: string) => [...this.votes.values()].filter((v) => v === key).length;
    const fakerVotes = against(this.faker);
    this.caught = this.cast.every((key) => key === this.faker || against(key) < fakerVotes);
    if (this.caught) {
      this.phase = 'guess';
      this.timeLeft = GUESS_SECONDS;
    } else {
      this.reveal();
    }
  }

  get fakerWon(): boolean {
    return !this.caught || this.guess === this.word;
  }

  private reveal(): void {
    this.phase = 'reveal';
    this.timeLeft = REVEAL_SECONDS;
    for (const key of this.cast) {
      const points = key === this.faker ? (this.fakerWon ? FAKER_POINTS : 0) : Number(!this.fakerWon) + Number(this.votes.get(key) === this.faker);
      this.gains.set(key, points);
      this.scores.set(key, this.scores.get(key)! + points);
    }
  }

  private slotOf(key: string): number {
    return this.players.find((p) => p.key === key)?.slot ?? 0;
  }

  private label(key: string): string {
    const p = this.players.find((x) => x.key === key);
    return p ? `${SLOTS[p.slot].shape} ${p.name}` : t('Someone who left');
  }
}
