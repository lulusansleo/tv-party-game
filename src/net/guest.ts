import type { PhoneMessage, TvToPhone } from '../shared/protocol.ts';
import { Link } from './link.ts';
import type { Relay, Topic } from './relay.ts';
import { PROTOCOL, phoneTopic, randomId, tvTopic } from './rooms.ts';
import type { Knock } from './rooms.ts';

const KNOCK_MS = 2500;
/** Direct messages are free, so check often. On the relay, every message counts. */
const PING_MS = { direct: 1000, relay: 3000 };
const SILENT_MS = 8000;

interface Events {
  /** A TV answered. Sends the join message. */
  onOpen: () => void;
  onMessage: (m: TvToPhone) => void;
  /** Looking for the TV, again or for the first time. */
  onDown: () => void;
}

/** The phone's side: finds the TV with this code and stays connected to it. */
export function guest(relay: Relay, code: string, { onOpen, onMessage, onDown }: Events) {
  let link: Link | null = null;
  let door: Topic | null = null;
  let knocking: ReturnType<typeof setInterval> | undefined;
  let heardAt = 0;
  let pingedAt = 0;
  let stopped = false;

  const start = () => {
    stop();
    stopped = false;
    const id = randomId();
    const topic = relay.subscribe(
      phoneTopic(code, id),
      (data) => void mine.receive(data),
      (ready) => {
        // Only knock once this phone can hear the answer.
        if (!ready || door || link !== mine) return;
        const knock = () => door?.send({ k: 'phone', link: id, protocol: PROTOCOL } satisfies Knock);
        door = relay.subscribe(tvTopic(code), () => {}, (open) => open && knock());
        knocking = setInterval(knock, KNOCK_MS);
      },
    );
    const mine = new Link(topic);
    link = mine;
    mine.onLost = () => link === mine && restart();
    mine.onMessage = (raw) => {
      const m = raw as TvToPhone;
      if (link !== mine) return;
      if (m.t === 'welcome' && heardAt) return;
      heardAt = Date.now();
      clearInterval(knocking);
      door?.close();
      if (m.t === 'welcome') onOpen();
      else onMessage(m);
    };
  };
  const stop = () => {
    stopped = true;
    clearInterval(knocking);
    if (!heardAt) door?.close();
    door = null;
    link?.close();
    link = null;
    heardAt = pingedAt = 0;
  };
  const restart = () => {
    start();
    onDown();
  };

  setInterval(() => {
    if (stopped || !link || !heardAt) return;
    const now = Date.now();
    if (now - heardAt > SILENT_MS) restart();
    else if (now - pingedAt >= (link.direct ? PING_MS.direct : PING_MS.relay)) {
      pingedAt = now;
      link.send({ t: 'ping', at: performance.now() } satisfies PhoneMessage);
    }
  }, 250);
  // After unlocking, don't wait to find out that the connection is dead.
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !stopped && heardAt && Date.now() - heardAt > 3000) restart();
  });
  start();
  return {
    send: (m: PhoneMessage) => link?.send(m),
    stop,
    get direct() {
      return link?.direct ?? false;
    },
  };
}
