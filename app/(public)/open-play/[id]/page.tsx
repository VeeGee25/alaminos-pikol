import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { z } from "zod";
import { PageSkeleton } from "@/components/auth/RoleGate";
import { OpenPlayStateBadge, SkillBadge, SpotsMeter } from "@/components/open-play/OpenPlayBits";
import { JoinOpenPlayForm, LeaveOpenPlayForm } from "@/components/open-play/OpenPlayForms";
import { Alert } from "@/components/ui/Alert";
import { buttonClasses } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { getSessionProfile } from "@/lib/auth/guards";
import { bookingTimeLabel, hoursLabel } from "@/lib/bookings/status";
import { asOpenPlayState, pricePerPersonLabel, spotsLabel, viewerAction } from "@/lib/open-play/display";
import { getOpenPlay, getRoster } from "@/lib/open-play/queries";
import { peso } from "@/lib/schedule";
import { formatManila } from "@/lib/time";
import { formatPhMobile } from "@/lib/validators/profile";

export const metadata: Metadata = { title: "Open Play session" };

type Props = PageProps<"/open-play/[id]">;

const BANNERS: Record<string, { tone: "success" | "info"; text: string }> = {
  hosted: { tone: "success", text: "Your Open Play is live. Players can find it on the Open Play page and join." },
  joined: { tone: "success", text: "You're in! Pay your share to the host and see you on the court." },
  left: { tone: "info", text: "You left the session. Your spot is open for someone else." },
};

async function SessionDetail({ params, searchParams }: Props) {
  const { id } = await params;
  if (!z.guid().safeParse(id).success) notFound();
  const [s, viewer, sp] = await Promise.all([getOpenPlay(id), getSessionProfile(), searchParams]);
  if (!s) notFound();

  const state = asOpenPlayState(s.state);
  const action = viewerAction(state, { signedIn: !!viewer, isHost: s.is_host, isJoined: s.is_joined });
  const roster = s.is_host || s.is_venue_owner ? await getRoster(id) : null;
  const hours = Math.round((new Date(s.ends_at).getTime() - new Date(s.starts_at).getTime()) / 3600_000);
  const banner = Object.keys(BANNERS).find((k) => sp[k] === "1");
  const inSession = s.is_host || s.is_joined;
  const bookingHref = s.is_venue_owner ? `/owner/bookings/${s.booking_id}` : s.is_host ? `/bookings/${s.booking_id}` : null;

  return (
    <div className="space-y-5">
      {banner && <Alert tone={BANNERS[banner].tone}>{BANNERS[banner].text}</Alert>}
      {state === "cancelled" && (
        <Alert tone="error">This session was cancelled because the court booking was cancelled.</Alert>
      )}

      <Card className="space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm text-muted">Open Play</p>
            <h1 className="text-2xl font-bold">{s.title}</h1>
          </div>
          <div className="flex flex-wrap gap-2">
            <SkillBadge level={s.skill_level} />
            <OpenPlayStateBadge state={state} />
          </div>
        </div>

        <div>
          <p className="text-lg font-semibold">{bookingTimeLabel(s.starts_at, s.ends_at)}</p>
          <p className="text-sm text-muted">{hoursLabel(hours)}</p>
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted">Where</dt>
            <dd>
              <Link href={`/venues/${s.venue_slug}`} className="font-medium text-primary hover:underline">
                {s.venue_name}
              </Link>
              , {s.court_name}
              <span className="block text-muted">
                {s.address}, {s.barangay} · {s.is_indoor ? "Indoor / covered" : "Outdoor"}
                {s.has_lights ? " · Lights" : ""}
              </span>
            </dd>
          </div>
          <div>
            <dt className="text-muted">Price</dt>
            <dd className="font-medium">{pricePerPersonLabel(s.price_per_person)}</dd>
          </div>
          <div>
            <dt className="text-muted">Host</dt>
            <dd>
              {s.hosted_by_venue ? `${s.venue_name} (the venue)` : s.host_first_name}
              {s.host_mobile && (
                <>
                  {" · "}
                  <a href={`tel:${s.host_mobile}`} className="font-medium text-primary hover:underline">
                    {formatPhMobile(s.host_mobile)}
                  </a>
                </>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-muted">Players</dt>
            <dd>
              <span className="font-medium">{spotsLabel(s.spots_left, s.max_players)}</span>
              <span className="text-muted"> · {s.taken} going</span>
              <SpotsMeter taken={s.taken} max={s.max_players} className="mt-2" />
            </dd>
          </div>
        </dl>

        {s.description && <p className="whitespace-pre-line border-t border-border pt-4 text-sm">{s.description}</p>}
      </Card>

      {action !== "none" && (
        <Card className="space-y-3">
          {action === "join" && (
            <>
              <JoinOpenPlayForm id={s.id} label={`Join · ${pricePerPersonLabel(s.price_per_person)}`} />
              <p className="text-xs text-muted">
                You pay the host directly. After you join you&apos;ll see their mobile number. You can leave any time before it starts.
              </p>
            </>
          )}
          {action === "login" && (
            <>
              <Link href={`/login?next=${encodeURIComponent(`/open-play/${s.id}`)}`} className={buttonClasses({ size: "lg", fullWidth: true })}>
                Log in to join
              </Link>
              <p className="text-xs text-muted">An account keeps games safe for everyone.</p>
            </>
          )}
          {action === "leave" && (
            <>
              <p className="font-semibold">✓ You&apos;re in this session</p>
              {Number(s.price_per_person) > 0 && (
                <p className="text-sm text-muted">
                  Pay {peso(s.price_per_person)} to the host
                  {s.host_mobile ? ` (${formatPhMobile(s.host_mobile)})` : ""}. The app doesn&apos;t collect it.
                </p>
              )}
              <LeaveOpenPlayForm id={s.id} />
            </>
          )}
          {action === "host" && (
            <div className="space-y-2 text-sm">
              <p className="font-semibold">You&apos;re hosting this session</p>
              <p className="text-muted">
                Players pay you directly. To cancel the session, cancel the court booking; everyone who joined is notified.
              </p>
              {bookingHref && (
                <Link href={bookingHref} className="font-semibold text-primary hover:underline">
                  View the booking →
                </Link>
              )}
            </div>
          )}
        </Card>
      )}

      {state === "full" && action === "none" && !inSession && (
        <Alert tone="info">This session is full. Spots open up if someone leaves, so check back later.</Alert>
      )}

      {roster && (
        <Card className="space-y-3">
          <h2 className="font-semibold">Who&apos;s going ({roster.length})</h2>
          <ul className="divide-y divide-border text-sm">
            {roster.map((p) => (
              <li key={p.user_id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  {p.full_name ?? "Player"}
                  {p.is_host && <span className="text-muted"> · host</span>}
                </span>
                <span className="text-muted">
                  {p.mobile_number && !p.is_host && (
                    <a href={`tel:${p.mobile_number}`} className="mr-2 font-medium text-primary hover:underline">
                      {formatPhMobile(p.mobile_number)}
                    </a>
                  )}
                  {!p.is_host && `joined ${formatManila(p.joined_at, "MMM d, h:mm a")}`}
                </span>
              </li>
            ))}
          </ul>
          {s.is_venue_owner && bookingHref && !s.is_host && (
            <Link href={bookingHref} className="text-sm font-semibold text-primary hover:underline">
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
      <Link href="/open-play" className="text-sm font-medium text-primary hover:underline">
        ← All Open Play
      </Link>
      <Suspense fallback={<PageSkeleton />}>
        <SessionDetail {...props} />
      </Suspense>
    </div>
  );
}
