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
import { CloseSessionForm, EditSessionForm, RemovePlayerForm, ViewerPanel } from "@/components/open-play/OpenPlayForms";
import { Alert } from "@/components/ui/Alert";
import { LinkButton } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getSessionProfile } from "@/lib/auth/guards";
import { bookingTimeLabel, hoursLabel } from "@/lib/bookings/status";
import {
  asOpenPlayState,
  googleCalendarUrl,
  isUpcomingState,
  pricePerPersonLabel,
  SKILL_HINTS,
  spotsLabel,
  viewerAction,
} from "@/lib/open-play/display";
import { getOpenPlay, getRoster, listOpenPlay } from "@/lib/open-play/queries";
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
  const description = `Open Play at ${s.venue_name} · ${bookingTimeLabel(s.starts_at, s.ends_at)} · ${spotsLabel(s.spots_left, s.max_players)} · ${pricePerPersonLabel(s.price_per_person)}`;
  return { title, description, openGraph: { title, description } };
}

const textLink = "inline-flex min-h-11 items-center font-semibold text-primary hover:underline";

/** Another upcoming session of the viewer's that runs at the same time, if any. */
async function clashingSession(id: string, startsAt: string, endsAt: string) {
  const all = await listOpenPlay({}, { limit: 100 });
  return all.find(
    (o) => o.id !== id && (o.is_host || o.is_joined) && Date.parse(o.starts_at) < Date.parse(endsAt) && Date.parse(o.ends_at) > Date.parse(startsAt),
  );
}

async function SessionDetail({ params, searchParams }: Props) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const [s, viewer, sp] = await Promise.all([getOpenPlay(id), getSessionProfile(), searchParams]);
  if (!s) notFound();

  const state = asOpenPlayState(s.state);
  const action = viewerAction(state, { signedIn: !!viewer, isHost: s.is_host, isJoined: s.is_joined });
  const upcoming = isUpcomingState(state);
  const inSession = s.is_host || s.is_joined;
  const suspended = !!viewer?.profile.is_suspended;
  const canSeeRoster = s.is_host || s.is_venue_owner;
  const [roster, clash, venues] = await Promise.all([
    canSeeRoster ? getRoster(id) : null,
    action === "join" && !suspended ? clashingSession(id, s.starts_at, s.ends_at) : undefined,
    inSession ? getVenueSummaries() : [],
  ]);
  const venue = venues.find((v) => v.id === s.venue_id);
  const hours = Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3600_000);
  const price = Number(s.price_per_person);
  const payee = s.hosted_by_venue ? s.venue_name : s.host_first_name;
  const where = [s.venue_name, s.address, s.barangay].filter(Boolean).join(", ");
  const bookingHref = s.is_venue_owner ? `/owner/bookings/${s.booking_id}` : s.is_host ? `/bookings/${s.booking_id}` : null;
  const sameDay = `/open-play?date=${manilaDateString(new Date(s.starts_at))}`;
  const started = state === "started" || state === "completed";

  // A message in the address shows only when it's true for whoever opened it.
  const banner =
    sp.hosted === "1" && s.is_host && upcoming
      ? { tone: "success" as const, text: "Your Open Play is live. Share it so players can join." }
      : sp.joined === "1" && s.is_joined && !s.is_host && upcoming
        ? { tone: "success" as const, text: "You're in! See you on the court." }
        : sp.left === "1" && !s.is_joined
          ? { tone: "info" as const, text: "You left the session. Your spot is open for someone else." }
          : null;

  const share = (
    <ShareBookingButton
      label="Share session"
      variant={sp.hosted === "1" ? "accent" : "secondary"}
      text={`${s.title} at ${s.venue_name} · ${bookingTimeLabel(s.starts_at, s.ends_at)} · ${spotsLabel(s.spots_left, s.max_players)} · ${pricePerPersonLabel(price)}`}
      url={`/open-play/${s.id}`}
    />
  );

  const payment =
    price === 0 ? null : (
      <p className="text-sm text-muted">
        Pay <span className="font-semibold text-text">{peso(price)}</span> to {payee} after you play, in cash or GCash
        {s.host_mobile ? ` (${formatPhMobile(s.host_mobile)})` : ""}. The app doesn&apos;t collect it.
      </p>
    );

  return (
    <div className="space-y-5">
      <ClearQuery keys={["hosted", "joined", "left"]} />
      {banner && <Alert tone={banner.tone}>{banner.text}</Alert>}
      {state === "cancelled" && (
        <Alert tone="error">This session was cancelled because the court booking was cancelled.</Alert>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <h1 className="min-w-0 text-2xl font-bold">{s.title}</h1>
          <div className="flex flex-wrap gap-2">
            <SkillBadge level={s.skill_level} />
            <OpenPlayStateBadge state={state} />
          </div>
        </div>
        <div>
          <p className="text-lg font-semibold">{bookingTimeLabel(s.starts_at, s.ends_at)}</p>
          <p className="text-sm text-muted">
            {hoursLabel(hours)} · {s.venue_name}
          </p>
        </div>
        <div className="space-y-2 text-sm">
          <SpotsMeter taken={s.taken} max={s.max_players} />
          <p>
            <span className="font-semibold">{spotsLabel(s.spots_left, s.max_players)}</span>
            <span className="text-muted">
              {" "}
              · {s.taken} going · {pricePerPersonLabel(price)}
            </span>
          </p>
        </div>
      </Card>

      {action === "join" && suspended ? (
        <Alert tone="warning">Your account is suspended, so you can&apos;t join Open Play right now.</Alert>
      ) : (
        <ViewerPanel
          id={s.id}
          mode={action === "join" || action === "leave" ? action : "none"}
          joinLabel={`Join · ${pricePerPersonLabel(price)}`}
        >
          {action === "join" ? (
            <div className="space-y-2">
              {clash && (
                <Alert tone="warning">
                  You&apos;re already in{" "}
                  <Link href={`/open-play/${clash.id}`} className="font-semibold underline">
                    {clash.title}
                  </Link>{" "}
                  at this time.
                </Alert>
              )}
              <p className="text-xs text-muted">
                Joining shares your name and mobile number with the host and the venue. You&apos;ll see the host&apos;s number.
                {price > 0 ? ` You pay ${payee} after you play, in cash or GCash.` : ""} You can leave any time before it starts.
              </p>
            </div>
          ) : (
            <>
              <p className="font-semibold">✓ You&apos;re in this session</p>
              {payment}
            </>
          )}
        </ViewerPanel>
      )}

      {action === "login" && (
        <Card className="space-y-3">
          <LinkButton href={`/login?next=${encodeURIComponent(`/open-play/${s.id}`)}`} size="lg" fullWidth>
            Log in or sign up to join
          </LinkButton>
          <p className="text-xs text-muted">
            {price === 0 ? "It's free to join." : `${peso(price)} each, paid to ${payee} after you play.`}
          </p>
        </Card>
      )}

      {s.is_joined && !s.is_host && started && (
        <Card className="space-y-2">
          <p className="font-semibold">You played in this session</p>
          {payment ?? <p className="text-sm text-muted">It was free to join.</p>}
        </Card>
      )}

      {s.is_host && (
        <Card className="space-y-3">
          <p className="font-semibold">You&apos;re hosting this session</p>
          {upcoming ? (
            <>
              <p className="text-sm text-muted">
                Players pay you directly. To cancel the session, cancel the court booking; everyone who joined is notified.
              </p>
              <div className="flex flex-wrap items-start gap-2">
                <CloseSessionForm id={s.id} closed={state === "closed"} />
                <EditSessionForm
                  id={s.id}
                  defaults={{
                    title: s.title,
                    max_players: s.max_players,
                    price_per_person: String(price),
                    skill_level: s.skill_level,
                    description: s.description ?? "",
                  }}
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-muted">
              {state === "cancelled"
                ? "This session is cancelled, so nothing else is needed."
                : price > 0
                  ? `Collect ${peso(price)} from each player.`
                  : "This session was free to join."}
            </p>
          )}
          {bookingHref && (
            <Link href={bookingHref} className={textLink}>
              View the booking →
            </Link>
          )}
        </Card>
      )}

      {inSession && upcoming && (
        <div className="flex flex-wrap gap-2">
          {share}
          {venue?.lat != null && venue.lng != null && (
            <LinkButton external href={directionsUrl(venue.lat, venue.lng)} target="_blank" rel="noreferrer" variant="secondary">
              <Icon name="pin" className="h-4 w-4" />
              Directions
            </LinkButton>
          )}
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
          {s.venue_contact && (
            <LinkButton external href={`tel:${s.venue_contact}`} variant="secondary">
              <Icon name="phone" className="h-4 w-4" />
              Call the venue
            </LinkButton>
          )}
          {!s.is_host && s.host_mobile && (
            <LinkButton external href={`sms:${s.host_mobile}`} variant="secondary">
              Text the host
            </LinkButton>
          )}
        </div>
      )}

      {!inSession && (state === "full" || state === "closed") && (
        <Alert tone="info">
          {state === "full" ? "This session is full. Spots open up if someone leaves." : "The host closed this session to new players."}{" "}
          <Link href={sameDay} className="font-semibold underline">
            See other sessions that day
          </Link>
        </Alert>
      )}
      {(started || state === "cancelled") && (
        <LinkButton href="/open-play" variant="secondary">
          See other sessions
        </LinkButton>
      )}

      <Card className="space-y-4">
        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Where</dt>
            <dd>
              <Link href={`/venues/${s.venue_slug}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
                {s.venue_name}
              </Link>
              , {s.court_name}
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
              {s.host_mobile && (
                <>
                  {" · "}
                  <a href={`tel:${s.host_mobile}`} className="inline-flex min-h-11 items-center font-medium text-primary hover:underline">
                    {formatPhMobile(s.host_mobile)}
                  </a>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Skill level</dt>
            <dd>{SKILL_HINTS[s.skill_level]}</dd>
          </div>
        </dl>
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
    </div>
  );
}
