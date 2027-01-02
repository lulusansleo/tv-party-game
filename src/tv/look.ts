import type { GameObjects, Scene } from 'phaser';
import { SLOTS } from '../shared/protocol.ts';
import { t } from '../shared/lang.ts';
import { room } from './net.ts';

export const INK = 0x14121f;
export const PANEL = 0x211e33;
export const MUTED = '#c3bfd8';

export function text(scene: Scene, x: number, y: number, value: string, size: number, color = '#ffffff', bold = true): GameObjects.Text {
  return scene.add.text(x, y, value, {
    fontFamily: 'system-ui, sans-serif',
    fontSize: `${size}px`,
    fontStyle: bold ? 'bold' : 'normal',
    color,
  });
}

export const number = (css: string) => parseInt(css.slice(1), 16);

/** A player's color, shape and name. Someone who left keeps a neutral look. */
export function look(key: string): { color: string; shape: string; name: string } {
  const p = room.players.find((x) => x.key === key);
  return p ? { ...SLOTS[p.slot], name: p.name } : { color: '#8d89a8', shape: '●', name: t('Gone') };
}

/** A strip of players along the top, and the time left. Call `update` every frame. */
export class TopBar {
  private chips: GameObjects.Text[];
  private clock: GameObjects.Text;

  constructor(scene: Scene) {
    this.chips = SLOTS.map(() => text(scene, 0, 16, '', 22).setDepth(10));
    this.clock = text(scene, 1256, 10, '', 34).setOrigin(1, 0).setDepth(10);
  }

  update(players: { key: string; label: string; dim?: boolean }[], timeLeft: number | null): void {
    this.chips.forEach((chip, i) => {
      const p = players[i];
      chip.setVisible(!!p);
      if (!p) return;
      const { color, shape } = look(p.key);
      const value = `${shape} ${p.label}`;
      if (chip.text !== value) chip.setText(value);
      if (chip.style.color !== color) chip.setColor(color);
      chip.setAlpha(p.dim ? 0.4 : 1);
    });
    // Eight long names don't fit at full size.
    const shown = this.chips.slice(0, players.length);
    const scale = Math.min(1, 1170 / shown.reduce((sum, chip) => sum + chip.width + 22, 0));
    let x = 24;
    for (const chip of shown) {
      chip.setScale(scale).setX(x);
      x += (chip.width + 22) * scale;
    }
    const time = timeLeft === null ? '' : String(Math.ceil(timeLeft));
    if (this.clock.text !== time) this.clock.setText(time).setColor(timeLeft !== null && timeLeft <= 10 ? '#ffd23f' : '#ffffff');
  }
}
