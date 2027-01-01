import { RealtimeClient } from '@supabase/realtime-js';
import type { RealtimeChannel } from '@supabase/realtime-js';

/** Passes messages between pages that are subscribed to the same topic. Nobody gets their own messages back. */
export interface Relay {
  /** onState says when the topic starts or stops working. It reconnects by itself. */
  subscribe(topic: string, onMessage: (data: unknown) => void, onState?: (ready: boolean) => void): Topic;
}
export interface Topic {
  send(data: unknown): void;
  close(): void;
}

/** Online, through Supabase Realtime. */
export function supabaseRelay(url: string, key: string): Relay {
  const client = new RealtimeClient(`${url.replace(/^http/, 'ws')}/realtime/v1`, { params: { apikey: key } });
  /** The library hands back the old channel for a topic that is still closing, so wait for that first. */
  const closing = new Map<string, Promise<unknown>>();
  return {
    subscribe(topic, onMessage, onState) {
      let channel: RealtimeChannel | null = null;
      let open = false;
      let closed = false;
      const start = () => {
        if (closed) return;
        channel = client.channel(topic, { config: { broadcast: { self: false, ack: false } } });
        channel.on('broadcast', { event: 'm' }, ({ payload }) => closed || onMessage(payload.data));
        channel.subscribe((status) => {
          if (closed) return;
          open = status === 'SUBSCRIBED';
          onState?.(open);
        });
      };
      const before = closing.get(topic);
      if (before) void before.then(start);
      else start();
      return {
        // Before the channel is open, the library would send each message as a separate web request.
        send: (data) => void (open && channel!.send({ type: 'broadcast', event: 'm', payload: { data } })),
        close() {
          if (closed) return;
          closed = true;
          open = false;
          if (!channel) return;
          const done = client.removeChannel(channel).finally(() => closing.get(topic) === done && closing.delete(topic));
          closing.set(topic, done);
        },
      };
    },
  };
}

/** At home and in tests, through `npm start`. */
export function localRelay(url: string): Relay {
  const topics = new Map<string, { onMessage: (data: unknown) => void; onState?: (ready: boolean) => void }>();
  let ws: WebSocket;
  const say = (m: object) => void (ws.readyState === WebSocket.OPEN && ws.send(JSON.stringify(m)));
  const open = () => {
    ws = new WebSocket(url);
    ws.onopen = () => topics.forEach((_, topic) => say({ op: 'subscribe', topic }));
    ws.onmessage = (e) => {
      const m = JSON.parse(e.data);
      const t = topics.get(m.topic);
      if (m.op === 'ready') t?.onState?.(true);
      else t?.onMessage(m.data);
    };
    ws.onclose = () => {
      topics.forEach((t) => t.onState?.(false));
      setTimeout(open, 700);
    };
  };
  open();
  return {
    subscribe(topic, onMessage, onState) {
      topics.set(topic, { onMessage, onState });
      say({ op: 'subscribe', topic });
      return {
        send: (data) => say({ op: 'send', topic, data }),
        close() {
          topics.delete(topic);
          say({ op: 'unsubscribe', topic });
        },
      };
    },
  };
}

/** Supabase when the build has its settings, otherwise the server this page came from. */
export function makeRelay(): Relay {
  const { VITE_SUPABASE_URL: url, VITE_SUPABASE_KEY: key } = import.meta.env;
  if (url && key) return supabaseRelay(url, key);
  return localRelay(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
}
