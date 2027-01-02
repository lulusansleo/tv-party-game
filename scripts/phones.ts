/** Opens the TV page and some simulated phones, for the scripts that play the games. */
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright-core';
import type { CDPSession, Page } from 'playwright-core';
import { LANG_NAMES, setLang, t } from '../src/shared/lang.ts';

export const count = Number(process.argv[2] ?? 4);
export const out = process.argv[3] ?? 'dist/shots';
const base = process.env.GAME_URL ?? 'http://localhost:3000';
mkdirSync(out, { recursive: true });

export const browser = await chromium.launch({
  proxy: process.env.HTTPS_PROXY ? { server: process.env.HTTPS_PROXY, bypass: 'localhost' } : undefined,
  executablePath: process.env.CHROME ?? '/usr/bin/google-chrome',
  args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const problems: string[] = [];
export const check = (ok: boolean, problem: string) => ok || problems.push(problem);
/** GAME_LANG=ja plays in Japanese and reports text that was left in English. */
export const japanese = process.env.GAME_LANG === 'ja';
const NAMES = ['Luan', 'Ana', 'Bo', 'Chloé', 'Dev', 'Emi', 'Farid', 'Maximilian12'];
const findEnglish = (texts: string[], where: string) => {
  if (!japanese) return;
  for (const text of texts) {
    const rest = [...NAMES, 'English', 'Wi-Fi', code].reduce((s, word) => s.replaceAll(word, ''), text).replace(/\S*(:\d+|\.dev)|\d+ ms/g, '');
    if (/[A-Za-z]{2,}/.test(rest)) problems.push(`${where}: left in English: ${rest}`);
  }
};
/** Tests the slower route, for networks where phones can't reach the TV directly. */
const relayOnly = !!process.env.RELAY_ONLY;
const watch = async (page: Page, who: string) => {
  if (relayOnly) await page.addInitScript('delete window.RTCPeerConnection');
  page.setDefaultTimeout(8000);
  page.on('pageerror', (e) => problems.push(`${who}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && problems.push(`${who}: ${m.text()}`));
};

export const tv = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await watch(tv, 'tv');
await tv.goto(`${base}/tv?debug`);
export const code = (await tv.evaluate(() => localStorage.getItem('code')))!;
export const shot = async (name: string) => {
  const texts = () => {
    const read = (o: any): string[] => (!o.visible ? [] : o.list ? o.list.flatMap(read) : typeof o.text === 'string' ? [o.text] : []);
    return (window as any).game.scene.getScenes(true)[0].children.list.flatMap(read) as string[];
  };
  findEnglish(await tv.evaluate(texts), `tv, ${name}`);
  await tv.screenshot({ path: `${out}/${name}.png` });
};
/** Reads the rules of the game being played. */
export const rules = <T>(read: (r: any) => T): Promise<T> =>
  tv.evaluate(`(${read})((g => g.scene.getScenes(true)[0].rules)(window.game))`) as Promise<T>;
export const until = (read: (r: any) => unknown) =>
  tv.waitForFunction(`(() => { const r = window.game.scene.getScenes(true)[0].rules; return r && (${read})(r); })()`);

export interface Phone { page: Page; cdp: CDPSession; portrait: boolean }
export const phones: Phone[] = [];
for (let i = 0; i < count; i++) {
  const portrait = i % 2 === 1;
  const viewport = portrait ? { width: 390, height: 664 } : { width: 750, height: 342 };
  const context = await browser.newContext({ viewport, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await watch(page, `phone ${i + 1}`);
  await page.goto(`${base}/?room=${code}`);
  await page.fill('#name', NAMES[i]);
  await page.click(`text=${t('Join')} >> nth=-1`);
  await page.waitForSelector(`text=${t('Trap Run')}`);
  phones.push({ page, cdp: await context.newCDPSession(page), portrait });
}
await tv.waitForTimeout(4000);
for (const [i, { page }] of phones.entries()) {
  const direct = await page.locator('#delay.direct').count();
  check(!!direct !== relayOnly, `phone ${i + 1} is ${direct ? '' : 'not '}directly connected`);
}
export const snap = (name: string) =>
  Promise.all(
    [0, 1].map(async (i) => {
      findEnglish([await phones[i].page.innerText('body')], `phone, ${name}`);
      await phones[i].page.screenshot({ path: `${out}/${name}-phone${i}.png` });
    }),
  );

if (japanese) {
  await phones[0].page.click(`text=${LANG_NAMES.ja}`);
  setLang('ja');
  await Promise.all(phones.map((p) => p.page.waitForSelector(`text=${t('Trap Run')}`)));
}
export const touch = (p: Phone, type: string, points: [number, number][]) =>
  p.cdp.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
export const drag = async (p: Phone, selector: string, path: [number, number][]) => {
  const b = (await p.page.locator(selector).boundingBox())!;
  const at = ([x, y]: [number, number]): [number, number] => [b.x + x * b.width, b.y + y * b.height];
  await touch(p, 'touchStart', [at(path[0])]);
  for (const point of path.slice(1)) await touch(p, 'touchMove', [at(point)]);
  await touch(p, 'touchEnd', []);
};


export async function finish(): Promise<never> {
  await browser.close();
  console.log(problems.length ? problems.join('\n') : 'No problems found');
  process.exit(problems.length ? 1 : 0);
}
