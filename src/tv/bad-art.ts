import type { GameObjects } from 'phaser';
import type { BadArt, Drawing } from '../games/bad-art.ts';
import { GameScene } from './game-scene.ts';
import { INK, look, MUTED, number, PANEL, text, TopBar } from './look.ts';
import { paint } from './paper.ts';
import { t } from '../shared/lang.ts';

export class BadArtScene extends GameScene<BadArt> {
  private bar!: TopBar;
  private stage!: GameObjects.Container;
  private stageId = '';

  constructor() {
    super('bad-art');
  }

  create() {
    this.bar = new TopBar(this);
    this.stage = this.add.container();
    this.stageId = '';
  }

  protected draw() {
    const g = this.rules;
    const waiting = new Map(g.progress().map((p) => [p.key, p.done]));
    this.bar.update(
      [...g.scores].map(([key, score]) => ({ key, label: `${look(key).name} ${score}${waiting.get(key) ? ' ✓' : ''}`, dim: waiting.get(key) })),
      g.phase === 'reveal' ? null : g.timeLeft,
    );
    const id = `${g.round} ${g.shown} ${g.phase}`;
    if (id === this.stageId) return;
    this.stageId = id;
    this.stage.removeAll(true);
    if (g.phase === 'draw') {
      this.say(640, 250, t('Draw the title on your phone'), 52).setOrigin(0.5, 0);
      this.say(640, 330, g.rounds > 1 ? t('Round {n} of {all}. Keep your phone hidden!', { n: g.round, all: g.rounds }) : t('Keep your phone hidden!'), 28, MUTED).setOrigin(0.5, 0);
      return;
    }
    this.showDrawing(g.current);
    if (g.phase === 'write') {
      this.say(660, 250, t('What is this?'), 48);
      this.say(660, 320, t('Invent a title that could fool the others.'), 26, MUTED);
    } else if (g.phase === 'vote') {
      this.say(660, 84, t('Find the real title on your phone'), 30);
      this.showOptions(false);
    } else {
      this.showOptions(true);
    }
  }

  private say(x: number, y: number, value: string, size: number, color = '#ffffff'): GameObjects.Text {
    const t = text(this, x, y, value, size, color, color !== MUTED);
    this.stage.add(t);
    return t;
  }

  private showDrawing(d: Drawing) {
    const { color, shape, name } = look(d.artist);
    const art = this.add.graphics({ x: 60, y: 84 });
    paint(art, d.strokes.map((s) => ({ color: s.ink ? number(color) : INK, points: s.points })));
    this.stage.add(art);
    this.say(60, 640, t('By {name}', { name: `${shape} ${name}` }), 26, color);
  }

  private showOptions(revealed: boolean) {
    this.rules.options.forEach((o, i) => {
      const y = 136 + i * 68;
      const box = this.add.rectangle(660, y, 580, 60, o.real && revealed ? 0x2c7a4b : PANEL).setOrigin(0);
      this.stage.add(box);
      if (!revealed) {
        this.fit(this.say(680, y + 30, o.text, 24).setOrigin(0, 0.5), 540);
        return;
      }
      this.fit(this.say(680, y + 20, o.text, 22).setOrigin(0, 0.5), 540);
      const by = o.real ? t('The real title') : o.author ? t('By {name}', { name: look(o.author).name }) : t('By the game');
      this.say(680, y + 45, by, 16, MUTED).setOrigin(0, 0.5);
      o.voters.forEach((key, v) => this.say(1222 - v * 30, y + 43, look(key).shape, 24, look(key).color).setOrigin(1, 0.5));
    });
    if (!revealed) return;
    const gains = [...this.rules.gains].filter(([, n]) => n).map(([key, n]) => `${look(key).name} +${n}`);
    this.fit(this.say(660, 84, gains.length ? gains.join('   ') : t('Nobody scored'), 26), 580);
  }

  private fit(t: GameObjects.Text, max: number) {
    if (t.width > max) t.setScale(max / t.width);
  }
}
