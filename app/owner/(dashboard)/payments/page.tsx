import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { LinkTabs } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { OwnerPaymentPanel, PaymentBanner, PaymentStatusBadge } from "@/components/payments/PaymentCards";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { bookingTimeLabel, PAYMENT_METHOD_LABELS } from "@/lib/bookings/status";
import { getOwnerPayments, getOwnerPaymentSummary, signProofUrls, type PaymentTab } from "@/lib/payments/queries";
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

async function PaymentsContent({ searchParams }: PageProps<"/owner/payments">) {
  const { userId } = await requireRole("owner", "/owner/payments");
  const { tab: raw, payment } = await searchParams;
  const tab = TABS.find((t) => t.id === raw) ?? TABS[0];
  const [bookings, summary] = await Promise.all([getOwnerPayments(userId, tab.id), getOwnerPaymentSummary(userId)]);
  const counts: Partial<Record<PaymentTab, number>> = { review: summary.review, unpaid: summary.unpaid };
  const proofs = await signProofUrls(
    bookings.flatMap((b) => (b.payment_status === "proof_submitted" && b.payment_proof_path ? [b.payment_proof_path] : [])),
  );
  const now = new Date();
  const href = (id: PaymentTab) => (id === "review" ? "/owner/payments" : `/owner/payments?tab=${id}`);

  return (
    <div className="space-y-4">
      <LiveBookings />
      <PaymentBanner value={payment} />
      <LinkTabs variant="underline" label="Payment lists" items={TABS.map((t) => ({ href: href(t.id), label: t.label, active: t.id === tab.id, count: counts[t.id] || undefined }))} />
      {bookings.length === 0 ? (
        <Card className="text-center text-sm text-muted">{tab.empty}</Card>
      ) : (
        <ul className="space-y-3">
          {bookings.map((b) => (
            <li key={b.id}>
              <article className="space-y-3 rounded-card border border-border bg-surface p-4">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/owner/bookings/${b.id}`} className="font-semibold hover:underline">
                      {bookingTimeLabel(b.starts_at, b.ends_at)}
                    </Link>
                    <p className="text-sm text-muted">
                      {b.court.venue.name} · {b.court.name}
                    </p>
                  </div>
                  <PaymentStatusBadge status={b.payment_status} />
                </div>
                <p className="text-sm">
                  <span className="font-medium">{b.player?.full_name ?? "Player"}</span>
                  {b.player?.mobile_number && (
                    <>
                      {" · "}
                      <a href={`tel:${b.player.mobile_number}`} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
                        {formatPhMobile(b.player.mobile_number)}
                      </a>
                    </>
                  )}
                  {" · "}
                  <span className="font-semibold">{peso(b.total_amount)}</span> · {PAYMENT_METHOD_LABELS[b.payment_method]}
                </p>
                <OwnerPaymentPanel
                  booking={b}
                  now={now}
                  returnTo={href(tab.id)}
                  proofUrl={b.payment_proof_path ? proofs[b.payment_proof_path] : undefined}
                />
              </article>
            </li>
          ))}
        </ul>
      )}
      {bookings.length === 100 && <p className="text-center text-xs text-muted">Showing the latest 100.</p>}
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
