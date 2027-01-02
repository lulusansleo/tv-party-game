import { Scene } from 'phaser';
import QRCode from 'qrcode';
import type { GameObjects } from 'phaser';
import { Tournament } from '../games/tournament.ts';
import { SLOTS } from '../shared/protocol.ts';
import { MUTED, PANEL, text } from './look.ts';
import { GAMES, TOURNAMENT } from './menu.ts';
import type { Session } from './menu.ts';
import { changeLang, code, joinUrl, room, siteName, status } from './net.ts';
import { LANG_NAMES, lang, LANGS, t } from '../shared/lang.ts';

const QR_SIZE = 380;

export class LobbyScene extends Scene {
  private cards: GameObjects.Text[] = [];
  private hint!: GameObjects.Text;

  constructor() {
    super('lobby');
  }

  create() {
    text(this, 80, 64, t('Scan to join'), 56);
    this.drawQr(80, 160);
    const names = LANGS.map((l) => LANG_NAMES[l]).join(' / ');
    text(this, 1200, 84, `${names}\n${t('Language: change it on any phone')}`, 20, MUTED, false).setOrigin(1, 0).setAlign('right').setLineSpacing(4);
    const address = text(this, 80, 556, t('Or go to {site}', { site: siteName }), 24, MUTED, false);
    if (address.width > 440) address.setScale(440 / address.width);
    text(this, 80, 588, t('Code {code}', { code }), 40);
    this.hint = text(this, 80, 644, '', 24, MUTED, false);

    this.cards = SLOTS.map((slot, i) => {
      const x = 560 + (i % 2) * 330;
      const y = 160 + Math.floor(i / 2) * 98;
      this.add.rectangle(x, y, 310, 82, PANEL).setOrigin(0);
      text(this, x + 20, y + 41, slot.shape, 36, slot.color).setOrigin(0, 0.5);
      return text(this, x + 76, y + 41, '', 28).setOrigin(0, 0.5);
    });
    text(this, 560, 568, this.games(), 22, MUTED, false).setLineSpacing(8);

    room.listen({
      act: (_key, act) => {
        if (act.a === 'lang' && act.lang !== lang()) {
          changeLang(act.lang);
          this.scene.restart();
        }
        if (act.a !== 'game') return;
        const entry = [TOURNAMENT, ...GAMES].find((g) => g.id === act.id)!;
        if (this.here() < entry.needs) return;
        const tournament = entry.id === 'tournament' ? new Tournament(this.here()) : null;
        this.scene.start(tournament?.next ?? entry.id, { tournament } satisfies Session);
      },
    });
  }

  update() {
    const here = this.here();
    this.hint.setText(
      status.replaced
        ? t('The game is open on another screen.')
        : !status.online
          ? t('Connecting…')
          : here === 0
            ? t('Use the same Wi-Fi as the TV for the best controls.')
            : t('Pick a game on any phone.'),
    );
    const games = [TOURNAMENT, ...GAMES].map(({ id, name, about, needs }) => ({ id, name: t(name), about: t(about), needs }));
    for (const p of room.players) room.show(p.key, { v: 'lobby', players: here, games, lang: lang() });
    this.cards.forEach((card, slot) => {
      const p = room.players.find((x) => x.slot === slot);
      card.setText(p?.name ?? t('Open')).setAlpha(p?.connected ? 1 : 0.4);
    });
  }

  private drawQr(x: number, y: number) {
    const { modules } = QRCode.create(joinUrl);
    const cell = Math.floor(QR_SIZE / (modules.size + 4));
    const size = cell * (modules.size + 4);
    const g = this.add.graphics({ x, y }).fillStyle(0xffffff).fillRect(0, 0, size, size).fillStyle(0x000000);
    modules.data.forEach((dark, i) => {
      if (dark) g.fillRect(((i % modules.size) + 2) * cell, (Math.floor(i / modules.size) + 2) * cell, cell, cell);
    });
  }

  /** The names in lines of four, because Japanese has no spaces to break lines at. */
  private games(): string {
    const names = GAMES.map((g) => t(g.name));
    return [names.slice(0, 4), names.slice(4)].map((line) => line.join('  ·  ')).join('\n') + `\n${t('Or play a tournament of five games, with 3 or more players.')}`;
  }

  private here(): number {
    return room.players.filter((p) => p.connected).length;
  }
}
