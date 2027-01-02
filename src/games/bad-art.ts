import type { Act, PlayerInfo, Stroke, View } from '../shared/protocol.ts';
import { shuffle } from './game.ts';
import type { Game, Random } from './game.ts';
import { PROMPTS } from './prompts.ts';
import { lang, t } from '../shared/lang.ts';

export const DRAW_SECONDS = 80;
export const WRITE_SECONDS = 45;
export const VOTE_SECONDS = 30;
const REVEAL_SECONDS = 9;
/** With a small group, the game adds its own fake titles to reach this many choices. */
const MIN_OPTIONS = 4;

export interface Drawing {
  artist: string;
  prompt: string;
  strokes: Stroke[];
  done: boolean;
}

export interface Option {
  id: number;
  text: string;
  /** Who wrote it. Null for the real title and for the game's own fakes. */
  author: string | null;
  real: boolean;
  voters: string[];
}

interface Answer {
  text: string;
  done: boolean;
  note?: string;
}

/** Prompts already used this evening. */
const used = new Set<string>();

/** Everyone draws a strange title. Then, for each drawing, the others invent fake titles and vote for the real one. */
export class BadArt implements Game {
  players: readonly PlayerInfo[];
  readonly scores = new Map<string, number>();
  phase: 'draw' | 'write' | 'vote' | 'reveal' = 'draw';
  round = 1;
  readonly rounds: number;
  over = false;
  timeLeft = DRAW_SECONDS;
  drawings: Drawing[] = [];
  /** The drawing being guessed. */
  shown = -1;
  options: Option[] = [];
  /** Points from the drawing being revealed. */
  gains = new Map<string, number>();

  private random: Random;
  private cast: string[];
  private answers = new Map<string, Answer>();
  private step = 0;

  constructor(players: readonly PlayerInfo[], maxRounds = 2, random: Random = Math.random) {
    this.players = players;
    this.random = random;
    this.cast = players.filter((p) => p.connected).map((p) => p.key);
    for (const key of this.cast) this.scores.set(key, 0);
    this.rounds = this.cast.length <= 4 ? maxRounds : 1;
    this.startDrawing();
  }

  get current(): Drawing {
    return this.drawings[this.shown];
  }

  /** Who the game is waiting for, and whether they have finished. */
  progress(): { key: string; done: boolean }[] {
    if (this.phase === 'draw') return this.drawings.map((d) => ({ key: d.artist, done: d.done }));
    if (this.phase === 'reveal') return [];
    return this.guessers().map((key) => ({
      key,
      done: this.phase === 'write' ? this.answers.get(key)?.done === true : this.voteOf(key) !== undefined,
    }));
  }

  viewFor(key: string): View {
    if (!this.cast.includes(key)) return { v: 'wait', title: t('You play next game'), text: t('This one has started') };
    const hurry = this.timeLeft <= 10;
    if (this.phase === 'draw') {
      const d = this.drawings.find((x) => x.artist === key)!;
      if (d.done) return { v: 'wait', title: t('Beautiful!'), text: t('Waiting for the others') };
      return { v: 'draw', round: this.round, prompt: d.prompt, hurry };
    }
    if (this.phase === 'reveal') return { v: 'wait', title: t('Look at the TV') };
    if (key === this.current.artist) return { v: 'wait', title: t('This one is yours!'), text: t('Say nothing') };
    if (this.phase === 'write') {
      const mine = this.answers.get(key);
      if (mine?.done) return { v: 'wait', title: t('Nice one'), text: t('Waiting for the others') };
      return { v: 'write', id: this.step, question: t('Invent a title for this drawing'), note: mine?.note, hurry };
    }
    if (this.voteOf(key)) return { v: 'wait', title: t('Voted!'), text: t('Waiting for the others') };
    return {
      v: 'vote',
      id: this.step,
      question: t('Which title is real?'),
      options: this.options.filter((o) => o.author !== key).map(({ id, text }) => ({ id, text })),
      hurry,
    };
  }

  act(key: string, act: Act): void {
    if (this.phase === 'draw') {
      const d = this.drawings.find((x) => x.artist === key);
      if (!d || d.done) return;
      if (act.a === 'stroke' && act.i <= d.strokes.length) d.strokes[act.i] = { ink: act.ink, points: act.points };
      if (act.a === 'strokes') d.strokes.length = Math.min(d.strokes.length, act.n);
      if (act.a === 'drawn' && d.strokes.length) d.done = true;
    } else if (this.guessers().includes(key)) {
      if (this.phase === 'write' && act.a === 'text') this.write(key, act.text, act.done);
      if (this.phase === 'vote' && act.a === 'vote' && !this.voteOf(key)) {
        const option = this.options.find((o) => o.id === act.id);
        if (option && option.author !== key) option.voters.push(key);
      }
    }
  }

  update(dt: number): void {
    if (this.over) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    const here = new Set(this.players.filter((p) => p.connected).map((p) => p.key));
    const waiting = this.phase === 'reveal' || this.progress().some((p) => !p.done && here.has(p.key));
    if (this.timeLeft > 0 && waiting) return;
    if (this.phase === 'write') this.startVote();
    else if (this.phase === 'vote') this.reveal();
    else this.nextDrawing();
  }

  private startDrawing(): void {
    this.phase = 'draw';
    this.timeLeft = DRAW_SECONDS;
    this.shown = -1;
    const prompts = this.freshPrompts(this.cast.length);
    this.drawings = shuffle(this.cast, this.random).map((artist, i) => ({ artist, prompt: prompts[i], strokes: [], done: false }));
  }

  private freshPrompts(count: number): string[] {
    const all = PROMPTS[lang()];
    if (all.filter((p) => !used.has(p)).length < count) used.clear();
    const picked = shuffle(all.filter((p) => !used.has(p)), this.random).slice(0, count);
    for (const p of picked) used.add(p);
    return picked;
  }

  private nextDrawing(): void {
    do this.shown++;
    while (this.shown < this.drawings.length && !this.current.strokes.length);
    if (this.shown < this.drawings.length) {
      this.phase = 'write';
      this.step++;
      this.timeLeft = WRITE_SECONDS;
      this.answers.clear();
      this.options = [];
    } else if (this.round < this.rounds) {
      this.round++;
      this.startDrawing();
    } else {
      this.over = true;
    }
  }

  private write(key: string, text: string, done: boolean): void {
    if (this.answers.get(key)?.done) return;
    const answer: Answer = { text, done: false, note: this.answers.get(key)?.note };
    this.answers.set(key, answer);
    if (!done || !text) return;
    if (same(text, this.current.prompt)) answer.note = t('That is the real title! Invent another one.');
    else if ([...this.answers].some(([k, a]) => k !== key && a.done && same(a.text, text))) {
      answer.note = t('Someone already wrote that. Try another one.');
    } else answer.done = true;
  }

  private startVote(): void {
    this.phase = 'vote';
    this.step++;
    this.timeLeft = VOTE_SECONDS;
    const options: Omit<Option, 'id'>[] = [{ text: this.current.prompt, author: null, real: true, voters: [] }];
    const add = (text: string, author: string | null) => {
      if (text && !options.some((o) => same(o.text, text))) options.push({ text, author, real: false, voters: [] });
    };
    // Finished titles first, so an unfinished copy is the one that gets dropped.
    for (const [key, a] of [...this.answers].sort(([, a], [, b]) => Number(b.done) - Number(a.done))) add(a.text, key);
    const taken = new Set(this.drawings.map((d) => d.prompt));
    for (const extra of shuffle(PROMPTS[lang()].filter((p) => !taken.has(p)), this.random)) {
      if (options.length >= MIN_OPTIONS) break;
      add(extra, null);
    }
    this.options = shuffle(options, this.random).map((o, id) => ({ id, ...o }));
  }

  /** One point for finding the real title, for each player who understood your drawing, and for each player you fooled. */
  private reveal(): void {
    this.phase = 'reveal';
    this.timeLeft = REVEAL_SECONDS;
    this.gains = new Map();
    const give = (key: string, points: number) => points && this.gains.set(key, (this.gains.get(key) ?? 0) + points);
    for (const o of this.options) {
      if (o.real) {
        give(this.current.artist, o.voters.length);
        for (const voter of o.voters) give(voter, 1);
      } else if (o.author) {
        give(o.author, o.voters.length);
      }
    }
    for (const [key, points] of this.gains) this.scores.set(key, this.scores.get(key)! + points);
  }

  private guessers(): string[] {
    return this.cast.filter((key) => key !== this.current?.artist);
  }

  private voteOf(key: string): Option | undefined {
    return this.options.find((o) => o.voters.includes(key));
  }
}

/**
 * Ignores case, accents, punctuation and small words, so "The haunted toilet!" matches "haunted toilet".
 * Hiragana matches katakana. Marks such as the one in が stay, because they make another letter.
 */
export function same(a: string, b: string): boolean {
  const plain = (s: string) =>
    s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').normalize('NFC').toLowerCase()
      .replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60))
      .replace(/[^\p{L}\p{N} ]/gu, '').replace(/\b(a|an|the)\b/g, '').replace(/\s+/g, ' ').trim();
  return plain(a) === plain(b);
}
