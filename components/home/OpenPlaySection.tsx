import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { buttonClasses } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import { PHOTOS } from "@/lib/photos";
import { SectionHeading } from "./SectionHeading";

/** Example sessions; Phase 8 replaces these with upcoming public sessions. */
const SAMPLES = [
  { when: "Sat · 6:00–8:00 PM", level: "All levels", title: "Weekend doubles mixer", court: "Court 2", left: 5, max: 8, price: 100 },
  { when: "Sun · 7:00–9:00 AM", level: "Beginner", title: "Morning dink drills", court: "Court 1", left: 2, max: 8, price: 150 },
];

export function OpenPlaySection() {
  return (
    <section id="open-play" aria-labelledby="openplay-title" className="relative overflow-hidden bg-primary-light py-20 md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full bg-accent/30 blur-3xl" />
      <Container className="relative grid gap-10 lg:grid-cols-2 lg:items-center">
        <div className="space-y-8">
          <SectionHeading
            id="openplay-title"
            eyebrow="Open Play"
            title="No group? Join one."
            description="Players and court owners open spots in their games. Pick a session, pay your share to the host, and just show up."
          />
          <div className="flex flex-wrap gap-3">
            <Link href="/open-play" className={buttonClasses()}>
              Browse Open Play
            </Link>
            <Link href="/open-play" className={buttonClasses({ variant: "secondary" })}>
              Host a session
            </Link>
          </div>
          <div className="relative hidden aspect-[16/9] overflow-hidden rounded-card shadow-sm lg:block">
            <Photo photo={PHOTOS.openPlay} sizes="45vw" />
          </div>
        </div>

        <div className="space-y-4">
          <p className="text-xs font-medium text-muted">Example sessions</p>
          <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
            {SAMPLES.map((s) => {
              const taken = s.max - s.left;
              return (
                <li key={s.title} className="rounded-card border border-border bg-surface p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-muted">{s.when}</p>
                    <span className="rounded-full bg-openplay-soft px-2.5 py-0.5 text-[11px] font-semibold text-openplay">
                      {s.level}
                    </span>
                  </div>
                  <h3 className="mt-3 font-bold">{s.title}</h3>
                  <p className="mt-1 text-sm text-muted">Venue name · {s.court} · Hosted by a player</p>
                  <div
                    className="mt-4 h-2 overflow-hidden rounded-full bg-primary-light"
                    role="img"
                    aria-label={`${taken} of ${s.max} spots taken`}
                  >
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(taken / s.max) * 100}%` }} />
                  </div>
                  <div className="mt-4 flex items-center justify-between gap-3">
                    <p className="text-sm">
                      <span className="font-semibold">
                        {s.left} of {s.max} spots left
                      </span>{" "}
                      <span className="text-muted">· ₱{s.price} each</span>
                    </p>
                    <Link href="/open-play" className={buttonClasses({ className: "min-h-10 px-4" })}>
                      Join
                    </Link>
                  </div>
                </li>
              );
            })}
          </ul>
          <div className="relative aspect-[16/9] overflow-hidden rounded-card shadow-sm lg:hidden">
            <Photo photo={PHOTOS.openPlay} sizes="100vw" />
          </div>
        </div>
      </Container>
    </section>
  );
}
