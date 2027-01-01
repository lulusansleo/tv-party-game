# TV party game

Minigames on an Android TV for 3 to 8 players. Phones are the controllers: scan the QR code and play in the browser.

## Games

- **Trap Run** (2 or more players): everyone adds one part to the course, then races to the flag. Finishing is worth 3 points, being first or alone 1 more, and each player your traps catch 1 more. If everyone finishes, or nobody does, no one scores. First to 12 points wins, or the leader after 8 rounds.
- **Bad Art** (3 or more players): everyone draws a strange title. For each drawing, the others invent fake titles, then vote for the real one. You get a point for finding it, for each player you fool, and for each player who understands your drawing.

Three quick games (2 or more players) give a point for every player you outlast:

- **Trails**: you always move and leave a line. Touch a line or the edge and you are out.
- **Sumo Balls**: drag and let go to launch your ball, and knock the others off a shrinking platform.
- **Color Panic**: a color is called, then every other panel drops. Each call gives less time.

**Tournament** (3 or more players) plays all five in a shorter form. Each game gives 5, 3, 2 and 1 points to the first four places.

## Run it

Needs Node 22.18 or newer.

```
npm install
npm start
```

The server prints two addresses. Open the TV one in any browser to try it, and the phone one on a phone on the same Wi-Fi. Arrow keys and space also work on the phone page.

If phones can't connect, open the port in Fedora's firewall until the next restart: `sudo firewall-cmd --add-port=3000/tcp`. If the address shown is wrong, start with `HOST_IP=192.168.x.x npm start`.

## Build the TV app

If you were given a ready-made `tv-app.apk`, put it in this folder and skip this. If you later switch to your own build, remove the old app from the TV first, because the two are signed differently.

Needs `adb`, a JDK (17 or newer) and the Android SDK (platform 36), with `ANDROID_HOME` set.

```
cd android && ./gradlew assembleDebug
```

## Put it on the TV

1. On the TV, open Settings, then About, and press Build number seven times.
2. In Developer options, turn on USB debugging (or Network debugging, if shown).
3. Find the TV's address in its network settings.
4. With the server running, run `npm run tv -- <TV address>` and accept the prompt on the TV.

The app remembers the server address and asks for it when it can't connect.

## How it fits together

- `src/games/` holds the rules of each game, with no drawing code. Bad Art's titles are in `prompts.ts`, so add your own there.
- `src/tv/` draws the games. The TV runs all game logic and decides what each phone shows.
- `src/phone/` is the controller page, with one screen for each kind of `View` in `src/shared/protocol.ts`.
- `src/shared/physics.ts` holds the platformer movement. Tune `FEEL` if the jump feels wrong.
- `server/` serves the pages and relays messages between the phones and the TV.
- `android/` is a full-screen web view that opens the game.

To add a game, write its rules in `src/games/`, draw them in a `GameScene` in `src/tv/`, then list it in `src/tv/menu.ts` and `src/tv/main.ts`, and add its id in `src/shared/protocol.ts`.

## Check changes

`npm run check` and `npm test`. To play alone, open the phone page in several tabs with a different number in each: `/?player=1`, `/?player=2` and so on.

With the server running, `node scripts/simulate.ts` plays Trap Run and Bad Art with simulated phones, and `node scripts/simulate-tournament.ts` plays a tournament with all five games. Both save screenshots in `dist/shots`. They need Google Chrome, or a Chromium path in `CHROME`.
