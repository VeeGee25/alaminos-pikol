import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { ShareBookingButton } from "@/components/booking/ShareBookingButton";
import { Icon } from "@/components/layout/Icon";
import { ClearQuery } from "@/components/open-play/ClearQuery";
import { OpenPlayStateBadge, SkillBadge, SpotsMeter } from "@/components/open-play/OpenPlayBits";
import { HowOpenPlayWorks } from "@/components/open-play/HowOpenPlayWorks";
import { CloseSessionForm, EditSessionForm, FocusOnMount, RemovePlayerForm, ViewerPanel } from "@/components/open-play/OpenPlayForms";
import { Alert } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getSessionProfile } from "@/lib/auth/guards";
import { getMyBooking, getMyBookings } from "@/lib/bookings/queries";
import { bookingTimeLabel, effectiveStatus, hoursLabel, playerCancelState } from "@/lib/bookings/status";
import {
  asOpenPlayState,
  googleCalendarUrl,
  isUpcomingState,
  pricePerPersonLabel,
  SKILL_HINTS,
  SKILL_LABELS,
  spotsLabel,
  viewerAction,
} from "@/lib/open-play/display";
import { getOpenPlay, getRoster, getVenueGcash, listOpenPlay, wasRemoved } from "@/lib/open-play/queries";
import { peso } from "@/lib/schedule";
import { formatManila, manilaDateString } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";
import { getVenueSummaries } from "@/lib/venues/queries";
import { directionsUrl } from "@/lib/venues/constants";

type Props = PageProps<"/open-play/[id]">;

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;
  const s = z.guid().safeParse(id).success ? await getOpenPlay(id) : null;
  if (!s) return { title: "Open Play session" };
  const title = `${s.title}, ${formatManila(s.starts_at, "EEE, MMM d")}`;
  const spots = s.state === "closed" ? "Closed to new players" : spotsLabel(s.spots_left, s.max_players);
  const description = `Open Play at ${s.venue_name} · ${bookingTimeLabel(s.starts_at, s.ends_at)} · ${spots} · ${pricePerPersonLabel(s.price_per_person)}`;
  return { title, description, openGraph: { title, description } };
}

const textLink = "inline-flex min-h-11 items-center font-semibold text-primary hover:underline";

/** Something else of the viewer's at the same time: an Open Play they're in, or a court they booked. */
async function timeClash(id: string, userId: string, startsAt: string, endsAt: string) {
  const overlaps = (a: string, b: string) => Date.parse(a) < Date.parse(endsAt) && Date.parse(b) > Date.parse(startsAt);
  const [sessions, bookings] = await Promise.all([listOpenPlay({}, { limit: 100 }), getMyBookings(userId, "upcoming")]);
  const session = sessions.find((o) => o.id !== id && (o.is_host || o.is_joined) && overlaps(o.starts_at, o.ends_at));
  if (session) return { text: "You're already in an Open Play", name: session.title, href: `/open-play/${session.id}` };
  const now = new Date();
  const booking = bookings.find((b) => {
    const status = effectiveStatus(b.status, b.respond_by, now);
    return ["pending", "accepted", "auto_accepted"].includes(status) && overlaps(b.starts_at, b.ends_at);
  });
  return booking
    ? { text: "You've booked a court", name: booking.court.venue.name, href: `/bookings/${booking.id}` }
    : undefined;
}

async function SessionDetail({ params, searchParams }: Props) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const [s, viewer, sp] = await Promise.all([getOpenPlay(id), getSessionProfile(), searchParams]);
  if (!s) notFound();

  const state = asOpenPlayState(s.state);
  const action = viewerAction(state, { signedIn: !!viewer, isHost: s.is_host, isJoined: s.is_joined });
  const upcoming = isUpcomingState(state);
  /** Not over yet: players may still be on their way. */
  const live = upcoming || state === "started";
  const inSession = s.is_host || s.is_joined;
  const suspended = !!viewer?.profile.is_suspended;
  const canSeeRoster = s.is_host || s.is_venue_owner;
  const price = Number(s.price_per_person);
  const [roster, venues, removed, hostBooking, venueGcash] = await Promise.all([
    canSeeRoster ? getRoster(id) : null,
    getVenueSummaries(),
    viewer && !inSession && upcoming ? wasRemoved(id, viewer.userId) : false,
    viewer && s.is_host && !s.is_venue_owner && upcoming ? getMyBooking(s.booking_id, viewer.userId) : null,
    s.hosted_by_venue && price > 0 ? getVenueGcash(s.venue_id) : null,
  ]);
  const canJoin = action === "join" && !removed;
  const clash = viewer && canJoin && !suspended ? await timeClash(id, viewer.userId, s.starts_at, s.ends_at) : undefined;

  const venue = venues.find((v) => v.id === s.venue_id);
  const hours = Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3600_000);
  const payee = s.hosted_by_venue ? s.venue_name : s.host_first_name;
  const howToPay = !s.hosted_by_venue
    ? "in cash or GCash. Ask the host which number to send GCash to."
    : venueGcash
      ? `in cash or GCash (${formatPhMobile(venueGcash)}).`
      : "in cash or GCash. Ask the venue for its GCash number.";
  const where = [s.venue_name, s.address, s.barangay].filter(Boolean).join(", ");
  const bookingHref = s.is_venue_owner ? `/owner/bookings/${s.booking_id}` : s.is_host ? `/bookings/${s.booking_id}` : null;
  const sameDay = `/open-play?date=${manilaDateString(new Date(s.starts_at))}`;

  // A message in the address shows only when it's true for whoever opened it.
  const justHosted = sp.hosted === "1" && s.is_host && upcoming;
  const justJoined = sp.joined === "1" && s.is_joined && !s.is_host && upcoming;
  const notice =
    sp.left === "1" && !s.is_joined
      ? state === "closed"
        ? "You left the session."
        : "You left the session. Your spot is open for someone else."
      : sp.removed === "1" && s.is_host
        ? "The player was removed and has been told."
        : null;

  const share = (
    <ShareBookingButton
      label="Share session"
      variant={s.is_host ? "accent" : "secondary"}
      text={`${s.title} at ${s.venue_name} · ${bookingTimeLabel(s.starts_at, s.ends_at)} · ${state === "closed" ? "Closed to new players" : spotsLabel(s.spots_left, s.max_players)} · ${pricePerPersonLabel(price)}`}
      url={`/open-play/${s.id}`}
    />
  );

  const payment =
    price === 0 ? (
      <p className="text-sm text-muted">It&apos;s free to join.</p>
    ) : (
      <p className="text-pretty text-sm text-muted">
        Pay <span className="font-semibold text-text">{peso(price)}</span> to {payee} after you play, {howToPay} The app
        doesn&apos;t collect it.
      </p>
    );

  // What the host can do about calling the whole thing off.
  let cancelNote = "To cancel the session, cancel the court booking; everyone who joined is notified.";
  let cancelLink: { href: string; label: string } | null = bookingHref ? { href: bookingHref, label: "Open the booking →" } : null;
  if (hostBooking) {
    const now = new Date();
    const cancel = playerCancelState(
      effectiveStatus(hostBooking.status, hostBooking.respond_by, now),
      hostBooking.starts_at,
      hostBooking.court.venue.cancellation_cutoff_hours,
      now,
    );
    if (cancel.kind === "can_cancel") {
      const until = cancel.until ? ` You can do that until ${formatManila(cancel.until, "EEE, MMM d, h a")}.` : "";
      cancelNote += until;
      cancelLink = { href: `/bookings/${s.booking_id}#cancel`, label: "Cancel session and booking →" };
    } else {
      cancelNote = `${
        cancel.kind === "no_cancellation"
          ? "This venue doesn't allow cancellations in the app."
          : "It's too late to cancel this booking in the app."
      } To call off the session, ${s.venue_contact ? "call the venue" : "ask at the venue"}, or close it to new players.`;
    }
  }

  return (
    <div className="space-y-5">
      <ClearQuery keys={["hosted", "joined", "left", "removed"]} />
      {justHosted && (
        <Alert tone="success">
          <p className="mb-2">Your Open Play is live. Share it so players can join.</p>
          {share}
        </Alert>
      )}
      {notice && (
        <FocusOnMount key={roster?.length ?? 0}>
          <Alert tone="info">{notice}</Alert>
        </FocusOnMount>
      )}
      {state === "cancelled" && (
        <Alert tone="error">
          This session was cancelled because the court booking was cancelled.
          {s.is_joined && !s.is_host ? " You don't owe anything." : ""}
        </Alert>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="min-w-0 text-balance text-2xl font-bold">{s.title}</h1>
          <div className="flex flex-wrap gap-2">
            <SkillBadge level={s.skill_level} />
            <OpenPlayStateBadge state={state} />
          </div>
        </div>
        <div>
          <p className="text-lg font-semibold">{bookingTimeLabel(s.starts_at, s.ends_at)}</p>
          <p className="text-pretty text-sm text-muted">
            {hoursLabel(hours)} · {s.venue_name}
          </p>
        </div>
        <div className="space-y-2 text-sm">
          {/* Spots only mean something while someone can still take one. */}
          {state === "open" || state === "full" ? (
            <>
              <SpotsMeter taken={s.taken} max={s.max_players} />
              <p>
                <span className="font-semibold">{spotsLabel(s.spots_left, s.max_players)}</span>
                <span className="text-muted">
                  {" "}
                  · {s.taken} going · {pricePerPersonLabel(price)}
                </span>
              </p>
            </>
          ) : (
            <p>
              <span className="font-semibold">
                {s.taken} {state === "completed" ? "played" : state === "started" ? "playing" : state === "cancelled" ? "had joined" : "going"}
              </span>
              <span className="text-muted"> · {pricePerPersonLabel(price)}</span>
            </p>
          )}
        </div>
      </Card>

      {removed && upcoming ? (
        <Alert tone="info">The host removed you from this session, so you can&apos;t rejoin.</Alert>
      ) : action === "join" && suspended ? (
        <Alert tone="warning">Your account is suspended, so you can&apos;t join Open Play right now.</Alert>
      ) : (
        <ViewerPanel
          id={s.id}
          mode={canJoin ? "join" : action === "leave" ? "leave" : "none"}
          joinLabel={`Join · ${pricePerPersonLabel(price)}`}
          closed={state === "closed"}
        >
          {canJoin ? (
            <div className="space-y-2">
              {clash && (
                <Alert tone="warning">
                  <p>{clash.text} at this time:</p>
                  <Link href={clash.href} className={`${textLink} underline`}>
                    {clash.name}
                  </Link>
                </Alert>
              )}
              <p className="text-pretty text-sm text-muted">
                Your name and mobile number go to the host and the venue, and you&apos;ll see the host&apos;s number.
                {price > 0 ? ` You pay ${payee} after you play, in cash or GCash.` : ""} You can leave any time before it starts.
              </p>
            </div>
          ) : (
            <>
              {justJoined ? (
                <FocusOnMount>
                  <h2 className="text-lg font-semibold">You&apos;re in! See you on the court.</h2>
                </FocusOnMount>
              ) : (
                <h2 className="font-semibold">You&apos;re in this session</h2>
              )}
              {payment}
            </>
          )}
        </ViewerPanel>
      )}

      {action === "login" && (
        <Card className="space-y-3">
          <p className="text-pretty text-sm text-muted">
            {price === 0 ? "It's free to join." : `${peso(price)} each, paid to ${payee} after you play.`} Joining shares your name
            and mobile number with the host and the venue.
          </p>
          <LinkButton href={`/login?next=${encodeURIComponent(`/open-play/${s.id}`)}`} size="lg" fullWidth>
            Log in or sign up to join
          </LinkButton>
        </Card>
      )}

      {s.is_joined && !s.is_host && (state === "started" || state === "completed") && (
        <Card className="space-y-2">
          <h2 className="font-semibold">{state === "started" ? "This session is on now" : "You played in this session"}</h2>
          {payment}
        </Card>
      )}

      {s.is_host && (
        <Card className="space-y-3">
          <h2 className="font-semibold">You&apos;re hosting this session</h2>
          {upcoming ? (
            <>
              <p className="text-pretty text-sm text-muted">
                Players pay you directly. Closing to new players keeps the court and everyone already in.
              </p>
              <div className="flex flex-wrap items-start gap-2">
                <CloseSessionForm
                  key={JSON.stringify([s.title, s.max_players, price, s.skill_level, s.description])}
                  id={s.id}
                  closed={state === "closed"}
                />
                <EditSessionForm
                  id={s.id}
                  closed={state === "closed"}
                  taken={s.taken}
                  courtTotal={hostBooking ? Number(hostBooking.total_amount) : undefined}
                  defaults={{
                    title: s.title,
                    max_players: s.max_players,
                    price_per_person: String(price),
                    skill_level: s.skill_level,
                    description: s.description ?? "",
                  }}
                />
              </div>
              <div className="border-t border-border pt-3">
                <p className="text-pretty text-sm text-muted">{cancelNote}</p>
                {cancelLink && (
                  <Link href={cancelLink.href} className={`${textLink} text-sm`}>
                    {cancelLink.label}
                  </Link>
                )}
              </div>
            </>
          ) : (
            <>
              <p className="text-pretty text-sm text-muted">
                {state === "cancelled"
                  ? "This session is cancelled, so nothing else is needed."
                  : price > 0
                    ? `Collect ${peso(price)} from each player.`
                    : "This session was free to join."}
              </p>
              {bookingHref && (
                <Link href={bookingHref} className={`${textLink} text-sm`}>
                  View the booking →
                </Link>
              )}
            </>
          )}
        </Card>
      )}

      {upcoming && !justHosted && <div>{share}</div>}

      {!inSession && !removed && (state === "full" || state === "closed") && (
        <Alert tone="info">
          <p>{state === "full" ? "This session is full. Spots open up if someone leaves." : "The host closed this session to new players."}</p>
          <Link href={sameDay} className={`${textLink} underline`}>
            See other sessions that day
          </Link>
        </Alert>
      )}
      {(state === "started" || state === "completed" || state === "cancelled") && (
        <LinkButton href={state === "cancelled" ? sameDay : "/open-play"} variant="secondary">
          {state === "cancelled" ? "See other sessions that day" : "See other sessions"}
        </LinkButton>
      )}

      <Card className="space-y-4">
        <h2 className="sr-only">Session details</h2>
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Where</dt>
            <dd>
              <Link href={`/venues/${s.venue_slug}`} className={`${textLink} -my-2.5 font-medium`}>
                {s.venue_name}
              </Link>
              <span className="block font-medium">{s.court_name}</span>
              <span className="block text-muted">
                {[s.address, s.barangay].filter(Boolean).join(", ")} · {s.is_indoor ? "Indoor / covered" : "Outdoor"}
                {s.has_lights ? " · Lights" : ""}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Host</dt>
            <dd>
              {s.hosted_by_venue ? `${s.venue_name} (the venue)` : s.host_first_name}
              {s.host_mobile && <span className="block tabular-nums text-muted">{formatPhMobile(s.host_mobile)}</span>}
              {!s.is_host && s.host_mobile && state !== "cancelled" && (
                <span className="mt-2 flex flex-wrap gap-2">
                  <LinkButton external href={`tel:${s.host_mobile}`} variant="secondary">
                    <Icon name="phone" className="h-4 w-4" />
                    Call the host
                  </LinkButton>
                  <LinkButton external href={`sms:${s.host_mobile}`} variant="secondary">
                    Text the host
                  </LinkButton>
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Skill level</dt>
            <dd>
              <span className="font-medium">{SKILL_LABELS[s.skill_level]}.</span> {SKILL_HINTS[s.skill_level]}
            </dd>
          </div>
        </dl>
        {live && (
          <div className="grid grid-cols-2 gap-2 sm:flex sm:flex-wrap [&>a]:px-2 sm:[&>a]:px-5">
            {venue?.lat != null && venue.lng != null && (
              <LinkButton external href={directionsUrl(venue.lat, venue.lng)} target="_blank" rel="noreferrer" variant="secondary">
                <Icon name="pin" className="h-4 w-4" />
                Directions
              </LinkButton>
            )}
            {inSession && (
              <LinkButton
                external
                href={googleCalendarUrl({ title: `Open Play: ${s.title}`, startsAt: s.starts_at, endsAt: s.ends_at, location: where })}
                target="_blank"
                rel="noreferrer"
                variant="secondary"
              >
                <Icon name="calendarDays" className="h-4 w-4" />
                Google Calendar
              </LinkButton>
            )}
            {inSession && s.venue_contact && (
              <LinkButton external href={`tel:${s.venue_contact}`} variant="secondary">
                <Icon name="phone" className="h-4 w-4" />
                Call the venue
              </LinkButton>
            )}
          </div>
        )}
        {s.description && <p className="whitespace-pre-line border-t border-border pt-4 text-sm">{s.description}</p>}
      </Card>

      {canSeeRoster && !roster && <Alert tone="error">We couldn&apos;t load the player list. Refresh to try again.</Alert>}
      {roster && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Who&apos;s going ({roster.length})</h2>
          <ul className="divide-y divide-border text-sm">
            {roster.map((p) => (
              <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {p.full_name ?? "Player"}
                  {p.is_host && <span className="text-muted"> · host</span>}
                  {!p.is_host && <span className="block text-xs text-muted">joined {formatManila(p.joined_at, "MMM d, h:mm a")}</span>}
                </span>
                {!p.is_host && (
                  <span className="flex flex-wrap items-center gap-2">
                    {p.mobile_number && (
                      <a href={`tel:${p.mobile_number}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
                        {formatPhMobile(p.mobile_number)}
                      </a>
                    )}
                    {s.is_host && upcoming && <RemovePlayerForm id={s.id} userId={p.user_id} name={p.full_name ?? "this player"} />}
                  </span>
                )}
              </li>
            ))}
          </ul>
          {s.is_venue_owner && bookingHref && !s.is_host && (
            <Link href={bookingHref} className={textLink}>
              View the host&apos;s booking →
            </Link>
          )}
        </Card>
      )}
    </div>
  );
}

export default function OpenPlaySessionPage(props: Props) {
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <Link href="/open-play" className={`${textLink} text-sm`}>
        ← All Open Play
      </Link>
      <Suspense fallback={<PageSkeleton />}>
        <SessionDetail {...props} />
      </Suspense>
      <HowOpenPlayWorks />
    </div>
  );
}
