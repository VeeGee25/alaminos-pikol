/** How the phone turns. Pure maths, so the "screen stays visible" rule is testable. */

/** The first pose: the screen faces the top left, showing the phone's right side and bottom edge. */
export const START = { yaw: -0.6, pitch: -0.22 };
/** Where scrolling on takes it: just past facing forward. */
export const END = { yaw: 0.35, pitch: 0.06 };
/** It holds the first pose until this far through the scroll (about centred on screen), then turns until `TURN_TO`. */
const TURN_FROM = 0.45;
const TURN_TO = 0.85;
/** Extra turn from the mouse at the far edge of the section. */
export const MOUSE_TURN = 0.2;
/** The phone never turns further than this, so the screen stays readable. */
export const MAX_TURN = 0.72;
export const MAX_PITCH = 0.3;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 0 as the element's top enters the bottom of the screen, 1 as its bottom leaves the top. */
export function scrollProgress(top: number, height: number, viewport: number) {
  return clamp((viewport - top) / (viewport + height), 0, 1);
}

/** Where the phone should point. `mouseX`/`mouseY` run -1..1 across the section; 0 is the middle. */
export function targetPose(progress: number, mouseX: number, mouseY: number) {
  const t = clamp((progress - TURN_FROM) / (TURN_TO - TURN_FROM), 0, 1);
  return {
    yaw: clamp(START.yaw + (END.yaw - START.yaw) * t + mouseX * MOUSE_TURN, -MAX_TURN, MAX_TURN),
    pitch: clamp(START.pitch + (END.pitch - START.pitch) * t + mouseY * 0.12, -MAX_PITCH, MAX_PITCH),
  };
}
