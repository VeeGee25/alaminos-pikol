import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { BookingStatusBadge, DecidedBanner, PriceBreakdown } from "@/components/booking/BookingBits";
import { DecisionForm } from "@/components/booking/DecisionForm";
import { OwnerCancelForm } from "@/components/booking/CancelForms";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerBooking } from "@/lib/bookings/queries";
import {
  CANCEL_REASON_LABELS,
  bookingTimeLabel,
  effectiveStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/bookings/status";
import { formatManila } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";

export const metadata: Metadata = { title: "Booking" };

type Props = PageProps<"/owner/bookings/[id]">;

async function OwnerBookingDetail({ params, searchParams }: Props) {
  const { id } = await params;
  const { userId } = await requireRole("owner", `/owner/bookings/${id}`);
  if (!z.guid().safeParse(id).success) notFound();
  const booking = await getOwnerBooking(id, userId);
  if (!booking) notFound();
  const { decided } = await searchParams;

  const now = new Date();
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  const cancellable = (status === "accepted" || status === "auto_accepted") && new Date(booking.ends_at) > now;
  const player = booking.player;

  return (
    <div className="space-y-5">
      <LiveBookings filter={`id=eq.${booking.id}`} />
      <DecidedBanner value={decided} />

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">
              {booking.court.venue.name} · {booking.court.name}
            </p>
            <h1 className="text-xl font-bold">{bookingTimeLabel(booking.starts_at, booking.ends_at)}</h1>
          </div>
          <BookingStatusBadge status={status} audience="owner" />
        </div>

        {status === "pending" && booking.respond_by && (
          <div className="space-y-3 rounded-xl bg-pending-soft p-4">
            <p className="text-sm font-semibold text-pending">
              Respond within <ResponseCountdown respondBy={booking.respond_by} />. After that it&apos;s accepted
              automatically.
            </p>
            <DecisionForm id={booking.id} returnTo={`/owner/bookings/${booking.id}`} />
          </div>
        )}
        {status === "rejected" && booking.rejection_reason && (
          <Alert tone="info">You rejected this request: {booking.rejection_reason}</Alert>
        )}
        {status === "cancelled_by_owner" && (
          <Alert tone="info">
            {booking.closure_id ? "Cancelled by a court closure" : "You cancelled this booking"}
            {booking.cancel_reason && ` · ${CANCEL_REASON_LABELS[booking.cancel_reason]}`}
            {booking.cancel_note && `: ${booking.cancel_note}`}
          </Alert>
        )}
        {status === "cancelled_by_player" && booking.cancelled_at && (
          <Alert tone="info">The player cancelled on {formatManila(booking.cancelled_at, "MMM d, h:mm a")}.</Alert>
        )}

        <PriceBreakdown breakdown={booking.price_breakdown} total={booking.total_amount} hours={booking.hours} />
        {cancellable && (
          <div className="space-y-2 border-t border-border pt-4">
            <p className="text-sm text-muted">
              Need to cancel? The player sees your reason. To close the court for rain or maintenance, use{" "}
              <Link href="/owner/closures" className="font-medium text-primary hover:underline">
                Closures
              </Link>{" "}
              instead; it cancels every booking in that time at once.
            </p>
            <OwnerCancelForm id={booking.id} />
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <h2 className="font-semibold">Player</h2>
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">Name</dt>
            <dd className="font-medium">{player?.full_name ?? "Player"}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Mobile</dt>
            <dd>
              {player?.mobile_number ? (
                <a href={`tel:${player.mobile_number}`} className="font-medium text-primary hover:underline">
                  {formatPhMobile(player.mobile_number)}
                </a>
              ) : (
                "—"
              )}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Payment</dt>
            <dd>
              {PAYMENT_METHOD_LABELS[booking.payment_method]} · {PAYMENT_STATUS_LABELS[booking.payment_status]}
            </dd>
          </div>
          <div>
            <dt className="text-xs text-muted">Requested</dt>
            <dd>{formatManila(booking.created_at, "MMM d, yyyy, h:mm a")}</dd>
          </div>
        </dl>
      </Card>
    </div>
  );
}

export default function OwnerBookingPage(props: Props) {
  return (
    <div className="space-y-4">
      <Link href="/owner/bookings" className="text-sm font-medium text-primary hover:underline">
        ← Bookings
      </Link>
      <Suspense fallback={<PageSkeleton />}>
        <OwnerBookingDetail {...props} />
      </Suspense>
    </div>
  );
}
