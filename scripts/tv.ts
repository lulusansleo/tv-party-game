/** Installs the TV app over Wi-Fi and opens it on this computer's server. Usage: npm run tv -- <TV address> */
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { lanAddress } from '../server/address.ts';

const tv = process.argv[2];
const apk = ['../tv-app.apk', '../android/app/build/outputs/apk/debug/app-debug.apk']
  .map((path) => fileURLToPath(new URL(path, import.meta.url)))
  .find(existsSync);
const host = process.env.HOST_IP ?? lanAddress(networkInterfaces());

if (!tv) fail('Usage: npm run tv -- <TV address>, for example npm run tv -- 192.168.1.50');
if (!host) fail("No home network address found. Set HOST_IP to this computer's address.");
if (!apk) fail('No TV app found. See "Build the TV app" in README.md.');

const device = tv.includes(':') ? tv : `${tv}:5555`;
const adb = (...args: string[]) => execFileSync('adb', args, { stdio: 'inherit' });
adb('connect', device);
adb('-s', device, 'install', '-r', apk);
adb('-s', device, 'shell', 'am', 'start', '-n', 'party.tv/.MainActivity', '--es', 'server', `${host}:${process.env.PORT ?? 3000}`);

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}
