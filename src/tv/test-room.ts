import { Scene } from 'phaser';
import type { GameObjects } from 'phaser';
import { createBody, overlaps, setButtons, step, STEP, WORLD } from '../shared/physics.ts';
import type { Body, Platform } from '../shared/physics.ts';
import { SLOTS } from '../shared/protocol.ts';
import { listenForInput, room } from './net.ts';

const FONT = { fontFamily: 'system-ui, sans-serif', color: '#ffffff' };

export const LEVEL: Platform[] = [
  { x: 0, y: 640, w: 480, h: 80 },
  { x: 620, y: 640, w: 660, h: 80 },
  { x: 250, y: 530, w: 170, h: 20, oneWay: true },
  { x: 480, y: 430, w: 170, h: 20, oneWay: true },
  { x: 740, y: 540, w: 60, h: 100 },
  { x: 720, y: 340, w: 200, h: 20, oneWay: true },
  { x: 1000, y: 250, w: 280, h: 20, oneWay: true },
];
const FLAG = { x: 1200, y: 170, w: 30, h: 80 };

interface Runner {
  body: Body;
  box: GameObjects.Rectangle;
  label: GameObjects.Text;
  flags: number;
  /** Position one step ago, to draw smoothly between steps. */
  lastX: number;
  lastY: number;
}

/** Where step 1 is judged: does the jump feel right with every phone connected? */
export class TestRoomScene extends Scene {
  readonly runners = new Map<number, Runner>();
  private spare = 0;
  private stats!: GameObjects.Text;
  private board!: GameObjects.Text;
  private slowest = 0;
  private nextStats = 0;

  constructor() {
    super('test-room');
  }

  create() {
    this.runners.clear();
    this.spare = 0;
    for (const p of LEVEL) this.add.rectangle(p.x, p.y, p.w, p.h, p.oneWay ? 0x6a63a0 : 0x3a3560).setOrigin(0);
    this.add.rectangle(FLAG.x, FLAG.y, 6, FLAG.h, 0xffffff).setOrigin(0);
    this.add.triangle(FLAG.x + 6, FLAG.y, 0, 0, 44, 17, 0, 34, 0xffd23f).setOrigin(0);
    this.board = this.add.text(40, 30, '', { ...FONT, fontSize: '24px', lineSpacing: 6 });
    this.stats = this.add.text(1240, 30, '', { ...FONT, fontSize: '20px', color: '#c3bfd8', align: 'right' }).setOrigin(1, 0);

    listenForInput((slot, buttons) => {
      const r = this.runners.get(slot);
      if (r) setButtons(r.body, buttons);
    });
    this.events.once('shutdown', () => listenForInput(null));
  }

  update(time: number, delta: number) {
    if (room.phase === 'lobby') {
      this.scene.start('lobby');
      return;
    }
    this.syncPlayers();

    // After a long stall, slow down instead of jumping ahead.
    this.spare += Math.min(delta / 1000, 0.1);
    while (this.spare >= STEP) {
      this.spare -= STEP;
      for (const [slot, r] of this.runners) this.advance(slot, r);
    }
    const blend = this.spare / STEP;
    for (const r of this.runners.values()) {
      const x = r.lastX + (r.body.x - r.lastX) * blend;
      const y = r.lastY + (r.body.y - r.lastY) * blend;
      r.box.setPosition(x, y);
      r.label.setPosition(x + r.body.w / 2, y - 6);
    }

    this.slowest = Math.max(this.slowest, delta);
    if (time >= this.nextStats) this.showStats(time);
  }

  private advance(slot: number, r: Runner) {
    r.lastX = r.body.x;
    r.lastY = r.body.y;
    step(r.body, LEVEL);
    const atFlag = overlaps(r.body, FLAG);
    if (atFlag) r.flags++;
    if (atFlag || r.body.y > WORLD.height) this.respawn(slot, r);
  }

  private respawn(slot: number, r: Runner) {
    Object.assign(r.body, { ...createBody(spawnX(slot), 560), buttons: r.body.buttons });
    r.lastX = r.body.x;
    r.lastY = r.body.y;
  }

  private syncPlayers() {
    for (const p of room.players) {
      if (this.runners.has(p.slot)) continue;
      const { color, shape } = SLOTS[p.slot];
      const body = createBody(spawnX(p.slot), 560);
      setButtons(body, room.buttons.get(p.slot) ?? 0);
      const box = this.add.rectangle(body.x, body.y, body.w, body.h, parseInt(color.slice(1), 16)).setOrigin(0);
      const label = this.add.text(0, 0, shape, { ...FONT, fontSize: '26px', color }).setOrigin(0.5, 1);
      this.runners.set(p.slot, { body, box, label, flags: 0, lastX: body.x, lastY: body.y });
    }
    for (const [slot, r] of this.runners) {
      const p = room.players.find((x) => x.slot === slot);
      if (!p) {
        r.box.destroy();
        r.label.destroy();
        this.runners.delete(slot);
        continue;
      }
      r.box.setAlpha(p.connected ? 1 : 0.3);
    }
  }

  private showStats(time: number) {
    this.nextStats = time + 1000;
    const rows = [...this.runners].map(([slot, r]) => {
      const p = room.players.find((x) => x.slot === slot);
      const delay = room.delay.get(slot);
      return `${SLOTS[slot].shape} ${p?.name}: ${r.flags}${delay === undefined ? '' : `  (${delay} ms)`}`;
    });
    this.board.setText(['Flags reached', ...rows].join('\n'));
    this.stats.setText(
      [
        `${Math.round(this.game.loop.actualFps)} frames/s, slowest frame ${Math.round(this.slowest)} ms`,
        room.online ? 'In brackets: phone to TV and back' : 'Server connection lost',
      ].join('\n'),
    );
    this.slowest = 0;
  }
}

function spawnX(slot: number): number {
  return 30 + slot * 50;
}
