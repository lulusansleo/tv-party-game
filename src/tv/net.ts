import { host } from '../net/host.ts';
import { makeRelay } from '../net/relay.ts';
import { Room } from '../net/room.ts';
import { cleanCode, CODE_LENGTH, newCode } from '../net/rooms.ts';

/** The same code every evening, so friends can keep the page open. */
const saved = cleanCode(localStorage.getItem('code') ?? '');
export const code = saved.length === CODE_LENGTH ? saved : newCode();
localStorage.setItem('code', code);

export const room = new Room();
export const status = host(makeRelay(), code, room);

/** Where phones go. The online build knows its address, and the home server tells it. */
const site: string = import.meta.env.VITE_PHONE_URL || (await (await fetch('/address')).text());
export const joinUrl = `${site.replace(/\/$/, '')}/?room=${code}`;
export const siteName = site.replace(/^https?:\/\/|\/$/g, '');
