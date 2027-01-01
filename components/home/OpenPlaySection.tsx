import { io } from "next/cache";
import { Suspense } from "react";
import { Reveal } from "./Reveal";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { LinkButton } from "@/components/ui/Button";
import { bookingTimeLabel } from "@/lib/bookings/status";
import { SKILL_LABELS, pricePerPersonLabel } from "@/lib/open-play/display";
import { listOpenPlay } from "@/lib/open-play/queries";
import { CourtSurface } from "./CourtSurface";

/** The next public session with spots left. */
async function NextSession() {
  await io();
  const sessions = await listOpenPlay({}, { anonymous: true, limit: 1 }).catch(() => null);
  if (!sessions) return <p className="p-6 text-center">We couldn&apos;t load Open Play sessions. Refresh to try again.</p>;
  const [s] = sessions;
  if (!s) {
    return (
      <p data-empty className="text-balance p-4 text-center font-semibold">
        No open sessions yet. Be the first to host one.
      </p>
    );
  }
  return (
    <article className="p-5 sm:p-7">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/15 pb-5">
        <p className="text-lg font-bold sm:text-xl">{bookingTimeLabel(s.starts_at, s.ends_at)}</p>
        <p className="inline-flex items-center gap-1.5 rounded-full bg-openplay-soft px-4 py-1.5 text-sm font-bold text-primary-deep">
          <Icon name="chart" className="h-4 w-4" />
          {SKILL_LABELS[s.skill_level]}
        </p>
      </div>
      <div className="space-y-1 py-5">
        <h3 className="text-lg font-bold sm:text-2xl">
          {s.venue_name} – {s.court_name}
        </h3>
        <p className="text-on-primary/85">{s.barangay}</p>
        <p className="pt-2 text-on-primary/90">{s.hosted_by_venue ? "Hosted by the venue" : `Hosted by ${s.host_first_name}`}</p>
      </div>
      <div className="flex items-center gap-4 border-b border-white/15 pb-6">
        {/* The count beside the bar says the same in words. */}
        <div aria-hidden="true" className="h-3 flex-1 overflow-hidden rounded-full bg-white/15">
          <div className="h-full rounded-full bg-accent" style={{ width: `${Math.min(100, (s.taken / s.max_players) * 100)}%` }} />
        </div>
        <p className="text-sm sm:text-base">
          {s.max_players - s.taken} of {s.max_players} spots left
        </p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-4 pt-6">
        <p className="text-xl font-bold sm:text-2xl">{pricePerPersonLabel(s.price_per_person)}</p>
        <LinkButton href={`/open-play/${s.id}`} variant="accent" size="lg" className="sm:min-w-64">
          View session
          <Icon name="chevronRight" className="h-5 w-5" />
        </LinkButton>
      </div>
    </article>
  );
}

export function OpenPlaySection() {
  return (
    <section id="open-play" aria-labelledby="openplay-title" className="group/op on-dark relative overflow-hidden bg-gradient-to-br from-primary via-primary-dark to-primary-deep py-12 text-on-primary md:py-24 has-[[data-empty]]:md:py-14">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-leaf/40 blur-3xl" />
      <CourtSurface />
      <Reveal>
      <Container className="relative z-[2] grid gap-12 lg:grid-cols-2 lg:items-center">
        <div>
          <h2 id="openplay-title" className="text-4xl font-extrabold tracking-tight md:text-5xl">
            Open play, <span className="text-accent">for everyone.</span>
          </h2>
          <p className="mt-5 max-w-xl text-pretty text-base text-on-primary/90 group-has-[[data-empty]]/op:hidden md:text-lg">
            Whether you come with a group or on your own, you can join open spots in upcoming games. Pick a session, pay your
            share to the host, and just show up.
          </p>
          <p className="mt-5 hidden max-w-xl text-pretty text-base text-on-primary/90 group-has-[[data-empty]]/op:block">
            Open Play is a booked court that others can join, each paying a share to the host.
          </p>
          <div className="mt-8 flex flex-col items-center gap-4 sm:flex-row sm:justify-start">
            <LinkButton href="/open-play" variant="accent" size="lg" className="w-full justify-center text-center group-has-[[data-empty]]/op:hidden sm:w-64">
              Browse Open Play
            </LinkButton>
            <LinkButton href="/open-play/host" variant="outline-light" size="lg" className="w-full justify-center text-center sm:w-64">
              Host a session
            </LinkButton>
          </div>
          <p className="mt-3 max-w-md text-pretty text-sm text-on-primary">To host, book a court, then open it to players from your booking. You&apos;ll need to log in.</p>
        </div>

        {/* Opaque enough to stay readable over the sand. */}
        <div className="rounded-3xl border border-white/25 bg-primary-deep/70 shadow-xl backdrop-blur-sm">
          <p className="flex items-center gap-3 px-5 py-4 font-bold uppercase tracking-wide text-accent sm:px-7 border-b border-white/15 group-has-[[data-empty]]/op:hidden">
            <Icon name="calendar" className="h-6 w-6" />
            Coming up
          </p>
          <div>
            <Suspense fallback={<div className="m-5 h-72 animate-pulse rounded-card bg-white/10" aria-hidden="true" />}>
              <NextSession />
            </Suspense>
          </div>
        </div>
      </Container>
      </Reveal>
    </section>
  );
}
