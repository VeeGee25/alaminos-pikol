import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Label } from "@/components/ui/Label";
import { AutoSubmitDate, AutoSubmitSelect } from "@/components/owner/AutoSubmit";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import { byCourt, parseDate, parsePeriod, PERIOD_LABELS, periodRange, PERIODS, totals, type Period } from "@/lib/owner/sales";
import { getSaleLines } from "@/lib/owner/sales-queries";
import { peso } from "@/lib/schedule";
import { addDaysToDateString, manilaDateString } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

export const metadata: Metadata = { title: "Sales" };

async function SalesContent({ searchParams }: PageProps<"/owner/sales">) {
  const { userId } = await requireRole("owner", "/owner/sales");
  const sp = await searchParams;
  const period = parsePeriod(sp.period ?? "month");
  const date = parseDate(sp.date, manilaDateString(new Date()));
  const range = periodRange(period, date);
  const venues = await getOwnerVenueCourts(userId);
  const venue = venues.find((v) => v.id === sp.venue);
  const lines = await getSaleLines(userId, range, venue?.id);
  const t = totals(lines);

  const query = (p: Period, day = date) => new URLSearchParams({ period: p, date: day, ...(venue && { venue: venue.id }) }).toString();
  const figures = [
    { label: "Paid", value: peso(t.paid) },
    { label: "Unpaid", value: peso(t.unpaid) },
    { label: "Upcoming", value: peso(t.upcoming) },
    ...(t.sheet > 0 ? [{ label: "Google Sheets (upcoming)", value: peso(t.sheet) }] : []),
  ];

  return (
    <div className="space-y-4">
      <LiveBookings />
      <LinkTabs variant="underline"
        label="Report period"
        items={PERIODS.map((p) => ({ href: `/owner/sales?${query(p)}`, label: PERIOD_LABELS[p], active: p === period }))}
      />

      <form
        method="get"
        action="/owner/sales"
        className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-surface p-4 shadow-sm"
      >
        <input type="hidden" name="period" value={period} />
        {venues.length > 1 && (
          <div className="min-w-48 flex-1 sm:flex-none">
            <Label htmlFor="sales-venue">Venue</Label>
            <AutoSubmitSelect id="sales-venue" name="venue" defaultValue={venue?.id ?? ""}>
              <option value="">All venues</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </AutoSubmitSelect>
          </div>
        )}
        <div>
          <Label htmlFor="sales-date">{period === "day" ? "Date" : `Any date in the ${period}`}</Label>
          <AutoSubmitDate key={date} id="sales-date" name="date" defaultValue={date} className="min-h-11 rounded-xl border border-border bg-surface px-3 text-base" />
        </div>
        <noscript>
          <Button type="submit" variant="secondary">
            Show
          </Button>
        </noscript>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{range.label}</h2>
          <div className="flex gap-4 text-sm font-semibold">
            <Link href={`/owner/sales?${query(period, addDaysToDateString(range.from, -1))}`} className="inline-flex min-h-11 items-center text-primary">
              ‹ Previous {period}
            </Link>
            <Link href={`/owner/sales?${query(period, range.to)}`} className="inline-flex min-h-11 items-center text-primary">
              Next {period} ›
            </Link>
          </div>
          <p className="text-sm text-muted">
            {venue?.name ?? "All venues"} · {t.bookings} {t.bookings === 1 ? "booking" : "bookings"} · {t.hours}{" "}
            {t.hours === 1 ? "hour" : "hours"}
          </p>
        </div>
        {/* A plain link: the route sends a file, not a page. */}
        <LinkButton external href={`/owner/sales/export?${query(period)}`} download>
          Download Excel report
        </LinkButton>
      </div>

      <Card>
        <p className="text-sm text-muted">Total sales</p>
        <p className="text-3xl font-bold tabular-nums">{peso(t.total)}</p>
        {t.total > 0 && <p className="text-xs text-muted">{peso(t.paid)} paid so far</p>}
      </Card>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {figures.map((f) => (
          <Card key={f.label}>
            <dt className="text-xs text-muted">{f.label}</dt>
            <dd className="text-xl font-bold tabular-nums">{f.value}</dd>
          </Card>
        ))}
      </dl>

      {lines.length === 0 ? (
        <Card className="text-center text-sm text-muted">No bookings in this period.</Card>
      ) : (
        <EditorSection id="by-court" icon="court" title="Sales by court">
          <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Sales by court</caption>
            <thead className="text-left text-xs text-muted">
              <tr>
                <th scope="col" className="py-1 pr-3">
                  Court
                </th>
                <th scope="col" className="px-3 py-1 text-right">
                  Bookings
                </th>
                <th scope="col" className="px-3 py-1 text-right">
                  Hours
                </th>
                <th scope="col" className="py-1 pl-3 text-right">
                  Sales
                </th>
              </tr>
            </thead>
            <tbody>
              {byCourt(lines).map((g) => (
                <tr key={g.label} className="border-t border-border">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    {g.label}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">{g.bookings}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{g.hours}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{peso(g.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </EditorSection>
      )}

      <p className="max-w-prose text-pretty text-xs text-muted">
        Sales count on the day each booking starts. Google Sheets
        reservations are priced from your court rates; payment for them isn&apos;t recorded. Requests, cancellations,
        no-shows and venue-hosted Open Play add nothing. Walk-ins count as paid once played.
      </p>
    </div>
  );
}

export default function OwnerSalesPage(props: PageProps<"/owner/sales">) {
  return (
    <div className="space-y-4">
      <PageHeader title="Sales" description="Track your earnings and download a report." />
      <Suspense fallback={<PageSkeleton />}>
        <SalesContent {...props} />
      </Suspense>
    </div>
  );
}
