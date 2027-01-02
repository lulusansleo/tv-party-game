import type { GameObjects } from 'phaser';
import type { FakeArtist } from '../games/fake-artist.ts';
import { GameScene } from './game-scene.ts';
import { look, MUTED, number, PANEL, text, TopBar } from './look.ts';
import { paint } from './paper.ts';

const X = 660;

export class FakeArtistScene extends GameScene<FakeArtist> {
  private bar!: TopBar;
  private art!: GameObjects.Graphics;
  private stage!: GameObjects.Container;
  private stageId = '';
  private artId = '';

  constructor() {
    super('fake-artist');
  }

  create() {
    this.bar = new TopBar(this);
    this.art = this.add.graphics({ x: 60, y: 84 });
    this.stage = this.add.container();
    this.stageId = this.artId = '';
  }

  protected draw() {
    const g = this.rules;
    this.bar.update(
      [...g.scores].map(([key, score]) => {
        const voted = g.phase === 'vote' && g.votes.has(key);
        return { key, label: `${look(key).name} ${score}${voted ? ' ✓' : ''}`, dim: voted };
      }),
      g.phase === 'reveal' ? null : g.timeLeft,
    );
    const artId = `${g.round} ${g.lines.length} ${g.active.length}`;
    if (artId !== this.artId) {
      this.artId = artId;
      const active = g.artist && g.active.length ? [{ key: g.artist, points: g.active }] : [];
      paint(this.art, [...g.lines, ...active].map(({ key, points }) => ({ color: number(look(key).color), points })));
    }
    const id = `${g.round} ${g.phase} ${g.turn}`;
    if (id === this.stageId) return;
    this.stageId = id;
    this.stage.removeAll(true);
    this.say(60, 640, `From "${g.category}"`, 28);
    if (g.phase === 'secret') {
      this.say(X, 150, g.rounds > 1 ? `Round ${g.round} of ${g.rounds}` : 'Fake Artist', 48);
      this.say(X, 226, 'Look at your phone, and keep it hidden.\n\nEveryone knows the word except the faker.\nTake turns to add one line to the drawing.\nShow that you know the word, but don\'t\nmake it too easy for the faker.', 26, MUTED).setLineSpacing(8);
    } else if (g.phase === 'draw') {
      const { name, shape, color } = look(g.artist!);
      this.fit(this.say(X, 84, `${shape} ${name}, add one line`, 40, color));
      this.showTurns();
    } else if (g.phase === 'vote') {
      this.say(X, 200, 'Who is the faker?', 52);
      this.say(X, 276, 'Whose lines look suspicious?\nTalk it over, then vote on your phone.', 28, MUTED).setLineSpacing(8);
    } else if (g.phase === 'guess') {
      this.fit(this.say(X, 200, `${look(g.faker).name} is the faker!`, 52, look(g.faker).color));
      this.say(X, 276, 'They still win if they find the word.\nSay nothing!', 28, MUTED).setLineSpacing(8);
    } else {
      this.reveal();
    }
  }

  /** The order of play, so everyone can see who is next. */
  private showTurns() {
    const g = this.rules;
    const count = g.turns.length / 2;
    g.turns.slice(0, count).forEach((key, i) => {
      const y = 152 + i * 58;
      const now = g.turn % count === i;
      this.stage.add(this.add.rectangle(X, y, 400, 50, PANEL).setOrigin(0).setStrokeStyle(now ? 3 : 0, number(look(key).color)));
      const done = '✓'.repeat(Math.floor(g.turn / count) + Number(i < g.turn % count));
      this.say(X + 20, y + 25, `${look(key).shape} ${look(key).name}`, 24, look(key).color).setOrigin(0, 0.5);
      this.say(X + 380, y + 25, done, 24).setOrigin(1, 0.5);
    });
  }

  private reveal() {
    const g = this.rules;
    const faker = look(g.faker);
    const headline = !g.caught ? 'got away with it!' : g.fakerWon ? 'was caught, but knew the word!' : 'was caught!';
    this.fit(this.say(X, 84, `${faker.shape} ${faker.name} ${headline}`, 40, faker.color));
    this.say(X, 144, `The word was: ${g.word}`, 30);
    if (g.caught && !g.fakerWon) this.say(X, 186, g.guess ? `${faker.name} guessed: ${g.guess}` : `${faker.name} didn't guess`, 22, MUTED);
    let y = 236;
    for (const key of g.scores.keys()) {
      const voters = [...g.votes].filter(([, suspect]) => suspect === key).map(([voter]) => voter);
      const points = g.gains.get(key) ?? 0;
      this.stage.add(this.add.rectangle(X, y, 560, 44, PANEL).setOrigin(0));
      this.say(X + 16, y + 22, `${look(key).shape} ${look(key).name}`, 22, look(key).color).setOrigin(0, 0.5);
      if (points) this.say(X + 250, y + 22, `+${points}`, 22, '#ffd23f').setOrigin(0, 0.5);
      voters.forEach((voter, i) => this.say(X + 544 - i * 28, y + 22, look(voter).shape, 24, look(voter).color).setOrigin(1, 0.5));
      y += 50;
    }
    this.say(X + 560, 212, 'Votes', 18, MUTED).setOrigin(1, 0);
  }

  private say(x: number, y: number, value: string, size: number, color = '#ffffff'): GameObjects.Text {
    const t = text(this, x, y, value, size, color, color !== MUTED);
    this.stage.add(t);
    return t;
  }

  private fit(t: GameObjects.Text) {
    if (t.width > 580) t.setScale(580 / t.width);
  }
}
