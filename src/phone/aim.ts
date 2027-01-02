import type { Act } from '../shared/protocol.ts';
import { el } from './dom.ts';
import { t } from '../shared/lang.ts';

/** A drag this long, in screen pixels, is full power. */
const FULL_POWER = 130;
const TOO_SMALL = 0.12;

/** Drag toward where you want to go and let go to launch. */
export function makeAim(color: string, send: (act: Act) => void) {
  const canvas = el('canvas');
  const node = el('div', { class: 'fill aim' }, el('div', { class: 'track', text: t('Drag the way you want to go, then let go') }), canvas);
  let from: { x: number; y: number } | null = null;
  let aim = { x: 0, y: 0 };
  let frame = 0;

  const draw = () => {
    canvas.width = canvas.clientWidth;
    canvas.height = canvas.clientHeight;
    if (!from) return;
    const ctx = canvas.getContext('2d')!;
    const box = canvas.getBoundingClientRect();
    const x = from.x - box.left;
    const y = from.y - box.top;
    ctx.strokeStyle = ctx.fillStyle = color;
    ctx.lineWidth = 12;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + aim.x * FULL_POWER, y + aim.y * FULL_POWER);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(x + aim.x * FULL_POWER, y + aim.y * FULL_POWER, 22, 0, Math.PI * 2);
    ctx.fill();
  };

  node.onpointerdown = (e) => {
    if (from) return;
    node.setPointerCapture(e.pointerId);
    from = { x: e.clientX, y: e.clientY };
    aim = { x: 0, y: 0 };
    draw();
  };
  node.onpointermove = (e) => {
    if (!from || !node.hasPointerCapture(e.pointerId)) return;
    const x = (e.clientX - from.x) / FULL_POWER;
    const y = (e.clientY - from.y) / FULL_POWER;
    const length = Math.max(1, Math.hypot(x, y));
    aim = { x: x / length, y: y / length };
    frame ||= requestAnimationFrame(() => {
      frame = 0;
      draw();
      if (from) send({ a: 'aim', ...aim, go: false });
    });
  };
  const end = (launch: boolean) => (e: PointerEvent) => {
    if (!from || !node.hasPointerCapture(e.pointerId)) return;
    from = null;
    draw();
    // A tiny drag is a slip, not a launch.
    if (launch && Math.hypot(aim.x, aim.y) > TOO_SMALL) send({ a: 'aim', ...aim, go: true });
    else send({ a: 'aim', x: 0, y: 0, go: false });
  };
  node.onpointerup = end(true);
  node.onpointercancel = end(false);
  return { node };
}
