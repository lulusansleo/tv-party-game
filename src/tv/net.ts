import { connect } from '../shared/connect.ts';
import type { PlayerInfo, Phase, ServerToTv, TvMessage } from '../shared/protocol.ts';

/** What the TV knows about the room. Scenes read it every frame. */
export const room = {
  players: [] as PlayerInfo[],
  phase: 'lobby' as Phase,
  url: '',
  online: false,
  replaced: false,
  /** Held buttons and round-trip delay for each slot. */
  buttons: new Map<number, number>(),
  delay: new Map<number, number>(),
};

type InputListener = (slot: number, buttons: number) => void;
let onInput: InputListener | null = null;

/** Button changes go straight to the running game, so quick taps between frames are not lost. */
export function listenForInput(listener: InputListener | null): void {
  onInput = listener;
}

export const link = connect<ServerToTv, TvMessage>(
  () => {
    room.online = true;
    link.send({ t: 'tv' });
  },
  (m) => {
    if (m.t === 'state') {
      room.players = m.players;
      room.phase = m.phase;
      room.url = m.url;
      for (let slot = 0; slot < 8; slot++) {
        if (!m.players.some((p) => p.slot === slot && p.connected)) {
          input(slot, 0);
          room.delay.delete(slot);
        }
      }
    } else if (m.t === 'input') {
      input(m.slot, m.buttons);
    } else if (m.t === 'ping') {
      link.send({ t: 'pong', slot: m.slot, at: m.at });
      if (m.delay !== null) room.delay.set(m.slot, m.delay);
    } else if (m.t === 'replaced') {
      room.replaced = true;
      link.stop();
    }
  },
  () => {
    room.online = false;
    for (const slot of room.buttons.keys()) input(slot, 0);
  },
);

function input(slot: number, buttons: number): void {
  room.buttons.set(slot, buttons);
  onInput?.(slot, buttons);
}
