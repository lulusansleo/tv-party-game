/**
 * Plays both games with simulated phones and saves screenshots.
 * Usage: npm start, then node scripts/simulate.ts [phones] [output folder]
 */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import type { CDPSession, Page } from 'playwright-core';

const count = Number(process.argv[2] ?? 4);
const out = process.argv[3] ?? 'dist/shots';
const base = process.env.GAME_URL ?? 'http://localhost:3000';
mkdirSync(out, { recursive: true });

const browser = await chromium.launch({
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const problems: string[] = [];
const check = (ok: boolean, problem: string) => ok || problems.push(problem);
const watch = (page: Page, who: string) => {
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${who}: ${m.text()}`));
};

// Before the TV is open, a phone says what to do, and moves on by itself afterwards.
const early = await (await browser.newContext({ viewport: { width: 390, height: 664 } })).newPage();
watch(early, 'early phone');
await early.goto(base);
await early.click('text=Join >> nth=-1');
await early.waitForSelector('text=Now open the game on the TV');
await early.screenshot({ path: `${out}/0-no-tv.png` });

const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
watch(tv, 'tv');
await tv.goto(`${base}/tv?debug`);
await early.waitForSelector('text=Trap Run');
await early.close();
const shot = (name: string) => tv.screenshot({ path: `${out}/${name}.png` });
/** Reads the rules of the game being played. */
const rules = <T>(read: (r: any) => T): Promise<T> =>
  tv.evaluate(`(${read})((g => g.scene.getScenes(true)[0].rules)(window.game))`) as Promise<T>;
const until = (read: (r: any) => unknown) =>
  tv.waitForFunction(`(() => { const r = window.game.scene.getScenes(true)[0].rules; return r && (${read})(r); })()`);

interface Phone { page: Page; cdp: CDPSession; portrait: boolean }
const phones: Phone[] = [];
for (let i = 0; i < count; i++) {
  const portrait = i % 2 === 1;
  const viewport = portrait ? { width: 390, height: 664 } : { width: 750, height: 342 };
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  watch(page, `phone ${i + 1}`);
  await page.goto(base);
  await page.fill('input', ['Luan', 'Ana', 'Bo', 'Chloé', 'Dev', 'Emi', 'Farid', 'Maximilian12'][i]);
  await page.click('text=Join >> nth=-1');
  await page.waitForSelector('text=Trap Run');
  phones.push({ page, cdp: await context.newCDPSession(page), portrait });
}
await tv.waitForTimeout(300);
await shot('1-lobby');
const snap = (name: string) => Promise.all([0, 1].map((i) => phones[i].page.screenshot({ path: `${out}/${name}-phone${i}.png` })));
await snap('1-lobby');
const touch = (p: Phone, type: string, points: [number, number][]) =>
  p.cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
const drag = async (p: Phone, selector: string, path: [number, number][]) => {
  const b = (await p.page.locator(selector).boundingBox())!;
  const at = ([x, y]: [number, number]): [number, number] => [b.x + x * b.width, b.y + y * b.height];
  await touch(p, 'touchStart', [at(path[0])]);
  for (const point of path.slice(1)) await touch(p, 'touchMove', [at(point)]);
  await touch(p, 'touchEnd', []);
};

// Trap Run
await phones[0].page.click('text=Trap Run');
await Promise.all(phones.map((p) => p.page.waitForSelector('.track')));
await Promise.all(phones.map((p, i) => p.page.click(`.parts button >> nth=${i % 3}`)));
const before = await rules((r) => [...r.builders.values()].map((b: any) => b.x));
await Promise.all(phones.map((p, i) => drag(p, '.track', [[0.5, 0.5], [0.52, 0.5], [0.55 + i * 0.01, 0.55]])));
await tv.waitForTimeout(300);
const moved = await rules((r) => [...r.builders.values()].map((b: any) => b.x));
moved.forEach((x, i) => check(x > before[i] + 20, `phone ${i + 1} did not move its part`));
await shot('2-place');
await snap('2-place');
// Put one of each part on the course, to see them all.
await rules((r) => {
  const sizes: Record<string, number[]> = { plank: [120, 20], spring: [60, 20], block: [40, 80], spikes: [80, 20], saw: [60, 60], launcher: [40, 40] };
  let x = 260;
  for (const [kind, [w, h]] of Object.entries(sizes)) {
    r.parts.push({ kind, x, y: 200, w, h, owner: [...r.builders.keys()][0] });
    x += 150;
  }
  for (const b of r.builders.values()) b.placed = true;
});
await Promise.all(phones.map((p) => p.page.waitForSelector('.key')));
await Promise.all(phones.map((p) => touch(p, 'touchStart', [[p.page.viewportSize()!.width * 0.35, 250], [p.page.viewportSize()!.width * 0.8, 250]])));
await tv.waitForTimeout(200);
await shot('3-run');
await snap('3-run');
const jumped = await rules((r) => [...r.runners.values()].map((x: any) => x.body.y < r.level.start.y - 10 && x.body.x > 30));
jumped.forEach((ok, i) => check(ok, `player ${i + 1} did not run and jump`));
await Promise.all(phones.map((p) => touch(p, 'touchEnd', [])));
// The first player wins, the last falls.
await rules((r) => {
  const list = [...r.runners.values()];
  for (const x of list) Object.assign(x.body, { x: 500, y: 2000 });
  Object.assign(list[0].body, { x: r.level.flag.x - 20, y: r.level.flag.y + 20, vy: 0 });
  r.round = 8;
});
await until((r) => r.phase === 'score');
await tv.waitForTimeout(200);
await shot('4-score');
await rules((r) => (r.timeLeft = 0.1));
await phones[0].page.waitForSelector('text=You won!');
await tv.waitForTimeout(1000);
await shot('5-results');
await snap('5-results');

// Bad Art
await phones[1].page.click('text=Pick another game');
await phones[1].page.click('text=Bad Art');
await Promise.all(phones.map((p) => p.page.waitForSelector('canvas')));
const face: [number, number][][] = [
  Array.from({ length: 25 }, (_, i) => [0.5 + 0.35 * Math.cos(i / 3.8), 0.5 + 0.35 * Math.sin(i / 3.8)]),
  [[0.35, 0.4], [0.36, 0.42]],
  [[0.6, 0.4], [0.61, 0.42]],
  [[0.3, 0.6], [0.5, 0.72], [0.7, 0.6]],
];
await Promise.all(
  phones.map(async (p) => {
    for (const [i, line] of face.entries()) {
      if (i === 3) await p.page.click('.ink >> nth=1');
      await drag(p, 'canvas', line);
    }
  }),
);
await snap('6-draw');
await shot('6-draw');
await Promise.all(phones.map((p) => p.page.click('text=Done')));
await until((r) => r.phase === 'write');
check((await rules((r) => r.drawings.map((d: any) => d.strokes.length))).every((n: number) => n === 4), 'strokes were lost');
await tv.waitForTimeout(300);
await shot('7-write');
const artist = (await rules((r) => r.players.filter((p: any) => p.connected).findIndex((p: any) => p.key === r.current.artist))) as number;
const guessers = phones.filter((_, i) => i !== artist);
await guessers[0].page.screenshot({ path: `${out}/7-write-phone.png` });
await Promise.all(
  guessers.map(async (p, i) => {
    await p.page.fill('input', ['a very sad pancake', 'my uncle on holiday', 'the moon, but angry', 'nobody knows', 'help', 'a sock', 'forty wide characters go in this title!!'][i]);
    await p.page.click('#screen >> text=Send');
  }),
);
await until((r) => r.phase === 'vote');
await tv.waitForTimeout(300);
await shot('8-vote');
await guessers[0].page.screenshot({ path: `${out}/8-vote-phone.png` });
await Promise.all(guessers.map((p, i) => p.page.click(`.choices button >> nth=${i % 3}`)));
await until((r) => r.phase === 'reveal');
await tv.waitForTimeout(300);
await shot('9-reveal');

// A phone that reloads gets its screen back, and "End game" takes two taps.
await phones[0].page.reload();
await phones[0].page.click('text=Join >> nth=-1');
await phones[0].page.waitForSelector('text=Look at the TV');
await phones[0].page.click('#quit');
await phones[0].page.click('#quit');
await Promise.all(phones.map((p) => p.page.waitForSelector('text=Trap Run')));

await browser.close();
console.log(problems.length ? problems.join('\n') : 'No problems found');
process.exit(problems.length ? 1 : 0);
