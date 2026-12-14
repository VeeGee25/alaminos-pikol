/** How the phone turns. Pure maths, so the "screen stays visible" rule is testable. */

/** The first pose: the screen faces the top left, showing the phone's right side and bottom edge. */
export const START = { yaw: -0.6, pitch: -0.22 };
/** Where scrolling on takes it: just past facing forward. */
export const END = { yaw: 0.35, pitch: 0.06 };
/**
 * It holds the first pose while the section is being viewed, and turns only as
 * the phone leaves: from when its middle is this high on screen (share of the
 * viewport, from the top) until it reaches `TURN_TO`.
 */
const TURN_FROM = 0.4;
const TURN_TO = 0.05;
/** Extra turn from the mouse at the far edge of the section. */
export const MOUSE_TURN = 0.2;
/** The phone never turns further than this, so the screen stays readable. */
export const MAX_TURN = 0.72;
export const MAX_PITCH = 0.3;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** How far the turn has gone, 0..1, for an element at `top` (viewport px). */
export function scrollTurn(top: number, height: number, viewport: number) {
  const middle = (top + height / 2) / viewport;
  return clamp((TURN_FROM - middle) / (TURN_FROM - TURN_TO), 0, 1);
}

/** Where the phone should point. `mouseX`/`mouseY` run -1..1 across the section; 0 is the middle. */
export function targetPose(turn: number, mouseX: number, mouseY: number) {
  return {
    yaw: clamp(START.yaw + (END.yaw - START.yaw) * turn + mouseX * MOUSE_TURN, -MAX_TURN, MAX_TURN),
    pitch: clamp(START.pitch + (END.pitch - START.pitch) * turn + mouseY * 0.12, -MAX_PITCH, MAX_PITCH),
  };
}
