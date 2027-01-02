import type { GameObjects } from 'phaser';
import type { GreedyVault } from '../games/greedy-vault.ts';
import { GameScene } from './game-scene.ts';
import { look, MUTED, text, TopBar } from './look.ts';
import { t } from '../shared/lang.ts';

const WOOD = 0x8a5a2b;
const LID = 0xa9713a;
const GOLD = 0xffd23f;

export class GreedyVaultScene extends GameScene<GreedyVault> {
  private bar!: TopBar;
  private stage!: GameObjects.Container;
  private stageId = '';

  constructor() {
    super('greedy-vault');
  }

  create() {
    this.bar = new TopBar(this);
    this.stage = this.add.container();
    this.stageId = '';
  }

  protected draw() {
    const g = this.rules;
    const picking = g.phase === 'pick';
    this.bar.update(
      [...g.scores].map(([key, score]) => ({ key, label: `${look(key).name} ${score}${picking && g.picks.has(key) ? ' ✓' : ''}` })),
      picking ? g.timeLeft : null,
    );
    const id = `${g.round} ${g.phase}`;
    if (id === this.stageId) return;
    this.stageId = id;
    this.stage.removeAll(true);
    this.say(640, 120, g.round === g.rounds ? t('Last round!') : t('Round {n} of {all}', { n: g.round, all: g.rounds }), 52);
    const won = [...g.gains].map(([key, gold]) => `${look(key).name} +${gold}`).join('   ');
    this.say(640, 190, picking ? t('Pick a chest on your phone. If two of you pick the same one, nobody gets it.') : won || t('Nobody gets any gold!'), 28, picking ? MUTED : '#ffd23f');
    const width = 1200 / g.chests.length;
    g.chests.forEach((gold, i) => this.chest(40 + (i + 0.5) * width, gold, picking ? null : g.whoPicked(i)));
  }

  /** `who` is null while the picks are still secret. */
  private chest(x: number, gold: number, who: string[] | null) {
    const open = who?.length === 1;
    const c = this.add.graphics({ x, y: 400 });
    c.fillStyle(LID).fillRoundedRect(-70, open ? -78 : -56, 140, 52, { tl: 24, tr: 24, bl: 0, br: 0 });
    if (open) c.fillStyle(GOLD).fillEllipse(0, 0, 124, 50);
    c.fillStyle(WOOD).fillRect(-70, 0, 140, 76);
    c.fillStyle(GOLD).fillRect(-10, -8, 20, 28);
    c.setAlpha(who && !open ? 0.45 : 1);
    this.stage.add(c);
    this.say(x, 520, String(gold), 52, who && !open ? MUTED : '#ffd23f');
    if (!who) return;
    const names = who.map((key) => `${look(key).shape} ${look(key).name}`);
    const [size, gap] = names.length > 4 ? [17, 20] : [22, 30];
    names.forEach((name, i) => this.say(x, 568 + i * gap, name, size, look(who[i]).color));
  }

  private say(x: number, y: number, value: string, size: number, color = '#ffffff'): GameObjects.Text {
    const t = text(this, x, y, value, size, color, color !== MUTED).setOrigin(0.5);
    this.stage.add(t);
    return t;
  }
}
