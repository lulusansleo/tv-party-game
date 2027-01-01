import { Scene } from 'phaser';
import type { GameObjects } from 'phaser';
import { Tournament } from '../games/tournament.ts';
import { SLOTS } from '../shared/protocol.ts';
import { MUTED, PANEL, text } from './look.ts';
import { GAMES, TOURNAMENT } from './menu.ts';
import type { Session } from './menu.ts';
import { listen, room, showOnPhone } from './net.ts';

const QR_SIZE = 380;

export class LobbyScene extends Scene {
  private cards: GameObjects.Text[] = [];
  private address!: GameObjects.Text;
  private hint!: GameObjects.Text;

  constructor() {
    super('lobby');
  }

  preload() {
    if (!this.textures.exists('qr')) this.load.svg('qr', '/qr.svg', { width: QR_SIZE, height: QR_SIZE });
  }

  create() {
    text(this, 80, 64, 'Scan to join', 56);
    this.add.image(80, 160, 'qr').setOrigin(0);
    this.address = text(this, 80, 560, '', 30);
    this.hint = text(this, 80, 612, '', 24, MUTED, false);

    this.cards = SLOTS.map((slot, i) => {
      const x = 560 + (i % 2) * 330;
      const y = 160 + Math.floor(i / 2) * 98;
      this.add.rectangle(x, y, 310, 82, PANEL).setOrigin(0);
      text(this, x + 20, y + 41, slot.shape, 36, slot.color).setOrigin(0, 0.5);
      return text(this, x + 76, y + 41, '', 28).setOrigin(0, 0.5);
    });
    text(this, 560, 568, `${GAMES.map((g) => g.name).join('  ·  ')}\nOr play them all in a tournament, with 3 or more players.`, 22, MUTED, false).setLineSpacing(8);

    listen({
      act: (_key, act) => {
        if (act.a !== 'game') return;
        const entry = [TOURNAMENT, ...GAMES].find((g) => g.id === act.id)!;
        if (this.here() < entry.needs) return;
        const tournament = entry.id === 'tournament' ? new Tournament() : null;
        this.scene.start(tournament?.next ?? entry.id, { tournament } satisfies Session);
      },
    });
  }

  update() {
    this.address.setText(room.url.replace(/^http:\/\/|\/$/g, ''));
    const here = this.here();
    this.hint.setText(
      room.replaced
        ? 'The game is open on another screen.'
        : !room.online
          ? 'Reconnecting to the server…'
          : here === 0
            ? 'Use the same Wi-Fi as the TV.'
            : 'Pick a game on any phone.',
    );
    const games = [TOURNAMENT, ...GAMES].map(({ id, name, about, needs }) => ({ id, name, about, needs }));
    for (const p of room.players) showOnPhone(p.key, { v: 'lobby', players: here, games });
    this.cards.forEach((card, slot) => {
      const p = room.players.find((x) => x.slot === slot);
      card.setText(p?.name ?? 'Open').setAlpha(p?.connected ? 1 : 0.4);
    });
  }

  private here(): number {
    return room.players.filter((p) => p.connected).length;
  }
}
