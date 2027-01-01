import { createBody, setButtons, step, STEP, WORLD } from '../shared/physics.ts';
import type { Body, Platform } from '../shared/physics.ts';
import type { PlayerInfo, View } from '../shared/protocol.ts';
import { shuffle } from './game.ts';
import type { Random } from './game.ts';
import { LastStanding } from './last-standing.ts';

export const FLOOR_Y = 540;
export const PANELS = 12;
export const PANEL_WIDTH = WORLD.width / PANELS;
export const COLORS = 4;
const SAFE_SECONDS = 1.3;
const DROP_SECONDS = 1.5;

export interface Jumper {
  body: Body;
  lastX: number;
  lastY: number;
}

/** A color is called, then every other panel drops. Each call gives less time. */
export class ColorPanic extends LastStanding {
  readonly jumpers = new Map<string, Jumper>();
  /** The color of each panel. */
  panels: number[] = [];
  called = 0;
  calls = 0;
  /** `look` shows the new colors, `call` names one, `drop` removes the rest. */
  stage: 'look' | 'call' | 'drop' = 'look';
  /** Seconds left in this stage, and how long it lasts. */
  stageLeft = 0;
  stageLength = 0;

  private random: Random;

  constructor(players: readonly PlayerInfo[], rounds = 5, random: Random = Math.random) {
    super(players, rounds, 90);
    this.random = random;
  }

  input(key: string, buttons: number): void {
    const j = this.jumpers.get(key);
    if (j) setButtons(j.body, buttons);
  }

  protected controls(): View {
    return { v: 'pad', keys: 'jump' };
  }

  protected begin(keys: string[]): void {
    this.calls = 0;
    this.jumpers.clear();
    keys.forEach((key, i) => {
      const body = createBody(((i + 0.5) / keys.length) * (WORLD.width - 200) + 80, FLOOR_Y - 48);
      this.jumpers.set(key, { body, lastX: body.x, lastY: body.y });
    });
    this.nextCall();
  }

  protected advance(): void {
    this.stageLeft -= STEP;
    if (this.stageLeft <= 0) {
      if (this.stage === 'look') this.setStage('call', Math.max(0.9, 3.4 - this.calls * 0.25));
      else if (this.stage === 'call') this.setStage('drop', DROP_SECONDS);
      else this.nextCall();
    }
    const floor: Platform[] = this.panels.flatMap((color, i) =>
      this.stage === 'drop' && color !== this.called ? [] : [{ x: i * PANEL_WIDTH, y: FLOOR_Y, w: PANEL_WIDTH, h: 40 }],
    );
    for (const [key, j] of this.jumpers) {
      if (!this.isIn(key)) continue;
      j.lastX = j.body.x;
      j.lastY = j.body.y;
      step(j.body, floor);
      // Everyone who falls on the same call ties.
      if (j.body.y > WORLD.height) this.goOut(key, this.calls);
    }
  }

  private nextCall(): void {
    this.calls++;
    this.called = Math.floor(this.random() * COLORS);
    // Fewer safe panels as the round goes on.
    const safe = this.calls <= 3 ? 3 : this.calls <= 7 ? 2 : 1;
    const others = [...Array(COLORS).keys()].filter((c) => c !== this.called);
    const rest = Array.from({ length: PANELS - safe }, (_, i) => others[i % others.length]);
    this.panels = shuffle([...Array<number>(safe).fill(this.called), ...rest], this.random);
    this.setStage('look', SAFE_SECONDS);
  }

  private setStage(stage: 'look' | 'call' | 'drop', seconds: number): void {
    this.stage = stage;
    this.stageLeft = this.stageLength = seconds;
  }
}
