import { cn } from "@/lib/cn";
import { dayTab } from "@/lib/home/preview";
import { addDaysToDateString } from "@/lib/time";

/**
 * Illustration of the court booking flow, shown when no
 * venue is live yet (otherwise LiveBookingPreview shows a real court). The
 * days are the real coming week; the hours are sample data. Not interactive.
 */

type CellState = "available" | "pending" | "booked" | "selected";

const SLOTS: Array<{ time: string; state: CellState; price?: number }> = [
  { time: "4 PM", state: "available", price: 200 },
  { time: "5 PM", state: "available", price: 300 },
  { time: "6 PM", state: "booked" },
  { time: "7 PM", state: "pending" },
  { time: "8 PM", state: "available", price: 300 },
  { time: "9 PM", state: "available", price: 300 },
  { time: "10 PM", state: "available", price: 300 },
  { time: "11 PM", state: "booked" },
  { time: "12 AM", state: "selected", price: 250 },
];

const cellStyles: Record<CellState, string> = {
  available: "bg-background text-text",
  selected: "bg-primary text-on-primary",
  pending: "bg-pending-soft text-pending",
  booked: "bg-booked-soft text-booked",
};

function peso(n: number) {
  return `₱${n.toLocaleString("en-PH")}`;
}

function Swatch({ className }: { className: string }) {
  return <span className={cn("inline-block h-2.5 w-2.5 rounded-sm border", className)} />;
}

export function BookingPreview({ today }: { today: string }) {
  const days = Array.from({ length: 7 }, (_, i) => dayTab(addDaysToDateString(today, i)));
  return (
    <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
      <figcaption className="sr-only">
        Example of booking a court: pick a day, see each hour&apos;s price and status, choose your hours, and request
        the booking.
      </figcaption>

      <div
        aria-hidden="true"
        className="relative rounded-card border border-border bg-surface p-5 shadow-2xl shadow-primary/10"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-base font-bold">
              Court 1 <span className="ml-1 rounded-full bg-closed-soft px-2 py-0.5 text-xs font-semibold text-closed">Example</span>
            </p>
            <p className="text-xs text-muted">Sample Venue · Indoor · Lights</p>
          </div>
          <span className="rounded-full bg-primary-light px-2.5 py-1 text-xs font-semibold text-primary">
            Open 24/7
          </span>
        </div>

        <div className="mt-4 grid grid-cols-7 gap-1.5">
          {days.map((d, i) => (
            <div
              key={d.day}
              className={cn(
                "flex flex-col items-center rounded-lg py-1.5",
                i === 0 ? "bg-primary text-on-primary" : "bg-background text-text",
              )}
            >
              <span className={cn("text-xs", i === 0 ? "text-on-primary" : "text-muted")}>{d.weekday}</span>
              <span className="text-sm font-semibold">{d.date}</span>
            </div>
          ))}
        </div>

        <p className="mt-3 text-xs text-muted">
          {["6 AM–5 PM ₱200/hr", "5 PM–12 AM ₱300/hr", "12–6 AM ₱250/hr"].map((band, i) => (
            <span key={band}>
              {i > 0 && " · "}
              <span className="whitespace-nowrap">{band}</span>
            </span>
          ))}
        </p>

        <div className="mt-3 grid grid-cols-3 gap-2">
          {SLOTS.map((s) => (
            <div
              key={s.time}
              className={cn("flex flex-col items-center rounded-xl py-2", cellStyles[s.state])}
            >
              <span className="text-sm font-semibold">{s.time}</span>
              <span className="text-xs opacity-90">
                {s.state === "booked" ? "Booked" : s.state === "pending" ? "Pending" : peso(s.price ?? 0)}
              </span>
            </div>
          ))}
        </div>

        <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="border-border bg-background" /> Available
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="border-primary bg-primary" /> Your pick
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="border-pending bg-pending-soft" /> Pending (held)
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Swatch className="border-booked bg-booked-soft" /> Booked
          </span>
        </div>

        <div className="mt-4 flex items-end justify-between gap-3 border-t border-border pt-4">
          <div>
            <p className="text-xs text-muted">{days[0].weekday} · 1 hour selected</p>
            <p className="text-2xl font-bold">{peso(250)}</p>
          </div>
          <p className="text-sm text-muted">Then: Request booking</p>
        </div>
        <p className="mt-3 text-xs text-muted">
          The owner replies within 5 minutes, or your booking is accepted automatically.
        </p>
      </div>
    </figure>
  );
}
