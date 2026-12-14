import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { buttonClasses } from "@/components/ui/Button";
import { Photo } from "@/components/ui/Photo";
import { PHOTOS } from "@/lib/photos";
import { Countdown } from "./Countdown";
import { SectionHeading } from "./SectionHeading";

const POINTS = [
  "Accept or reject requests in one tap, from your phone",
  "Set your own hours, up to 24/7, and rates for each time of day",
  "Close a court for rain or maintenance and players are told right away",
  "Track GCash receipts and cash payments in one place",
];

export function OwnersSection() {
  return (
    <section id="owners" aria-labelledby="owners-title" className="relative overflow-hidden bg-primary-dark py-20 text-on-primary md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 bottom-0 h-96 w-96 rounded-full bg-leaf/40 blur-3xl" />
      <Container className="relative z-[2] grid gap-12 lg:grid-cols-2 lg:items-center">
        <div className="space-y-8">
          <SectionHeading
            id="owners-title"
            tone="inverse"
            eyebrow="For court owners"
            title={
              <>
                Own a court in Alaminos?
                <br />
                List it for free.
              </>
            }
          />
          <ul className="space-y-3">
            {POINTS.map((p) => (
              <li key={p} className="flex gap-3 text-on-primary/90">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
                  <Icon name="check" className="h-3.5 w-3.5" />
                </span>
                {p}
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap gap-3">
            <Link href="/owner/apply" className={buttonClasses({ variant: "accent" })}>
              Apply as a court owner
            </Link>
            <Link href="/owner/apply" className={buttonClasses({ variant: "outline-light" })}>
              How it works for owners
            </Link>
          </div>
        </div>

        {/* Illustration: an owner's incoming request */}
        <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
          <figcaption className="sr-only">
            Example of a new booking request an owner can accept or reject before a 5-minute countdown runs out.
          </figcaption>
          <div aria-hidden="true" className="absolute left-0 top-0 h-60 w-[88%] overflow-hidden rounded-[2rem] bg-primary shadow-lg sm:h-72">
            <Photo photo={PHOTOS.ownerCourt} decorative sizes="(min-width: 1024px) 40vw, 90vw" className="object-[center_70%]" />
            <div className="absolute inset-0 bg-gradient-to-br from-primary-dark/10 to-primary-dark/60" />
          </div>
          <div aria-hidden="true" className="relative ml-6 mt-36 rounded-card bg-surface p-5 text-text shadow-2xl sm:ml-12 sm:mt-44 lg:ml-14">
            <div className="flex items-center justify-between gap-3">
              <p className="font-bold">New booking request</p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-pending-soft px-2.5 py-1 text-xs font-semibold text-pending">
                <Icon name="clock" className="h-3.5 w-3.5" />
                <Countdown /> left
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Player</dt>
                <dd className="font-medium">Player name</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Court</dt>
                <dd className="font-medium">Court 1</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">When</dt>
                <dd className="font-medium">Mon · 8–10 PM</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Total</dt>
                <dd className="font-medium">₱600 · GCash</dd>
              </div>
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <span className="inline-flex min-h-11 items-center justify-center rounded-full bg-primary text-sm font-semibold text-on-primary">
                Accept
              </span>
              <span className="inline-flex min-h-11 items-center justify-center rounded-full border border-border text-sm font-semibold">
                Reject
              </span>
            </div>
            <p className="mt-3 text-xs text-muted">No reply in 5 minutes and the booking is accepted for you.</p>
          </div>
        </figure>
      </Container>
    </section>
  );
}
