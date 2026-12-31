import type { Metadata } from "next";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ReportRange } from "@/components/admin/ReportRange";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { getAdminMissed, getAdminVenues } from "@/lib/admin/queries";
import { bucketFor, bucketLabel, bucketOf, bucketStarts, parseReport, type Bucket } from "@/lib/admin/report";
import { buildStatsTable, type StatRow, type WeekCell } from "@/lib/admin/stats";
import { totals } from "@/lib/owner/sales";
import { getSaleLines } from "@/lib/owner/sales-queries";
import { peso } from "@/lib/schedule";
import { manilaDateHourToUtc, manilaDateString } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";

export const metadata: Metadata = { title: "Reports · Admin" };

/** Sequential shade (one hue, light → dark) for a cell's share of the busiest cell. */
const SHADES = ["", "bg-primary/10", "bg-primary/20", "bg-primary/30", "bg-primary/45"];
function shade(value: number, max: number): string {
  if (value <= 0 || max <= 0) return SHADES[0];
  return SHADES[Math.min(SHADES.length - 1, Math.ceil((value / max) * (SHADES.length - 1)))];
}

function columnName(start: string, bucket: Bucket): string {
  const name = bucketLabel(start, bucket);
  return bucket === "week" ? `week of ${name}` : name;
}

/** A number that opens its breakdown: tap, click or Enter. Native popover, so no script. */
function Cell({ id, venue, column, c }: { id: string; venue: string; column: string; c: WeekCell }) {
  return (
    <>
      <button
        type="button"
        popoverTarget={id}
        aria-label={`${c.bookings} bookings, ${venue}, ${column}. Show details`}
        className="block min-h-11 w-full min-w-11 cursor-pointer px-2 text-right tabular-nums underline decoration-dotted underline-offset-4"
      >
        {c.bookings}
      </button>
      <div
        id={id}
        popover="auto"
        className="m-auto w-[min(20rem,calc(100vw-2rem))] rounded-card border border-border bg-surface p-4 text-left text-sm font-normal text-text shadow-lg"
      >
        <p className="font-semibold">
          {venue}, {column}
        </p>
        <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-4 gap-y-1">
          {[
            ["Bookings", c.bookings],
            ["Hours", c.hours],
            ["Cancelled or rejected", c.cancelled],
            ["No-shows", c.noShows],
            ["Paid", peso(c.paid)],
          ].map(([label, value]) => (
            <div key={label} className="contents">
              <dt className="text-muted">{label}</dt>
              <dd className="text-right font-semibold tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </>
  );
}

async function AdminStatsContent({ searchParams }: PageProps<"/admin/stats">) {
  await requireRole("admin", "/admin/stats");
  const report = parseReport(await searchParams, manilaDateString(new Date()));
  const { range } = report;
  const [lines, missed, venues] = await Promise.all([
    getSaleLines(null, range),
    getAdminMissed(manilaDateHourToUtc(range.from, 0).toISOString(), manilaDateHourToUtc(range.to, 0).toISOString()),
    getAdminVenues("all"),
  ]);
  const bucket = bucketFor(range);
  const weeks = bucketStarts(range, bucket);
  const row = (venueId: string, venueName: string, startsAt: string, change: Partial<StatRow>): StatRow => ({
    venue_id: venueId,
    venue_name: venueName,
    week_start: bucketOf(manilaDateString(startsAt), bucket),
    bookings: 0,
    hours: 0,
    cancelled: 0,
    no_shows: 0,
    paid_amount: 0,
    ...change,
  });
  const table = buildStatsTable(
    [
      ...lines.map((l) =>
        row(l.venueId!, l.venueName, l.startsAt, {
          bookings: 1,
          hours: l.hours,
          paid_amount: l.status === "paid" ? (l.amount ?? 0) : 0,
        }),
      ),
      ...missed.map((m) =>
        row(m.court.venue.id, m.court.venue.name, m.starts_at, m.is_no_show ? { no_shows: 1 } : { cancelled: 1 }),
      ),
    ],
    weeks,
    venues.filter((v) => v.is_published && !v.is_suspended),
  );
  const max = Math.max(0, ...table.venues.flatMap((v) => v.weeks.map((c) => c.bookings)));
  const t = table.total;

  return (
    <div className="space-y-5">
      <PageHeader
        title="Reports"
        description="Confirmed bookings and sheet reservations, counted on the day they start (Manila time)."
        actions={
          // A plain link: the route sends a file, not a page.
          <LinkButton
            external
            download
            href={`/admin/stats/export?${new URLSearchParams(
              report.period === "custom"
                ? { period: report.period, from: report.from, to: report.to }
                : { period: report.period, date: report.date },
            )}`}
          >
            Download Excel report
          </LinkButton>
        }
      />

      <ReportRange
        key={report.period}
        period={report.period}
        date={report.date}
        from={report.from}
        to={report.to}
      />

      <h2 className="text-lg font-semibold">{range.label}</h2>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Bookings", value: t.bookings.toLocaleString("en-PH"), note: "confirmed + sheet" },
          { label: "Hours booked", value: t.hours.toLocaleString("en-PH"), note: "same bookings" },
          { label: "Cancelled or rejected", value: t.cancelled.toLocaleString("en-PH"), note: "either side" },
          { label: "No-shows", value: t.noShows.toLocaleString("en-PH"), note: "marked by owners" },
          { label: "Paid", value: peso(t.paid), note: "payment confirmed" },
          { label: "Total sales", value: peso(totals(lines).total), note: "paid, unpaid, upcoming, sheet" },
        ].map((s) => (
          <Card key={s.label} className="p-4">
            <dt className="text-xs font-medium text-muted">{s.label}</dt>
            <dd className="mt-1 text-2xl font-bold tabular-nums">{s.value}</dd>
            <dd className="text-xs text-muted">{s.note}</dd>
          </Card>
        ))}
      </dl>

      {table.venues.length === 0 ? (
        <Card className="text-center text-sm text-muted">No bookings or live venues in this range.</Card>
      ) : (
        <div className="overflow-x-auto rounded-card border border-border bg-surface shadow-sm">
          <table className="w-full min-w-max border-collapse text-sm">
            <caption className="sr-only">
              Bookings per venue for {range.label}, with totals. Shading shows how busy each {bucket} was.
            </caption>
            <thead>
              <tr className="border-b border-border bg-primary-light/60 text-left text-xs text-muted">
                <th scope="col" className="sticky left-0 bg-primary-light px-3 py-3 font-medium">
                  Venue
                </th>
                {weeks.map((w) => (
                  <th key={w} scope="col" className="px-2 py-2 text-right font-medium">
                    {bucketLabel(w, bucket)}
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
                    <td key={weeks[i]} className={`${shade(c.bookings, max)} ${c.bookings === 0 ? "text-muted" : ""}`}>
                      <Cell id={`cell-${v.venueId}-${i}`} venue={v.venueName} column={columnName(weeks[i], bucket)} c={c} />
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
                  <td key={weeks[i]}>
                    <Cell id={`cell-all-${i}`} venue="All venues" column={columnName(weeks[i], bucket)} c={c} />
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
      <p className="max-w-prose text-xs text-muted">
        Live venues are always listed, even with no bookings. Suspended or unpublished venues appear only in weeks they
        had bookings. Select a number for hours, cancellations, no-shows and payments. Columns can be days, weeks or months,
        depending on the range; the first and last week count only the days inside it.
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
