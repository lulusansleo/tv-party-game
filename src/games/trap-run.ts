import { createBody, FEEL, overlaps, setButtons, step, STEP, WORLD } from '../shared/physics.ts';
import type { Body, Platform, Rect } from '../shared/physics.ts';
import type { Act, PlayerInfo, View } from '../shared/protocol.ts';
import { shuffle } from './game.ts';
import type { Game, Random } from './game.ts';
import { t } from '../shared/lang.ts';
import type { Text } from '../shared/lang.ts';

export const PLACE_SECONDS = 35;
export const RUN_SECONDS = 45;
export const SCORE_SECONDS = 6;
export const MAX_ROUNDS = 8;
export const WIN_SCORE = 12;
const GRID = 20;

export const PARTS = {
  plank: { name: 'Plank', about: 'Stand on it', w: 120, h: 20, helps: true },
  spring: { name: 'Spring', about: 'Launches you', w: 60, h: 20, helps: true },
  bomb: { name: 'Bomb', about: 'Removes parts', w: 80, h: 80, helps: true },
  block: { name: 'Block', about: 'Solid wall', w: 40, h: 80, helps: false },
  spikes: { name: 'Spikes', about: 'Don\'t touch', w: 80, h: 20, helps: false },
  saw: { name: 'Saw', about: 'Slides around', w: 60, h: 60, helps: false },
  launcher: { name: 'Arrows', about: 'Shoots left', w: 40, h: 40, helps: false },
} as const;
export type PartKind = keyof typeof PARTS;

export interface Part extends Rect {
  kind: PartKind;
  owner: string;
}

export interface Level {
  name: string;
  platforms: Platform[];
  start: { x: number; y: number };
  flag: Rect;
  /** Nothing can be built here. */
  keepClear: Rect[];
}

const level = (name: string, startY: number, goalY: number, middle: Platform[]): Level => ({
  name,
  platforms: [{ x: 0, y: startY, w: 240, h: WORLD.height - startY }, { x: 1040, y: goalY, w: 240, h: WORLD.height - goalY }, ...middle],
  start: { x: 20, y: startY - 48 },
  flag: { x: 1210, y: goalY - 80, w: 30, h: 80 },
  keepClear: [{ x: 0, y: startY - 160, w: 240, h: 160 }, { x: 1140, y: goalY - 160, w: 140, h: 160 }],
});

export const LEVELS: Level[] = [
  level('Stepping stones', 600, 600, [
    { x: 400, y: 600, w: 120, h: 40 },
    { x: 680, y: 520, w: 140, h: 40 },
  ]),
  level('The climb', 640, 300, [
    { x: 300, y: 540, w: 140, h: 20, oneWay: true },
    { x: 520, y: 440, w: 140, h: 20, oneWay: true },
    { x: 760, y: 360, w: 140, h: 20, oneWay: true },
  ]),
  level('Way down', 300, 620, [
    { x: 360, y: 420, w: 120, h: 20, oneWay: true },
    { x: 600, y: 540, w: 120, h: 40 },
    { x: 840, y: 460, w: 100, h: 180 },
  ]),
];

export interface Runner {
  body: Body;
  state: 'running' | 'out' | 'home';
  lastX: number;
  lastY: number;
}

export interface Ghost extends Rect {
  kind: PartKind;
  ok: boolean;
}

interface Builder {
  offers: PartKind[];
  picked: number;
  /** Center of the part, before snapping to the grid. */
  x: number;
  y: number;
  placed: boolean;
}

export interface Gain {
  key: string;
  points: number;
  reasons: string[];
}

const SAW_TRAVEL = 70;
const ARROW_SPEED = 600;
const ARROW_EVERY = 2.2;

/** Everyone adds a part, then races to the flag. No points if everyone or nobody makes it. */
export class TrapRun implements Game {
  players: readonly PlayerInfo[];
  readonly scores = new Map<string, number>();
  readonly level: Level;
  parts: Part[] = [];
  phase: 'place' | 'run' | 'score' = 'place';
  round = 0;
  over = false;
  timeLeft = 0;
  readonly builders = new Map<string, Builder>();
  readonly runners = new Map<string, Runner>();
  gains: Gain[] = [];
  headline = '';
  /** Seconds since the run started. Moving parts are a function of this. */
  clock = 0;

  private random: Random;
  private spare = 0;
  private homeOrder: string[] = [];
  private kills = new Map<string, number>();
  private roundsWithoutWinner = 0;
  private solid: Platform[] = [];

  readonly rounds: number;

  constructor(players: readonly PlayerInfo[], rounds = MAX_ROUNDS, random: Random = Math.random) {
    this.players = players;
    this.rounds = rounds;
    this.random = random;
    this.level = LEVELS[Math.floor(random() * LEVELS.length)];
    this.startPlacing();
  }

  viewFor(key: string): View {
    const builder = this.builders.get(key);
    const runner = this.runners.get(key);
    if (this.phase === 'score') return { v: 'wait', title: this.headline, text: t('Next round soon') };
    if (this.phase === 'run') {
      if (!runner) return { v: 'wait', title: t('You play next round') };
      if (runner.state === 'running') return { v: 'pad', keys: 'jump' };
      return runner.state === 'home' ? { v: 'wait', title: t('You made it!') } : { v: 'wait', title: t('You are out!') };
    }
    if (!builder) return { v: 'wait', title: t('You play next round') };
    if (builder.placed) return { v: 'wait', title: t('Placed!'), text: t('Waiting for the others') };
    return {
      v: 'place',
      round: this.round,
      parts: builder.offers.map((kind) => ({ name: t(PARTS[kind].name), about: t(PARTS[kind].about) })),
      picked: builder.picked,
      hurry: this.timeLeft <= 10,
    };
  }

  act(key: string, act: Act): void {
    const b = this.builders.get(key);
    if (this.phase !== 'place' || !b || b.placed) return;
    if (act.a === 'pick' && act.i < b.offers.length) b.picked = act.i;
    if (act.a === 'move') {
      b.x = clamp(b.x + act.dx, 0, WORLD.width);
      b.y = clamp(b.y + act.dy, 60, WORLD.height);
    }
    if (act.a === 'place') this.place(key);
  }

  input(key: string, buttons: number): void {
    const r = this.runners.get(key);
    if (r) setButtons(r.body, buttons);
  }

  update(dt: number): void {
    if (this.over) return;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.phase === 'place') {
      if (this.timeLeft === 0) for (const key of this.builders.keys()) this.place(key);
      const waiting = [...this.builders].some(([key, b]) => !b.placed && this.isHere(key));
      if (!waiting || this.timeLeft === 0) this.startRun();
    } else if (this.phase === 'run') {
      this.spare += dt;
      while (this.spare >= STEP && this.phase === 'run') {
        this.spare -= STEP;
        this.stepRun();
      }
    } else if (this.timeLeft === 0) {
      if (this.round >= this.rounds || Math.max(0, ...this.scores.values()) >= WIN_SCORE) this.over = true;
      else this.startPlacing();
    }
  }

  /** How far between two physics steps we are, for smooth drawing. */
  get blend(): number {
    return this.spare / STEP;
  }

  ghost(key: string): Ghost | null {
    const b = this.builders.get(key);
    if (!b || b.placed) return null;
    const kind = b.offers[b.picked];
    const { w, h } = PARTS[kind];
    const snap = (center: number, size: number, max: number) =>
      clamp(Math.round((center - size / 2) / GRID) * GRID, 0, max - size);
    const rect = { x: snap(b.x, w, WORLD.width), y: Math.max(60, snap(b.y, h, WORLD.height)), w, h };
    return { ...rect, kind, ok: this.canPlace(kind, rect) };
  }

  canPlace(kind: PartKind, rect: Rect): boolean {
    const hitsPart = this.parts.some((p) => overlaps(p, rect));
    if (kind === 'bomb') return hitsPart;
    return ![...this.level.platforms, ...this.level.keepClear].some((r) => overlaps(r, rect)) && !hitsPart;
  }

  /** Where a saw is now. */
  sawAt(p: Part): Rect {
    return { ...p, x: p.x + Math.sin(this.clock * 2) * SAW_TRAVEL };
  }

  /** The arrow in flight from a launcher, if it hasn't hit anything yet. */
  arrowAt(p: Part): Rect | null {
    const flown = (this.clock % ARROW_EVERY) * ARROW_SPEED;
    const arrow = { x: p.x - 30 - flown, y: p.y + 16, w: 30, h: 8 };
    const path = { x: arrow.x, y: arrow.y, w: p.x - arrow.x, h: arrow.h };
    return arrow.x + arrow.w < 0 || this.solid.some((s) => !s.oneWay && overlaps(s, path)) ? null : arrow;
  }

  private startPlacing(): void {
    this.phase = 'place';
    this.round++;
    this.timeLeft = PLACE_SECONDS;
    this.clock = 0;
    this.runners.clear();
    this.builders.clear();
    for (const p of this.players) {
      if (!p.connected) continue;
      if (!this.scores.has(p.key)) this.scores.set(p.key, 0);
      this.builders.set(p.key, { offers: this.offers(), picked: 0, x: 400 + p.slot * 70, y: 240, placed: false });
    }
  }

  /** Three different parts, always with at least one that can make the course easier. */
  private offers(): PartKind[] {
    const kinds = (Object.keys(PARTS) as PartKind[]).filter((k) => k !== 'bomb' || this.parts.length > 0);
    const stuck = this.roundsWithoutWinner >= 2 && this.parts.length > 0;
    const helper = stuck ? 'bomb' : shuffle(kinds.filter((k) => PARTS[k].helps), this.random)[0];
    return shuffle([helper, ...shuffle(kinds.filter((k) => k !== helper), this.random).slice(0, 2)], this.random);
  }

  private place(key: string): void {
    const b = this.builders.get(key)!;
    const g = this.ghost(key);
    if (!g?.ok) return;
    b.placed = true;
    const { kind, x, y, w, h } = g;
    if (kind === 'bomb') this.parts = this.parts.filter((p) => !overlaps(p, g));
    else this.parts.push({ kind, x, y, w, h, owner: key });
  }

  private startRun(): void {
    this.phase = 'run';
    this.timeLeft = RUN_SECONDS;
    this.spare = 0;
    this.homeOrder = [];
    this.kills.clear();
    this.solid = [
      ...this.level.platforms,
      ...this.parts.flatMap((p): Platform[] =>
        p.kind === 'plank' ? [{ ...p, oneWay: true }] : p.kind === 'block' || p.kind === 'launcher' ? [p] : [],
      ),
    ];
    let i = 0;
    for (const key of this.builders.keys()) {
      const { x, y } = this.level.start;
      const body = createBody(x + i++ * 22, y);
      this.runners.set(key, { body, state: 'running', lastX: body.x, lastY: body.y });
    }
  }

  private stepRun(): void {
    this.clock += STEP;
    const arrows = this.parts.filter((p) => p.kind === 'launcher').map((p) => ({ owner: p.owner, rect: this.arrowAt(p) }));
    for (const [key, r] of this.runners) {
      if (r.state !== 'running') continue;
      const b = r.body;
      r.lastX = b.x;
      r.lastY = b.y;
      step(b, this.solid);

      for (const p of this.parts) {
        if (p.kind === 'spring' && b.vy >= 0 && overlaps(b, p)) {
          b.vy = -FEEL.jumpSpeed * 1.45;
          b.jumping = false;
        }
      }
      const danger = [
        ...this.parts.flatMap((p) =>
          p.kind === 'spikes' ? [{ owner: p.owner, rect: p }] : p.kind === 'saw' ? [{ owner: p.owner, rect: this.sawAt(p) }] : [],
        ),
        ...arrows,
      ].find((d) => d.rect && overlaps(b, shrink(d.rect)));

      if (danger) {
        r.state = 'out';
        if (danger.owner !== key) this.kills.set(danger.owner, (this.kills.get(danger.owner) ?? 0) + 1);
      } else if (b.y > WORLD.height || !this.isHere(key)) {
        r.state = 'out';
      } else if (overlaps(b, this.level.flag)) {
        r.state = 'home';
        this.homeOrder.push(key);
      }
    }
    if (this.timeLeft === 0 || ![...this.runners.values()].some((r) => r.state === 'running')) this.scoreRound();
  }

  private scoreRound(): void {
    this.phase = 'score';
    this.timeLeft = SCORE_SECONDS;
    const home = this.homeOrder.length;
    this.roundsWithoutWinner = home === 0 ? this.roundsWithoutWinner + 1 : 0;
    this.gains = [];
    if (home === 0) this.headline = t('Too hard! No points');
    else if (home === this.runners.size) this.headline = t('Too easy! No points');
    else {
      this.headline = home === 1 ? t('Only one made it!') : t('{n} made it!', { n: home });
      for (const key of this.runners.keys()) {
        const gain: Gain = { key, points: 0, reasons: [] };
        const add = (points: number, reason: Text) => {
          gain.points += points;
          gain.reasons.push(`${t(reason)} +${points}`);
        };
        if (this.homeOrder.includes(key)) add(3, 'Finished');
        if (home > 1 && this.homeOrder[0] === key) add(1, 'First');
        if (home === 1 && this.homeOrder[0] === key) add(1, 'Alone');
        const kills = this.kills.get(key) ?? 0;
        if (kills) add(kills, 'Traps');
        this.scores.set(key, (this.scores.get(key) ?? 0) + gain.points);
        if (gain.points) this.gains.push(gain);
      }
      this.gains.sort((a, b) => b.points - a.points);
    }
  }

  private isHere(key: string): boolean {
    return this.players.some((p) => p.key === key && p.connected);
  }
}

/** Traps are a little smaller than they look, so near misses are misses. */
function shrink(r: Rect): Rect {
  const m = Math.min(6, r.h / 4);
  return { x: r.x + m, y: r.y + m, w: r.w - 2 * m, h: r.h - 2 * m };
}

function clamp(n: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, n));
}
