import { io } from "next/cache";
import Link from "next/link";
import { Suspense } from "react";
import { Reveal } from "./Reveal";
import { Container } from "@/components/layout/Container";
import { Icon } from "@/components/layout/Icon";
import { getFeaturedCourts } from "@/lib/home/queries";
import { manilaDateString } from "@/lib/time";
import { BookingPreview } from "./BookingPreview";
import { LiveBookingPreview } from "./LiveBookingPreview";

const REASONS = [
  "All pickleball courts in one place",
  "Real-time schedules and availability",
  "Quick and hassle-free booking",
  "Support for local court owners",
];

/** A real court's week when a venue is live; otherwise the illustration. */
async function BookingCard() {
  // Availability depends on the current time: render at request time.
  await io();
  const now = new Date();
  const featured = await getFeaturedCourts(now);
  if (featured === "error") {
    return (
      <p className="rounded-card border border-dashed border-white/30 p-8 text-center">
        We couldn&apos;t load the court schedule. Refresh to try again, or{" "}
        <Link href="/search" className="font-semibold underline underline-offset-2">
          search for a court
        </Link>
        .
      </p>
    );
  }
  if (featured) return <LiveBookingPreview data={featured} />;
  // The illustration is a light card: don't inherit the section's white text.
  return (
    <div className="on-light text-text">
      <BookingPreview today={manilaDateString(now)} />
    </div>
  );
}

export function WhySection() {
  return (
    <section
      id="why"
      aria-labelledby="why-title"
      className="on-dark relative overflow-clip bg-gradient-to-br from-primary-deep via-primary-dark to-primary py-12 text-on-primary md:py-20"
    >
      {/* Soft shapes behind the calendar. */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
      >
        <div className="absolute -left-24 -top-40 h-[34rem] w-[34rem] rotate-45 rounded-[6rem] bg-leaf/35" />
        <div className="absolute -bottom-48 left-1/4 h-96 w-96 rotate-45 rounded-[5rem] bg-primary-deep/40" />
      </div>
      <Reveal>
      <Container className="relative z-[2] grid items-center gap-10 lg:grid-cols-[minmax(0,28rem)_minmax(0,1fr)] lg:gap-16">
        {/* On phones the live card sits between the heading and the reasons. */}
        <div className="contents lg:order-2 lg:block lg:space-y-6">
          <div>
            <h2
              id="why-title"
              className="max-w-lg text-balance text-4xl font-extrabold tracking-tight md:text-5xl"
            >
              Free hours this week, bookable now
            </h2>
          </div>
          <ul className="order-last space-y-3">
            {REASONS.map((reason) => (
              <li
                key={reason}
                className="flex items-center gap-3 text-base text-on-primary/90 md:text-lg"
              >
                <Icon
                  name="check"
                  className="h-5 w-5 shrink-0 text-accent [stroke-width:3.5]"
                />
                {reason}
              </li>
            ))}
          </ul>
        </div>
        <div className="lg:order-1">
          <Suspense
            fallback={
              <div
                aria-hidden="true"
                className="h-[36rem] animate-pulse rounded-card bg-white/10"
              />
            }
          >
            <BookingCard />
          </Suspense>
        </div>
      </Container>
      </Reveal>
    </section>
  );
}
