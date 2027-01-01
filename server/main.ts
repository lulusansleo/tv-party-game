import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import QRCode from 'qrcode';
import { WebSocketServer } from 'ws';
import type { WebSocket } from 'ws';
import { lanAddress } from './address.ts';
import { Room } from './room.ts';

const PORT = Number(process.env.PORT ?? 3000);
const HOST = process.env.HOST_IP ?? lanAddress(networkInterfaces()) ?? 'localhost';
const DIST = fileURLToPath(new URL('../dist/', import.meta.url));
const url = `http://${HOST}:${PORT}/`;

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.svg': 'image/svg+xml',
};
const PAGES: Record<string, string> = { '/': 'index.html', '/tv': 'tv.html' };

// Changes with every build, because the pages name their scripts by content.
const version = createHash('sha256')
  .update(await readFile(join(DIST, 'index.html')))
  .update(await readFile(join(DIST, 'tv.html')))
  .digest('hex')
  .slice(0, 12);

const http = createServer(async (req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/qr.svg') {
    res.writeHead(200, { 'content-type': TYPES['.svg'], 'cache-control': 'no-store' });
    res.end(await QRCode.toString(url, { type: 'svg', margin: 2 }));
    return;
  }
  if (path === '/favicon.ico') {
    res.writeHead(204).end();
    return;
  }
  const file = normalize(join(DIST, PAGES[path] ?? path));
  if (!file.startsWith(DIST)) {
    res.writeHead(404).end();
    return;
  }
  try {
    let body: Buffer | string = await readFile(file);
    if (extname(file) === '.html') body = body.toString().replace('<head>', `<head><meta name="version" content="${version}" />`);
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': extname(file) === '.html' ? 'no-store' : 'max-age=31536000, immutable',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
});

const room = new Room(url);
const sockets = new WebSocketServer({ server: http, path: '/ws', maxPayload: 32_768 });
const alive = new WeakSet<WebSocket>();

sockets.on('connection', (ws, req) => {
  // A page left open during an update would speak an old language, so it loads itself again.
  if (new URL(req.url ?? '/', url).searchParams.get('v') !== version) {
    ws.send('{"t":"reload"}');
    ws.close();
    return;
  }
  alive.add(ws);
  ws.on('message', (data) => room.receive(ws, data.toString()));
  ws.on('pong', () => alive.add(ws));
  ws.on('close', () => room.disconnect(ws));
  ws.on('error', () => ws.terminate());
});

// A phone that locks its screen often vanishes without closing its socket.
setInterval(() => {
  for (const ws of sockets.clients) {
    if (!alive.has(ws)) {
      ws.terminate();
      continue;
    }
    alive.delete(ws);
    ws.ping();
  }
  room.expire();
}, 3000);

http.listen(PORT, () => {
  console.log(`Phones:  ${url}\nTV:      ${url}tv`);
  if (HOST === 'localhost') console.log('No home network address found. Set HOST_IP to this computer\'s address.');
});
