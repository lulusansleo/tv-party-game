type Props = { class?: string; text?: string; onclick?: () => void; disabled?: boolean; pressed?: boolean };

/** Makes an element. Text is always set as text, never as HTML, because players type it. */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props = {}, ...children: Node[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (props.class) e.className = props.class;
  if (props.text !== undefined) e.textContent = props.text;
  if (props.onclick) e.onclick = props.onclick;
  if (props.disabled && 'disabled' in e) e.disabled = true;
  if (props.pressed !== undefined) e.setAttribute('aria-pressed', String(props.pressed));
  if (tag === 'button') e.setAttribute('type', 'button');
  e.append(...children);
  return e;
}
