import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { getAdminStats, getAdminVenues } from "@/lib/admin/queries";
import { buildStatsTable, weekStarts, type WeekCell } from "@/lib/admin/stats";
import { peso } from "@/lib/schedule";
import { formatManila, manilaDateHourToUtc, startOfManilaWeek } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";

export const metadata: Metadata = { title: "Stats · Admin" };

const RANGES = [4, 8, 12] as const;

/** Sequential shade (one hue, light → dark) for a cell's share of the busiest cell. */
const SHADES = ["", "bg-primary/10", "bg-primary/20", "bg-primary/30", "bg-primary/45"];
function shade(value: number, max: number): string {
  if (value <= 0 || max <= 0) return SHADES[0];
  return SHADES[Math.min(SHADES.length - 1, Math.ceil((value / max) * (SHADES.length - 1)))];
}

function weekLabel(weekStart: string): string {
  return formatManila(manilaDateHourToUtc(weekStart, 12), "MMM d");
}

function cellTitle(venue: string, week: string, c: WeekCell): string {
  return `${venue}, week of ${weekLabel(week)}: ${c.bookings} bookings, ${c.hours} h, ${c.cancelled} cancelled or rejected, ${c.noShows} no-shows, ${peso(c.paid)} paid`;
}

async function AdminStatsContent({ searchParams }: PageProps<"/admin/stats">) {
  await requireRole("admin", "/admin/stats");
  const { weeks: raw } = await searchParams;
  const count = RANGES.find((r) => String(r) === raw) ?? 8;
  const [rows, venues] = await Promise.all([getAdminStats(count), getAdminVenues("all")]);
  const weeks = weekStarts(startOfManilaWeek(new Date()), count);
  const table = buildStatsTable(
    rows,
    weeks,
    venues.filter((v) => v.is_published && !v.is_suspended),
  );
  const max = Math.max(0, ...table.venues.flatMap((v) => v.weeks.map((c) => c.bookings)));
  const t = table.total;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Bookings per venue per week"
        description="Weeks start on Monday (Manila time). A booking counts in the week it starts, so the current week includes upcoming bookings."
      />

      <LinkTabs
        variant="underline"
        label="Weeks shown"
        items={RANGES.map((r) => ({
          icon: "calendar" as const,
          href: r === 8 ? "/admin/stats" : `/admin/stats?weeks=${r}`,
          label: `${r} weeks`,
          active: r === count,
        }))}
      />

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {[
          { label: "Bookings", value: t.bookings.toLocaleString("en-PH"), note: "pending + confirmed" },
          { label: "Hours booked", value: t.hours.toLocaleString("en-PH"), note: "same bookings" },
          { label: "Cancelled or rejected", value: t.cancelled.toLocaleString("en-PH"), note: "either side" },
          { label: "No-shows", value: t.noShows.toLocaleString("en-PH"), note: "marked by owners" },
          { label: "Paid", value: peso(t.paid), note: "payment confirmed" },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <dt className="text-xs font-medium text-muted">{s.label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{s.value}</dd>
            <dd className="text-xs text-muted">{s.note}</dd>
          </Card>
        ))}
      </dl>

      {table.venues.length === 0 ? (
        <Card className="text-center text-sm text-muted">No bookings or live venues yet.</Card>
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-sm">
          <table className="w-full min-w-max border-collapse text-sm">
            <caption className="sr-only">
              Bookings per venue for the last {count} weeks, with totals. Shading shows how busy each week was.
            </caption>
            <thead>
              <tr className="border-b border-border bg-primary-light/60 text-left text-xs text-muted">
                <th scope="col" className="sticky left-0 bg-primary-light px-3 py-3 font-medium">
                  Venue
                </th>
                {weeks.map((w) => (
                  <th key={w} scope="col" className="px-2 py-2 text-right font-medium">
                    {weekLabel(w)}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-right font-semibold text-text">
                  Total
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Hours
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  Paid
                </th>
              </tr>
            </thead>
            <tbody>
              {table.venues.map((v) => (
                <tr key={v.venueId} className="border-b border-border last:border-0">
                  <th scope="row" className="sticky left-0 max-w-48 truncate bg-surface px-3 py-2 text-left font-medium">
                    {v.venueName}
                  </th>
                  {v.weeks.map((c, i) => (
                    <td
                      key={weeks[i]}
                      title={cellTitle(v.venueName, weeks[i], c)}
                      className={`px-2 py-2 text-right tabular-nums ${shade(c.bookings, max)} ${c.bookings === 0 ? "text-muted" : ""}`}
                    >
                      {c.bookings}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right font-semibold tabular-nums">{v.total.bookings}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">{v.total.hours}</td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted">{peso(v.total.paid)}</td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-border font-semibold">
                <th scope="row" className="sticky left-0 bg-surface px-3 py-2 text-left">
                  All venues
                </th>
                {table.weekTotals.map((c, i) => (
                  <td key={weeks[i]} title={cellTitle("All venues", weeks[i], c)} className="px-2 py-2 text-right tabular-nums">
                    {c.bookings}
                  </td>
                ))}
                <td className="px-3 py-2 text-right tabular-nums">{t.bookings}</td>
                <td className="px-3 py-2 text-right tabular-nums">{t.hours}</td>
                <td className="px-3 py-2 text-right tabular-nums">{peso(t.paid)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
      )}
      <p className="text-xs text-muted">
        Live venues are always listed, even with no bookings. Suspended or unpublished venues appear only in weeks they
        had bookings. Hover a number for hours, cancellations, no-shows and payments that week.
      </p>
    </div>
  );
}

export default function AdminStatsPage(props: PageProps<"/admin/stats">) {
  return (
    <Suspense fallback={<PageSkeleton />}>
      <AdminStatsContent {...props} />
    </Suspense>
  );
}
