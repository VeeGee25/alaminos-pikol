import { z } from "zod";
import { getSessionProfile } from "@/lib/auth/guards";
import { getMyBooking } from "@/lib/bookings/queries";
import { effectiveStatus } from "@/lib/bookings/status";

/** iCalendar text values escape these, and can't hold raw line breaks. */
const text = (value: string) => value.replace(/[\\;,]/g, "\\$&").replace(/\r?\n/g, "\\n");
const stamp = (at: string | Date) => new Date(at).toISOString().replace(/[-:]|\.\d{3}/g, "");

/** A confirmed booking as a calendar file, for phones that don't use Google Calendar. */
export async function GET(_request: Request, { params }: RouteContext<"/bookings/[id]/calendar">) {
  const { id } = await params;
  const session = await getSessionProfile();
  const booking = session && z.guid().safeParse(id).success ? await getMyBooking(id, session.userId) : null;
  const status = booking && effectiveStatus(booking.status, booking.respond_by);
  if (!booking || (status !== "accepted" && status !== "auto_accepted")) return new Response("Not found", { status: 404 });

  const venue = booking.court.venue;
  const body = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Alaminos Pikol//Bookings//EN",
    "BEGIN:VEVENT",
    `UID:${booking.id}@alaminos-pikol`,
    `DTSTAMP:${stamp(booking.created_at)}`,
    `DTSTART:${stamp(booking.starts_at)}`,
    `DTEND:${stamp(booking.ends_at)}`,
    `SUMMARY:${text(`Pickleball: ${booking.court.name}, ${venue.name}`)}`,
    `LOCATION:${text([venue.name, venue.address, venue.barangay].filter(Boolean).join(", "))}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");

  return new Response(body, {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'attachment; filename="pickleball.ics"',
    },
  });
}
