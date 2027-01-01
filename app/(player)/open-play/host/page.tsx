import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { HowOpenPlayWorks } from "@/components/open-play/HowOpenPlayWorks";
import { Alert } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { requireUser } from "@/lib/auth/guards";
import { getMyBookings } from "@/lib/bookings/queries";
import { effectiveStatus, playerTimeLabel } from "@/lib/bookings/status";
import { canHostOpenPlay } from "@/lib/open-play/display";
import { getSessionForBooking } from "@/lib/open-play/queries";

export const metadata: Metadata = { title: "Host Open Play" };

async function Choices() {
  const { userId, profile } = await requireUser("/open-play/host");
  const now = new Date();
  const bookings = await getMyBookings(userId, "upcoming");
  const eligible = bookings.filter((b) =>
    canHostOpenPlay(effectiveStatus(b.status, b.respond_by, now), b.starts_at, b.is_open_play, now),
  );
  // Bookings already open to players, so the empty state doesn't say to book first.
  const hosted = eligible.length
    ? []
    : (
        await Promise.all(bookings.filter((b) => b.is_open_play).map((b) => getSessionForBooking(b.id)))
      ).filter((s) => s !== null && s.status !== "cancelled");
  const isOwner = profile.role === "owner";
  if (profile.is_suspended) {
    return <Alert tone="warning">Your account is suspended, so you can&apos;t host Open Play right now.</Alert>;
  }
  const pending = bookings.some((b) => effectiveStatus(b.status, b.respond_by, now) === "pending");

  return (
    <div className="space-y-4">
      {isOwner && (
        <Card className="space-y-2">
          <p className="text-sm">Hosting on your own court? Book it and open it to players in one step.</p>
          <LinkButton href="/owner/open-play">Host on my court</LinkButton>
        </Card>
      )}
      {eligible.length > 0 ? (
        <>
        <p className="text-muted">{isOwner ? "Or open one of your own bookings." : "Pick a confirmed booking to open to other players."}</p>
        <ul className="space-y-3">
          {eligible.map((b) => (
            <li key={b.id}>
              <Link href={`/bookings/${b.id}?host=1#host`} className="block rounded-card border border-border bg-surface p-4 hover:bg-primary-light">
                <p className="text-lg font-semibold">{playerTimeLabel(b.starts_at, b.ends_at, now)}</p>
                <p className="text-sm text-muted">
                  {b.court.venue.name} · {b.court.name}
                </p>
                <p className="mt-1 text-sm font-semibold text-primary">Host from this booking →</p>
              </Link>
            </li>
          ))}
        </ul>
        </>
      ) : hosted.length > 0 ? (
        <Card className="space-y-2">
          <p className="font-medium">Your bookings are already open to players.</p>
          <ul>
            {hosted.map((s) => (
              <li key={s!.id}>
                <Link href={`/open-play/${s!.id}`} className="inline-flex min-h-11 items-center font-semibold text-primary hover:underline">
                  {s!.title} →
                </Link>
              </li>
            ))}
          </ul>
          <LinkButton href="/venues" variant="secondary">
            Book another court
          </LinkButton>
        </Card>
      ) : isOwner && !pending ? null : (
        <Card className="space-y-3 text-center">
          <p className="font-medium">No booking is ready to host yet.</p>
          <p className="text-pretty text-sm text-muted">
            {pending
              ? "You can host once the venue confirms your request."
              : "Book a court first, then come back to open it to players."}
          </p>
          <LinkButton href={pending ? "/bookings" : "/venues"} className="mx-auto">
            {pending ? "See my bookings" : "Find a court"}
          </LinkButton>
        </Card>
      )}
    </div>
  );
}

export default function HostOpenPlayPage() {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/open-play" className="inline-flex min-h-11 items-center text-sm font-semibold text-primary hover:underline">
        ← All Open Play
      </Link>
      <h1 className="text-2xl font-bold">Host Open Play</h1>
      <Suspense fallback={<PageSkeleton />}>
        <Choices />
      </Suspense>
      <HowOpenPlayWorks />
    </div>
  );
}
