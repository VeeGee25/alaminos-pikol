/** Small pure helpers for the admin dashboard chart and tiles. */

/** Top of the y axis: a clean number, at least 4, so gridlines land on whole bookings. */
export function axisMax(values: number[]): number {
  const max = Math.max(0, ...values);
  if (max <= 4) return 4;
  if (max <= 8) return 8;
  const step = 10 ** Math.floor(Math.log10(max));
  return [1, 2, 4, 8, 10].map((m) => m * step).find((n) => n >= max) ?? 10 * step;
}

/** "+20% from last week"; a plain difference when last week had nothing. */
export function weekChange(current: number, previous: number): { direction: "up" | "down" | "flat"; text: string } {
  const diff = current - previous;
  if (diff === 0) return { direction: "flat", text: "Same as last week" };
  const direction = diff > 0 ? "up" : "down";
  const sign = diff > 0 ? "+" : "−";
  const size = previous === 0 ? `${Math.abs(diff)}` : `${Math.round((Math.abs(diff) / previous) * 100)}%`;
  return { direction, text: `${sign}${size} from last week` };
}
