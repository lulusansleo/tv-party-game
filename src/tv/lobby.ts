import { Scene } from 'phaser';
import type { GameObjects } from 'phaser';
import { SLOTS } from '../shared/protocol.ts';
import { room } from './net.ts';

const FONT = { fontFamily: 'system-ui, sans-serif', color: '#ffffff' };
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
    this.add.text(80, 64, 'Scan to join', { ...FONT, fontSize: '56px', fontStyle: 'bold' });
    this.add.image(80, 160, 'qr').setOrigin(0);
    this.address = this.add.text(80, 560, '', { ...FONT, fontSize: '30px' });
    this.hint = this.add.text(80, 616, '', { ...FONT, fontSize: '24px', color: '#c3bfd8' });

    this.cards = SLOTS.map((slot, i) => {
      const x = 560 + (i % 2) * 330;
      const y = 160 + Math.floor(i / 2) * 98;
      this.add.rectangle(x, y, 310, 82, 0x211e33).setOrigin(0);
      this.add.text(x + 20, y + 41, slot.shape, { ...FONT, fontSize: '36px', color: slot.color }).setOrigin(0, 0.5);
      return this.add.text(x + 76, y + 41, '', { ...FONT, fontSize: '28px' }).setOrigin(0, 0.5);
    });
  }

  update() {
    if (room.phase === 'play' && !room.replaced) {
      this.scene.start('test-room');
      return;
    }
    this.address.setText(room.url.replace(/^http:\/\/|\/$/g, ''));
    const joined = room.players.filter((p) => p.connected).length;
    this.hint.setText(
      room.replaced
        ? 'The game is open on another screen.'
        : !room.online
          ? 'Reconnecting to the server…'
          : joined === 0
            ? 'Use the same Wi-Fi as the TV.'
            : 'Press Start on any phone.',
    );
    this.cards.forEach((card, slot) => {
      const p = room.players.find((x) => x.slot === slot);
      card.setText(p?.name ?? 'Open').setAlpha(p?.connected ? 1 : 0.4);
    });
  }
}

