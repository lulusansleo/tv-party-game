import { connect } from '../shared/connect.ts';
import { MAX_NAME_LENGTH, MAX_TITLE_LENGTH, SLOTS, WORLD_PER_SWIPE } from '../shared/protocol.ts';
import type { Act, PhoneMessage, ServerToPhone, View } from '../shared/protocol.ts';
import { makeAim } from './aim.ts';
import { el } from './dom.ts';
import { makeDrawing } from './draw.ts';
import { makePad } from './pad.ts';

const $ = (id: string) => document.getElementById(id)!;

// "?player=2" gives a second player in the same browser, for testing alone.
const suffix = new URLSearchParams(location.search).get('player') ?? '';
const store = {
  get: (k: string) => localStorage.getItem(k + suffix),
  set: (k: string, v: string) => localStorage.setItem(k + suffix, v),
};

// crypto.randomUUID only exists on secure pages, and this page is plain http.
const id =
  store.get('id') ??
  [...crypto.getRandomValues(new Uint8Array(12))].map((b) => b.toString(16).padStart(2, '0')).join('');
store.set('id', id);

/** A screen being shown. `stop` cleans up, `resend` repeats what the TV may have missed while offline. */
interface Screen {
  node: HTMLElement;
  stop?: () => void;
  resend?: () => void;
}

let joined = false;
let wantsIn = false;
let slot: number | null = null;
let name = store.get('name') ?? '';
let shown = '';
/** True while the phone shows its own message, before any screen from the TV. */
let waitingForTv = false;
let tvOn = false;
let screen: Screen | null = null;

const link = connect<ServerToPhone, PhoneMessage>(
  () => {
    $('offline').hidden = true;
    if (wantsIn) join();
  },
  (m) => {
    if (m.t === 'joined') {
      joined = true;
      slot = m.slot;
      name = m.name;
      document.documentElement.style.setProperty('--me', SLOTS[slot].color);
      $('tag').textContent = `${SLOTS[slot].shape} ${name}`;
      if (shown) screen?.resend?.();
    } else if (m.t === 'tv') {
      tvOn = m.on;
      const started = shown !== '' && !waitingForTv;
      $('no-tv').hidden = m.on || !started;
      if (!started && !m.on) {
        show({ v: 'wait', title: 'Now open the game on the TV', text: `Open Party Game on the TV, or ${location.host}/tv in a browser` });
        waitingForTv = true;
      }
    } else if (m.t === 'view') {
      waitingForTv = false;
      show(m.view);
    } else if (m.t === 'pong') {
      $('delay').textContent = `${Math.round(performance.now() - m.at)} ms`;
    } else if (m.t === 'full') {
      notice('The game is full. It takes 8 players.');
    } else if (m.t === 'replaced') {
      link.stop();
      notice('You opened the controller in another tab.');
    }
  },
  () => {
    if (wantsIn || !joined) $('offline').hidden = false;
  },
);
const act = (a: Act) => link.send({ t: 'act', act: a });

function join() {
  link.send({ t: 'join', id, name, slot });
}

function show(view: View) {
  const { hurry, ...rest } = view;
  $('hurry').hidden = !hurry;
  const next = JSON.stringify(rest);
  // The same screen again, such as after reconnecting, must not wipe a half-finished drawing.
  if (next === shown) return;
  shown = next;
  $('bar').hidden = false;
  $('quit').hidden = view.v === 'lobby' || view.v === 'results' || !tvOn;
  resetQuit();
  render(makeScreen(view));
}

function render(next: Screen) {
  screen?.stop?.();
  screen = next;
  $('screen').replaceChildren(next.node);
}

function makeScreen(view: View): Screen {
  switch (view.v) {
    case 'lobby':
      return page(
        badge(),
        el('p', { text: view.players === 1 ? 'Waiting for more players' : 'Pick a game' }),
        el(
          'div',
          { class: 'choices' },
          ...view.games.map((g) => {
            const missing = g.needs - view.players;
            const about = missing > 0 ? `Needs ${missing} more player${missing > 1 ? 's' : ''}` : g.about;
            return el(
              'button',
              { disabled: missing > 0, onclick: () => act({ a: 'game', id: g.id }) },
              el('span', { text: g.name }),
              el('small', { text: about }),
            );
          }),
        ),
      );
    case 'pad':
      return makePad(view.keys === 'turn', (buttons) => link.send({ t: 'input', buttons }));
    case 'aim':
      return makeAim(SLOTS[slot!].color, act);
    case 'place':
      return placeScreen(view);
    case 'draw':
      return makeDrawing(view.prompt, SLOTS[slot!].color, act);
    case 'write':
      return writeScreen(view);
    case 'vote':
      return page(
        el('h1', { text: view.question }),
        el(
          'div',
          { class: 'choices' },
          ...view.options.map((o) => el('button', { text: o.text, onclick: () => act({ a: 'vote', id: o.id }) })),
        ),
      );
    case 'results':
      return page(
        badge(),
        el('h1', { text: view.title }),
        el('p', { text: view.text }),
        el('button', { text: view.again, onclick: () => act({ a: 'again' }) }),
        el('button', { class: 'quiet', text: view.quit, onclick: () => act({ a: 'quit' }) }),
      );
    case 'wait':
      return page(badge(), el('h1', { text: view.title }), el('p', { text: view.text ?? '' }));
  }
}

function page(...children: Node[]): Screen {
  return { node: el('div', { class: 'page' }, ...children) };
}

function badge(): HTMLElement {
  return el('div', { class: 'badge', text: SLOTS[slot!].shape });
}

function placeScreen(view: Extract<View, { v: 'place' }>): Screen {
  const parts = view.parts.map((p, i) =>
    el(
      'button',
      { pressed: i === view.picked, onclick: () => act({ a: 'pick', i }) },
      document.createTextNode(p.name),
      el('small', { text: p.about }),
    ),
  );
  const track = el('div', { class: 'track', text: 'Drag here to move it on the TV' });
  let last: { x: number; y: number } | null = null;
  let waiting = { dx: 0, dy: 0 };
  let frame = 0;
  track.onpointerdown = (e) => {
    track.setPointerCapture(e.pointerId);
    last = { x: e.clientX, y: e.clientY };
  };
  track.onpointermove = (e) => {
    if (!last || !track.hasPointerCapture(e.pointerId)) return;
    const scale = WORLD_PER_SWIPE / track.clientWidth;
    waiting.dx += (e.clientX - last.x) * scale;
    waiting.dy += (e.clientY - last.y) * scale;
    last = { x: e.clientX, y: e.clientY };
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      act({ a: 'move', ...waiting });
      waiting = { dx: 0, dy: 0 };
    });
  };
  track.onpointerup = track.onpointercancel = () => (last = null);
  const place = el('button', { text: 'Put it here', onclick: () => act({ a: 'place' }) });
  return { node: el('div', { class: 'fill place' }, el('div', { class: 'parts' }, ...parts), track, place) };
}

function writeScreen(view: Extract<View, { v: 'write' }>): Screen {
  const input = textInput(MAX_TITLE_LENGTH);
  const send = (done: boolean) => act({ a: 'text', text: input.value, done });
  // Drafts are sent too, so an unfinished title still counts when time runs out.
  input.oninput = () => send(false);
  const form = el('form', { class: 'page top' }, el('h1', { text: view.question }), el('p', { text: view.note ?? '' }), input);
  const submit = el('button', { text: 'Send' });
  submit.type = 'submit';
  form.append(submit);
  form.onsubmit = (e) => {
    e.preventDefault();
    if (input.value.trim()) send(true);
  };
  return { node: form, resend: () => send(false) };
}

function textInput(max: number, value = ''): HTMLInputElement {
  const input = el('input');
  Object.assign(input, { maxLength: max, value, autocomplete: 'off', spellcheck: false, enterKeyHint: 'go' });
  return input;
}

function notice(text: string) {
  wantsIn = false;
  $('offline').hidden = $('no-tv').hidden = $('bar').hidden = true;
  render({
    node: el('div', { class: 'page' }, el('h1', { text }), el('button', { text: 'Try again', onclick: () => location.reload() })),
  });
}

function joinScreen() {
  const input = textInput(MAX_NAME_LENGTH, name);
  input.setAttribute('aria-label', 'Your name');
  input.placeholder = 'Your name';
  const submit = el('button', { text: 'Join' });
  submit.type = 'submit';
  const form = el('form', { class: 'page top' }, el('h1', { text: 'Join the game' }), input, submit);
  form.onsubmit = (e) => {
    e.preventDefault();
    input.blur();
    name = input.value;
    store.set('name', name);
    wantsIn = true;
    join();
  };
  render({ node: form });
}

// Ending the game affects everyone, so it takes two taps.
let quitTimer: number | undefined;
function resetQuit() {
  clearTimeout(quitTimer);
  quitTimer = undefined;
  $('quit').textContent = 'End game';
}
$('quit').onclick = () => {
  if (quitTimer !== undefined) {
    act({ a: 'quit' });
    resetQuit();
    return;
  }
  $('quit').textContent = 'End for everyone?';
  quitTimer = window.setTimeout(resetQuit, 2500);
};

for (const type of ['contextmenu', 'gesturestart']) document.addEventListener(type, (e) => e.preventDefault());
setInterval(() => link.send({ t: 'ping', at: performance.now() }), 1000);
joinScreen();
