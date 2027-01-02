/**
 * Plays Trap Run and Bad Art with simulated phones and saves screenshots.
 * Usage: npm start, then node scripts/simulate.ts [phones] [output folder]
 */
import { browser, check, drag, finish, japanese, out, phones, rules, shot, snap, touch, tv, until } from './phones.ts';
import { t } from '../src/shared/lang.ts';

await shot('1-lobby');
await snap('1-lobby');

// Trap Run
await phones[0].page.click(`text=${t('Trap Run')}`);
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
await phones[0].page.waitForSelector(`text=${t('You won!')}`);
await tv.waitForTimeout(1000);
await shot('5-results');
await snap('5-results');

// Bad Art
await phones[1].page.click(`text=${t('Pick another game')}`);
await phones[1].page.click(`text=${t('Bad Art')}`);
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
await Promise.all(phones.map((p) => p.page.click(`text=${t('Done')}`)));
await until((r) => r.phase === 'write');
check((await rules((r) => r.drawings.map((d: any) => d.strokes.length))).every((n: number) => n === 4), 'strokes were lost');
await tv.waitForTimeout(300);
await shot('7-write');
const artist = (await rules((r) => r.players.filter((p: any) => p.connected).findIndex((p: any) => p.key === r.current.artist))) as number;
const guessers = phones.filter((_, i) => i !== artist);
await guessers[0].page.screenshot({ path: `${out}/7-write-phone.png` });
await Promise.all(
  guessers.map(async (p, i) => {
    await p.page.fill('input', (japanese
        ? ['とても悲しいホットケーキ', '休暇中のおじさん', '怒っている月', '誰も知らない', '助けて', '靴下', '四十文字までの長い題名もここに入るかどうか確かめるための題名なのでとても長いのです'.slice(0, 40)]
        : ['a very sad pancake', 'my uncle on holiday', 'the moon, but angry', 'nobody knows', 'help', 'a sock', 'forty wide characters go in this title!!'])[i]);
    await p.page.click(`#screen >> text=${t('Send')}`);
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
await phones[0].page.click(`text=${t('Join')} >> nth=-1`);
await phones[0].page.waitForSelector(`text=${t('Look at the TV')}`);
await phones[0].page.click('#quit');
await phones[0].page.click('#quit');
await Promise.all(phones.map((p) => p.page.waitForSelector(`text=${t('Trap Run')}`)));

await finish();
