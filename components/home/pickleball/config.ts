/** All tunable settings for the scroll-driven pickleball. */

/** By page width, widest first: ball radius in CSS px, and the screen height the ball flies from (share of the viewport). */
export const LAYOUTS = [
  { minWidth: 1024, radius: 52, startHeight: 0.2 },
  { minWidth: 640, radius: 40, startHeight: 0.2 },
  { minWidth: 0, radius: 22, startHeight: 0.5 },
] as const;

// --- Path: a random route, different on every visit ---
/** Average scroll distance between changes of direction (px). */
export const TURN_GAP = 450;
/** The least the ball moves sideways between turns (share of the page width, under 0.5). */
export const MIN_SWING = 0.25;
/** Share of turns that go all the way to the edge of the screen. */
export const EDGE_CHANCE = 0.5;
/** Scrolling back at least this far (px) counts as turning round, and picks a new route. */
export const TURN_SLACK = 24;
/** How far above the bottom of the page the flight ends (px). */
export const END_GAP = 150;
/** Depth (ball radii, + = nearer) varies randomly up to this much either way. */
export const DEPTH = 0.35;

// --- Ball ---
export const BALL_COLOR = 0xd2e63a;
export const HOLE_COUNT = 40; // outdoor balls have 40
export const HOLE_ANGLE = 0.155; // hole radius as an angle (radians) on the ball
export const WALL_THICKNESS = 0.09; // fraction of the radius
export const ROUGHNESS = 0.48;

// --- Motion ---
/** Total rotation over the whole page, in multiples of π. */
export const ROTATION = { x: 24, y: 30, z: 8 };
export const START_ROTATION = { x: 0.45, y: -0.5, z: 0.2 };
/** Share of the remaining distance covered per 60 fps frame. */
export const DAMPING = 0.11;
/** Progress shown to visitors who prefer reduced motion (no scroll animation). */
export const REDUCED_MOTION_PROGRESS = 0;

// --- Camera and renderer ---
export const CAMERA_FOV = 24;
/** Canvas half-size in ball radii: room for the shadow and the depth scaling. */
export const CANVAS_PADDING = 1.9;
export const MAX_PIXEL_RATIO = 2;

// --- Lighting ---
export const LIGHT = {
  hemisphere: 1.25,
  key: 2.3,
  fill: 0.55,
  keyPosition: [3, 4, 5] as const,
  fillPosition: [-4, -1, 2] as const,
  shadowOpacity: 0.42,
};

// --- Telling the rest of the page where the ball is ---
/** Window event sent each time the ball is drawn, for effects such as the court surface. */
export const BALL_MOVE_EVENT = "pickleball:move";
/** Ball centre in viewport px, and its radius. */
export interface BallPosition {
  x: number;
  y: number;
  radius: number;
}
