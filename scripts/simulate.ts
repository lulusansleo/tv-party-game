/**
 * Plays the running game with simulated iPhone-sized phones and saves screenshots.
 * Usage: npm start, then node scripts/simulate.ts [phones] [output folder]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import type { CDPSession, Page } from 'playwright-core';

const count = Number(process.argv[2] ?? 8);
const out = process.argv[3] ?? 'dist/shots';
const base = process.env.GAME_URL ?? 'http://localhost:3000';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const problems: string[] = [];
const watch = (page: Page, who: string) => {
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${who}: ${m.text()}`));
};

const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
watch(tv, 'tv');
await tv.goto(`${base}/tv?debug`);

const phones: { page: Page; cdp: CDPSession }[] = [];
for (let i = 0; i < count; i++) {
  const context = await browser.newContext({ viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  watch(page, `phone ${i + 1}`);
  await page.goto(base);
  await page.fill('#name', ['Luan', 'Ana', 'Bo', 'Chloé', 'Dev', 'Emi', 'Farid', 'Gus'][i] ?? `P${i}`);
  await page.click('#join button');
  await page.waitForSelector('#lobby', { state: 'visible' });
  phones.push({ page, cdp: await context.newCDPSession(page) });
}
await tv.waitForTimeout(500);
await tv.screenshot({ path: `${out}/lobby.png` });
await phones[0].page.click('#start');
await Promise.all(phones.map((p) => p.page.waitForSelector('#pad', { state: 'visible' })));

const positions = () =>
  tv.evaluate(() => {
    const scene = (window as any).game.scene.getScene('test-room');
    return [...scene.runners.values()].map((r: any) => ({ x: r.body.x, y: r.body.y }));
  });
await tv.waitForTimeout(700);
const before = await positions();

const touch = (p: (typeof phones)[number], type: string, xs: number[]) =>
  p.cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: xs.map((x, id) => ({ x, y: 250, id })) });
await Promise.all(phones.map((p) => touch(p, 'touchStart', [330])));
await tv.waitForTimeout(150);
await Promise.all(phones.map((p) => touch(p, 'touchStart', [330, 650])));
await tv.waitForTimeout(250);
const during = await positions();
await tv.screenshot({ path: `${out}/room.png` });
await phones[0].page.screenshot({ path: `${out}/phone.png` });
await Promise.all(phones.map((p) => touch(p, 'touchEnd', [])));
await tv.waitForTimeout(2500);
await tv.screenshot({ path: `${out}/after.png` });

before.forEach((b, i) => {
  if (during[i].x <= b.x + 20) problems.push(`player ${i + 1} did not move right`);
  if (during[i].y >= b.y - 20) problems.push(`player ${i + 1} did not jump`);
});
if (before.length !== count) problems.push(`expected ${count} players on the TV, got ${before.length}`);

// A phone that reloads gets its player back.
await phones[1].page.reload();
await phones[1].page.click('#join button');
await phones[1].page.waitForSelector('#pad', { state: 'visible' });
if ((await positions()).length !== count) problems.push('reloading a phone changed the number of players');
await phones[0].page.click('#leave');
await phones[0].page.waitForSelector('#lobby', { state: 'visible' });

console.log('delays:', await Promise.all(phones.map((p) => p.page.textContent('#delay'))));
await browser.close();
console.log(problems.length ? problems.join('\n') : 'No problems found');
process.exit(problems.length ? 1 : 0);
