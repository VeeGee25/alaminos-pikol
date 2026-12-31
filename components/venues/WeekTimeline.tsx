import { cn } from "@/lib/cn";
import { WEEKDAY_ORDER, WEEKDAY_SHORT, hour12, peso, type StoredRange, type StoredRate, weekGrid } from "@/lib/schedule";

const AXIS = [0, 6, 12, 18, 24];

/**
 * 7 × 24 hour timeline. Closed hours are grey, priced open hours are green
 * (darker for higher rates), and open hours without a rate are striped red.
 * Pure markup: works in server and client components.
 */
export function WeekTimeline({
  hours,
  rates,
  showGaps = true,
  className,
}: {
  hours: StoredRange[];
  rates: StoredRate[];
  showGaps?: boolean;
  className?: string;
}) {
  const grid = weekGrid(hours, rates);
  const prices = [...new Set(rates.map((r) => Number(r.rate)))].sort((a, b) => a - b);
  const tier = (rate: number) => (prices.length <= 1 ? 1 : prices.indexOf(rate) / (prices.length - 1));
  const anyGap = showGaps && grid.some((cells) => cells.some((c) => c.open && c.rate === null));

  return (
    <figure className={cn("space-y-2", className)}>
      <div className="overflow-x-auto">
        <div>
          <div className="ml-11 flex justify-between pb-1 text-xs text-muted" aria-hidden="true">
            {AXIS.map((h) => (
              <span key={h}>{h === 24 ? "12 AM" : hour12(h)}</span>
            ))}
          </div>
          <div className="space-y-1">
            {WEEKDAY_ORDER.map((d) => (
              <div key={d} className="flex items-center gap-2">
                <span className="w-9 text-xs font-medium text-muted">{WEEKDAY_SHORT[d]}</span>
                <div className="grid flex-1 grid-cols-24 gap-px overflow-hidden rounded-md">
                  {grid[d].map((c, h) => {
                    const gap = c.open && c.rate === null;
                    const title = !c.open
                      ? `${WEEKDAY_SHORT[d]} ${hour12(h)}: closed`
                      : gap
                        ? `${WEEKDAY_SHORT[d]} ${hour12(h)}: open, no rate set`
                        : `${WEEKDAY_SHORT[d]} ${hour12(h)}: ${peso(c.rate ?? 0)}/hr`;
                    return (
                      <span
                        key={h}
                        title={title}
                        className={cn(
                          "h-6",
                          !c.open && "bg-closed-soft",
                          c.open && gap && (showGaps ? "timeline-gap" : "bg-primary-light"),
                          c.open && !gap && (tier(c.rate ?? 0) > 0.5 ? "bg-primary" : tier(c.rate ?? 0) > 0 ? "bg-leaf" : "bg-sea-deep"),
                        )}
                      />
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
      <figcaption className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-sm bg-closed-soft" aria-hidden="true" /> Closed
        </span>
        {prices.length > 0 && (
          <span className="inline-flex items-center gap-1.5">
            {prices.length > 1 && <span className="h-3 w-3 rounded-sm bg-sea-deep" aria-hidden="true" />}
            <span className="h-3 w-3 rounded-sm bg-primary" aria-hidden="true" /> Open (
            {prices.length > 1 ? `${peso(prices[0])}–${peso(prices[prices.length - 1])}/hr, darker = pricier` : `${peso(prices[0])}/hr`})
          </span>
        )}
        {anyGap && (
          <span className="inline-flex items-center gap-1.5 font-medium text-error">
            <span className="timeline-gap h-3 w-3 rounded-sm" aria-hidden="true" /> Open but no rate
          </span>
        )}
      </figcaption>
    </figure>
  );
}
