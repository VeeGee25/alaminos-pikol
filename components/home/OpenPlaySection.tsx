import Link from "next/link";
import { io } from "next/cache";
import { Suspense } from "react";
import { OpenPlayCard } from "@/components/open-play/OpenPlayBits";
import { Container } from "@/components/layout/Container";
import { buttonClasses } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import { listOpenPlay } from "@/lib/open-play/queries";
import { PHOTOS } from "@/lib/photos";
import { CourtSurface } from "./CourtSurface";
import { SectionHeading } from "./SectionHeading";

/** The next few public sessions with spots left. */
async function UpcomingSessions() {
  await io();
  const sessions = await listOpenPlay({}, { anonymous: true, limit: 4 }).catch(() => []);
  if (sessions.length === 0) {
    return (
      <div className="rounded-card border border-white/15 bg-white/10 p-6 text-center shadow-sm">
        <p className="font-semibold">No open sessions right now.</p>
        <p className="mt-1 text-sm text-on-primary/75">Book a court and open it to other players, or check back soon.</p>
      </div>
    );
  }
  return (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
      {sessions.map((s) => (
        <li key={s.id}>
          <OpenPlayCard s={s} headingLevel="h3" />
        </li>
      ))}
    </ul>
  );
}

export function OpenPlaySection() {
  return (
    <section id="open-play" aria-labelledby="openplay-title" className="relative overflow-hidden bg-gradient-to-br from-primary via-primary-dark to-primary-deep py-20 text-on-primary md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent/30 blur-3xl" />
      <div aria-hidden="true" className="pointer-events-none absolute -bottom-32 -left-24 h-96 w-96 rounded-full bg-leaf/40 blur-3xl" />
      <CourtSurface />
      <Container className="relative z-[2] grid gap-10 lg:grid-cols-2 lg:items-center">
        <div className="space-y-8">
          <SectionHeading
            id="openplay-title"
            eyebrow="Open Play"
            title="No group? Join one."
            description="Players and court owners open spots in their games. Pick a session, pay your share to the host, and just show up."
            tone="inverse"
          />
          <div className="flex flex-wrap gap-3">
            <Link href="/open-play" className={buttonClasses({ variant: "accent" })}>
              Browse Open Play
            </Link>
            <Link href="/bookings" className={buttonClasses({ variant: "outline-light" })}>
              Host a session
            </Link>
          </div>
          <div className="relative hidden aspect-[16/9] overflow-hidden rounded-card shadow-sm lg:block">
            <Photo photo={PHOTOS.openPlay} sizes="45vw" />
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-accent">Coming up</p>
          <Suspense fallback={<div className="h-52 animate-pulse rounded-card bg-white/10" aria-hidden="true" />}>
            <UpcomingSessions />
          </Suspense>
          <div className="relative aspect-[16/9] overflow-hidden rounded-card shadow-sm lg:hidden">
            <Photo photo={PHOTOS.openPlay} sizes="100vw" />
          </div>
        </div>
      </Container>
    </section>
  );
}
