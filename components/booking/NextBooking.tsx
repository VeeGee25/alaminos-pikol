import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { getSessionProfile } from "@/lib/auth/guards";
import { getBookingsToPay, getMyBookings } from "@/lib/bookings/queries";
import { playerTimeLabel } from "@/lib/bookings/status";
import { peso } from "@/lib/schedule";

/** Home: a signed-in player's payment due, or else their next game. Nothing for everyone else. */
export async function NextBooking() {
  const session = await getSessionProfile();
  if (!session) return null;
  const [toPay, upcoming] = await Promise.all([getBookingsToPay(session.userId), getMyBookings(session.userId, "upcoming")]);
  const booking = toPay[0] ?? upcoming[0];
  if (!booking) return null;
  return (
    <Container className="relative z-[2] pt-3">
      <Link
        href={`/bookings/${booking.id}`}
        className="flex min-h-14 items-center gap-3 rounded-card border border-border bg-surface px-4 py-3 hover:border-primary"
      >
        <Icon name={toPay[0] ? "wallet" : "calendar"} className="h-6 w-6 shrink-0 text-primary" />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold">
            {toPay[0] ? `To pay: ${peso(booking.total_amount)}` : "Your next game"}
          </span>
          <span className="block truncate text-sm text-muted">
            {playerTimeLabel(booking.starts_at, booking.ends_at)} · {booking.court.venue.name}
          </span>
        </span>
        <Icon name="arrowRight" className="h-5 w-5 shrink-0 text-muted" />
      </Link>
    </Container>
  );
}
