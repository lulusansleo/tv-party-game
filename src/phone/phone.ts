import { connect } from '../shared/connect.ts';
import { JUMP, LEFT, RIGHT, SLOTS } from '../shared/protocol.ts';
import type { Phase, PhoneMessage, ServerToPhone } from '../shared/protocol.ts';
import { buttonsAt } from './touch.ts';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const nameInput = $<HTMLInputElement>('name');
const pad = $('buttons');
const keys = [...pad.querySelectorAll<HTMLElement>('.key')];
const KEY_BITS: Record<string, number> = { left: LEFT, right: RIGHT, jump: JUMP };

// crypto.randomUUID only exists on secure pages, and this page is plain http.
const id =
  localStorage.getItem('id') ??
  [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
localStorage.setItem('id', id);
nameInput.value = localStorage.getItem('name') ?? '';

let wantsIn = false;
let buttons = 0;
let delay: number | null = null;

const link = connect<ServerToPhone, PhoneMessage>(
  () => {
    document.body.classList.remove('offline');
    if (wantsIn) join();
  },
  (m) => {
    if (m.t === 'joined') {
      const slot = SLOTS[m.slot];
      document.documentElement.style.setProperty('--me', slot.color);
      $('badge').textContent = slot.shape;
      $('who').textContent = m.name;
      $('tag').textContent = `${slot.shape} ${m.name}`;
      show(m.phase);
      link.send({ t: 'input', buttons });
    } else if (m.t === 'phase') {
      show(m.phase);
    } else if (m.t === 'pong') {
      delay = Math.round(performance.now() - m.at);
      $('delay').textContent = `${delay} ms`;
    } else if (m.t === 'full') {
      notice('The game is full. It takes 8 players.');
    } else if (m.t === 'replaced') {
      link.stop();
      notice('You opened the controller in another tab.');
    }
  },
  () => {
    if (document.body.dataset.view !== 'notice') document.body.classList.add('offline');
  },
);

function join() {
  link.send({ t: 'join', id, name: nameInput.value });
}

function show(phase: Phase) {
  document.body.dataset.view = phase === 'play' ? 'pad' : 'lobby';
  press(0);
}

function notice(text: string) {
  wantsIn = false;
  $('notice-text').textContent = text;
  document.body.dataset.view = 'notice';
}

function press(next: number) {
  if (next === buttons) return;
  buttons = next;
  link.send({ t: 'input', buttons });
  for (const key of keys) key.classList.toggle('down', (buttons & KEY_BITS[key.dataset.key!]) !== 0);
}

$('join').addEventListener('submit', (e) => {
  e.preventDefault();
  nameInput.blur();
  localStorage.setItem('name', nameInput.value);
  wantsIn = true;
  join();
});
$('start').addEventListener('click', () => link.send({ t: 'phase', phase: 'play' }));
$('leave').addEventListener('click', () => link.send({ t: 'phase', phase: 'lobby' }));
$('retry').addEventListener('click', () => location.reload());

// Every touch event lists all fingers, so a missed "finger up" can't leave a button stuck.
const onTouch = (e: TouchEvent) => {
  e.preventDefault();
  press(buttonsAt([...e.targetTouches], pad.getBoundingClientRect()));
};
for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
  pad.addEventListener(type, onTouch, { passive: false });
}
addEventListener('blur', () => press(0));
document.addEventListener('visibilitychange', () => press(0));
for (const type of ['contextmenu', 'gesturestart']) document.addEventListener(type, (e) => e.preventDefault());

// Arrow keys and space, for trying the game from a laptop.
const KEYBOARD: Record<string, number> = { ArrowLeft: LEFT, ArrowRight: RIGHT, ArrowUp: JUMP, Space: JUMP };
for (const type of ['keydown', 'keyup'] as const) {
  addEventListener(type, (e) => {
    const bit = KEYBOARD[e.code];
    if (!bit || document.body.dataset.view !== 'pad') return;
    e.preventDefault();
    press(type === 'keydown' ? buttons | bit : buttons & ~bit);
  });
}

setInterval(() => link.send({ t: 'ping', at: performance.now(), delay }), 1000);
