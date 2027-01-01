import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { AutoSubmitSelect } from "@/components/owner/AutoSubmit";
import { OwnerPaymentPanel, PaymentBanner, PaymentStatusBadge } from "@/components/payments/PaymentCards";
import { Button, LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { Label } from "@/components/ui/Label";
import { requireRole } from "@/lib/auth/guards";
import { bookingTimeLabel, PAYMENT_METHOD_LABELS, bookingName } from "@/lib/bookings/status";
import { getOwnerVenueCourts } from "@/lib/closures/queries";
import { getOwnerPayments, getOwnerPaymentSummary, getOwnerUnpaid, signProofUrls, type PaymentTab } from "@/lib/payments/queries";
import { peso } from "@/lib/schedule";
import { formatPhMobile } from "@/lib/validators/profile";
import { PageHeader } from "@/components/owner/PageHeader";

export const metadata: Metadata = { title: "Payments" };

const TABS: Array<{ id: PaymentTab; label: string; empty: string }> = [
  { id: "review", label: "To review", empty: "No payment proofs waiting. Players' GCash proofs show up here." },
  { id: "unpaid", label: "Unpaid", empty: "No unpaid past bookings." },
  { id: "no_show", label: "No-shows", empty: "No no-shows." },
  { id: "paid", label: "Paid", empty: "No paid bookings yet." },
];

/** How many cards to show at first, and to add each time. */
const STEP = 50;

const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : "");

async function PaymentsContent({ searchParams }: PageProps<"/owner/payments">) {
  const { userId } = await requireRole("owner", "/owner/payments");
  const sp = await searchParams;
  const q = one(sp.q).trim();
  const [summary, venues, owed] = await Promise.all([getOwnerPaymentSummary(userId), getOwnerVenueCourts(userId), getOwnerUnpaid(userId)]);
  // With no list asked for, open the one that has work waiting.
  const tab = TABS.find((t) => t.id === sp.tab) ?? TABS[summary.review === 0 && summary.unpaid > 0 ? 1 : 0];
  const venue = venues.find((v) => v.id === sp.venue);
  const all = await getOwnerPayments(userId, tab.id, { venueId: venue?.id, q });
  const show = Math.max(STEP, Number(one(sp.show)) || 0);
  const bookings = all.slice(0, show);
  const counts: Partial<Record<PaymentTab, number>> = { review: summary.review, unpaid: summary.unpaid };
  const proofs = await signProofUrls(
    bookings.flatMap((b) =>
      (b.payment_status === "proof_submitted" || b.payment_status === "paid") && b.payment_submitted_at && b.payment_proof_path
        ? [b.payment_proof_path]
        : [],
    ),
  );
  const now = new Date();
  const filters = { ...(venue && { venue: venue.id }), ...(q && { q }) };
  const href = (id: PaymentTab, extra: Record<string, string> = {}) =>
    `/owner/payments?${new URLSearchParams({ tab: id, ...filters, ...extra })}`;
  const returnTo = href(tab.id, show > STEP ? { show: String(show) } : {});

  // The booking an action was just taken on, so the message can name it.
  let done: { label: string; href: string } | undefined;
  if (sp.payment && one(sp.b)) {
    const [paid, unpaid, noShow, review] = await Promise.all(
      (["paid", "unpaid", "no_show", "review"] as const).map((id) => getOwnerPayments(userId, id)),
    );
    const b = [...paid, ...unpaid, ...noShow, ...review].find((x) => x.id === one(sp.b));
    if (b) done = { label: `${peso(b.total_amount)} from ${bookingName(b)}`, href: `/owner/bookings/${b.id}` };
  }

  // A total for the list in view: what is owed, or what is waiting.
  const sum = all.reduce((cents, b) => cents + Math.round(Number(b.total_amount) * 100), 0) / 100;

  return (
    <div className="space-y-4">
      <LiveBookings />
      <PaymentBanner value={sp.payment} detail={done} />
      <LinkTabs variant="underline" label="Payment lists" items={TABS.map((t) => ({ href: href(t.id), label: t.label, active: t.id === tab.id, count: counts[t.id] || undefined }))} />

      <Form action="/owner/payments" scroll={false} role="search" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="tab" value={tab.id} />
        <div className="min-w-48 flex-1">
          <Label htmlFor="payment-search">Player name or reference</Label>
          <Input key={q} id="payment-search" type="search" name="q" defaultValue={q} />
        </div>
        {venues.length > 1 && (
          <div className="min-w-44">
            <Label htmlFor="payment-venue">Venue</Label>
            <AutoSubmitSelect key={venue?.id ?? ""} id="payment-venue" name="venue" defaultValue={venue?.id ?? ""}>
              <option value="">All venues</option>
              {venues.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </AutoSubmitSelect>
          </div>
        )}
        <Button type="submit" variant="secondary">
          Search
        </Button>
      </Form>

      {all.length > 0 && tab.id !== "paid" && (
        <p className="text-sm font-semibold tabular-nums">
          {peso(sum)} {tab.id === "review" ? "to check" : tab.id === "unpaid" ? "unpaid" : "in no-shows"} from {all.length}{" "}
          {all.length === 1 ? "booking" : "bookings"}
        </p>
      )}

      {all.length === 0 ? (
        <Card className="text-center text-sm text-muted">
          {q || venue ? "Nothing matches. " : `${tab.empty} `}
          <Link
            href={
              q || venue
                ? `/owner/payments?tab=${tab.id}`
                : tab.id === "paid"
                  ? "/owner/sales"
                  : href(tab.id === "review" && summary.unpaid > 0 ? "unpaid" : "paid")
            }
            className="inline-flex min-h-11 items-center font-semibold text-primary"
          >
            {q || venue
              ? "Clear the search"
              : tab.id === "paid"
                ? "See Sales"
                : tab.id === "review" && summary.unpaid > 0
                  ? "See unpaid bookings"
                  : "See paid bookings"}
          </Link>
        </Card>
      ) : (
        <ul className="space-y-3">
          {bookings.map((b) => {
            const balance = tab.id === "unpaid" ? owed.byPlayer[b.booked_by] : undefined;
            const name = bookingName(b);
            const mobile = b.player?.mobile_number;
            const time = bookingTimeLabel(b.starts_at, b.ends_at);
            const reminder = `Hi ${name}, a reminder to pay ${peso(b.total_amount)} for ${time} at ${b.court.venue.name}. Thank you!`;
            return (
              <li key={b.id}>
                <article className="space-y-3 rounded-card border border-border bg-surface p-4">
                  <div className="flex items-start justify-between gap-3">
                    <Link href={`/owner/bookings/${b.id}`} className="group block min-h-11 min-w-0">
                      <span className="block font-semibold group-hover:underline">{time}</span>
                      <span className="block text-sm text-muted">
                        {b.court.venue.name} · {b.court.name}
                      </span>
                      <span className="block text-sm font-semibold text-primary">View booking</span>
                    </Link>
                    <p className="shrink-0 text-xl font-bold tabular-nums">{peso(b.total_amount)}</p>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="min-w-0 text-sm">
                      <span className="font-medium">{name}</span> · {PAYMENT_METHOD_LABELS[b.payment_method]}
                    </p>
                    <PaymentStatusBadge status={b.payment_status} noShow={b.is_no_show} />
                  </div>
                  {balance && balance.count > 1 && (
                    <p className="text-sm font-semibold text-pending">
                      Owes {peso(balance.total)} across {balance.count} bookings
                    </p>
                  )}
                  <OwnerPaymentPanel
                    booking={b}
                    now={now}
                    returnTo={returnTo}
                    proofUrl={b.payment_proof_path ? proofs[b.payment_proof_path] : undefined}
                  />
                  {mobile && (
                    <div className="flex flex-wrap gap-1">
                      <LinkButton external href={`tel:${mobile}`} variant="ghost" className="px-3">
                        Call {formatPhMobile(mobile)}
                      </LinkButton>
                      {tab.id === "unpaid" && (
                        <LinkButton external href={`sms:${mobile}?body=${encodeURIComponent(reminder)}`} variant="ghost" className="px-3">
                          Text a reminder
                        </LinkButton>
                      )}
                    </div>
                  )}
                </article>
              </li>
            );
          })}
        </ul>
      )}
      {all.length > bookings.length && (
        <div className="space-y-2 text-center">
          <p className="text-xs text-muted">
            Showing {bookings.length} of {all.length}.
          </p>
          <LinkButton href={href(tab.id, { show: String(show + STEP) })} scroll={false} variant="secondary">
            Load more
          </LinkButton>
        </div>
      )}
    </div>
  );
}

export default function OwnerPaymentsPage(props: PageProps<"/owner/payments">) {
  return (
    <div className="space-y-4">
      <PageHeader
        title="Payments"
        description="Players pay after their game: by GCash (they send proof here) or in cash at the venue (mark it paid)."
      />
      <Suspense fallback={<PageSkeleton />}>
        <PaymentsContent {...props} />
      </Suspense>
    </div>
  );
}
