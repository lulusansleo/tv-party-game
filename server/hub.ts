interface Client {
  send(data: string): void;
}

/** Passes messages between pages on the same topic, as Supabase Realtime does online. */
export class Hub {
  private topics = new Map<string, Set<Client>>();

  receive(from: Client, raw: string): void {
    let m: { op?: string; topic?: unknown; data?: unknown };
    try {
      m = JSON.parse(raw) ?? {};
    } catch {
      return;
    }
    const { op, topic, data } = m;
    if (typeof topic !== 'string') return;
    if (op === 'subscribe') {
      this.topics.set(topic, (this.topics.get(topic) ?? new Set()).add(from));
      from.send(JSON.stringify({ op: 'ready', topic }));
    }
    if (op === 'unsubscribe') this.remove(from, topic);
    if (op === 'send' && this.topics.get(topic)?.has(from)) {
      for (const c of this.topics.get(topic)!) if (c !== from) c.send(JSON.stringify({ op: 'message', topic, data }));
    }
  }

  leave(client: Client): void {
    for (const topic of this.topics.keys()) this.remove(client, topic);
  }

  private remove(client: Client, topic: string): void {
    const clients = this.topics.get(topic);
    clients?.delete(client);
    if (clients?.size === 0) this.topics.delete(topic);
  }
}
