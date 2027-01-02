/**
 * Plays Fake Artist, Greedy Vault and Hot Bomb with simulated phones and saves screenshots.
 * Usage: npm start, then node scripts/simulate-talking.ts [phones, at least 4] [output folder]
 */
import { check, drag, finish, out, phones, rules, shot, snap, touch, tv, until } from './phones.ts';
import { t } from '../src/shared/lang.ts';
import type { Text } from '../src/shared/lang.ts';

const players = () => rules((r) => r.players.filter((p: any) => p.connected).map((p: any) => p.key as string));
const again = async (name: Text) => {
  await phones[0].page.click(`text=${t('Pick another game')}`);
  await phones[0].page.click(`text=${t(name)}`);
};
/** Shortens the wait, without touching the rules. */
const hurry = () => rules((r) => (r.timeLeft = 0.05));

// Fake Artist
await phones[0].page.click(`text=${t('Fake Artist')}`);
await until((r) => r.phase === 'secret');
await tv.waitForTimeout(400);
await shot('fake-1-secret');
await snap('fake-1-secret');
const keys = await players();
await rules((r) => (r.round = r.rounds));
await hurry();
await until((r) => r.phase === 'draw');
const turns = await rules((r) => r.turns.length as number);
for (let n = 0; n < turns; n++) {
  const artist = phones[keys.indexOf(await rules((r) => r.artist as string))];
  await artist.page.waitForSelector('canvas');
  const a = n * 0.8;
  await drag(artist, 'canvas', Array.from({ length: 9 }, (_, i) => [0.5 + (0.1 + n * 0.02) * Math.cos(a + i / 3), 0.5 + (0.1 + n * 0.02) * Math.sin(a + i / 3)]));
  if (n === turns - 2) {
    await tv.waitForTimeout(200);
    await shot('fake-2-draw');
    await artist.page.screenshot({ path: `${out}/fake-2-draw-phone.png` });
  }
  await artist.page.click(`text=${t('Done')}`);
  await tv.waitForFunction(`(() => { const r = window.game.scene.getScenes(true)[0].rules; return r.turn > ${n} || r.phase === 'vote'; })()`);
}
check((await rules((r) => r.lines.length)) === turns, 'lines were lost');
await tv.waitForTimeout(200);
await shot('fake-3-vote');
const faker = keys.indexOf(await rules((r) => r.faker as string));
// Everyone votes for the faker. The faker votes for the first other player.
const shapes = await rules((r) => r.cast.map((k: string) => r.label(k)) as string[]);
await Promise.all(phones.map((p, i) => p.page.click(`.choices button:has-text("${shapes[i === faker ? (faker ? 0 : 1) : faker]}")`)));
await until((r) => r.phase === 'guess');
await tv.waitForTimeout(200);
await phones[faker].page.screenshot({ path: `${out}/fake-4-guess-phone.png` });
await phones[faker].page.click(`.choices button:text-is("${await rules((r) => r.word as string)}")`);
await until((r) => r.phase === 'reveal');
await tv.waitForTimeout(200);
await shot('fake-5-reveal');
await hurry();
await phones[0].page.waitForSelector(`text=${t('Pick another game')}`);

// Greedy Vault
await again('Greedy Vault');
await until((r) => r.phase === 'pick');
// Over the relay, phones show the last screen a little longer.
await Promise.all(phones.map((p) => p.page.waitForSelector(`text=${t('Pick a chest. Share it and you get nothing.')}`)));
await Promise.all(phones.map((p, i) => p.page.click(`.choices button >> nth=${i < 2 ? i : 2}`)));
await phones[0].page.waitForSelector('[aria-pressed=true]');
await shot('vault-1-pick');
await snap('vault-1-pick');
await hurry();
await until((r) => r.phase === 'open');
await tv.waitForTimeout(200);
check((await rules((r) => r.gains.size)) === 2, 'two players should have had a chest to themselves');
await shot('vault-2-open');
await rules((r) => (r.round = r.rounds));
await hurry();
await phones[0].page.waitForSelector(`text=${t('Pick another game')}`);

// Hot Bomb
await again('Hot Bomb');
await until((r) => r.round === 1);
await hurry();
await until((r) => r.phase === 'play');
const first = await rules((r) => ((r.fuse = 6), r.holder as string));
// Everyone runs to the right edge, so the bomb must change hands.
await Promise.all(phones.map((p) => touch(p, 'touchStart', [[p.page.viewportSize()!.width * 0.35, 250]])));
await tv.waitForFunction(`window.game.scene.getScenes(true)[0].rules.holder !== '${first}'`);
await shot('bomb-1-play');
await snap('bomb-1-play');
await until((r) => r.blast);
await tv.waitForTimeout(120);
await shot('bomb-2-blast');
await Promise.all(phones.map((p) => touch(p, 'touchEnd', [])));
await until((r) => r.holder !== null);
await phones[0].page.click('#quit');
await phones[0].page.click('#quit');
await phones[0].page.waitForSelector(`text=${t('Tournament')}`);
await shot('lobby');

await finish();
