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

/** Repeatable random numbers in [0, 1) (mulberry32), so a resize keeps the same route. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Random waypoints from `startY` down to at least `endY`. Each one is at least
 * `minSwing` of the x range away from the last, after an uneven drop.
 */
export function randomRoute(
  random: () => number,
  { startY, endY, minX, maxX, gap, minSwing, edgeChance, depth }: Record<
    "startY" | "endY" | "minX" | "maxX" | "gap" | "minSwing" | "edgeChance" | "depth",
    number
  >,
): Waypoint[] {
  const points: Waypoint[] = [];
  let across = random();
  for (let y = startY; ; y += gap * (0.6 + random() * 0.8)) {
    points.push({ y, x: minX + across * (maxX - minX), z: (random() * 2 - 1) * depth });
    if (y >= endY) return points;
    // Half the turns run right to the far edge; random spots alone rarely reach one.
    across = random() < edgeChance ? (across < 0.5 ? 1 : 0) : (across + minSwing + random() * (1 - 2 * minSwing)) % 1;
  }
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

/**
 * The route bent to pass through `point`, where the ball is now, so switching
 * routes mid-flight never makes it jump. Waypoints closer than `clearance` to it
 * are dropped, which leaves room for the turn.
 */
export function routeThrough(points: readonly Waypoint[], point: Waypoint, clearance: number): Waypoint[] {
  return [...points.filter((p) => Math.abs(p.y - point.y) >= clearance), point].sort((a, b) => a.y - b.y);
}

export interface ScrollTurn {
  direction: 1 | -1;
  /** The furthest scroll position reached in this direction. */
  extreme: number;
}

/** Follows the scroll direction, ignoring wobbles back of less than `slack` px. */
export function followScroll({ direction, extreme }: ScrollTurn, scrollY: number, slack: number): ScrollTurn {
  if ((scrollY - extreme) * direction >= 0) return { direction, extreme: scrollY };
  if (Math.abs(scrollY - extreme) < slack) return { direction, extreme };
  return { direction: direction === 1 ? -1 : 1, extreme: scrollY };
}
