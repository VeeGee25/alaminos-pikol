/** Canvas drawing for the silica-sand court: the surface, and what a ball grinds off it. */

export type Point = { x: number; y: number };

/** A loose grain thrown up by the ball, on its way back down. */
export interface Grain extends Point {
  vx: number;
  vy: number;
  size: number;
  life: number; // ms left in the air
}

const TILE = 256;
const BASE = [38, 97, 69] as const; // court green
/** Residue ground off the ball: its own yellow-green (BALL_COLOR), a shade lighter. */
const DUST = ["#e0f062", "#d9ea4e", "#e6f47c", "#d5e845"];

const random = (min: number, max: number) => min + Math.random() * (max - min);
const pick = <T>(list: readonly T[]) => list[Math.floor(Math.random() * list.length)];

/**
 * One square of acrylic paint over silica sand: a height map of grains, lit from
 * the upper left, with the odd pale or dark fleck.
 */
function gritTile(): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = TILE;
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(TILE, TILE);
  const raw = Float32Array.from({ length: TILE * TILE }, () => Math.random());
  const at = (x: number, y: number) => raw[((y + TILE) % TILE) * TILE + ((x + TILE) % TILE)];
  // Lightly blurred, so grains are a couple of pixels across; wraps at the edges.
  const height = (x: number, y: number) => (at(x, y) * 2 + at(x + 1, y) + at(x, y + 1) + at(x + 1, y + 1)) / 5;

  for (let y = 0; y < TILE; y++) {
    for (let x = 0; x < TILE; x++) {
      const light = (height(x, y) - height(x + 1, y + 1)) * 95 + (height(x, y) - 0.5) * 16;
      const fleck = Math.random();
      const tint = fleck > 0.992 ? 48 : fleck < 0.012 ? -30 : 0;
      const i = (y * TILE + x) * 4;
      image.data[i] = BASE[0] + light + tint;
      image.data[i + 1] = BASE[1] + light + tint;
      image.data[i + 2] = BASE[2] + light + tint * 0.8;
      image.data[i + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/** Paint the court: grit and uneven wear. */
export function drawSurface(ctx: CanvasRenderingContext2D, width: number, height: number, ratio: number) {
  const grit = ctx.createPattern(gritTile(), "repeat")!;
  ctx.setTransform(1, 0, 0, 1, 0, 0); // grains stay at device pixels
  ctx.fillStyle = grit;
  ctx.fillRect(0, 0, width * ratio, height * ratio);
  ctx.setTransform(ratio, 0, 0, ratio, 0, 0);

  // Broad light and shade, which also hides the repeating tile.
  for (let i = 0; i < 14; i++) {
    const x = random(0, width);
    const y = random(0, height);
    const r = random(140, 360);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, r);
    glow.addColorStop(0, i % 2 ? "rgb(0 0 0 / 0.16)" : "rgb(190 230 190 / 0.07)");
    glow.addColorStop(1, "rgb(0 0 0 / 0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
}

export function drawGrain(ctx: CanvasRenderingContext2D, { x, y, size }: Grain) {
  ctx.fillStyle = "rgb(0 0 0 / 0.35)";
  ctx.fillRect(x + size * 0.5, y + size * 0.5, size, size);
  ctx.fillStyle = pick(DUST);
  ctx.fillRect(x, y, size, size);
}

/**
 * The residue of a ball grinding from one point to another: a chalky smear,
 * scratch streaks along the direction of travel and grit piled at the edges.
 * Returns the grains thrown clear.
 */
export function grind(ctx: CanvasRenderingContext2D, from: Point, to: Point, width: number): Grain[] {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const length = Math.hypot(dx, dy);
  if (!length) return [];
  const ux = dx / length;
  const uy = dy / length;
  const half = width / 2;
  /** A point so far along the stroke and so far to one side of it. */
  const at = (along: number, side: number) => ({ x: from.x + ux * along - uy * side, y: from.y + uy * along + ux * side });
  const line = (a: Point, b: Point) => {
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  };

  ctx.lineCap = "round";
  ctx.strokeStyle = "rgb(222 239 90 / 0.08)";
  for (const share of [1, 0.6]) {
    ctx.lineWidth = width * share;
    line(from, to);
  }
  for (let i = 0; i < 5; i++) {
    const side = random(-half, half);
    ctx.strokeStyle = Math.random() < 0.7 ? "rgb(226 241 100 / 0.4)" : "rgb(8 36 24 / 0.3)";
    ctx.lineWidth = random(0.5, 1.6);
    line(at(random(-4, length * 0.3), side), at(random(length * 0.7, length + 5), side + random(-1.5, 1.5)));
  }

  const thrown: Grain[] = [];
  const count = Math.min(160, Math.ceil(length * width * 0.035));
  for (let i = 0; i < count; i++) {
    // Most grit ends up in two ridges along the edges of the path.
    const edge = Math.random() < 0.6;
    const side = edge ? (Math.random() < 0.5 ? -1 : 1) * random(half * 0.75, half * 1.15) : random(-half, half);
    const spot = at(random(0, length), side);
    const grain = { ...spot, vx: 0, vy: 0, size: Math.random() ** 3 * 2.4 + 0.7, life: 0 };
    if (i % 7 === 0) {
      const out = Math.sign(side) * random(0.02, 0.09);
      thrown.push({ ...grain, vx: -uy * out + ux * 0.04, vy: ux * out + uy * 0.04, life: random(180, 520) });
    } else drawGrain(ctx, grain);
  }
  return thrown;
}
