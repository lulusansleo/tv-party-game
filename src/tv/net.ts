import { host } from '../net/host.ts';
import { makeRelay } from '../net/relay.ts';
import { Room } from '../net/room.ts';
import { firstLang, setLang } from '../shared/lang.ts';
import type { Lang } from '../shared/lang.ts';
import { cleanCode, CODE_LENGTH, newCode } from '../net/rooms.ts';

/** The same code every evening, so friends can keep the page open. */
const saved = cleanCode(localStorage.getItem('code') ?? '');
export const code = saved.length === CODE_LENGTH ? saved : newCode();
localStorage.setItem('code', code);

export const room = new Room();

/** One language for everyone, because players read each other's titles and the same secret word. */
export function changeLang(lang: Lang): void {
  localStorage.setItem('lang', lang);
  setLang(lang);
  room.speak(lang);
}
changeLang(firstLang(localStorage.getItem('lang')));

export const status = host(makeRelay(), code, room);

/** Where phones go. The online build knows its address, and the home server tells it. */
const site: string = import.meta.env.VITE_PHONE_URL || (await (await fetch('/address')).text());
export const joinUrl = `${site.replace(/\/$/, '')}/?room=${code}`;
export const siteName = site.replace(/^https?:\/\/|\/$/g, '');
