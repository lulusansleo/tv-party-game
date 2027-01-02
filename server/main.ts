/** Runs the whole game at home, without the internet: serves the pages and relays their messages. */
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { lanAddress } from './address.ts';
import { Hub } from './hub.ts';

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

const http = createServer(async (req, res) => {
  const path = (req.url ?? '/').split('?')[0];
  if (path === '/favicon.ico') {
    res.writeHead(204).end();
    return;
  }
  // The TV page may be open as "localhost", which phones can't reach.
  if (path === '/address') {
    res.writeHead(200, { 'content-type': 'text/plain', 'cache-control': 'no-store' }).end(url);
    return;
  }
  const file = normalize(join(DIST, PAGES[path] ?? path));
  if (!file.startsWith(DIST)) {
    res.writeHead(404).end();
    return;
  }
  try {
    const body = await readFile(file);
    res.writeHead(200, {
      'content-type': TYPES[extname(file)] ?? 'application/octet-stream',
      'cache-control': extname(file) === '.html' ? 'no-store' : 'max-age=31536000, immutable',
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'content-type': 'text/plain' }).end('Not found');
  }
});

const hub = new Hub();
new WebSocketServer({ server: http, path: '/ws', maxPayload: 262_144 }).on('connection', (ws) => {
  ws.on('message', (data) => hub.receive(ws, data.toString()));
  ws.on('close', () => hub.leave(ws));
  ws.on('error', () => ws.terminate());
});

http.listen(PORT, () => {
  console.log(`Phones:  ${url}\nTV:      ${url}tv`);
  if (HOST === 'localhost') console.log("No home network address found. Set HOST_IP to this computer's address.");
});
