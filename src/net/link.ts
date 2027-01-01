import type { Topic } from './relay.ts';

/** Helps two devices find a direct path. Only used to connect, never to carry the game. */
const ICE: RTCConfiguration = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
/** Over the relay, messages are grouped to stay well under its limit of messages per second. */
const GROUP_MS = 100;
const GATHER_MS = 1500;

/** How long to wait for a missing message before going on without it. */
const GAP_MS = 600;

type Numbered = [n: number, message: unknown];
type Signal = { offer: string } | { answer: string } | { group: Numbered[] };

/**
 * One phone and the TV. Messages start on the relay and move to a direct connection as soon as there is one.
 * If a direct connection isn't possible, the relay keeps carrying them.
 * Messages are numbered, because the first direct ones can overtake the last ones on the relay.
 */
export class Link {
  /** True once messages go straight from device to device. */
  direct = false;
  onMessage: (m: unknown) => void = () => {};
  /** The direct connection was there and is now gone. */
  onLost: () => void = () => {};

  private topic: Topic;
  private peer: RTCPeerConnection | null = null;
  private channel: RTCDataChannel | null = null;
  private waiting: Numbered[] = [];
  private sent = 0;
  private inbox: Inbox;
  private timer: ReturnType<typeof setTimeout> | undefined;
  private sentAt = 0;
  private closed = false;

  constructor(topic: Topic) {
    this.topic = topic;
    this.inbox = new Inbox((m) => this.closed || this.onMessage(m));
  }

  send(m: unknown): void {
    if (this.closed) return;
    const numbered: Numbered = [this.sent++, m];
    if (this.direct && this.channel!.readyState === 'open') {
      this.channel!.send(JSON.stringify(numbered));
      return;
    }
    this.waiting.push(numbered);
    this.timer ??= setTimeout(() => this.flush(), Math.max(0, this.sentAt + GROUP_MS - Date.now()));
  }

  /** Handles what arrives on the relay. */
  async receive(data: unknown): Promise<void> {
    const s = data as Partial<Record<'offer' | 'answer', string>> & { group?: Numbered[] };
    if (this.closed || typeof s !== 'object' || s === null) return;
    try {
      if (Array.isArray(s.group)) for (const [n, m] of s.group) this.inbox.add(n, m);
      else if (s.offer) await this.accept(s.offer);
      else if (s.answer && this.peer?.signalingState === 'have-local-offer') {
        await this.peer.setRemoteDescription({ type: 'answer', sdp: s.answer });
      }
    } catch (e) {
      // The relay still works, so a failed direct connection is not an error for the player.
      console.warn('No direct connection', e);
    }
  }

  /** The TV calls this to invite the phone to connect directly. */
  async offer(): Promise<void> {
    try {
      const peer = this.newPeer();
      this.use(peer.createDataChannel('game'));
      await peer.setLocalDescription(await peer.createOffer());
      await gathered(peer);
      this.signal({ offer: peer.localDescription!.sdp });
    } catch (e) {
      console.warn('No direct connection', e);
    }
  }

  close(): void {
    if (this.closed) return;
    if (!this.direct) this.flush();
    this.closed = true;
    this.direct = false;
    clearTimeout(this.timer);
    // Leaves time for a last message, such as "the game is full", to get out.
    setTimeout(() => {
      this.peer?.close();
      this.topic.close();
    }, 300);
  }

  private async accept(offer: string): Promise<void> {
    const peer = this.newPeer();
    peer.ondatachannel = (e) => this.use(e.channel);
    await peer.setRemoteDescription({ type: 'offer', sdp: offer });
    await peer.setLocalDescription(await peer.createAnswer());
    await gathered(peer);
    this.signal({ answer: peer.localDescription!.sdp });
  }

  private newPeer(): RTCPeerConnection {
    this.peer?.close();
    this.peer = new RTCPeerConnection(ICE);
    return this.peer;
  }

  private use(channel: RTCDataChannel): void {
    this.channel = channel;
    channel.onopen = () => {
      if (this.closed) return;
      this.flush();
      this.direct = true;
    };
    channel.onmessage = (e) => this.inbox.add(...(JSON.parse(e.data) as Numbered));
    channel.onclose = () => {
      if (!this.direct || this.closed) return;
      this.direct = false;
      this.onLost();
    };
  }

  private flush(): void {
    clearTimeout(this.timer);
    this.timer = undefined;
    if (!this.waiting.length) return;
    this.sentAt = Date.now();
    this.signal({ group: this.waiting });
    this.waiting = [];
  }

  private signal(s: Signal): void {
    this.topic.send(s);
  }
}

/** Puts numbered messages back in order. */
export class Inbox {
  private next = 0;
  private early = new Map<number, unknown>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private deliver: (m: unknown) => void;

  constructor(deliver: (m: unknown) => void) {
    this.deliver = deliver;
  }

  add(n: number, m: unknown): void {
    if (!Number.isInteger(n) || n < this.next) return;
    this.early.set(n, m);
    this.empty();
  }

  private empty(): void {
    while (this.early.has(this.next)) {
      const m = this.early.get(this.next);
      this.early.delete(this.next++);
      this.deliver(m);
    }
    clearTimeout(this.timer);
    if (!this.early.size) return;
    this.timer = setTimeout(() => {
      this.next = Math.min(...this.early.keys());
      this.empty();
    }, GAP_MS);
  }
}

/** Waits until the device has listed the ways it can be reached, or long enough to have the useful ones. */
function gathered(peer: RTCPeerConnection): Promise<void> {
  if (peer.iceGatheringState === 'complete') return Promise.resolve();
  return new Promise((resolve) => {
    setTimeout(resolve, GATHER_MS);
    peer.onicegatheringstatechange = () => peer.iceGatheringState === 'complete' && resolve();
  });
}
