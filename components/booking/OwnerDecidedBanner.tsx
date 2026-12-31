import { DecidedBanner } from "@/components/booking/BookingBits";
import { requireRole } from "@/lib/auth/guards";
import { getOwnerBooking } from "@/lib/bookings/queries";
import { bookingTimeLabel } from "@/lib/bookings/status";

/** The decision banner, naming which booking it was about. */
export async function OwnerDecidedBanner({ value, booking }: { value: string | string[] | undefined; booking: string | string[] | undefined }) {
  if (!value) return null;
  const { userId } = await requireRole("owner", "/owner");
  // A made-up id just leaves the banner unnamed.
  const found = typeof booking === "string" && /^[0-9a-f-]{36}$/i.test(booking) ? await getOwnerBooking(booking, userId) : null;
  return (
    <DecidedBanner
      value={value}
      detail={found ? `${found.player?.full_name ?? "Player"}, ${bookingTimeLabel(found.starts_at, found.ends_at)}` : undefined}
    />
  );
}
