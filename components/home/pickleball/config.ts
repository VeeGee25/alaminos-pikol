/** All tunable settings for the scroll-driven pickleball. */

/** Ball radius in CSS px by page width, widest first. */
export const LAYOUTS = [
  { minWidth: 1024, radius: 52 },
  { minWidth: 640, radius: 40 },
  { minWidth: 0, radius: 28 },
] as const;

// --- Path: down the side margins, changing side between sections ---
/** The landing page container: max width and side padding in px (Tailwind max-w-6xl, px-6). */
export const CONTENT = { maxWidth: 1152, padding: 24 };
/** How far into each section the ball has finished crossing to its side (px). */
export const SECTION_INSET = 150;
/** Where the flight starts, as a share of the viewport height below the top of the page. */
export const START_HEIGHT = 0.2;
/** How far above the bottom of the page the flight ends (px). */
export const END_GAP = 150;
/** Depth (ball radii, + = nearer) alternates by this much between sections. */
export const DEPTH = 0.35;

// --- Ball ---
export const BALL_COLOR = 0xd2e63a;
export const HOLE_COUNT = 40; // outdoor balls have 40
export const HOLE_ANGLE = 0.155; // hole radius as an angle (radians) on the ball
export const WALL_THICKNESS = 0.09; // fraction of the radius
export const ROUGHNESS = 0.48;

// --- Motion ---
/** Total rotation over the whole page, in multiples of π. */
export const ROTATION = { x: 12, y: 15, z: 4 };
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
