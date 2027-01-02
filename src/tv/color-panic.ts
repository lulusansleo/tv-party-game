import type { GameObjects } from 'phaser';
import { FLOOR_Y, PANEL_WIDTH, PANELS } from '../games/color-panic.ts';
import type { ColorPanic } from '../games/color-panic.ts';
import { Avatars } from './avatar.ts';
import { LastStandingScene } from './last-standing.ts';
import { number, text } from './look.ts';
import { t } from '../shared/lang.ts';

/** Each color has a symbol too, for players who can't tell the colors apart. */
const LOOKS = [
  { name: 'RED', symbol: '✖', color: '#e5484d' },
  { name: 'BLUE', symbol: '≈', color: '#3b82f6' },
  { name: 'YELLOW', symbol: '☀', color: '#e9b949' },
  { name: 'GREEN', symbol: '♣', color: '#2fa866' },
] as const;

export class ColorPanicScene extends LastStandingScene<ColorPanic> {
  protected readonly howTo = 'Get to the color that is called before the others drop.';
  private panels: { box: GameObjects.Rectangle; symbol: GameObjects.Text }[] = [];
  private avatars!: Avatars;
  private call!: GameObjects.Text;
  private timer!: GameObjects.Rectangle;

  constructor() {
    super('color-panic');
  }

  protected setUp() {
    this.avatars = new Avatars(this);
    this.panels = Array.from({ length: PANELS }, (_, i) => ({
      box: this.add.rectangle(i * PANEL_WIDTH + 2, FLOOR_Y, PANEL_WIDTH - 4, 90, 0).setOrigin(0),
      symbol: text(this, (i + 0.5) * PANEL_WIDTH, FLOOR_Y + 45, '', 44, '#14121f').setOrigin(0.5),
    }));
    this.call = text(this, 640, 210, '', 92).setOrigin(0.5).setDepth(5);
    this.timer = this.add.rectangle(640, 290, 500, 14, 0xffffff).setDepth(5);
  }

  protected drawRound() {
    const g = this.rules;
    const dropped = g.phase !== 'ready' && g.stage === 'drop';
    this.panels.forEach(({ box, symbol }, i) => {
      const kind = g.panels[i];
      const look = LOOKS[kind];
      const visible = !dropped || kind === g.called;
      if (symbol.text !== look.symbol) symbol.setText(look.symbol);
      box.setFillStyle(number(look.color)).setVisible(visible);
      symbol.setVisible(visible);
    });
    const called = g.phase === 'play' && g.stage !== 'look' ? LOOKS[g.called] : null;
    const value = called ? `${called.symbol} ${t(called.name)}` : '';
    if (this.call.text !== value) this.call.setText(value).setColor(called?.color ?? '#ffffff');
    this.timer.setVisible(g.phase === 'play' && g.stage === 'call').setScale(Math.max(0, g.stageLeft / g.stageLength), 1);
    this.avatars.update(g.jumpers, (key) => (g.isIn(key) ? g.blend : 1), (key) => !g.isIn(key));
  }
}
