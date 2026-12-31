import { Reveal } from "./Reveal";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { LinkButton } from "@/components/ui/Button";
import { Countdown } from "./Countdown";
import { OwnersGuide } from "./OwnersGuide";
import { SectionHeading } from "./SectionHeading";

const POINTS: Array<[string, string]> = [
  ["Accept or reject requests in one tap,", " from your phone."],
  ["Set your own hours,", " up to 24/7, and rates for each time of day."],
  ["Close a court", " for rain or maintenance and players are told right away."],
  ["Track GCash receipts", " and cash payments in one place."],
];

export function OwnersSection() {
  return (
    <section id="owners" aria-labelledby="owners-title" className="on-dark relative overflow-hidden bg-primary-dark py-12 text-on-primary md:py-24">
      <div aria-hidden="true" className="pointer-events-none absolute -left-32 bottom-0 h-96 w-96 rounded-full bg-leaf/40 blur-3xl" />
      <Reveal>
      <Container className="relative z-[2] grid gap-12 lg:grid-cols-2 lg:items-center">
        <div className="space-y-8">
          <SectionHeading
            id="owners-title"
            tone="inverse"
            title={
              <>
                Own a court in Alaminos?
                <br />
                <span className="text-accent">List it for free.</span>
              </>
            }
          />
          <ul className="space-y-3">
            {POINTS.map(([lead, rest]) => (
              <li key={lead} className="flex gap-3 text-on-primary/90">
                <span className="mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent text-on-accent">
                  <Icon name="check" className="h-3.5 w-3.5" />
                </span>
                <span>
                  <strong className="font-semibold text-on-primary">{lead}</strong>
                  {rest}
                </span>
              </li>
            ))}
          </ul>
          <div className="space-y-3">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:justify-start">
              <LinkButton href="/owner/apply" variant="accent" size="lg" className="w-full justify-center text-center sm:w-80">
                Apply as a court owner
              </LinkButton>
              <OwnersGuide />
            </div>
            <p className="text-sm text-on-primary/90">Sign in to apply.</p>
          </div>
        </div>

        {/* Illustration: an owner's incoming request */}
        <figure className="relative mx-auto w-full max-w-md lg:max-w-none">
          <figcaption className="sr-only">
            Example of a new booking request an owner can accept or reject before a 5-minute countdown runs out.
          </figcaption>
          <div aria-hidden="true" className="relative rounded-card bg-surface p-5 text-text shadow-2xl">
            <div className="flex items-center justify-between gap-3">
              <p className="font-bold">
                New booking request <span className="ml-1 rounded-full bg-closed-soft px-2 py-0.5 text-xs font-semibold text-closed">Example</span>
              </p>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-pending-soft px-2.5 py-1 text-xs font-semibold text-pending">
                <Icon name="clock" className="h-3.5 w-3.5" />
                <span>
                  <Countdown /> left
                </span>
              </span>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
              <div>
                <dt className="text-xs text-muted">Player</dt>
                <dd className="font-medium">Juan D.</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Court</dt>
                <dd className="font-medium">Court 1</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">When</dt>
                <dd className="font-medium">Mon, 8–10 PM</dd>
              </div>
              <div>
                <dt className="text-xs text-muted">Total</dt>
                <dd className="font-medium">₱600 · GCash</dd>
              </div>
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <span className="inline-flex items-center justify-center rounded-lg bg-primary-light py-1.5 text-xs font-semibold text-primary">
                Accept
              </span>
              <span className="inline-flex items-center justify-center rounded-lg bg-closed-soft py-1.5 text-xs font-semibold text-closed">
                Reject
              </span>
            </div>
            <p className="mt-3 text-pretty text-xs text-muted">If you don&apos;t answer in 5 minutes, it&apos;s accepted automatically. The player pays after the game.</p>
          </div>
        </figure>
      </Container>
      </Reveal>
    </section>
  );
}
