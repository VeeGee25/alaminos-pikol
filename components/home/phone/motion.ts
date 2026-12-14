/** How the phone turns. Pure maths, so the "screen stays visible" rule is testable. */

/** Turn either side of facing forward while scrolling past (radians). */
export const SCROLL_TURN = 0.55;
/** Above 1, the full turn happens while the section is well in view, not only at its edges. */
const SCROLL_GAIN = 1.6;
/** Extra turn from the mouse at the far edge of the section. */
export const MOUSE_TURN = 0.22;
/** The phone never turns further than this, so the screen stays readable. */
export const MAX_TURN = 0.62;
export const MAX_PITCH = 0.2;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

/** 0 as the element's top enters the bottom of the screen, 1 as its bottom leaves the top. */
export function scrollProgress(top: number, height: number, viewport: number) {
  return clamp((viewport - top) / (viewport + height), 0, 1);
}

/** Where the phone should point. `mouseX`/`mouseY` run -1..1 across the section; 0 is the middle. */
export function targetPose(progress: number, mouseX: number, mouseY: number) {
  return {
    yaw: clamp(clamp((progress - 0.5) * 2 * SCROLL_GAIN, -1, 1) * SCROLL_TURN + mouseX * MOUSE_TURN, -MAX_TURN, MAX_TURN),
    pitch: clamp(mouseY * 0.14 + (0.5 - progress) * 0.12, -MAX_PITCH, MAX_PITCH),
  };
}
