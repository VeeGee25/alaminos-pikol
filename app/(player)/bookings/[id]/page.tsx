import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { BookingStatusBadge, PriceBreakdown } from "@/components/booking/BookingBits";
import { LiveBookings } from "@/components/booking/LiveBookings";
import { ResponseCountdown } from "@/components/booking/ResponseCountdown";
import { Alert } from "@/components/ui/Alert";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/guards";
import { getMyBooking } from "@/lib/bookings/queries";
import {
  bookingTimeLabel,
  effectiveStatus,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_LABELS,
} from "@/lib/bookings/status";
import { formatManila } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";

export const metadata: Metadata = { title: "Booking" };

type Props = PageProps<"/bookings/[id]">;

async function BookingDetail({ params, searchParams }: Props) {
  const { id } = await params;
  const { userId } = await requireUser(`/bookings/${id}`);
  if (!z.guid().safeParse(id).success) notFound();
  const booking = await getMyBooking(id, userId);
  if (!booking) notFound();
  const { new: isNew } = await searchParams;

  const now = new Date();
  const status = effectiveStatus(booking.status, booking.respond_by, now);
  const venue = booking.court.venue;
  const ended = new Date(booking.ends_at) <= now;
  const live = status === "pending" || status === "accepted" || status === "auto_accepted";
  const cutoffAt = new Date(new Date(booking.starts_at).getTime() - venue.cancellation_cutoff_hours * 3600_000);

  return (
    <div className="space-y-5">
      <LiveBookings filter={`id=eq.${booking.id}`} />

      {isNew === "1" &&
        (status === "pending" ? (
          <Alert tone="success">Request sent. The venue has 5 minutes to respond, or it&apos;s confirmed automatically.</Alert>
        ) : live ? (
          <Alert tone="success">You&apos;re booked. See you on the court!</Alert>
        ) : null)}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-sm text-muted">{venue.name}</p>
            <h2 className="text-xl font-bold">{booking.court.name}</h2>
          </div>
          <BookingStatusBadge status={status} />
        </div>

        <p className="text-lg font-semibold">{bookingTimeLabel(booking.starts_at, booking.ends_at)}</p>

        {status === "pending" && booking.respond_by && (
          <div className="rounded-xl bg-pending-soft p-4 text-sm text-pending">
            <p className="font-semibold">
              Waiting for the venue · <ResponseCountdown respondBy={booking.respond_by} />
            </p>
            <p className="mt-1">
              The slot is held for you. If the venue doesn&apos;t respond in time, your booking is confirmed automatically.
            </p>
          </div>
        )}
        {status === "auto_accepted" && <p className="text-sm text-muted">Confirmed automatically.</p>}
        {status === "rejected" && (
          <Alert tone="error">
            <p className="font-semibold">The venue declined this request.</p>
            {booking.rejection_reason && <p className="mt-1">Reason: {booking.rejection_reason}</p>}
          </Alert>
        )}

        <PriceBreakdown breakdown={booking.price_breakdown} total={booking.total_amount} hours={booking.hours} />
      </Card>

      {live && (
        <Card className="space-y-2">
          <h2 className="font-semibold">Payment</h2>
          <p className="text-sm">
            {PAYMENT_METHOD_LABELS[booking.payment_method]} · {PAYMENT_STATUS_LABELS[booking.payment_status]}
          </p>
          <p className="text-sm text-muted">
            {booking.payment_method === "gcash_qr"
              ? ended
                ? "Send the amount to the venue's GCash and keep your screenshot. Uploading proof in the app is coming soon."
                : "You pay after your game. The venue's GCash details will show here once your booking starts."
              : "Pay the venue in cash after your game."}
          </p>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="font-semibold">Venue</h2>
        <div className="text-sm">
          <Link href={`/venues/${venue.slug}`} className="font-medium text-primary hover:underline">
            {venue.name}
          </Link>
          <p className="text-muted">
            {venue.address}, {venue.barangay}
          </p>
          {venue.contact_number && (
            <p className="mt-1">
              Contact:{" "}
              <a href={`tel:${venue.contact_number}`} className="font-medium text-primary hover:underline">
                {formatPhMobile(venue.contact_number)}
              </a>
            </p>
          )}
        </div>
        {live && !ended && (
          <div className="space-y-1 border-t border-border pt-3 text-sm">
            <p className="font-semibold">Cancellation policy</p>
            <p className="text-muted">
              {venue.cancellation_cutoff_hours === 0
                ? "Cancel any time before your booking starts."
                : `Cancel until ${formatManila(cutoffAt, "EEE, MMM d, h a")}.`}{" "}
              Cancelling in the app is coming soon. For now, contact the venue to cancel.
            </p>
            {venue.cancellation_policy_note && <p className="whitespace-pre-line text-muted">{venue.cancellation_policy_note}</p>}
          </div>
        )}
      </Card>

      <p className="text-xs text-muted">
        Booked {formatManila(booking.created_at, "MMM d, yyyy, h:mm a")} · Ref {booking.id.slice(0, 8).toUpperCase()}
      </p>
    </div>
  );
}

export default function BookingPage(props: Props) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/bookings" className="text-sm font-medium text-primary hover:underline">
        ← My bookings
      </Link>
      <Suspense fallback={<PageSkeleton />}>
        <BookingDetail {...props} />
      </Suspense>
    </div>
  );
}
