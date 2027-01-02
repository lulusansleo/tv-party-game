/**
 * Plays a whole tournament with simulated phones, cutting each game short, and saves screenshots.
 * Usage: npm start, then node scripts/simulate-tournament.ts [phones] [output folder]
 */
import { check, drag, finish, phones, rules, shot, snap, touch, tv, until } from './phones.ts';
import { t } from '../src/shared/lang.ts';

const scene = () => tv.evaluate(() => (window as any).game.scene.getScenes(true)[0].sys.settings.key as string);
const hold = (at: number) =>
  Promise.all(phones.map((p) => touch(p, 'touchStart', [[p.page.viewportSize()!.width * at, 250]])));
const release = () => Promise.all(phones.map((p) => touch(p, 'touchEnd', [])));

await phones[0].page.click(`text=${t('Tournament')}`);
await tv.waitForTimeout(300);
for (let n = 1; n <= 5; n++) {
  const id = await scene();
  console.log(`Game ${n}: ${id}`);
  if (id === 'trails' || id === 'sumo' || id === 'color-panic' || id === 'hot-bomb') {
    await tv.waitForTimeout(200);
    await shot(`${id}-ready`);
    await rules((r) => (r.timeLeft = 0.1));
    await until((r) => r.phase === 'play');
    const before = await rules((r) => JSON.stringify([...(r.heads ?? r.balls ?? r.jumpers).values()]));
    if (id === 'trails') {
      await hold(0.8);
      await tv.waitForTimeout(600);
      check(await rules((r) => [...r.heads.values()].every((h: any) => h.buttons === 2)), 'turning right did not reach Trails');
      await release();
      await tv.waitForTimeout(1200);
    } else if (id === 'sumo') {
      const p = phones[0].page.viewportSize()!;
      await touch(phones[0], 'touchStart', [[p.width / 2, 200]]);
      await touch(phones[0], 'touchMove', [[p.width / 2 + 100, 160]]);
      await tv.waitForTimeout(150);
      check(await rules((r) => [...r.balls.values()].some((b: any) => b.aimX > 0.5)), 'aiming did not reach Sumo Balls');
      await shot('sumo-aim');
      await snap('sumo');
      await touch(phones[0], 'touchEnd', []);
      await Promise.all(phones.slice(1).map((q) => drag(q, '.aim', [[0.5, 0.5], [0.4, 0.5], [0.3, 0.45]])));
      await tv.waitForTimeout(250);
    } else if (id === 'hot-bomb') {
      await hold(0.35);
      await tv.waitForTimeout(400);
      await release();
    } else {
      await until((r) => r.stage === 'call');
      await hold(0.35);
      await tv.waitForTimeout(400);
      await shot('color-panic-call');
      await release();
      await until((r) => r.stage === 'drop');
      await tv.waitForTimeout(250);
    }
    check(before !== (await rules((r) => JSON.stringify([...(r.heads ?? r.balls ?? r.jumpers).values()]))), `nobody moved in ${id}`);
    await shot(`${id}-play`);
    await snap(id);
    // The first player outlasts the others.
    await rules((r) => {
      r.round = r.rounds;
      [...r.outAt.keys()].slice(1).forEach((key, i) => r.outAt.set(key, i));
    });
    await until((r) => r.phase === 'score');
    await tv.waitForTimeout(200);
    await shot(`${id}-score`);
    await rules((r) => (r.timeLeft = 0.1));
  } else {
    await rules((r) => {
      [...r.scores.keys()].forEach((key, i) => r.scores.set(key, i));
      r.over = true;
    });
  }
  await Promise.all(phones.map((p) => p.page.waitForSelector(`text=${n < 5 ? t('Next game: {game}', { game: '' }) : t('New tournament')}`)));
  await tv.waitForTimeout(1000);
  if (n >= 4) {
    await shot(`results-${n}`);
    await snap(`results-${n}`);
  }
  if (n < 5) await phones[1].page.click(`text=${t('Next game: {game}', { game: '' })}`);
  await tv.waitForTimeout(300);
}
await phones[0].page.click(`text=${t('Pick another game')}`);
await phones[0].page.waitForSelector(`text=${t('Tournament')}`);
await finish();
