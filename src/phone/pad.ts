import { JUMP, LEFT, RIGHT } from '../shared/protocol.ts';
import { el } from './dom.ts';
import { buttonsAt } from './touch.ts';
import { t } from '../shared/lang.ts';

// Arrow keys and space, for trying the game from a laptop.
const KEYBOARD: Record<string, number> = { ArrowLeft: LEFT, ArrowRight: RIGHT, ArrowUp: JUMP, Space: JUMP };

/** The left and right buttons, with or without jump. Returns the element and a function that stops listening. */
export function makePad(turnOnly: boolean, onChange: (buttons: number) => void): { node: HTMLElement; stop: () => void } {
  const keys = [
    { bit: LEFT, node: key('◀', t('Left')) },
    { bit: RIGHT, node: key('▶', t('Right')) },
    ...(turnOnly ? [] : [{ bit: JUMP, node: key('▲', t('Jump'), ' wide') }]),
  ];
  const node = el('div', { class: 'fill' }, ...keys.map((k) => k.node));
  let buttons = 0;
  const press = (next: number) => {
    if (next === buttons) return;
    buttons = next;
    onChange(buttons);
    for (const k of keys) k.node.classList.toggle('down', (buttons & k.bit) !== 0);
  };

  // Every touch event lists all fingers, so a missed "finger up" can't leave a button stuck.
  const onTouch = (e: TouchEvent) => {
    e.preventDefault();
    press(buttonsAt([...e.targetTouches], node.getBoundingClientRect(), turnOnly));
  };
  for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
    node.addEventListener(type, onTouch, { passive: false });
  }
  const listening = new AbortController();
  const release = () => press(0);
  addEventListener('blur', release, listening);
  document.addEventListener('visibilitychange', release, listening);
  for (const type of ['keydown', 'keyup'] as const) {
    const onKey = (e: KeyboardEvent) => {
      const bit = KEYBOARD[e.code];
      if (!bit) return;
      e.preventDefault();
      press(type === 'keydown' ? buttons | bit : buttons & ~bit);
    };
    addEventListener(type, onKey, listening);
  }
  return {
    node,
    stop() {
      release();
      listening.abort();
    },
  };
}

function key(symbol: string, label: string, extra = ''): HTMLElement {
  return el('div', { class: `key${extra}` }, el('span', { text: symbol }), el('div', { text: label }));
}
