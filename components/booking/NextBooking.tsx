import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { getSessionProfile } from "@/lib/auth/guards";
import { getBookingsToPay, getMyBookings } from "@/lib/bookings/queries";
import { playerTimeLabel } from "@/lib/bookings/status";
import { cn } from "@/lib/cn";
import { peso } from "@/lib/schedule";

/** Home: a signed-in player's payment due, or else their next game. Nothing for everyone else. */
export async function NextBooking() {
  const session = await getSessionProfile();
  if (!session) return null;
  // The banner is a shortcut: if the lookup fails, the home page still loads without it.
  const found = await Promise.all([getBookingsToPay(session.userId), getMyBookings(session.userId, "upcoming")]).catch(() => null);
  if (!found) return null;
  const [toPay, upcoming] = found;
  const booking = toPay[0] ?? upcoming[0];
  if (!booking) return null;
  const due = !!toPay[0];
  // Only GCash can be paid from the booking page; cash is settled at the venue.
  const payHere = due && booking.payment_method === "gcash_qr";
  return (
    // The hero below shortens by this banner's height (see Hero).
    <div data-next-booking className="relative z-[2] py-3">
      <Container>
        <Link
          href={`/bookings/${booking.id}`}
          className={cn(
            "flex items-center gap-3 rounded-card border bg-surface p-3 shadow-sm transition-colors hover:border-primary",
            due ? "border-pending/30" : "border-border",
          )}
        >
          <span
            className={cn(
              "grid h-10 w-10 shrink-0 place-items-center rounded-xl",
              due ? "bg-pending-soft text-pending" : "bg-primary-light text-primary",
            )}
          >
            <Icon name={due ? "wallet" : "calendar"} className="h-5 w-5" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-sm font-bold tabular-nums">
              {due ? `${peso(booking.total_amount)} to pay` : "Your next game"}
            </span>
            <span className="block truncate text-sm text-muted">
              {playerTimeLabel(booking.starts_at, booking.ends_at)} · {booking.court.venue.name}
            </span>
          </span>
          {payHere ? (
            <span className="shrink-0 rounded-full bg-primary px-4 py-2 text-sm font-semibold text-on-primary">Pay</span>
          ) : (
            <Icon name="chevronRight" className="h-5 w-5 shrink-0 text-muted" />
          )}
        </Link>
      </Container>
    </div>
  );
}
