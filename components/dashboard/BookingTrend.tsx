import { axisMax } from "@/lib/admin/trend";
import { cn } from "@/lib/cn";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];

/** Bookings per day. One series, so no legend; the busiest day is darker. */
export function BookingTrend({ values }: { values: number[] }) {
  const top = axisMax(values);
  const busiest = Math.max(...values);
  const ticks = [1, 0.75, 0.5, 0.25, 0].map((f) => top * f);

  return (
    <figure>
      {busiest === 0 && <p className="mb-3 text-sm text-muted">No bookings this week.</p>}
      <div aria-hidden="true" className="flex gap-3 text-xs text-muted">
        <div className="flex h-48 flex-col justify-between text-right tabular-nums">
          {ticks.map((t) => (
            <span key={t} className="h-0 -translate-y-2 leading-4">
              {t}
            </span>
          ))}
        </div>
        <div className="flex-1">
          <div className="relative h-48">
            <div className="absolute inset-0 flex flex-col justify-between">
              {ticks.map((t) => (
                <span key={t} className="border-t border-border" />
              ))}
            </div>
            <div className="absolute inset-0 flex items-end">
              {values.map((v, i) => (
                <div
                  key={DAYS[i]}
                  title={`${DAYS[i]}: ${v} ${v === 1 ? "booking" : "bookings"}`}
                  className="relative flex h-full flex-1 items-end justify-center"
                >
                  <span
                    className={cn("relative w-3/4 max-w-16 rounded-t", v === busiest ? "bg-primary" : "bg-leaf")}
                    style={{ height: `${(v / top) * 100}%` }}
                  >
                    {v > 0 && <span className="absolute inset-x-0 bottom-full mb-1 text-center font-semibold text-text">{v}</span>}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2 flex">
            {DAYS.map((d) => (
              <span key={d} className="flex-1 text-center">
                {d}
              </span>
            ))}
          </div>
        </div>
      </div>
      <table className="sr-only">
        <caption>Bookings per day</caption>
        <tbody>
          {values.map((v, i) => (
            <tr key={DAYS[i]}>
              <th scope="row">{DAYS[i]}</th>
              <td>{v}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
}
