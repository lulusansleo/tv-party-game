/** A WebSocket that reconnects by itself, including when a phone wakes up. */
export function connect<In, Out>(onOpen: () => void, onMessage: (m: In) => void, onDown: () => void) {
  let ws: WebSocket | null = null;
  let retry: number | undefined;
  let stopped = false;

  const open = () => {
    clearTimeout(retry);
    if (stopped) return;
    const mine = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`);
    ws = mine;
    mine.onopen = onOpen;
    mine.onmessage = (e) => onMessage(JSON.parse(e.data));
    mine.onclose = () => {
      if (ws !== mine) return;
      ws = null;
      onDown();
      if (!stopped) retry = window.setTimeout(open, 700);
    };
  };

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && !ws) open();
  });
  open();

  return {
    send(m: Out) {
      if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
    },
    /** Stops reconnecting, for a page that another one has replaced. */
    stop() {
      stopped = true;
      ws?.close();
    },
  };
}
