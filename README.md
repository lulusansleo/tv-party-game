# TV party game

Minigames on an Android TV for 3 to 8 players. Phones are the controllers: scan the QR code and play in the browser.

## Games

- **Trap Run** (2 or more players): everyone adds one part to the course, then races to the flag. Finishing is worth 3 points, being first or alone 1 more, and each player your traps catch 1 more. If everyone finishes, or nobody does, no one scores. First to 12 points wins, or the leader after 8 rounds.
- **Bad Art** (3 or more players): everyone draws a strange title. For each drawing, the others invent fake titles, then vote for the real one. You get a point for finding it, for each player you fool, and for each player who understands your drawing.

- **Fake Artist** (4 or more players): everyone adds two lines to one drawing of a secret word, but one player only knows its category. Then all vote for the faker. Finding the faker is worth 1 point, and if the group catches them, everyone else gets 1 more. The faker gets 3 points for not being caught, or for finding the word among six.
- **Greedy Vault** (3 or more players): everyone secretly picks a chest, and you only keep the gold if nobody else picked the same one. Talk and bluff as much as you like.

Four quick games give a point for every player you outlast:

- **Trails** (2 or more players): you always move and leave a line. Touch a line or the edge and you are out.
- **Sumo Balls** (2 or more players): drag and let go to launch your ball, and knock the others off a shrinking platform.
- **Color Panic** (2 or more players): a color is called, then every other panel drops. Each call gives less time.
- **Hot Bomb** (3 or more players): touch someone to pass them the bomb. Whoever holds it when it explodes is out, and a new bomb appears.

**Tournament** (3 or more players) plays five of the games, picked at random, in a shorter form. Each game gives 5, 3, 2 and 1 points to the first four places.

## Play

Open Party Game on the TV, and scan the QR code with each phone. The phones and the TV need the internet, but no computer has to be on. Keep the phones on the same Wi-Fi as the TV: presses then go straight to it, and the dot on the phone is green. Otherwise they go through Supabase, which is slower.

## Languages

The game speaks English and Japanese. Switch on any phone, above the list of games. It changes for everyone, because players read each other's titles and share secret words, and the TV remembers it.

All text is in `src/shared/lang.ts`, with the English text as the key. `npm run check` fails if new text has no translation. The drawing titles and secret words are separate lists for each language, in `src/games/prompts.ts` and `words.ts`.

## Put it online

The phone page is on Cloudflare, and Supabase Realtime introduces phones to the TV. Both are free for this use.

1. In [Supabase](https://supabase.com/dashboard), create a project. Its Realtime settings must allow public access to channels.
2. In [Cloudflare](https://dash.cloudflare.com), create a Worker from this repository, with the build command `npm run build` and the deploy command `npx wrangler deploy`. `wrangler.jsonc` tells it to serve `dist`.
3. Put the addresses in `.env.online` and push. These values end up in the public page, so never use Supabase's secret key here.

```
VITE_SUPABASE_URL=https://<project>.supabase.co
VITE_SUPABASE_KEY=<publishable key>
VITE_PHONE_URL=https://<project>.<account>.workers.dev
```

Each push to `main` updates the phone page. The TV has its own copy of the game, so build a new app too. If you change the messages between them, raise `PROTOCOL` in `src/net/rooms.ts`, and a page or app that is too old says so.

A free Supabase project pauses after about a week without use. If phones can't find the TV, open the project in Supabase and resume it.

## Build the TV app

Needs a JDK (17 or newer) and the Android SDK (platform 36), with `ANDROID_HOME` set. Put `signing.keystore` in `android/` first. Without it the app still builds, but the TV won't install it over the existing one.

```
npm install
npm run apk
```

If you were given a ready-made `tv-app.apk`, put it in this folder instead.

## Put it on the TV

1. On the TV, open Settings, then About, and press Build number seven times.
2. In Developer options, turn on USB debugging (or Network debugging, if shown).
3. Find the TV's address in its network settings.
4. Run `npm run tv -- <TV address>` (needs `adb`) and accept the prompt on the TV.

## Play from a computer

This needs no internet and is the quickest way to try changes. It needs Node 22.18 or newer.

```
npm install
npm start
```

The server prints two addresses. Open the TV one in any browser, or run `npm run tv -- <TV address> --local` to open it in the TV app. Arrow keys and space also work on the phone page.

If phones can't connect, open the port in Fedora's firewall until the next restart: `sudo firewall-cmd --add-port=3000/tcp`. If the address shown is wrong, start with `HOST_IP=192.168.x.x npm start`.

## How it fits together

- `src/games/` holds the rules of each game, with no drawing code. Bad Art's titles are in `prompts.ts` and Fake Artist's words in `words.ts`, so add your own there.
- `src/tv/` draws the games. The TV runs all game logic and decides what each phone shows.
- `src/phone/` is the controller page, with one screen for each kind of `View` in `src/shared/protocol.ts`.
- `src/shared/physics.ts` holds the platformer movement. Tune `FEEL` if the jump feels wrong.
- `src/net/` connects phones to the TV. They meet through a relay, then switch to a direct connection if they can.
- `server/` serves the pages and is the relay when you play from a computer. Online, Supabase is the relay.
- `android/` is the TV app, a full-screen web view with the game inside.

To add a game, write its rules in `src/games/`, draw them in a `GameScene` in `src/tv/`, then list it in `src/tv/menu.ts` and `src/tv/main.ts`, and add its id in `src/shared/protocol.ts`.

## Check changes

`npm run check` and `npm test`. To play alone, open the phone page in several tabs with a different number in each: `/?player=1`, `/?player=2` and so on.

With the server running, `node scripts/simulate.ts` plays Trap Run and Bad Art with simulated phones, and `node scripts/simulate-tournament.ts` plays a tournament, and `node scripts/simulate-talking.ts 4` plays Fake Artist, Greedy Vault and Hot Bomb. They save screenshots in `dist/shots`. Set `RELAY_ONLY=1` to play without direct connections. Set `GAME_LANG=ja` to play in Japanese and find text that was left in English. They need Google Chrome, or a Chromium path in `CHROME`.
