# TV party game

Minigames on an Android TV for 3 to 8 players. Phones are the controllers: scan the QR code and play in the browser.

This is step 1, a lobby and a test room that answer one question: do left, right and jump feel right on the real TV?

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

- `server/` serves the pages and relays messages between the phones and the TV.
- `src/tv/` is the game. The TV runs all game logic.
- `src/phone/` is the controller page.
- `src/shared/physics.ts` holds the movement. Tune `FEEL` if the jump feels wrong.
- `android/` is a full-screen web view that opens the game.

## Check changes

`npm run check` and `npm test`. With the server running, `node scripts/simulate.ts` plays with 8 simulated phones and saves screenshots in `dist/shots`. It needs Google Chrome or a Chromium path in `CHROME`.
