import type { GameObjects } from 'phaser';
import { PAPER } from '../shared/protocol.ts';

export const PAPER_SIZE = 540;

/** Draws a sheet of paper with players' lines on it. */
export function paint(art: GameObjects.Graphics, lines: { color: number; points: number[] }[]): void {
  art.clear().fillStyle(0xfdfbf4).fillRoundedRect(0, 0, PAPER_SIZE, PAPER_SIZE, 14);
  const scale = PAPER_SIZE / PAPER;
  const width = 14 * scale;
  for (const { color, points } of lines) {
    art.lineStyle(width, color).fillStyle(color);
    for (let i = 0; i < points.length; i += 2) {
      const x = points[i] * scale;
      const y = points[i + 1] * scale;
      art.fillCircle(x, y, width / 2);
      if (i) art.lineBetween(points[i - 2] * scale, points[i - 1] * scale, x, y);
    }
  }
}
