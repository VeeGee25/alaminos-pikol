/**
 * Layers of the home hero scene, back to front.
 *
 * Every layer except the background was cut from the same 1536×1024 source
 * photo and keeps that full canvas (mostly transparent), so they all share one
 * coordinate space: stacked at the same size, they rebuild the original shot.
 * The originals live in /public/assets; these are WebP copies of them
 * (same pixels and canvas, re-encoded for size).
 *
 * Motion is modelled on a camera orbiting the net (the focal plane):
 * - `depthX`/`depthY`: max offset in px at full intensity. The sign is the
 *   direction: layers behind the net move against the pointer (negative),
 *   layers in front move with it (positive), and the further from the net,
 *   the bigger the move.
 * - `speed`: how quickly the layer catches up with the camera (easing per
 *   60fps frame). Far layers trail behind; the foreground reacts fastest.
 * - `drift`: optional motion of the layer's own (px, seconds per cycle), e.g.
 *   sky and tree sway, independent of the camera.
 * Every offset is added on top of the layer's rest position, never instead of
 * it, so at rest the stack still rebuilds the source photo.
 * Shadows share their object's direction and speed so they stay attached.
 */

/** Shared canvas of the extracted layers (3:2). */
export const SCENE_WIDTH = 1536;
export const SCENE_HEIGHT = 1024;

export interface SceneLayer {
  id: string;
  src: string;
  depthX: number;
  depthY: number;
  speed: number;
  drift?: { x: number; y: number; period: number };
  /**
   * Rest placement as a % box of the shared canvas, for a layer that is not on
   * the canvas itself (the oversized background). Omit for canvas layers.
   */
  box?: { left: number; top: number; width: number; height: number };
  /** Fixed rest correction (CSS `translate`, % of the layer box), applied before parallax. */
  restOffset?: string;
}

/*
 * The background (1676×938) is a wider plate with extra sky for overscan, not
 * a crop of the canvas. It is scaled 1.1× and placed so its sun sits exactly
 * where the sun is in the source photo (1135, 291), which leaves ~140px of
 * spare image past every canvas edge.
 */
const BG_SCALE = 1.1;
const BG_LEFT = 1160.7 * BG_SCALE - 1135.3; // ≈141px of canvas
const BG_TOP = 395.9 * BG_SCALE - 290.9; // ≈145px of canvas

export const SCENE_LAYERS: SceneLayer[] = [
  {
    id: "background",
    src: "/images/hero/background.webp",
    depthX: -7,
    depthY: -3,
    speed: 0.03,
    drift: { x: 4, y: 1, period: 23 },
    box: {
      left: (-BG_LEFT / SCENE_WIDTH) * 100,
      top: (-BG_TOP / SCENE_HEIGHT) * 100,
      width: ((1676 * BG_SCALE) / SCENE_WIDTH) * 100,
      height: ((938 * BG_SCALE) / SCENE_HEIGHT) * 100,
    },
  },
  {
    id: "trees",
    src: "/images/hero/trees.webp",
    depthX: -5,
    depthY: -2,
    speed: 0.04,
    drift: { x: 1.5, y: 0.5, period: 9 },
  },
  {
    id: "fence",
    src: "/images/hero/fence.webp",
    depthX: -3,
    depthY: -1.5,
    speed: 0.05,
    // The court layer's far edge fades out over ~35px, so at its extracted
    // height the fence's feet sat over the trees and it looked like it was
    // floating. Lowered so the posts stand on the court, as in the source photo.
    restOffset: `0 ${(30 / SCENE_HEIGHT) * 100}%`,
  },
  // The court is the ground plane running from the net to the paddle and ball,
  // so it moves between the two; a big gap would make objects slide across it.
  { id: "court", src: "/images/hero/court.webp", depthX: 4, depthY: 2.5, speed: 0.065 },
  // Focal plane: the camera pivots here, so the net barely moves.
  { id: "net", src: "/images/hero/net.webp", depthX: 0.5, depthY: 0.3, speed: 0.06 },
  {
    id: "paddle-shadow",
    src: "/images/hero/paddle-shadow.webp",
    depthX: 10,
    depthY: 5.5,
    speed: 0.09,
  },
  {
    id: "ball-shadow",
    src: "/images/hero/ball-shadow.webp",
    depthX: 12.5,
    depthY: 6,
    speed: 0.1,
    // The extracted shadow sits ~30px below where it touches the ball in the
    // source photo; lift it back into contact.
    restOffset: `0 ${(-30 / SCENE_HEIGHT) * 100}%`,
  },
  { id: "paddle", src: "/images/hero/paddle.webp", depthX: 11, depthY: 6, speed: 0.09 },
  { id: "ball", src: "/images/hero/ball.webp", depthX: 14, depthY: 7, speed: 0.1 },
];
