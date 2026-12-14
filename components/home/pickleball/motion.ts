/** Scroll maths for the pickleball, kept free of DOM and Three.js so it can be tested. */

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/** 0 at the top of the page, 1 once `distance` px have been scrolled. */
export function pageProgress(scrolled: number, distance: number): number {
  return distance > 0 ? clamp01(scrolled / distance) : 0;
}

export interface Waypoint {
  y: number;
  x: number;
  z: number;
}

/**
 * x and depth of the path at height `y`, eased between waypoints (sorted by y).
 * The easing is flat at each waypoint, so the ball lingers at the sides.
 */
export function pathAt(points: readonly Waypoint[], y: number): { x: number; z: number } {
  const next = points.findIndex((p) => p.y > y);
  if (next <= 0) return points[next === 0 ? 0 : points.length - 1];
  const a = points[next - 1];
  const b = points[next];
  const t = (y - a.y) / (b.y - a.y);
  const eased = t * t * (3 - 2 * t);
  return { x: a.x + (b.x - a.x) * eased, z: a.z + (b.z - a.z) * eased };
}

/** Frame-rate independent `current += (target - current) * damping`; lands exactly on the target. */
export function damp(current: number, target: number, damping: number, dtMs: number): number {
  const next = current + (target - current) * (1 - Math.pow(1 - damping, dtMs / (1000 / 60)));
  return Math.abs(target - next) < 0.0004 ? target : next;
}
