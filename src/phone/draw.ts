import { MAX_LINE_NUMBERS, MAX_STROKE_NUMBERS, MAX_STROKES, PAPER, SLOTS } from '../shared/protocol.ts';
import type { Act, Stroke } from '../shared/protocol.ts';
import { el } from './dom.ts';
import { t } from '../shared/lang.ts';

const INK = '#1b1926';
/** Points closer than this are skipped, in paper units. */
const MIN_STEP = 6;
const SEND_EVERY_MS = 250;

type Line = { slot: number; points: number[] };

/**
 * The drawing pad. Strokes go to the TV while drawing, so nothing is lost when time runs out.
 * With `under`, it shows what others drew and takes a single line.
 */
export function makeDrawing(prompt: string, color: string, send: (act: Act) => void, under?: Line[]) {
  const inks = under ? [color] : [INK, color];
  const maxStrokes = under ? 1 : MAX_STROKES;
  const maxNumbers = under ? MAX_LINE_NUMBERS : MAX_STROKE_NUMBERS;
  const strokes: Stroke[] = [];
  let ink = 0;
  let active: Stroke | null = null;
  let sentAt = 0;

  const canvas = el('canvas', { class: 'paper' });
  canvas.width = canvas.height = 800;
  const ctx = canvas.getContext('2d')!;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.scale(canvas.width / PAPER, canvas.width / PAPER);

  const redraw = () => {
    ctx.clearRect(0, 0, PAPER, PAPER);
    ctx.lineWidth = 14;
    const line = (color: string, points: number[]) => {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.moveTo(points[0], points[1]);
      for (let i = 0; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
      ctx.stroke();
    };
    for (const l of under ?? []) line(SLOTS[l.slot].color, l.points);
    for (const s of strokes) line(inks[s.ink], s.points);
    done.disabled = undo.disabled = clear.disabled = strokes.length === 0;
  };
  const sendStroke = (i: number) => send({ a: 'stroke', i, ...strokes[i] });
  const pointAt = (e: PointerEvent) => {
    const r = canvas.getBoundingClientRect();
    const unit = (n: number) => Math.round(Math.max(0, Math.min(1, n)) * PAPER);
    return [unit((e.clientX - r.left) / r.width), unit((e.clientY - r.top) / r.height)];
  };

  canvas.onpointerdown = (e) => {
    if (active || strokes.length >= maxStrokes) return;
    e.preventDefault();
    canvas.setPointerCapture(e.pointerId);
    const [x, y] = pointAt(e);
    active = { ink, points: [x, y, x, y] };
    strokes.push(active);
    redraw();
  };
  canvas.onpointermove = (e) => {
    if (!active || !canvas.hasPointerCapture(e.pointerId)) return;
    const [x, y] = pointAt(e);
    const p = active.points;
    if (Math.hypot(x - p[p.length - 2], y - p[p.length - 1]) < MIN_STEP) return;
    p.push(x, y);
    redraw();
    if (p.length >= maxNumbers) finish();
    else if (e.timeStamp - sentAt > SEND_EVERY_MS) {
      sentAt = e.timeStamp;
      sendStroke(strokes.length - 1);
    }
  };
  const finish = () => {
    if (!active) return;
    active = null;
    sendStroke(strokes.length - 1);
  };
  canvas.onpointerup = canvas.onpointercancel = finish;

  const keep = (n: number) => {
    active = null;
    strokes.length = n;
    send({ a: 'strokes', n });
    redraw();
  };
  const undo = el('button', { class: 'quiet', text: t('Undo'), onclick: () => keep(strokes.length - 1) });
  const clear = el('button', { class: 'quiet', text: t('Clear'), onclick: () => keep(0) });
  const done = el('button', { text: t('Done'), onclick: () => send({ a: 'drawn' }) });
  const pens = inks.map((color, i) => {
    const pen = el('button', {
      class: 'ink',
      pressed: i === 0,
      onclick: () => {
        ink = i;
        pens.forEach((p, j) => p.setAttribute('aria-pressed', String(j === i)));
      },
    });
    pen.style.background = color;
    pen.setAttribute('aria-label', i === 0 ? t('Black pen') : t('Color pen'));
    return pen;
  });
  const tools = el('div', { class: 'tools' }, el('h1', { text: under ? t('One line: {word}', { word: prompt }) : t('Draw: {title}', { title: prompt }) }), ...(under ? [undo] : [...pens, undo, clear]), done);
  const node = el('div', { class: 'fill draw' }, canvas, tools);

  // The largest square that leaves room for the tools, in either orientation.
  const fit = new ResizeObserver(() => {
    const portrait = innerHeight > innerWidth;
    const size = portrait
      ? Math.min(node.clientWidth - 28, node.clientHeight - tools.offsetHeight - 28)
      : Math.min(node.clientHeight - 18, node.clientWidth - 338);
    canvas.style.width = canvas.style.height = `${Math.max(120, size)}px`;
  });
  fit.observe(node);

  // A page that was reloaded starts on empty paper, so the TV must too.
  send({ a: 'strokes', n: 0 });
  redraw();
  return {
    node,
    stop: () => fit.disconnect(),
    /** After a dropped connection, strokes may have been missed. */
    resend: () => strokes.forEach((_, i) => sendStroke(i)),
  };
}
