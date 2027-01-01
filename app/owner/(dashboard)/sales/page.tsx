import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Fragment, Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Label } from "@/components/ui/Label";
import { AutoSubmitDate, AutoSubmitSelect } from "@/components/owner/AutoSubmit";
import { DownloadReport } from "@/components/owner/DownloadReport";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import {
  byCourt,
  byDate,
  parseDate,
  parsePeriod,
  PERIOD_LABELS,
  periodRange,
  PERIODS,
  totals,
  type Group,
  type Period,
} from "@/lib/owner/sales";
import { getSaleLines } from "@/lib/owner/sales-queries";
import { getOwnerPaymentSummary, getOwnerUnpaid } from "@/lib/payments/queries";
import { peso } from "@/lib/schedule";
import { addDaysToDateString, manilaDateString } from "@/lib/time";
import { PageHeader } from "@/components/owner/PageHeader";
import { EditorSection } from "@/components/owner/EditorSection";

export const metadata: Metadata = { title: "Sales" };

/** The months or years to pick from, newest first, always including the one shown. */
function periodChoices(period: "month" | "year", shown: string, today: string) {
  const current = periodRange(period, today).from;
  const values = new Set([periodRange(period, shown).from]);
  const year = Number(current.slice(0, 4));
  const month = Number(current.slice(5, 7));
  const count = period === "month" ? 36 : 6;
  // One step ahead, for bookings already made.
  for (let i = -1; i < count; i++) {
    const d = period === "month" ? new Date(Date.UTC(year, month - 1 - i, 1)) : new Date(Date.UTC(year - i, 0, 1));
    values.add(d.toISOString().slice(0, 10));
  }
  return [...values].sort().reverse().map((value) => ({ value, label: periodRange(period, value).label }));
}

function BreakdownTable({ label, first, groups }: { label: string; first: string; groups: Array<{ heading?: string; rows: Group[] }> }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm" aria-label={label}>
        <thead className="text-left text-xs text-muted">
          <tr>
            <th scope="col" className="py-1 pr-3">
              {first}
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
          {groups.map((g) => (
            <Fragment key={g.heading ?? ""}>
              {g.heading && (
                <tr className="border-t border-border">
                  <th scope="colgroup" colSpan={4} className="pt-3 text-left text-xs font-semibold text-muted">
                    {g.heading}
                  </th>
                </tr>
              )}
              {g.rows.map((r) => (
                <tr key={r.label} className="border-t border-border">
                  <th scope="row" className="py-2 pr-3 text-left font-medium">
                    {r.label}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">{r.bookings}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{r.hours}</td>
                  <td className="py-2 pl-3 text-right tabular-nums">{peso(r.total)}</td>
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

async function SalesContent({ searchParams }: PageProps<"/owner/sales">) {
  const { userId } = await requireRole("owner", "/owner/sales");
  const sp = await searchParams;
  const period = parsePeriod(sp.period ?? "month");
  const today = manilaDateString(new Date());
  const date = parseDate(sp.date, today);
  const range = periodRange(period, date);
  const venues = await getOwnerVenueCourts(userId);
  const venue = venues.find((v) => v.id === sp.venue);
  const [lines, owed, summary] = await Promise.all([
    getSaleLines(userId, range, venue?.id),
    getOwnerUnpaid(userId),
    getOwnerPaymentSummary(userId),
  ]);
  const t = totals(lines);

  const query = (p: Period, day = date) => new URLSearchParams({ period: p, date: day, ...(venue && { venue: venue.id }) }).toString();
  const previous = `/owner/sales?${query(period, addDaysToDateString(range.from, -1))}`;
  const figures = [
    {
      label: "Unpaid",
      value: peso(t.unpaid),
      note: t.review > 0 ? `${peso(t.review)} waiting for your review` : undefined,
      href: t.unpaid > 0 ? "/owner/payments" : undefined,
    },
    { label: "Upcoming", value: peso(t.upcoming) },
    ...(t.sheet > 0 ? [{ label: "Google Sheets (upcoming)", value: peso(t.sheet) }] : []),
    { label: "Booked value", value: peso(t.total) },
  ];
  // By venue, so a phone doesn't repeat the venue name on every row.
  const names = [...new Set(lines.map((l) => l.venueName))].sort();
  const courts = names.map((name) => ({
    heading: names.length > 1 ? name : undefined,
    rows: byCourt(lines.filter((l) => l.venueName === name)).map((g) => ({ ...g, label: g.label.slice(name.length + 3) })),
  }));

  return (
    <div className="space-y-4">
      <LiveBookings />
      <LinkTabs variant="underline"
        label="Report period"
        items={PERIODS.map((p) => ({ href: `/owner/sales?${query(p)}`, label: PERIOD_LABELS[p], active: p === period }))}
      />

      {/* next/form changes the filters without reloading the page. */}
      <Form action="/owner/sales" scroll={false} className="flex flex-wrap items-end gap-3 rounded-card border border-border bg-surface p-4 shadow-sm">
        <input type="hidden" name="period" value={period} />
        {venues.length > 1 && (
          <div className="min-w-48 flex-1 sm:flex-none">
            <Label htmlFor="sales-venue">Venue</Label>
            <AutoSubmitSelect key={venue?.id ?? ""} id="sales-venue" name="venue" defaultValue={venue?.id ?? ""}>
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
          <Label htmlFor="sales-date">
            {period === "day" ? "Date" : period === "week" ? "Any date in the week" : PERIOD_LABELS[period]}
          </Label>
          {period === "month" || period === "year" ? (
            <AutoSubmitSelect key={range.from} id="sales-date" name="date" defaultValue={range.from}>
              {periodChoices(period, date, today).map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </AutoSubmitSelect>
          ) : (
            <AutoSubmitDate key={date} id="sales-date" name="date" defaultValue={date} className="min-h-11 rounded-xl border border-field bg-surface px-3 text-base" />
          )}
        </div>
        <noscript>
          <Button type="submit" variant="secondary">
            Show
          </Button>
        </noscript>
      </Form>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-semibold">{range.label}</h2>
          <div className="flex gap-4 text-sm font-semibold">
            <Link href={previous} className="inline-flex min-h-11 items-center text-primary">
              ‹ Previous {period}
            </Link>
            <Link href={`/owner/sales?${query(period, range.to)}`} className="inline-flex min-h-11 items-center text-primary">
              Next {period} ›
            </Link>
          </div>
          <p className="text-sm text-muted">
            {venue?.name ?? "All venues"} · {t.bookings} {t.bookings === 1 ? "booking" : "bookings"} · {t.hours}{" "}
            {t.hours === 1 ? "hour" : "hours"}
            {t.noAmount > 0 && ` · ${t.noAmount} with no amount (no-show or Open Play)`}
          </p>
        </div>
        <DownloadReport href={`/owner/sales/export?${query(period)}`} />
      </div>

      {/* Owed money doesn't end with the month, so it shows whatever period is open. */}
      {(owed.total > 0 || summary.review > 0) && (
        <Link href="/owner/payments" className="flex min-h-11 flex-wrap items-center gap-x-2 rounded-xl border border-border bg-surface px-4 py-2 text-sm">
          <span>
            Across all dates:{" "}
            {[
              owed.total > 0 && `${peso(owed.total)} unpaid`,
              summary.review > 0 && `${summary.review} ${summary.review === 1 ? "proof" : "proofs"} to review`,
            ]
              .filter(Boolean)
              .join(" · ")}
          </span>
          <span className="font-semibold text-primary">Open Payments</span>
        </Link>
      )}

      {lines.length === 0 ? (
        <Card className="text-center text-sm text-muted">
          No bookings in this period.{" "}
          <Link href={previous} className="inline-flex min-h-11 items-center font-semibold text-primary">
            See the previous {period}
          </Link>
        </Card>
      ) : (
        <>
          <Card>
            <p className="text-sm text-muted">Money received</p>
            <p className="text-3xl font-bold tabular-nums">{peso(t.paid)}</p>
            {t.unrecorded > 0 && (
              <p className="text-xs text-muted">
                Includes {peso(t.unrecorded)} from played Google Sheets and walk-in reservations, where no payment was recorded.
              </p>
            )}
          </Card>

          <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {figures.map((f) => (
              <Card key={f.label}>
                <dt className="text-xs text-muted">{f.label}</dt>
                <dd className="text-xl font-bold tabular-nums">{f.value}</dd>
                {f.note && <dd className="text-xs text-muted">{f.note}</dd>}
                {f.href && (
                  <dd>
                    <Link href={f.href} className="inline-flex min-h-11 items-center text-sm font-semibold text-primary">
                      See payments
                    </Link>
                  </dd>
                )}
              </Card>
            ))}
          </dl>

          {period !== "day" && (
            <EditorSection id="by-date" icon="calendar" title={period === "year" ? "Sales by month" : "Sales by day"}>
              <BreakdownTable
                label={period === "year" ? "Sales by month" : "Sales by day"}
                first={period === "year" ? "Month" : "Day"}
                groups={[{ rows: byDate(lines, period) }]}
              />
            </EditorSection>
          )}

          <EditorSection id="by-court" icon="court" title="Sales by court">
            <BreakdownTable label="Sales by court" first="Court" groups={courts} />
          </EditorSection>
        </>
      )}

      <p className="max-w-[65ch] text-pretty text-xs text-muted">
        Sales count on the day each booking starts. Google Sheets reservations are priced from your court rates. Played
        Sheets and walk-in reservations count as received, though no payment is recorded for them. Requests,
        cancellations, no-shows and venue-hosted Open Play add nothing.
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
