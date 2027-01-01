import { JUMP, LEFT, RIGHT } from '../shared/protocol.ts';

/**
 * Which buttons the fingers are holding. Only the horizontal position matters, and the zones have no gaps,
 * so players can slide a thumb between left and right without looking.
 */
export function buttonsAt(
  touches: readonly { clientX: number }[],
  area: { left: number; width: number },
  turnOnly = false,
): number {
  let buttons = 0;
  for (const t of touches) {
    const at = (t.clientX - area.left) / area.width;
    if (turnOnly) buttons |= at < 0.5 ? LEFT : RIGHT;
    else buttons |= at < 0.25 ? LEFT : at < 0.5 ? RIGHT : JUMP;
  }
  return buttons;
}
